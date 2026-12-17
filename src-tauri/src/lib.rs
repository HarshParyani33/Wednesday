mod backlog;
mod commands;
mod db;
mod error;
mod guardian;
mod models;
mod windows;

use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::Utc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};

use commands::{collect_telemetry_snapshot, reconcile_all_reminders, AppState};
use db::{migrate_legacy_database, Database};
use error::AppResult;
use guardian::ResourceGuardian;

/// Canonical database directory shared by both the main app and `--notify` headless mode.
/// Preserves backward compatibility with legacy `WEDNESDAY_DATA_DIR`, `STEPWISE_DATA_DIR`,
/// `%LOCALAPPDATA%\Wednesday\wednesday.db`, and `%LOCALAPPDATA%\STEPWISE\stepwise.db`.
pub fn canonical_data_dir() -> std::path::PathBuf {
    if let Some(custom) = std::env::var_os("PACE_DATA_DIR") {
        return std::path::PathBuf::from(custom);
    }
    if let Some(custom) = std::env::var_os("WEDNESDAY_DATA_DIR") {
        return std::path::PathBuf::from(custom);
    }
    if let Some(legacy_custom) = std::env::var_os("STEPWISE_DATA_DIR") {
        return std::path::PathBuf::from(legacy_custom);
    }
    std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("PACE")
}

pub fn log_event(message: &str) {
    let line = format!("[{}] {message}\n", Utc::now().to_rfc3339());
    eprint!("{line}");
    let log_dir = canonical_data_dir().join("logs");
    if std::fs::create_dir_all(&log_dir).is_ok() {
        let log_file = log_dir.join("pace.log");
        if let Ok(mut file) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(log_file)
        {
            let _ = file.write_all(line.as_bytes());
        }
    }
}

fn resolve_and_migrate_db_path(data_dir: &std::path::Path) -> AppResult<std::path::PathBuf> {
    let preferred = data_dir.join("pace.db");
    if preferred.exists() {
        return Ok(preferred);
    }

    // Legacy files inside the same custom directory (e.g., WEDNESDAY_DATA_DIR or STEPWISE_DATA_DIR)
    for legacy_name in ["wednesday.db", "stepwise.db"] {
        let local_legacy = data_dir.join(legacy_name);
        if local_legacy.exists() {
            migrate_legacy_database(&local_legacy, &preferred)?;
            return Ok(preferred);
        }
    }

    // Legacy files in %LOCALAPPDATA%\Wednesday or %LOCALAPPDATA%\STEPWISE
    if std::env::var_os("PACE_DATA_DIR").is_none()
        && std::env::var_os("WEDNESDAY_DATA_DIR").is_none()
        && std::env::var_os("STEPWISE_DATA_DIR").is_none()
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA").map(std::path::PathBuf::from)
        {
            for (folder, file) in [("Wednesday", "wednesday.db"), ("STEPWISE", "stepwise.db")] {
                let legacy_global = local_app_data.join(folder).join(file);
                if legacy_global.exists() {
                    migrate_legacy_database(&legacy_global, &preferred)?;
                    return Ok(preferred);
                }
            }
        }
    }

    Ok(preferred)
}

pub fn run_notify_mode(reminder_id: &str) -> i32 {
    let data_dir = canonical_data_dir();
    let db_path = match resolve_and_migrate_db_path(&data_dir) {
        Ok(p) => p,
        Err(e) => {
            log_event(&format!(
                "Notification DB migration failed for reminder {reminder_id}: {e}"
            ));
            return 1;
        }
    };

    let db = match Database::open(&db_path) {
        Ok(d) => d,
        Err(e) => {
            log_event(&format!(
                "Notification DB open failed for reminder {reminder_id}: {e}"
            ));
            return 1;
        }
    };

    let reminder = match db.claim_due_reminder_for_delivery(reminder_id) {
        Ok(Some(r)) => r,
        Ok(None) => return 0,
        Err(e) => {
            log_event(&format!("Reminder claim failed for {reminder_id}: {e}"));
            return 1;
        }
    };

    if let Err(e) = windows::show_native_notification("PACE Reminder", &reminder.title) {
        let err_msg = e.to_string();
        log_event(&format!(
            "Notification delivery failed for reminder {reminder_id}: {err_msg}"
        ));
        let _ = db.mark_reminder_delivery_failed(reminder_id, &err_msg);
        return 1;
    }

    match db.mark_reminder_delivered_at(reminder_id, Utc::now()) {
        Ok(updated) => {
            if updated.kind == "Recurring" {
                if let (Ok(exe), Some((sd, st))) = (
                    std::env::current_exe(),
                    windows::format_trigger_for_schtasks(&updated.trigger_at),
                ) {
                    if let Err(e) = windows::register_scheduled_reminder(
                        &updated.id,
                        &exe.to_string_lossy(),
                        &sd,
                        &st,
                    ) {
                        let msg = e.to_string();
                        log_event(&format!(
                            "Failed to schedule next recurrence for {}: {msg}",
                            updated.id
                        ));
                        let _ = db.set_reminder_sync_state(&updated.id, "SyncFailed", Some(&msg));
                        return 1;
                    }
                    let _ = db.set_reminder_sync_state(&updated.id, "Synced", None);
                }
            }
            0
        }
        Err(e) => {
            log_event(&format!(
                "Failed to record delivery completion for {reminder_id}: {e}"
            ));
            1
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(pos) = args.iter().position(|a| a == "--notify") {
        let code = match args.get(pos + 1) {
            Some(reminder_id) => run_notify_mode(reminder_id),
            None => {
                log_event("--notify invoked without a reminder ID");
                1
            }
        };
        std::process::exit(code);
    }

    let monitor_running = Arc::new(AtomicBool::new(true));
    let monitor_flag_for_tray = Arc::clone(&monitor_running);
    let monitor_flag_for_thread = Arc::clone(&monitor_running);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(move |app| {
            let app_data_dir = canonical_data_dir();
            let db_path = resolve_and_migrate_db_path(&app_data_dir)?;
            let db = Database::open(&db_path)?;
            let guardian_settings = db.get_guardian_settings().unwrap_or_default();

            match reconcile_all_reminders(&db) {
                Ok(report) if !report.failures.is_empty() => {
                    log_event(&format!(
                        "Startup reminder reconciliation had {} failure(s): {}",
                        report.failures.len(),
                        report.failures.join("; ")
                    ));
                }
                Err(e) => {
                    log_event(&format!("Startup reminder reconciliation error: {e}"));
                }
                _ => {}
            }

            app.manage(AppState {
                db,
                guardian: Mutex::new(ResourceGuardian::new(guardian_settings)),
                gaming_mode_manual: Mutex::new(false),
                widget_position: Mutex::new(None),
                app_data_dir,
            });

            let show_item = MenuItem::with_id(app, "show", "Show PACE", true, None::<&str>)?;
            let gaming_item =
                MenuItem::with_id(app, "gaming", "Toggle Gaming Mode", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &gaming_item, &quit_item])?;

            let tray_icon = tauri::include_image!("icons/tray-icon.png");
            let _tray = TrayIconBuilder::new()
                .icon(tray_icon)
                .tooltip("PACE — Progress at your own pace")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "gaming" => {
                        if let Some(state) = app.try_state::<AppState>() {
                            let next = if let Ok(mut guard) = state.gaming_mode_manual.lock() {
                                *guard = !*guard;
                                *guard
                            } else {
                                false
                            };
                            if let Some(win) = app.get_webview_window("main") {
                                if next {
                                    let _ = win.hide();
                                } else {
                                    let _ = win.show();
                                    let _ = win.set_focus();
                                }
                            }
                            if let Ok(snap) = collect_telemetry_snapshot(app, &state) {
                                let _ = app.emit("stepwise://telemetry", snap);
                            }
                        }
                    }
                    "quit" => {
                        monitor_flag_for_tray.store(false, Ordering::SeqCst);
                        if let Some(state) = app.try_state::<AppState>() {
                            let _ = reconcile_all_reminders(&state.db);
                            if let Err(e) = state.db.flush() {
                                log_event(&format!("WAL flush failed on quit: {e}"));
                            }
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // Independent Resource Guardian & Gaming Mode background monitor
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut prev_state: Option<models::GuardianState> = None;
                let mut prev_gaming: Option<bool> = None;
                let mut auto_hidden_for_game = false;

                while monitor_flag_for_thread.load(Ordering::SeqCst) {
                    let interval_secs = if let Some(state) = handle.try_state::<AppState>() {
                        state
                            .guardian
                            .lock()
                            .map(|g| g.thresholds().sample_interval_secs.max(3))
                            .unwrap_or(10)
                    } else {
                        10
                    };
                    std::thread::sleep(Duration::from_secs(interval_secs));
                    if !monitor_flag_for_thread.load(Ordering::SeqCst) {
                        break;
                    }

                    if let Some(state) = handle.try_state::<AppState>() {
                        if let Ok(telemetry) = collect_telemetry_snapshot(&handle, &state) {
                            let state_changed =
                                prev_state.as_ref() != Some(&telemetry.guardian_state);
                            let gaming_changed = prev_gaming != Some(telemetry.gaming_mode_active);

                            if telemetry.detected_game_process.is_some() && !auto_hidden_for_game {
                                if let Some(win) = handle.get_webview_window("main") {
                                    let _ = win.hide();
                                    auto_hidden_for_game = true;
                                }
                            } else if telemetry.detected_game_process.is_none()
                                && auto_hidden_for_game
                            {
                                let manual =
                                    state.gaming_mode_manual.lock().map(|g| *g).unwrap_or(false);
                                if !manual {
                                    if let Some(win) = handle.get_webview_window("main") {
                                        let _ = win.show();
                                    }
                                }
                                auto_hidden_for_game = false;
                            }

                            if state_changed || gaming_changed {
                                prev_state = Some(telemetry.guardian_state.clone());
                                prev_gaming = Some(telemetry.gaming_mode_active);
                                let _ = handle.emit("stepwise://telemetry", telemetry);
                            }
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_tasks,
            commands::create_task,
            commands::update_task_status,
            commands::update_task_bucket,
            commands::postpone_task,
            commands::add_subtask,
            commands::toggle_subtask,
            commands::update_task,
            commands::delete_task,
            commands::update_subtask,
            commands::delete_subtask,
            commands::accept_priority_suggestion,
            commands::reject_priority_suggestion,
            commands::get_backlog_suggestions,
            commands::get_next_recommendation,
            commands::list_goals,
            commands::create_goal,
            commands::toggle_goal_completed,
            commands::delete_goal,
            commands::link_task_to_goal,
            commands::list_rewards,
            commands::create_reward,
            commands::toggle_reward_claimed,
            commands::delete_reward,
            commands::get_app_preferences,
            commands::save_app_preferences,
            commands::get_data_location,
            commands::list_reminders,
            commands::create_reminder,
            commands::update_reminder,
            commands::snooze_reminder,
            commands::cancel_reminder,
            commands::reconcile_reminders,
            commands::list_reflections,
            commands::save_reflection,
            commands::get_system_telemetry,
            commands::get_guardian_settings,
            commands::update_guardian_settings,
            commands::set_widget_mode,
            commands::set_gaming_mode,
            commands::create_backup,
            commands::list_backups,
            commands::restore_backup,
            commands::export_tasks_json,
            commands::export_tasks_csv,
        ])
        .run(tauri::generate_context!())
        .expect("error while running PACE");
}
