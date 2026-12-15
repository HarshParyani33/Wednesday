mod backlog;
mod commands;
mod db;
mod error;
mod guardian;
mod models;
mod windows;

use std::sync::Mutex;

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};

use commands::AppState;
use db::Database;
use guardian::{GuardianThresholds, ResourceGuardian};

pub fn run_notify_mode(reminder_id: &str) {
    let data_dir = default_data_dir();
    let db_path = data_dir.join("stepwise.db");
    if let Ok(db) = Database::open(&db_path) {
        if let Ok(Some(reminder)) = db.fire_reminder_if_due(reminder_id) {
            let _ = windows::show_native_notification("STEPWISE Reminder", &reminder.title);
        }
    }
}

fn default_data_dir() -> std::path::PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("STEPWISE")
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
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| default_data_dir());
            let db_path = app_data_dir.join("stepwise.db");
            let db = Database::open(&db_path)?;

            app.manage(AppState {
                db,
                guardian: Mutex::new(ResourceGuardian::new(GuardianThresholds::default())),
                gaming_mode_manual: Mutex::new(false),
                app_data_dir,
            });

            let show_item = MenuItem::with_id(app, "show", "Show STEPWISE", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        if let Some(state) = app.try_state::<AppState>() {
                            let _ = state.db.flush();
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_tasks,
            commands::create_task,
            commands::update_task_status,
            commands::accept_priority_suggestion,
            commands::get_backlog_suggestions,
            commands::get_next_recommendation,
            commands::list_goals,
            commands::list_reminders,
            commands::list_reflections,
            commands::get_system_telemetry,
            commands::set_gaming_mode,
            commands::create_backup,
            commands::schedule_windows_reminder,
            commands::cancel_windows_reminder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running STEPWISE");
}
