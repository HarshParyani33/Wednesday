use std::path::PathBuf;
use std::sync::Mutex;

use chrono::Utc;
use tauri::{AppHandle, Manager, State};

use crate::backlog::{evaluate_backlog_suggestions, recommend_next_task};
use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::guardian::ResourceGuardian;
use crate::models::{
    CreateReminderInput, CreateTaskInput, Goal, GuardianSettings, GuardianState,
    PrioritySuggestion, Reflection, Reminder, Subtask, SystemTelemetry, Task,
};
use crate::windows::{self, ReminderScheduler, WindowsReminderScheduler};

pub struct AppState {
    pub db: Database,
    pub guardian: Mutex<ResourceGuardian>,
    pub gaming_mode_manual: Mutex<bool>,
    pub app_data_dir: PathBuf,
}

pub const KNOWN_GAME_PROCESSES: &[&str] =
    &["VALORANT-Win64-Shipping.exe", "cs2.exe", "eldenring.exe"];

pub fn reconcile_all_reminders(db: &Database) {
    if let Ok(exe) = std::env::current_exe() {
        let scheduler = WindowsReminderScheduler;
        let _ = reconcile_reminders_with_scheduler(db, &scheduler, &exe.to_string_lossy());
    }
}

pub fn reconcile_reminders_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    exe_path: &str,
) -> AppResult<usize> {
    let reminders = db.list_reminders()?;
    let mut synced = 0usize;
    for rem in reminders {
        match rem.status.as_str() {
            "Scheduled" | "Snoozed" => {
                if let Some((sd, st)) = windows::format_trigger_for_schtasks(&rem.trigger_at) {
                    scheduler.register(&rem.id, exe_path, &sd, &st)?;
                    synced += 1;
                }
            }
            "Cancelled" | "Fired" => {
                let _ = scheduler.cancel(&rem.id);
            }
            _ => {}
        }
    }
    Ok(synced)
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
    let rem = db.create_reminder(input)?;
    if let Err(err) = scheduler.register(&rem.id, exe_path, &sd, &st) {
        let _ = db.delete_reminder_record(&rem.id);
        return Err(err);
    }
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
    if let Err(err) = scheduler.register(reminder_id, exe_path, &sd, &st) {
        let _ = db.restore_reminder_state(
            reminder_id,
            &prev.status,
            &prev.trigger_at,
            prev.snoozed_until.as_deref(),
        );
        return Err(err);
    }
    Ok(())
}

pub fn cancel_reminder_with_scheduler(
    db: &Database,
    scheduler: &dyn ReminderScheduler,
    reminder_id: &str,
) -> AppResult<()> {
    // Cancel in Windows Task Scheduler first so a failure never marks SQLite Cancelled while an OS task stays active.
    scheduler.cancel(reminder_id)?;
    db.cancel_reminder(reminder_id)?;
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
pub fn restore_backup(state: State<'_, AppState>, backup_path: String) -> AppResult<String> {
    let ts = Utc::now().format("%Y%m%d_%H%M%S").to_string();
    let pre_restore_path = state
        .app_data_dir
        .join("backups")
        .join(format!("wednesday_pre_restore_{ts}.db"));
    state
        .db
        .restore_from_path(std::path::Path::new(&backup_path), &pre_restore_path)?;
    reconcile_all_reminders(&state.db);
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
}
