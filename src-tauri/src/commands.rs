use std::path::PathBuf;
use std::sync::Mutex;

use chrono::Utc;
use tauri::{AppHandle, Manager, State};

use crate::backlog::{evaluate_backlog_suggestions, recommend_next_task};
use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::guardian::ResourceGuardian;
use crate::models::{
    AppPreferences, CreateGoalInput, CreateReminderInput, CreateRewardInput, CreateTaskInput, Goal,
    GuardianSettings, GuardianState, PrioritySuggestion, ReconcileReport, Reflection, Reminder,
    Reward, Subtask, SystemTelemetry, Task, UpdateReminderInput, UpdateTaskInput,
};
use crate::windows::{self, ReminderScheduler, WindowsReminderScheduler};

pub struct AppState {
    pub db: Database,
    pub guardian: Mutex<ResourceGuardian>,
    pub gaming_mode_manual: Mutex<bool>,
    pub widget_position: Mutex<Option<(i32, i32)>>,
    pub app_data_dir: PathBuf,
}

pub const KNOWN_GAME_PROCESSES: &[&str] =
    &["VALORANT-Win64-Shipping.exe", "cs2.exe", "eldenring.exe"];

pub fn reconcile_all_reminders(db: &Database) -> AppResult<ReconcileReport> {
    let exe = std::env::current_exe()?;
    let scheduler = WindowsReminderScheduler;
    reconcile_reminders_with_scheduler(db, &scheduler, &exe.to_string_lossy())
}

pub fn reconcile_reminders_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    exe_path: &str,
) -> AppResult<ReconcileReport> {
    let reminders = db.list_reminders()?;
    let mut report = ReconcileReport::default();

    for rem in reminders {
        match rem.status.as_str() {
            "Scheduled" | "Snoozed" => {
                if let Some((sd, st)) = windows::format_trigger_for_schtasks(&rem.trigger_at) {
                    match scheduler.register(&rem.id, exe_path, &sd, &st) {
                        Ok(()) => {
                            if let Err(e) = db.set_reminder_sync_state(&rem.id, "Synced", None) {
                                report
                                    .failures
                                    .push(format!("{}: DB sync update failed: {e}", rem.id));
                            } else {
                                report.synced += 1;
                            }
                        }
                        Err(e) => {
                            let msg = e.to_string();
                            let _ = db.set_reminder_sync_state(&rem.id, "SyncFailed", Some(&msg));
                            report.failures.push(format!("{}: {msg}", rem.id));
                        }
                    }
                } else {
                    let msg = format!("Invalid triggerAt timestamp: {}", rem.trigger_at);
                    let _ = db.set_reminder_sync_state(&rem.id, "SyncFailed", Some(&msg));
                    report.failures.push(format!("{}: {msg}", rem.id));
                }
            }
            "Cancelled" | "Fired" => match scheduler.cancel(&rem.id) {
                Ok(()) => {
                    if let Err(e) = db.set_reminder_sync_state(&rem.id, "Synced", None) {
                        report
                            .failures
                            .push(format!("{}: DB sync update failed: {e}", rem.id));
                    } else {
                        report.cancelled += 1;
                    }
                }
                Err(e) => {
                    let msg = e.to_string();
                    let _ = db.set_reminder_sync_state(&rem.id, "PendingCancel", Some(&msg));
                    report.failures.push(format!("{}: {msg}", rem.id));
                }
            },
            other => {
                report
                    .failures
                    .push(format!("{}: Unknown status '{other}'", rem.id));
            }
        }
    }

    Ok(report)
}

pub fn create_reminder_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    exe_path: &str,
    input: CreateReminderInput,
) -> AppResult<Reminder> {
    let (sd, st) = windows::format_trigger_for_schtasks(&input.trigger_at).ok_or_else(|| {
        AppError::Validation("Invalid triggerAt timestamp for Windows Task Scheduler".into())
    })?;
    let mut rem = db.create_reminder(input)?;
    db.set_reminder_sync_state(&rem.id, "PendingRegister", None)?;
    if let Err(err) = scheduler.register(&rem.id, exe_path, &sd, &st) {
        let err_str = err.to_string();
        if let Err(rb_err) = db.delete_reminder_record(&rem.id) {
            let _ = db.set_reminder_sync_state(&rem.id, "SyncFailed", Some(&err_str));
            return Err(AppError::Windows(format!(
                "Scheduler failed ({err_str}) and SQLite rollback also failed ({rb_err}); marked SyncFailed for recovery"
            )));
        }
        return Err(err);
    }
    db.set_reminder_sync_state(&rem.id, "Synced", None)?;
    rem.sync_state = "Synced".into();
    Ok(rem)
}

pub fn snooze_reminder_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    exe_path: &str,
    reminder_id: &str,
    snoozed_until: &str,
) -> AppResult<()> {
    let (sd, st) = windows::format_trigger_for_schtasks(snoozed_until).ok_or_else(|| {
        AppError::Validation("Invalid snoozedUntil timestamp for Windows Task Scheduler".into())
    })?;
    let prev = db.get_reminder(reminder_id)?;
    db.snooze_reminder(reminder_id, snoozed_until)?;
    db.set_reminder_sync_state(reminder_id, "PendingRegister", None)?;
    if let Err(err) = scheduler.register(reminder_id, exe_path, &sd, &st) {
        let err_str = err.to_string();
        if let Err(rb_err) = db.restore_reminder_state(
            reminder_id,
            &prev.status,
            &prev.trigger_at,
            prev.snoozed_until.as_deref(),
        ) {
            let _ = db.set_reminder_sync_state(reminder_id, "SyncFailed", Some(&err_str));
            return Err(AppError::Windows(format!(
                "Snooze scheduler failed ({err_str}) and SQLite revert failed ({rb_err}); marked SyncFailed"
            )));
        }
        let _ = db.set_reminder_sync_state(
            reminder_id,
            &prev.sync_state,
            prev.last_sync_error.as_deref(),
        );
        return Err(err);
    }
    db.set_reminder_sync_state(reminder_id, "Synced", None)?;
    Ok(())
}

pub fn update_reminder_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    exe_path: &str,
    reminder_id: &str,
    input: UpdateReminderInput,
) -> AppResult<()> {
    let (sd, st) = windows::format_trigger_for_schtasks(&input.trigger_at).ok_or_else(|| {
        AppError::Validation("Invalid triggerAt timestamp for Windows Task Scheduler".into())
    })?;
    let prev = db.get_reminder(reminder_id)?;
    db.update_reminder(reminder_id, input)?;
    db.set_reminder_sync_state(reminder_id, "PendingRegister", None)?;
    if let Err(err) = scheduler.register(reminder_id, exe_path, &sd, &st) {
        let err_str = err.to_string();
        if let Err(rb_err) = db.restore_full_reminder(&prev) {
            let _ = db.set_reminder_sync_state(reminder_id, "SyncFailed", Some(&err_str));
            return Err(AppError::Windows(format!(
                "Update scheduler failed ({err_str}) and SQLite revert failed ({rb_err}); marked SyncFailed"
            )));
        }
        return Err(err);
    }
    db.set_reminder_sync_state(reminder_id, "Synced", None)?;
    Ok(())
}

pub fn cancel_reminder_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    reminder_id: &str,
) -> AppResult<()> {
    if let Err(err) = scheduler.cancel(reminder_id) {
        let msg = err.to_string();
        let _ = db.set_reminder_sync_state(reminder_id, "PendingCancel", Some(&msg));
        return Err(err);
    }
    db.cancel_reminder(reminder_id)?;
    db.set_reminder_sync_state(reminder_id, "Synced", None)?;
    Ok(())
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
        crate::log_event(&format!(
            "Resource Guardian entered Critical state (available={} MB); flushing DB and exiting cleanly",
            snap.available_ram_mb
        ));
        if let Err(e) = reconcile_all_reminders(&state.db) {
            crate::log_event(&format!(
                "Critical shutdown reminder reconciliation failed: {e}"
            ));
        }
        if let Err(e) = state.db.flush() {
            crate::log_event(&format!("Critical shutdown WAL flush failed: {e}"));
        }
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
pub fn update_task(
    state: State<'_, AppState>,
    task_id: String,
    input: UpdateTaskInput,
) -> AppResult<()> {
    state.db.update_task(&task_id, input)
}

#[tauri::command]
pub fn delete_task(state: State<'_, AppState>, task_id: String) -> AppResult<()> {
    let reminder_ids = state.db.list_reminder_ids_for_task(&task_id)?;
    let scheduler = WindowsReminderScheduler;
    for rem_id in reminder_ids {
        scheduler.cancel(&rem_id)?;
    }
    state.db.delete_task(&task_id)
}

#[tauri::command]
pub fn update_subtask(
    state: State<'_, AppState>,
    subtask_id: String,
    title: String,
) -> AppResult<()> {
    state.db.update_subtask(&subtask_id, &title)
}

#[tauri::command]
pub fn delete_subtask(state: State<'_, AppState>, subtask_id: String) -> AppResult<()> {
    state.db.delete_subtask(&subtask_id)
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
pub fn create_goal(state: State<'_, AppState>, input: CreateGoalInput) -> AppResult<Goal> {
    state.db.create_goal(input)
}

#[tauri::command]
pub fn toggle_goal_completed(state: State<'_, AppState>, goal_id: String) -> AppResult<bool> {
    state.db.toggle_goal_completed(&goal_id)
}

#[tauri::command]
pub fn delete_goal(state: State<'_, AppState>, goal_id: String) -> AppResult<()> {
    state.db.delete_goal(&goal_id)
}

#[tauri::command]
pub fn list_rewards(state: State<'_, AppState>) -> AppResult<Vec<Reward>> {
    state.db.list_rewards()
}

#[tauri::command]
pub fn create_reward(state: State<'_, AppState>, input: CreateRewardInput) -> AppResult<Reward> {
    state.db.create_reward(input)
}

#[tauri::command]
pub fn toggle_reward_claimed(state: State<'_, AppState>, reward_id: String) -> AppResult<bool> {
    state.db.toggle_reward_claimed(&reward_id)
}

#[tauri::command]
pub fn delete_reward(state: State<'_, AppState>, reward_id: String) -> AppResult<()> {
    state.db.delete_reward(&reward_id)
}

#[tauri::command]
pub fn get_app_preferences(state: State<'_, AppState>) -> AppResult<AppPreferences> {
    state.db.get_app_preferences()
}

#[tauri::command]
pub fn save_app_preferences(state: State<'_, AppState>, prefs: AppPreferences) -> AppResult<()> {
    state.db.set_app_preferences(&prefs)
}

#[tauri::command]
pub fn get_data_location(state: State<'_, AppState>) -> AppResult<String> {
    Ok(state.app_data_dir.to_string_lossy().to_string())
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
    let exe = std::env::current_exe()?;
    let scheduler = WindowsReminderScheduler;
    create_reminder_with_scheduler(&state.db, &scheduler, &exe.to_string_lossy(), input)
}

#[tauri::command]
pub fn snooze_reminder(
    state: State<'_, AppState>,
    reminder_id: String,
    snoozed_until: String,
) -> AppResult<()> {
    let exe = std::env::current_exe()?;
    let scheduler = WindowsReminderScheduler;
    snooze_reminder_with_scheduler(
        &state.db,
        &scheduler,
        &exe.to_string_lossy(),
        &reminder_id,
        &snoozed_until,
    )
}

#[tauri::command]
pub fn update_reminder(
    state: State<'_, AppState>,
    reminder_id: String,
    input: UpdateReminderInput,
) -> AppResult<()> {
    let exe = std::env::current_exe()?;
    let scheduler = WindowsReminderScheduler;
    update_reminder_with_scheduler(
        &state.db,
        &scheduler,
        &exe.to_string_lossy(),
        &reminder_id,
        input,
    )
}

#[tauri::command]
pub fn cancel_reminder(state: State<'_, AppState>, reminder_id: String) -> AppResult<()> {
    let scheduler = WindowsReminderScheduler;
    cancel_reminder_with_scheduler(&state.db, &scheduler, &reminder_id)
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
pub fn set_widget_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    compact: bool,
    always_on_top: bool,
) -> AppResult<()> {
    if let Some(window) = app.get_webview_window("main") {
        let scale = window.scale_factor().unwrap_or(1.0);
        let cur_pos = window.outer_position().ok();
        let cur_size = window.outer_size().ok();
        let monitor = window
            .current_monitor()
            .ok()
            .flatten()
            .or_else(|| window.primary_monitor().ok().flatten());

        let (work_x, work_y, work_w, work_h) = if let Some(m) = monitor {
            let wa = m.work_area();
            (
                wa.position.x,
                wa.position.y,
                wa.size.width as i32,
                wa.size.height as i32,
            )
        } else {
            (0, 0, (1920.0 * scale) as i32, (1040.0 * scale) as i32)
        };

        if compact {
            let target_w = (340.0 * scale).round() as i32;
            let target_h = (320.0 * scale).round() as i32;
            let _ = window.set_decorations(false);
            let _ = window.set_always_on_top(always_on_top);
            let _ = window.set_size(tauri::LogicalSize::new(340.0, 320.0));

            let saved = state
                .widget_position
                .lock()
                .ok()
                .and_then(|g| *g)
                .or_else(|| {
                    state
                        .db
                        .get_app_preferences()
                        .ok()
                        .and_then(|p| p.widget_x.zip(p.widget_y))
                });
            let (raw_x, raw_y) = saved.unwrap_or_else(|| {
                if let (Some(pos), Some(sz)) = (cur_pos, cur_size) {
                    (
                        pos.x + sz.width as i32 - target_w,
                        pos.y + sz.height as i32 - target_h,
                    )
                } else {
                    (
                        work_x + work_w - target_w - 24,
                        work_y + work_h - target_h - 24,
                    )
                }
            });
            let clamped_x = raw_x.clamp(work_x, (work_x + work_w - target_w).max(work_x));
            let clamped_y = raw_y.clamp(work_y, (work_y + work_h - target_h).max(work_y));
            let _ = window.set_position(tauri::PhysicalPosition::new(clamped_x, clamped_y));
        } else {
            // Save the widget's current position before expanding so collapsing returns here.
            if let Some(pos) = cur_pos {
                if let Ok(mut guard) = state.widget_position.lock() {
                    *guard = Some((pos.x, pos.y));
                }
                if let Ok(mut prefs) = state.db.get_app_preferences() {
                    prefs.widget_x = Some(pos.x);
                    prefs.widget_y = Some(pos.y);
                    let _ = state.db.set_app_preferences(&prefs);
                }
            }

            let target_w = (1060.0 * scale).round() as i32;
            let target_h = (720.0 * scale).round() as i32;
            let _ = window.set_decorations(true);
            let _ = window.set_always_on_top(false);
            let _ = window.set_size(tauri::LogicalSize::new(1060.0, 720.0));

            if let (Some(pos), Some(sz)) = (cur_pos, cur_size) {
                // Anchor to bottom-right of widget if expanding rightward/downward would clip.
                let mut next_x = pos.x;
                let mut next_y = pos.y;
                if next_x + target_w > work_x + work_w {
                    next_x = pos.x + sz.width as i32 - target_w;
                }
                if next_y + target_h > work_y + work_h {
                    next_y = pos.y + sz.height as i32 - target_h;
                }
                let clamped_x = next_x.clamp(work_x, (work_x + work_w - target_w).max(work_x));
                let clamped_y = next_y.clamp(work_y, (work_y + work_h - target_h).max(work_y));
                let _ = window.set_position(tauri::PhysicalPosition::new(clamped_x, clamped_y));
            }
        }
    }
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
        .join(format!("wednesday_backup_{ts}.db"));
    state.db.backup_to_path(&backup_path)?;
    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn list_backups(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    let dir = state.app_data_dir.join("backups");
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut paths: Vec<String> = std::fs::read_dir(dir)?
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("db"))
        .map(|p| p.to_string_lossy().to_string())
        .collect();
    paths.sort();
    paths.reverse();
    Ok(paths)
}

#[tauri::command]
pub fn reconcile_reminders(state: State<'_, AppState>) -> AppResult<ReconcileReport> {
    reconcile_all_reminders(&state.db)
}

#[tauri::command]
pub fn restore_backup(state: State<'_, AppState>, backup_path: String) -> AppResult<String> {
    let ts = Utc::now().format("%Y%m%d_%H%M%S").to_string();
    let pre_restore_path = state
        .app_data_dir
        .join("backups")
        .join(format!("wednesday_pre_restore_{ts}.db"));
    state
        .db
        .restore_from_path(std::path::Path::new(&backup_path), &pre_restore_path)?;
    match reconcile_all_reminders(&state.db) {
        Ok(report) if !report.failures.is_empty() => {
            crate::log_event(&format!(
                "Post-restore reminder reconciliation had {} failure(s): {}",
                report.failures.len(),
                report.failures.join("; ")
            ));
        }
        Err(e) => {
            crate::log_event(&format!("Post-restore reminder reconciliation failed: {e}"));
        }
        _ => {}
    }
    Ok(pre_restore_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn export_tasks_json(state: State<'_, AppState>) -> AppResult<String> {
    state.db.export_tasks_json()
}

#[tauri::command]
pub fn export_tasks_csv(state: State<'_, AppState>) -> AppResult<String> {
    state.db.export_tasks_csv()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};

    struct FailingScheduler {
        fail_register: AtomicBool,
        fail_cancel: AtomicBool,
    }

    impl ReminderScheduler for FailingScheduler {
        fn register(&self, _: &str, _: &str, _: &str, _: &str) -> AppResult<()> {
            if self.fail_register.load(Ordering::SeqCst) {
                return Err(AppError::Windows(
                    "Simulated schtasks register failure".into(),
                ));
            }
            Ok(())
        }

        fn cancel(&self, _: &str) -> AppResult<()> {
            if self.fail_cancel.load(Ordering::SeqCst) {
                return Err(AppError::Windows(
                    "Simulated schtasks cancel failure".into(),
                ));
            }
            Ok(())
        }
    }

    #[test]
    fn create_snooze_cancel_maintain_sqlite_consistency_on_scheduler_failure() {
        let tmp = std::env::temp_dir().join(format!("wednesday_cmd_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");
        let scheduler = FailingScheduler {
            fail_register: AtomicBool::new(true),
            fail_cancel: AtomicBool::new(true),
        };

        // 1. Create failure must roll back SQLite
        let create_err = create_reminder_with_scheduler(
            &db,
            &scheduler,
            "wednesday.exe",
            CreateReminderInput {
                task_id: None,
                title: "Should rollback".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-18T10:00:00Z".into(),
                recurrence_rule: None,
            },
        );
        assert!(create_err.is_err());
        assert!(db.list_reminders().expect("list").is_empty());

        // 2. Succeed when register works
        scheduler.fail_register.store(false, Ordering::SeqCst);
        let rem = create_reminder_with_scheduler(
            &db,
            &scheduler,
            "wednesday.exe",
            CreateReminderInput {
                task_id: None,
                title: "Persisted".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-18T10:00:00Z".into(),
                recurrence_rule: None,
            },
        )
        .expect("create succeeds");

        // 3. Snooze failure must revert SQLite trigger_at & status
        scheduler.fail_register.store(true, Ordering::SeqCst);
        let snooze_err = snooze_reminder_with_scheduler(
            &db,
            &scheduler,
            "wednesday.exe",
            &rem.id,
            "2026-12-18T11:00:00Z",
        );
        assert!(snooze_err.is_err());
        let after_failed_snooze = db.get_reminder(&rem.id).expect("get");
        assert_eq!(after_failed_snooze.status, "Scheduled");
        assert_eq!(
            after_failed_snooze.trigger_at,
            "2026-12-18T10:00:00+00:00".replace("+00:00", "Z")
        );

        // 3b. Update failure must revert SQLite title, kind, and trigger_at
        let update_err = update_reminder_with_scheduler(
            &db,
            &scheduler,
            "pace.exe",
            &rem.id,
            UpdateReminderInput {
                task_id: None,
                title: "Should revert".into(),
                kind: "Recurring".into(),
                trigger_at: "2026-12-19T12:00:00Z".into(),
                recurrence_rule: Some("daily".into()),
            },
        );
        assert!(update_err.is_err());
        let after_failed_update = db.get_reminder(&rem.id).expect("get");
        assert_eq!(after_failed_update.title, "Persisted");
        assert_eq!(after_failed_update.kind, "OneTime");

        // 4. Cancel failure must keep SQLite Scheduled
        let cancel_err = cancel_reminder_with_scheduler(&db, &scheduler, &rem.id);
        assert!(cancel_err.is_err());
        assert_eq!(db.get_reminder(&rem.id).expect("get").status, "Scheduled");

        // 5. Cancel succeeds when scheduler succeeds
        scheduler.fail_cancel.store(false, Ordering::SeqCst);
        cancel_reminder_with_scheduler(&db, &scheduler, &rem.id).expect("cancel succeeds");
        assert_eq!(db.get_reminder(&rem.id).expect("get").status, "Cancelled");

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn reconcile_isolates_failures_and_recovers_on_retry() {
        let tmp = std::env::temp_dir().join(format!("wednesday_rec_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");

        struct SelectiveScheduler {
            fail_id: String,
            fail_active: AtomicBool,
        }

        impl ReminderScheduler for SelectiveScheduler {
            fn register(&self, id: &str, _: &str, _: &str, _: &str) -> AppResult<()> {
                if self.fail_active.load(Ordering::SeqCst) && id == self.fail_id {
                    return Err(AppError::Windows("Transient schtasks failure".into()));
                }
                Ok(())
            }
            fn cancel(&self, _: &str) -> AppResult<()> {
                Ok(())
            }
        }

        let r1 = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "First".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-18T10:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("r1");
        let r2 = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Second".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-18T11:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("r2");

        let scheduler = SelectiveScheduler {
            fail_id: r1.id.clone(),
            fail_active: AtomicBool::new(true),
        };

        // r1 fails, but r2 must still be synced
        let report =
            reconcile_reminders_with_scheduler(&db, &scheduler, "wednesday.exe").expect("report");
        assert_eq!(report.synced, 1);
        assert_eq!(report.failures.len(), 1);
        assert_eq!(
            db.get_reminder(&r1.id).expect("r1").sync_state,
            "SyncFailed"
        );
        assert_eq!(db.get_reminder(&r2.id).expect("r2").sync_state, "Synced");

        // Retry after transient failure clears -> r1 recovers to Synced
        scheduler.fail_active.store(false, Ordering::SeqCst);
        let retry_report =
            reconcile_reminders_with_scheduler(&db, &scheduler, "wednesday.exe").expect("retry");
        assert_eq!(retry_report.synced, 2);
        assert!(retry_report.failures.is_empty());
        assert_eq!(db.get_reminder(&r1.id).expect("r1").sync_state, "Synced");

        let _ = std::fs::remove_file(tmp);
    }
}
