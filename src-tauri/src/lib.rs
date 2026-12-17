mod backlog;
mod commands;
mod db;
mod error;
mod guardian;
mod models;
mod windows;

use std::sync::Mutex;
use std::time::Duration;

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager,
};

use commands::{collect_telemetry_snapshot, reconcile_all_reminders, AppState};
use db::Database;
use guardian::ResourceGuardian;

/// Canonical database directory shared by both the main app and `--notify` headless mode.
/// Preserves backward compatibility with legacy `STEPWISE_DATA_DIR` and `%LOCALAPPDATA%\STEPWISE\stepwise.db`.
pub fn canonical_data_dir() -> std::path::PathBuf {
    if let Some(custom) = std::env::var_os("WEDNESDAY_DATA_DIR") {
        return std::path::PathBuf::from(custom);
    }
    if let Some(legacy_custom) = std::env::var_os("STEPWISE_DATA_DIR") {
        return std::path::PathBuf::from(legacy_custom);
    }
    let local_app_data = std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    let wednesday_dir = local_app_data.join("Wednesday");
    let wednesday_db = wednesday_dir.join("wednesday.db");
    let legacy_db = local_app_data.join("STEPWISE").join("stepwise.db");
    if !wednesday_db.exists() && legacy_db.exists() {
        let _ = std::fs::create_dir_all(&wednesday_dir);
        let _ = std::fs::copy(&legacy_db, &wednesday_db);
    }
    wednesday_dir
}

fn db_file_path(data_dir: &std::path::Path) -> std::path::PathBuf {
    let preferred = data_dir.join("wednesday.db");
    let legacy = data_dir.join("stepwise.db");
    if !preferred.exists() && legacy.exists() {
        return legacy;
    }
    preferred
}

pub fn run_notify_mode(reminder_id: &str) {
    let data_dir = canonical_data_dir();
    let db_path = db_file_path(&data_dir);
    if let Ok(db) = Database::open(&db_path) {
        if let Ok(Some(reminder)) = db.fire_reminder_if_due(reminder_id) {
            let _ = windows::show_native_notification("Wednesday Reminder", &reminder.title);
            if reminder.kind == "Recurring" {
                if let (Ok(exe), Some((sd, st))) = (
                    std::env::current_exe(),
                    windows::format_trigger_for_schtasks(&reminder.trigger_at),
                ) {
                    let _ = windows::register_scheduled_reminder(
                        &reminder.id,
                        &exe.to_string_lossy(),
                        &sd,
                        &st,
                    );
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(pos) = args.iter().position(|a| a == "--notify") {
        if let Some(reminder_id) = args.get(pos + 1) {
            run_notify_mode(reminder_id);
            return;
        }
    }

    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = canonical_data_dir();
            let db_path = db_file_path(&app_data_dir);
            let db = Database::open(&db_path)?;
            let guardian_settings = db.get_guardian_settings().unwrap_or_default();
            reconcile_all_reminders(&db);

            app.manage(AppState {
                db,
                guardian: Mutex::new(ResourceGuardian::new(guardian_settings)),
                gaming_mode_manual: Mutex::new(false),
                app_data_dir,
            });

            let show_item = MenuItem::with_id(app, "show", "Show Wednesday", true, None::<&str>)?;
            let gaming_item =
                MenuItem::with_id(app, "gaming", "Toggle Gaming Mode", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &gaming_item, &quit_item])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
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
                        if let Some(state) = app.try_state::<AppState>() {
                            reconcile_all_reminders(&state.db);
                            let _ = state.db.flush();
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

                loop {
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
            commands::accept_priority_suggestion,
            commands::reject_priority_suggestion,
            commands::get_backlog_suggestions,
            commands::get_next_recommendation,
            commands::list_goals,
            commands::create_goal,
            commands::link_task_to_goal,
            commands::list_reminders,
            commands::create_reminder,
            commands::snooze_reminder,
            commands::cancel_reminder,
            commands::list_reflections,
            commands::save_reflection,
            commands::get_system_telemetry,
            commands::get_guardian_settings,
            commands::update_guardian_settings,
            commands::set_gaming_mode,
            commands::create_backup,
            commands::list_backups,
            commands::restore_backup,
            commands::export_tasks_json,
            commands::export_tasks_csv,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Wednesday");
}
