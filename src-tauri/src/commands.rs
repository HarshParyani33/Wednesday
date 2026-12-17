use std::path::PathBuf;
use std::sync::Mutex;

use chrono::Utc;
use tauri::{AppHandle, Manager, State};

use crate::backlog::{evaluate_backlog_suggestions, recommend_next_task};
use crate::db::Database;
use crate::error::AppResult;
use crate::guardian::ResourceGuardian;
use crate::models::{
    CreateReminderInput, CreateTaskInput, Goal, GuardianSettings, GuardianState,
    PrioritySuggestion, Reflection, Reminder, Subtask, SystemTelemetry, Task,
};
use crate::windows;

pub struct AppState {
    pub db: Database,
    pub guardian: Mutex<ResourceGuardian>,
    pub gaming_mode_manual: Mutex<bool>,
    pub app_data_dir: PathBuf,
}

pub const KNOWN_GAME_PROCESSES: &[&str] =
    &["VALORANT-Win64-Shipping.exe", "cs2.exe", "eldenring.exe"];

pub fn reconcile_all_reminders(db: &Database) {
    if let (Ok(exe), Ok(reminders)) = (std::env::current_exe(), db.list_reminders()) {
        let exe_str = exe.to_string_lossy();
        for rem in reminders {
            if matches!(rem.status.as_str(), "Scheduled" | "Snoozed") {
                if let Some((sd, st)) = windows::format_trigger_for_schtasks(&rem.trigger_at) {
                    let _ = windows::register_scheduled_reminder(&rem.id, &exe_str, &sd, &st);
                }
            }
        }
    }
}

pub fn collect_telemetry_snapshot(app: &AppHandle, state: &AppState) -> AppResult<SystemTelemetry> {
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

    if guardian_state == GuardianState::Critical {
        reconcile_all_reminders(&state.db);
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
pub fn update_task_bucket(
    state: State<'_, AppState>,
    task_id: String,
    bucket: Option<String>,
) -> AppResult<()> {
    state.db.update_task_bucket(&task_id, bucket.as_deref())
}

#[tauri::command]
pub fn postpone_task(state: State<'_, AppState>, task_id: String) -> AppResult<()> {
    state.db.postpone_task(&task_id)
}

#[tauri::command]
pub fn add_subtask(
    state: State<'_, AppState>,
    task_id: String,
    title: String,
) -> AppResult<Subtask> {
    state.db.add_subtask(&task_id, &title)
}

#[tauri::command]
pub fn toggle_subtask(state: State<'_, AppState>, subtask_id: String) -> AppResult<bool> {
    state.db.toggle_subtask(&subtask_id)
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
pub fn reject_priority_suggestion(
    state: State<'_, AppState>,
    task_id: String,
    current_priority: String,
    suggested_priority: String,
    reason: String,
) -> AppResult<()> {
    state
        .db
        .reject_priority_suggestion(&task_id, &current_priority, &suggested_priority, &reason)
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
pub fn create_goal(
    state: State<'_, AppState>,
    title: String,
    description: String,
    target_date: Option<String>,
) -> AppResult<Goal> {
    state
        .db
        .create_goal(&title, &description, target_date.as_deref())
}

#[tauri::command]
pub fn link_task_to_goal(
    state: State<'_, AppState>,
    goal_id: String,
    task_id: String,
) -> AppResult<()> {
    state.db.link_task_to_goal(&goal_id, &task_id)
}

#[tauri::command]
pub fn list_reminders(state: State<'_, AppState>) -> AppResult<Vec<Reminder>> {
    state.db.list_reminders()
}

#[tauri::command]
pub fn create_reminder(
    state: State<'_, AppState>,
    input: CreateReminderInput,
) -> AppResult<Reminder> {
    let rem = state.db.create_reminder(input)?;
    if let (Ok(exe), Some((sd, st))) = (
        std::env::current_exe(),
        windows::format_trigger_for_schtasks(&rem.trigger_at),
    ) {
        let _ = windows::register_scheduled_reminder(&rem.id, &exe.to_string_lossy(), &sd, &st);
    }
    Ok(rem)
}

#[tauri::command]
pub fn snooze_reminder(
    state: State<'_, AppState>,
    reminder_id: String,
    snoozed_until: String,
) -> AppResult<()> {
    state.db.snooze_reminder(&reminder_id, &snoozed_until)?;
    if let (Ok(exe), Some((sd, st))) = (
        std::env::current_exe(),
        windows::format_trigger_for_schtasks(&snoozed_until),
    ) {
        let _ =
            windows::register_scheduled_reminder(&reminder_id, &exe.to_string_lossy(), &sd, &st);
    }
    Ok(())
}

#[tauri::command]
pub fn cancel_reminder(state: State<'_, AppState>, reminder_id: String) -> AppResult<()> {
    state.db.cancel_reminder(&reminder_id)?;
    let _ = windows::cancel_scheduled_reminder(&reminder_id);
    Ok(())
}

#[tauri::command]
pub fn list_reflections(state: State<'_, AppState>) -> AppResult<Vec<Reflection>> {
    state.db.list_reflections()
}

#[tauri::command]
pub fn save_reflection(
    state: State<'_, AppState>,
    week_start: String,
    accomplished: String,
    difficult: String,
    postponed: String,
    worked: String,
    improve: String,
) -> AppResult<Reflection> {
    state.db.save_reflection(
        &week_start,
        &accomplished,
        &difficult,
        &postponed,
        &worked,
        &improve,
    )
}

#[tauri::command]
pub fn get_system_telemetry(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<SystemTelemetry> {
    collect_telemetry_snapshot(&app, &state)
}

#[tauri::command]
pub fn get_guardian_settings(state: State<'_, AppState>) -> AppResult<GuardianSettings> {
    state.db.get_guardian_settings()
}

#[tauri::command]
pub fn update_guardian_settings(
    state: State<'_, AppState>,
    settings: GuardianSettings,
) -> AppResult<()> {
    state.db.set_guardian_settings(&settings)?;
    let mut guardian = state
        .guardian
        .lock()
        .map_err(|_| crate::error::AppError::Validation("Guardian lock poisoned".into()))?;
    guardian.update_thresholds(settings);
    Ok(())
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
pub fn export_tasks_json(state: State<'_, AppState>) -> AppResult<String> {
    state.db.export_tasks_json()
}

#[tauri::command]
pub fn export_tasks_csv(state: State<'_, AppState>) -> AppResult<String> {
    state.db.export_tasks_csv()
}
