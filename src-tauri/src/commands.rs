use std::path::PathBuf;
use std::sync::Mutex;

use chrono::Utc;
use tauri::{AppHandle, Manager, State};

use crate::backlog::{evaluate_backlog_suggestions, recommend_next_task};
use crate::db::Database;
use crate::error::AppResult;
use crate::guardian::ResourceGuardian;
use crate::models::{
    CreateTaskInput, Goal, PrioritySuggestion, Reflection, Reminder, SystemTelemetry, Task,
};
use crate::windows;

pub struct AppState {
    pub db: Database,
    pub guardian: Mutex<ResourceGuardian>,
    pub gaming_mode_manual: Mutex<bool>,
    pub app_data_dir: PathBuf,
}

const KNOWN_GAME_PROCESSES: &[&str] = &["VALORANT-Win64-Shipping.exe", "cs2.exe", "eldenring.exe"];

#[tauri::command]
pub fn list_tasks(state: State<'_, AppState>) -> AppResult<Vec<Task>> {
    state.db.list_tasks()
}

#[tauri::command]
pub fn create_task(state: State<'_, AppState>, input: CreateTaskInput) -> AppResult<Task> {
    state.db.create_task(input)
}

#[tauri::command]
pub fn update_task_status(
    state: State<'_, AppState>,
    task_id: String,
    status: String,
) -> AppResult<()> {
    state.db.update_task_status(&task_id, &status)
}

#[tauri::command]
pub fn accept_priority_suggestion(
    state: State<'_, AppState>,
    task_id: String,
    suggested_priority: String,
    reason: String,
) -> AppResult<()> {
    state
        .db
        .update_task_priority(&task_id, &suggested_priority, &reason)
}

#[tauri::command]
pub fn get_backlog_suggestions(state: State<'_, AppState>) -> AppResult<Vec<PrioritySuggestion>> {
    let tasks = state.db.list_tasks()?;
    Ok(evaluate_backlog_suggestions(&tasks, Utc::now()))
}

#[tauri::command]
pub fn get_next_recommendation(
    state: State<'_, AppState>,
    available_minutes: i32,
    energy: String,
) -> AppResult<Option<Task>> {
    let tasks = state.db.list_tasks()?;
    Ok(recommend_next_task(&tasks, available_minutes, &energy, Utc::now()).cloned())
}

#[tauri::command]
pub fn list_goals(state: State<'_, AppState>) -> AppResult<Vec<Goal>> {
    state.db.list_goals()
}

#[tauri::command]
pub fn list_reminders(state: State<'_, AppState>) -> AppResult<Vec<Reminder>> {
    state.db.list_reminders()
}

#[tauri::command]
pub fn list_reflections(state: State<'_, AppState>) -> AppResult<Vec<Reflection>> {
    state.db.list_reflections()
}

#[tauri::command]
pub fn get_system_telemetry(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<SystemTelemetry> {
    let snap = windows::read_memory_snapshot();
    let guardian_state = {
        let mut guardian = state
            .guardian
            .lock()
            .map_err(|_| crate::error::AppError::Validation("Guardian lock poisoned".into()))?;
        guardian.update(snap.available_ram_mb)
    };

    let manual_gaming = *state
        .gaming_mode_manual
        .lock()
        .map_err(|_| crate::error::AppError::Validation("Gaming mode lock poisoned".into()))?;
    let detected_game = windows::detect_running_game(KNOWN_GAME_PROCESSES);
    let gaming_mode_active = manual_gaming || detected_game.is_some();

    if guardian_state == crate::models::GuardianState::Critical {
        let _ = state.db.flush();
        app.exit(0);
    }

    Ok(SystemTelemetry {
        available_ram_mb: snap.available_ram_mb,
        total_ram_mb: snap.total_ram_mb,
        memory_load_percent: snap.memory_load_percent,
        process_working_set_mb: snap.process_working_set_mb,
        process_private_mb: snap.process_private_mb,
        guardian_state,
        gaming_mode_active,
        detected_game_process: detected_game,
    })
}

#[tauri::command]
pub fn set_gaming_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> AppResult<bool> {
    {
        let mut guard = state
            .gaming_mode_manual
            .lock()
            .map_err(|_| crate::error::AppError::Validation("Gaming mode lock poisoned".into()))?;
        *guard = enabled;
    }

    if let Some(window) = app.get_webview_window("main") {
        if enabled {
            let _ = window.hide();
        } else {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
    Ok(enabled)
}

#[tauri::command]
pub fn create_backup(state: State<'_, AppState>) -> AppResult<String> {
    let ts = Utc::now().format("%Y%m%d_%H%M%S").to_string();
    let backup_path = state
        .app_data_dir
        .join("backups")
        .join(format!("stepwise_backup_{ts}.db"));
    state.db.backup_to_path(&backup_path)?;
    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn schedule_windows_reminder(
    reminder_id: String,
    local_date: String,
    local_time: String,
) -> AppResult<()> {
    let exe = std::env::current_exe()?;
    windows::register_scheduled_reminder(
        &reminder_id,
        &exe.to_string_lossy(),
        &local_date,
        &local_time,
    )
}

#[tauri::command]
pub fn cancel_windows_reminder(reminder_id: String) -> AppResult<()> {
    windows::cancel_scheduled_reminder(&reminder_id)
}
