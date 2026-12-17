use std::path::Path;
use std::sync::Mutex;

use chrono::{DateTime, Duration, Utc};
use rusqlite::{params, Connection, OpenFlags};

use crate::error::{AppError, AppResult};
use crate::models::{
    AppPreferences, CreateGoalInput, CreateReminderInput, CreateRewardInput, CreateTaskInput, Goal,
    GuardianSettings, Reflection, Reminder, Reward, Subtask, Task, UpdateReminderInput,
    UpdateTaskInput,
};

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;

        let db = Self {
            conn: Mutex::new(conn),
        };
        db.run_migrations()?;
        Ok(db)
    }

    fn run_migrations(&self) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY NOT NULL,
                applied_at TEXT NOT NULL
            );",
        )?;

        for (version, sql) in [
            (
                "0001_initial",
                include_str!("../migrations/0001_initial.sql"),
            ),
            (
                "0002_reminder_sync_and_delivery",
                include_str!("../migrations/0002_reminder_sync_and_delivery.sql"),
            ),
            (
                "0003_pace_goals_rewards_and_prefs",
                include_str!("../migrations/0003_pace_goals_rewards_and_prefs.sql"),
            ),
        ] {
            let applied: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = ?1)",
                params![version],
                |row| row.get(0),
            )?;
            if !applied {
                conn.execute_batch(sql)?;
                conn.execute(
                    "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                    params![version, Utc::now().to_rfc3339()],
                )?;
            }
        }
        Ok(())
    }

    pub fn list_tasks(&self) -> AppResult<Vec<Task>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let mut stmt = conn.prepare(
            "SELECT id, title, description, instructions, category_id, priority, status,
                    schedule_bucket, deadline, planned_date, estimated_minutes,
                    energy_requirement, notes, postponement_count, depends_on_task_id,
                    time_spent_minutes, created_at, updated_at, completed_at
             FROM tasks
             ORDER BY created_at DESC",
        )?;

        let task_rows = stmt.query_map([], |row| {
            Ok(Task {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get(2)?,
                instructions: row.get(3)?,
                category_id: row.get(4)?,
                priority: row.get(5)?,
                status: row.get(6)?,
                schedule_bucket: row.get(7)?,
                deadline: row.get(8)?,
                planned_date: row.get(9)?,
                estimated_minutes: row.get(10)?,
                energy_requirement: row.get(11)?,
                notes: row.get(12)?,
                postponement_count: row.get(13)?,
                depends_on_task_id: row.get(14)?,
                time_spent_minutes: row.get(15)?,
                created_at: row.get(16)?,
                updated_at: row.get(17)?,
                completed_at: row.get(18)?,
                subtasks: Vec::new(),
            })
        })?;

        let mut tasks = Vec::new();
        for task in task_rows {
            let mut t = task?;
            let mut sub_stmt = conn.prepare(
                "SELECT id, task_id, title, completed, sort_order, created_at
                 FROM subtasks WHERE task_id = ?1 ORDER BY sort_order ASC",
            )?;
            let subs = sub_stmt.query_map(params![t.id], |r| {
                Ok(Subtask {
                    id: r.get(0)?,
                    task_id: r.get(1)?,
                    title: r.get(2)?,
                    completed: r.get::<_, i32>(3)? != 0,
                    sort_order: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })?;
            for sub in subs {
                t.subtasks.push(sub?);
            }
            tasks.push(t);
        }

        Ok(tasks)
    }

    pub fn create_task(&self, input: CreateTaskInput) -> AppResult<Task> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(AppError::Validation("Task title cannot be empty".into()));
        }

        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let priority = input.priority.unwrap_or_else(|| "Medium".into());
        let status = input.status.unwrap_or_else(|| "Inbox".into());
        let energy = input.energy_requirement.unwrap_or_else(|| "Medium".into());
        let description = input.description.unwrap_or_default();
        let instructions = input.instructions.unwrap_or_default();
        let notes = input.notes.unwrap_or_default();

        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        conn.execute(
            "INSERT INTO tasks (
                id, title, description, instructions, priority, status, schedule_bucket,
                deadline, planned_date, estimated_minutes, energy_requirement, notes,
                created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
            params![
                id,
                title,
                description,
                instructions,
                priority,
                status,
                input.schedule_bucket,
                input.deadline,
                input.planned_date,
                input.estimated_minutes,
                energy,
                notes,
                now,
                now
            ],
        )?;

        Ok(Task {
            id,
            title,
            description,
            instructions,
            category_id: None,
            priority,
            status,
            schedule_bucket: input.schedule_bucket,
            deadline: input.deadline,
            planned_date: input.planned_date,
            estimated_minutes: input.estimated_minutes,
            energy_requirement: energy,
            notes,
            postponement_count: 0,
            depends_on_task_id: None,
            time_spent_minutes: 0,
            created_at: now.clone(),
            updated_at: now,
            completed_at: None,
            subtasks: Vec::new(),
        })
    }

    pub fn update_task_status(&self, task_id: &str, status: &str) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let completed_at = if status == "Completed" {
            Some(now.clone())
        } else {
            None
        };

        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let rows = conn.execute(
            "UPDATE tasks SET status = ?1, updated_at = ?2, completed_at = ?3 WHERE id = ?4",
            params![status, now, completed_at, task_id],
        )?;

        if rows == 0 {
            return Err(AppError::NotFound(format!("Task {task_id}")));
        }
        Ok(())
    }

    pub fn update_task_priority(
        &self,
        task_id: &str,
        priority: &str,
        reason: &str,
    ) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let mut conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let tx = conn.transaction()?;
        let prev: String = tx.query_row(
            "SELECT priority FROM tasks WHERE id = ?1",
            params![task_id],
            |r| r.get(0),
        )?;

        tx.execute(
            "UPDATE tasks SET priority = ?1, updated_at = ?2 WHERE id = ?3",
            params![priority, now, task_id],
        )?;

        tx.execute(
            "INSERT INTO priority_decision_history (id, task_id, previous_priority, new_priority, decision, reason, decided_at)
             VALUES (?1, ?2, ?3, ?4, 'Accepted', ?5, ?6)",
            params![uuid::Uuid::new_v4().to_string(), task_id, prev, priority, reason, now],
        )?;

        tx.commit()?;
        Ok(())
    }

    pub fn list_goals(&self) -> AppResult<Vec<Goal>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let mut stmt = conn.prepare(
            "SELECT id, title, description, duration_type, target_value, unit, start_date, target_date,
                    completed, archived, created_at, updated_at
             FROM goals ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Goal {
                id: r.get(0)?,
                title: r.get(1)?,
                description: r.get(2)?,
                duration_type: r.get(3)?,
                target_value: r.get(4)?,
                unit: r.get(5)?,
                start_date: r.get(6)?,
                target_date: r.get(7)?,
                completed: r.get::<_, i32>(8)? != 0,
                archived: r.get::<_, i32>(9)? != 0,
                task_ids: Vec::new(),
                created_at: r.get(10)?,
                updated_at: r.get(11)?,
            })
        })?;

        let mut goals = Vec::new();
        for g in rows {
            let mut goal = g?;
            let mut tstmt = conn.prepare("SELECT task_id FROM goal_tasks WHERE goal_id = ?1")?;
            let tids = tstmt.query_map(params![goal.id], |r| r.get::<_, String>(0))?;
            for tid in tids {
                goal.task_ids.push(tid?);
            }
            goals.push(goal);
        }
        Ok(goals)
    }

    pub fn list_reminders(&self) -> AppResult<Vec<Reminder>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let mut stmt = conn.prepare(
            "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status,
                    last_fired_at, created_at, sync_state, last_sync_error, delivery_state, last_delivery_error
             FROM reminders ORDER BY trigger_at ASC",
        )?;
        let rows = stmt.query_map([], row_to_reminder)?;

        let mut reminders = Vec::new();
        for rem in rows {
            reminders.push(rem?);
        }
        Ok(reminders)
    }

    pub fn claim_due_reminder_for_delivery(
        &self,
        reminder_id: &str,
    ) -> AppResult<Option<Reminder>> {
        self.claim_due_reminder_for_delivery_at(reminder_id, Utc::now())
    }

    pub fn claim_due_reminder_for_delivery_at(
        &self,
        reminder_id: &str,
        now_dt: DateTime<Utc>,
    ) -> AppResult<Option<Reminder>> {
        let mut conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let tx = conn.transaction()?;
        let reminder: Option<Reminder> = match tx.query_row(
            "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status,
                    last_fired_at, created_at, sync_state, last_sync_error, delivery_state, last_delivery_error
             FROM reminders WHERE id = ?1",
            params![reminder_id],
            row_to_reminder,
        ) {
            Ok(rem) => Some(rem),
            Err(rusqlite::Error::QueryReturnedNoRows) => None,
            Err(e) => return Err(e.into()),
        };

        if let Some(mut rem) = reminder {
            if rem.status == "Cancelled"
                || rem.status == "Fired"
                || rem.delivery_state == "DeliveryAttempted"
            {
                return Ok(None);
            }

            let trigger_dt = DateTime::parse_from_rfc3339(&rem.trigger_at)
                .map_err(|_| {
                    AppError::Validation(format!("Invalid trigger_at: {}", rem.trigger_at))
                })?
                .with_timezone(&Utc);

            // Prevent early execution: only claim when trigger_at <= now.
            if trigger_dt > now_dt {
                return Ok(None);
            }

            tx.execute(
                "UPDATE reminders SET delivery_state = 'DeliveryAttempted', last_delivery_error = NULL WHERE id = ?1",
                params![reminder_id],
            )?;
            tx.commit()?;
            rem.delivery_state = "DeliveryAttempted".into();
            rem.last_delivery_error = None;
            return Ok(Some(rem));
        }

        Ok(None)
    }

    pub fn mark_reminder_delivered_at(
        &self,
        reminder_id: &str,
        now_dt: DateTime<Utc>,
    ) -> AppResult<Reminder> {
        let now = now_dt.to_rfc3339();
        let mut conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let tx = conn.transaction()?;
        let mut rem = tx.query_row(
            "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status,
                    last_fired_at, created_at, sync_state, last_sync_error, delivery_state, last_delivery_error
             FROM reminders WHERE id = ?1",
            params![reminder_id],
            row_to_reminder,
        )?;

        if rem.kind == "Recurring" {
            let trigger_dt = DateTime::parse_from_rfc3339(&rem.trigger_at)
                .map_err(|_| {
                    AppError::Validation(format!("Invalid trigger_at: {}", rem.trigger_at))
                })?
                .with_timezone(&Utc);
            let next_trigger =
                compute_next_future_recurrence(trigger_dt, now_dt, rem.recurrence_rule.as_deref())?;
            tx.execute(
                "UPDATE reminders SET status = 'Scheduled', trigger_at = ?1, snoozed_until = NULL,
                        last_fired_at = ?2, delivery_state = 'Pending', last_delivery_error = NULL
                 WHERE id = ?3",
                params![next_trigger, now, reminder_id],
            )?;
            tx.commit()?;
            rem.status = "Scheduled".into();
            rem.trigger_at = next_trigger;
            rem.snoozed_until = None;
            rem.last_fired_at = Some(now);
            rem.delivery_state = "Pending".into();
            rem.last_delivery_error = None;
            return Ok(rem);
        }

        tx.execute(
            "UPDATE reminders SET status = 'Fired', last_fired_at = ?1,
                    delivery_state = 'Delivered', last_delivery_error = NULL
             WHERE id = ?2",
            params![now, reminder_id],
        )?;
        tx.commit()?;
        rem.status = "Fired".into();
        rem.last_fired_at = Some(now);
        rem.delivery_state = "Delivered".into();
        rem.last_delivery_error = None;
        Ok(rem)
    }

    pub fn mark_reminder_delivery_failed(&self, reminder_id: &str, error: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "UPDATE reminders SET delivery_state = 'Failed', last_delivery_error = ?1 WHERE id = ?2",
            params![error, reminder_id],
        )?;
        Ok(())
    }

    #[cfg(test)]
    pub fn fire_reminder_if_due_at(
        &self,
        reminder_id: &str,
        now_dt: DateTime<Utc>,
    ) -> AppResult<Option<Reminder>> {
        if self
            .claim_due_reminder_for_delivery_at(reminder_id, now_dt)?
            .is_some()
        {
            return Ok(Some(self.mark_reminder_delivered_at(reminder_id, now_dt)?));
        }
        Ok(None)
    }

    pub fn update_task_bucket(&self, task_id: &str, bucket: Option<&str>) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE tasks SET schedule_bucket = ?1, updated_at = ?2 WHERE id = ?3",
            params![bucket, now, task_id],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Task {task_id}")));
        }
        Ok(())
    }

    pub fn postpone_task(&self, task_id: &str) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE tasks SET postponement_count = postponement_count + 1, updated_at = ?1 WHERE id = ?2",
            params![now, task_id],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Task {task_id}")));
        }
        Ok(())
    }

    pub fn add_subtask(&self, task_id: &str, title: &str) -> AppResult<Subtask> {
        let clean = title.trim().to_string();
        if clean.is_empty() {
            return Err(AppError::Validation("Subtask title cannot be empty".into()));
        }
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let next_order: i32 = conn.query_row(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM subtasks WHERE task_id = ?1",
            params![task_id],
            |r| r.get(0),
        )?;
        conn.execute(
            "INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at) VALUES (?1, ?2, ?3, 0, ?4, ?5)",
            params![id, task_id, clean, next_order, now],
        )?;
        Ok(Subtask {
            id,
            task_id: task_id.to_string(),
            title: clean,
            completed: false,
            sort_order: next_order,
            created_at: now,
        })
    }

    pub fn toggle_subtask(&self, subtask_id: &str) -> AppResult<bool> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let current: i32 = conn.query_row(
            "SELECT completed FROM subtasks WHERE id = ?1",
            params![subtask_id],
            |r| r.get(0),
        )?;
        let next = if current == 0 { 1 } else { 0 };
        conn.execute(
            "UPDATE subtasks SET completed = ?1 WHERE id = ?2",
            params![next, subtask_id],
        )?;
        Ok(next != 0)
    }

    pub fn update_task(&self, task_id: &str, input: UpdateTaskInput) -> AppResult<()> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(AppError::Validation("Task title cannot be empty".into()));
        }
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE tasks
             SET title = ?1, instructions = ?2, notes = ?3, priority = ?4, energy_requirement = ?5,
                 estimated_minutes = ?6, planned_date = ?7, updated_at = ?8
             WHERE id = ?9",
            params![
                title,
                input.instructions.trim(),
                input.notes.trim(),
                input.priority,
                input.energy_requirement,
                input.estimated_minutes,
                input.planned_date,
                now,
                task_id
            ],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Task {task_id}")));
        }
        Ok(())
    }

    pub fn list_reminder_ids_for_task(&self, task_id: &str) -> AppResult<Vec<String>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let mut stmt = conn.prepare("SELECT id FROM reminders WHERE task_id = ?1")?;
        let rows = stmt.query_map(params![task_id], |r| r.get::<_, String>(0))?;
        let mut ids = Vec::new();
        for id in rows {
            ids.push(id?);
        }
        Ok(ids)
    }

    pub fn delete_task(&self, task_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute("DELETE FROM tasks WHERE id = ?1", params![task_id])?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Task {task_id}")));
        }
        Ok(())
    }

    pub fn update_subtask(&self, subtask_id: &str, title: &str) -> AppResult<()> {
        let clean = title.trim();
        if clean.is_empty() {
            return Err(AppError::Validation("Subtask title cannot be empty".into()));
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE subtasks SET title = ?1 WHERE id = ?2",
            params![clean, subtask_id],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Subtask {subtask_id}")));
        }
        Ok(())
    }

    pub fn delete_subtask(&self, subtask_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute("DELETE FROM subtasks WHERE id = ?1", params![subtask_id])?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Subtask {subtask_id}")));
        }
        Ok(())
    }

    pub fn reject_priority_suggestion(
        &self,
        task_id: &str,
        current_priority: &str,
        suggested_priority: &str,
        reason: &str,
    ) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO priority_decision_history (id, task_id, previous_priority, new_priority, decision, reason, decided_at)
             VALUES (?1, ?2, ?3, ?4, 'Rejected', ?5, ?6)",
            params![
                uuid::Uuid::new_v4().to_string(),
                task_id,
                current_priority,
                suggested_priority,
                reason,
                now
            ],
        )?;
        Ok(())
    }

    pub fn create_goal(&self, input: CreateGoalInput) -> AppResult<Goal> {
        let clean = input.title.trim().to_string();
        if clean.is_empty() {
            return Err(AppError::Validation("Goal title cannot be empty".into()));
        }
        if !matches!(
            input.duration_type.as_str(),
            "Daily" | "Weekly" | "Monthly" | "Custom"
        ) {
            return Err(AppError::Validation(format!(
                "Invalid goal duration_type: {}",
                input.duration_type
            )));
        }
        let target_value = input.target_value.max(1);
        let unit = if input.unit.trim().is_empty() {
            "tasks".to_string()
        } else {
            input.unit.trim().to_string()
        };
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO goals (id, title, description, duration_type, target_value, unit, start_date, target_date, completed, archived, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, 0, ?9, ?10)",
            params![
                id,
                clean,
                input.description.trim(),
                input.duration_type,
                target_value,
                unit,
                input.start_date,
                input.target_date,
                now,
                now
            ],
        )?;
        Ok(Goal {
            id,
            title: clean,
            description: input.description.trim().to_string(),
            duration_type: input.duration_type,
            target_value,
            unit,
            start_date: input.start_date,
            target_date: input.target_date,
            completed: false,
            archived: false,
            task_ids: Vec::new(),
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn toggle_goal_completed(&self, goal_id: &str) -> AppResult<bool> {
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let current: i32 = conn.query_row(
            "SELECT completed FROM goals WHERE id = ?1",
            params![goal_id],
            |r| r.get(0),
        )?;
        let next = if current == 0 { 1 } else { 0 };
        conn.execute(
            "UPDATE goals SET completed = ?1, updated_at = ?2 WHERE id = ?3",
            params![next, now, goal_id],
        )?;
        Ok(next != 0)
    }

    pub fn delete_goal(&self, goal_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute("DELETE FROM goals WHERE id = ?1", params![goal_id])?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Goal {goal_id}")));
        }
        Ok(())
    }

    pub fn list_rewards(&self) -> AppResult<Vec<Reward>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, goal_id, title, description, budget, criteria, claimed, claimed_at, created_at
             FROM rewards ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Reward {
                id: r.get(0)?,
                goal_id: r.get(1)?,
                title: r.get(2)?,
                description: r.get(3)?,
                budget: r.get(4)?,
                criteria: r.get(5)?,
                claimed: r.get::<_, i32>(6)? != 0,
                claimed_at: r.get(7)?,
                created_at: r.get(8)?,
            })
        })?;
        let mut items = Vec::new();
        for item in rows {
            items.push(item?);
        }
        Ok(items)
    }

    pub fn create_reward(&self, input: CreateRewardInput) -> AppResult<Reward> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(AppError::Validation("Reward title cannot be empty".into()));
        }
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO rewards (id, goal_id, title, description, budget, criteria, claimed, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
            params![
                id,
                input.goal_id,
                title,
                input.description.trim(),
                input.budget.trim(),
                input.criteria.trim(),
                now
            ],
        )?;
        Ok(Reward {
            id,
            goal_id: input.goal_id,
            title,
            description: input.description.trim().to_string(),
            budget: input.budget.trim().to_string(),
            criteria: input.criteria.trim().to_string(),
            claimed: false,
            claimed_at: None,
            created_at: now,
        })
    }

    pub fn toggle_reward_claimed(&self, reward_id: &str) -> AppResult<bool> {
        let now = Utc::now().to_rfc3339();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let current: i32 = conn.query_row(
            "SELECT claimed FROM rewards WHERE id = ?1",
            params![reward_id],
            |r| r.get(0),
        )?;
        let next = if current == 0 { 1 } else { 0 };
        let claimed_at = if next == 1 { Some(now) } else { None };
        conn.execute(
            "UPDATE rewards SET claimed = ?1, claimed_at = ?2 WHERE id = ?3",
            params![next, claimed_at, reward_id],
        )?;
        Ok(next != 0)
    }

    pub fn delete_reward(&self, reward_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute("DELETE FROM rewards WHERE id = ?1", params![reward_id])?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Reward {reward_id}")));
        }
        Ok(())
    }

    pub fn get_app_preferences(&self) -> AppResult<AppPreferences> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let val: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'app_preferences'",
                [],
                |r| r.get(0),
            )
            .ok();
        if let Some(json) = val {
            if let Ok(parsed) = serde_json::from_str::<AppPreferences>(&json) {
                return Ok(parsed);
            }
        }
        Ok(AppPreferences::default())
    }

    pub fn set_app_preferences(&self, prefs: &AppPreferences) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let json = serde_json::to_string(prefs)?;
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES ('app_preferences', ?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![json, now],
        )?;
        Ok(())
    }

    pub fn link_task_to_goal(&self, goal_id: &str, task_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT OR IGNORE INTO goal_tasks (goal_id, task_id) VALUES (?1, ?2)",
            params![goal_id, task_id],
        )?;
        Ok(())
    }

    pub fn save_reflection(
        &self,
        week_start: &str,
        accomplished: &str,
        difficult: &str,
        postponed: &str,
        worked: &str,
        improve: &str,
    ) -> AppResult<Reflection> {
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO reflections (id, week_start, accomplished, difficult, postponed, worked, improve, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![id, week_start, accomplished, difficult, postponed, worked, improve, now, now],
        )?;
        Ok(Reflection {
            id,
            week_start: week_start.to_string(),
            accomplished: accomplished.to_string(),
            difficult: difficult.to_string(),
            postponed: postponed.to_string(),
            worked: worked.to_string(),
            improve: improve.to_string(),
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn create_reminder(&self, input: CreateReminderInput) -> AppResult<Reminder> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(AppError::Validation(
                "Reminder title cannot be empty".into(),
            ));
        }
        if !matches!(
            input.kind.as_str(),
            "OneTime" | "Recurring" | "Deadline" | "FollowUp"
        ) {
            return Err(AppError::Validation(format!(
                "Invalid reminder kind: {}",
                input.kind
            )));
        }
        DateTime::parse_from_rfc3339(&input.trigger_at)
            .map_err(|_| AppError::Validation("Invalid trigger_at RFC3339 timestamp".into()))?;
        if input.kind == "Recurring" {
            match input.recurrence_rule.as_deref() {
                Some("hourly" | "daily" | "weekly") => {}
                other => {
                    return Err(AppError::Validation(format!(
                        "Recurring reminder requires 'hourly', 'daily', or 'weekly' rule (got: {other:?})"
                    )));
                }
            }
        }
        let now = Utc::now().to_rfc3339();
        let id = uuid::Uuid::new_v4().to_string();
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO reminders (id, task_id, title, kind, trigger_at, recurrence_rule, status, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'Scheduled', ?7)",
            params![
                id,
                input.task_id,
                title,
                input.kind,
                input.trigger_at,
                input.recurrence_rule,
                now
            ],
        )?;
        Ok(Reminder {
            id,
            task_id: input.task_id,
            title,
            kind: input.kind,
            trigger_at: input.trigger_at,
            recurrence_rule: input.recurrence_rule,
            snoozed_until: None,
            status: "Scheduled".into(),
            last_fired_at: None,
            created_at: now,
            sync_state: "Synced".into(),
            last_sync_error: None,
            delivery_state: "Pending".into(),
            last_delivery_error: None,
        })
    }

    pub fn snooze_reminder(&self, reminder_id: &str, snoozed_until: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE reminders SET status = 'Snoozed', trigger_at = ?1, snoozed_until = ?1 WHERE id = ?2",
            params![snoozed_until, reminder_id],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Reminder {reminder_id}")));
        }
        Ok(())
    }

    pub fn update_reminder(&self, reminder_id: &str, input: UpdateReminderInput) -> AppResult<()> {
        let title = input.title.trim().to_string();
        if title.is_empty() {
            return Err(AppError::Validation(
                "Reminder title cannot be empty".into(),
            ));
        }
        if !matches!(
            input.kind.as_str(),
            "OneTime" | "Recurring" | "Deadline" | "FollowUp"
        ) {
            return Err(AppError::Validation(format!(
                "Invalid reminder kind: {}",
                input.kind
            )));
        }
        DateTime::parse_from_rfc3339(&input.trigger_at)
            .map_err(|_| AppError::Validation("Invalid trigger_at RFC3339 timestamp".into()))?;
        if input.kind == "Recurring" {
            match input.recurrence_rule.as_deref() {
                Some("hourly" | "daily" | "weekly") => {}
                other => {
                    return Err(AppError::Validation(format!(
                        "Recurring reminder requires 'hourly', 'daily', or 'weekly' rule (got: {other:?})"
                    )));
                }
            }
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE reminders
             SET task_id = ?1, title = ?2, kind = ?3, trigger_at = ?4, recurrence_rule = ?5,
                 snoozed_until = NULL, status = 'Scheduled', delivery_state = 'Pending',
                 last_delivery_error = NULL
             WHERE id = ?6",
            params![
                input.task_id,
                title,
                input.kind,
                input.trigger_at,
                input.recurrence_rule,
                reminder_id
            ],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Reminder {reminder_id}")));
        }
        Ok(())
    }

    pub fn restore_full_reminder(&self, prev: &Reminder) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "UPDATE reminders
             SET task_id = ?1, title = ?2, kind = ?3, trigger_at = ?4, recurrence_rule = ?5,
                 snoozed_until = ?6, status = ?7, sync_state = ?8, last_sync_error = ?9,
                 delivery_state = ?10, last_delivery_error = ?11
             WHERE id = ?12",
            params![
                prev.task_id,
                prev.title,
                prev.kind,
                prev.trigger_at,
                prev.recurrence_rule,
                prev.snoozed_until,
                prev.status,
                prev.sync_state,
                prev.last_sync_error,
                prev.delivery_state,
                prev.last_delivery_error,
                prev.id
            ],
        )?;
        Ok(())
    }

    pub fn cancel_reminder(&self, reminder_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let rows = conn.execute(
            "UPDATE reminders SET status = 'Cancelled' WHERE id = ?1",
            params![reminder_id],
        )?;
        if rows == 0 {
            return Err(AppError::NotFound(format!("Reminder {reminder_id}")));
        }
        Ok(())
    }

    pub fn get_reminder(&self, reminder_id: &str) -> AppResult<Reminder> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.query_row(
            "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status,
                    last_fired_at, created_at, sync_state, last_sync_error, delivery_state, last_delivery_error
             FROM reminders WHERE id = ?1",
            params![reminder_id],
            row_to_reminder,
        )
        .map_err(|_| AppError::NotFound(format!("Reminder {reminder_id}")))
    }

    pub fn set_reminder_sync_state(
        &self,
        reminder_id: &str,
        sync_state: &str,
        last_sync_error: Option<&str>,
    ) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "UPDATE reminders SET sync_state = ?1, last_sync_error = ?2 WHERE id = ?3",
            params![sync_state, last_sync_error, reminder_id],
        )?;
        Ok(())
    }

    pub fn delete_reminder_record(&self, reminder_id: &str) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute("DELETE FROM reminders WHERE id = ?1", params![reminder_id])?;
        Ok(())
    }

    pub fn restore_reminder_state(
        &self,
        reminder_id: &str,
        status: &str,
        trigger_at: &str,
        snoozed_until: Option<&str>,
    ) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "UPDATE reminders SET status = ?1, trigger_at = ?2, snoozed_until = ?3 WHERE id = ?4",
            params![status, trigger_at, snoozed_until, reminder_id],
        )?;
        Ok(())
    }

    pub fn get_guardian_settings(&self) -> AppResult<GuardianSettings> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        let val: Option<String> = conn
            .query_row(
                "SELECT value FROM settings WHERE key = 'guardian_settings'",
                [],
                |r| r.get(0),
            )
            .ok();
        if let Some(json) = val {
            if let Ok(parsed) = serde_json::from_str::<GuardianSettings>(&json) {
                return Ok(parsed);
            }
        }
        Ok(GuardianSettings::default())
    }

    pub fn set_guardian_settings(&self, settings: &GuardianSettings) -> AppResult<()> {
        let now = Utc::now().to_rfc3339();
        let json = serde_json::to_string(settings)?;
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES ('guardian_settings', ?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![json, now],
        )?;
        Ok(())
    }

    pub fn export_tasks_json(&self) -> AppResult<String> {
        let tasks = self.list_tasks()?;
        Ok(serde_json::to_string_pretty(&tasks)?)
    }

    pub fn export_tasks_csv(&self) -> AppResult<String> {
        let tasks = self.list_tasks()?;
        let mut out = String::from("id,title,priority,status,schedule_bucket,deadline,estimated_minutes,postponement_count\n");
        for t in tasks {
            let escaped_title = t.title.replace('"', "\"\"");
            out.push_str(&format!(
                "\"{}\",\"{}\",{},{},{},{},{},{}\n",
                t.id,
                escaped_title,
                t.priority,
                t.status,
                t.schedule_bucket.unwrap_or_default(),
                t.deadline.unwrap_or_default(),
                t.estimated_minutes.map_or(String::new(), |m| m.to_string()),
                t.postponement_count
            ));
        }
        Ok(out)
    }

    pub fn list_reflections(&self) -> AppResult<Vec<Reflection>> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let mut stmt = conn.prepare(
            "SELECT id, week_start, accomplished, difficult, postponed, worked, improve, created_at, updated_at
             FROM reflections ORDER BY week_start DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Reflection {
                id: r.get(0)?,
                week_start: r.get(1)?,
                accomplished: r.get(2)?,
                difficult: r.get(3)?,
                postponed: r.get(4)?,
                worked: r.get(5)?,
                improve: r.get(6)?,
                created_at: r.get(7)?,
                updated_at: r.get(8)?,
            })
        })?;

        let mut items = Vec::new();
        for item in rows {
            items.push(item?);
        }
        Ok(items)
    }

    pub fn backup_to_path(&self, dest: &Path) -> AppResult<()> {
        if let Some(parent) = dest.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let mut dst = Connection::open(dest)?;
        let backup = rusqlite::backup::Backup::new(&conn, &mut dst)?;
        backup.run_to_completion(5, std::time::Duration::from_millis(50), None)?;
        Ok(())
    }

    pub fn restore_from_path(&self, src: &Path, pre_restore_backup: &Path) -> AppResult<()> {
        if !src.exists() || !src.is_file() {
            return Err(AppError::Validation(format!(
                "Backup file does not exist: {}",
                src.display()
            )));
        }

        // Validate candidate backup in read-only mode before touching the live database.
        let src_conn = Connection::open_with_flags(src, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|e| AppError::Validation(format!("Invalid SQLite backup file: {e}")))?;

        let integrity: String = src_conn
            .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
            .map_err(|e| AppError::Validation(format!("Backup integrity check failed: {e}")))?;
        if integrity != "ok" {
            return Err(AppError::Validation(format!(
                "Backup integrity check returned '{integrity}'"
            )));
        }

        for required_table in ["schema_migrations", "tasks", "reminders"] {
            let exists: bool = src_conn
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1)",
                    params![required_table],
                    |r| r.get(0),
                )
                .unwrap_or(false);
            if !exists {
                return Err(AppError::Validation(format!(
                    "Backup is not a valid Wednesday database (missing table '{required_table}')"
                )));
            }
        }

        // Create automatic pre-restore backup of current live data.
        self.backup_to_path(pre_restore_backup)?;

        // Checkpoint WAL and restore atomically into the live connection.
        let mut conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        {
            let backup = rusqlite::backup::Backup::new(&src_conn, &mut conn)?;
            backup.run_to_completion(5, std::time::Duration::from_millis(50), None)?;
        }
        conn.pragma_update(None, "foreign_keys", "ON")?;
        Ok(())
    }

    pub fn flush(&self) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        Ok(())
    }
}

fn compute_next_future_recurrence(
    trigger_dt: DateTime<Utc>,
    now_dt: DateTime<Utc>,
    rule: Option<&str>,
) -> AppResult<String> {
    let step = match rule {
        Some("hourly") => Duration::hours(1),
        Some("daily") => Duration::days(1),
        Some("weekly") => Duration::days(7),
        other => {
            return Err(AppError::Validation(format!(
                "Invalid recurrence rule: {other:?}"
            )));
        }
    };
    let mut next = trigger_dt + step;
    while next <= now_dt {
        next += step;
    }
    Ok(next.to_rfc3339())
}

fn row_to_reminder(r: &rusqlite::Row<'_>) -> rusqlite::Result<Reminder> {
    Ok(Reminder {
        id: r.get(0)?,
        task_id: r.get(1)?,
        title: r.get(2)?,
        kind: r.get(3)?,
        trigger_at: r.get(4)?,
        recurrence_rule: r.get(5)?,
        snoozed_until: r.get(6)?,
        status: r.get(7)?,
        last_fired_at: r.get(8)?,
        created_at: r.get(9)?,
        sync_state: r.get(10)?,
        last_sync_error: r.get(11)?,
        delivery_state: r.get(12)?,
        last_delivery_error: r.get(13)?,
    })
}

/// Safely migrates an existing legacy STEPWISE SQLite database (including WAL/SHM) to `target_db`.
/// Preserves the original legacy database, validates destination integrity, and cleans up partial staging files on error.
pub fn migrate_legacy_database(legacy_db: &Path, target_db: &Path) -> AppResult<()> {
    if target_db.exists() || !legacy_db.exists() {
        return Ok(());
    }
    if let Some(parent) = target_db.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let staging = target_db.with_extension("db.migrating");
    if staging.exists() {
        std::fs::remove_file(&staging)?;
    }

    // Open legacy DB, checkpoint WAL so all committed transactions are consolidated, then use SQLite Backup API.
    let src_conn = Connection::open(legacy_db).map_err(|e| {
        AppError::Validation(format!(
            "Failed to open legacy database {}: {e}",
            legacy_db.display()
        ))
    })?;
    let _ = src_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

    let mut dst_conn = Connection::open(&staging).map_err(|e| {
        AppError::Validation(format!(
            "Failed to create migration staging database {}: {e}",
            staging.display()
        ))
    })?;

    {
        let backup = rusqlite::backup::Backup::new(&src_conn, &mut dst_conn)?;
        if let Err(e) = backup.run_to_completion(5, std::time::Duration::from_millis(50), None) {
            drop(backup);
            drop(dst_conn);
            let _ = std::fs::remove_file(&staging);
            return Err(AppError::Database(e));
        }
    }

    let integrity: String = dst_conn
        .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
        .map_err(|e| {
            AppError::Validation(format!("Migrated database integrity check failed: {e}"))
        })?;
    if integrity != "ok" {
        drop(dst_conn);
        let _ = std::fs::remove_file(&staging);
        return Err(AppError::Validation(format!(
            "Migrated database integrity check returned '{integrity}'"
        )));
    }

    drop(dst_conn);
    std::fs::rename(&staging, target_db)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_and_lists_tasks_with_migrations() {
        let tmp = std::env::temp_dir().join(format!("stepwise_test_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");

        let created = db
            .create_task(CreateTaskInput {
                title: "Write architecture tests".into(),
                description: None,
                instructions: Some("Run cargo test".into()),
                priority: Some("High".into()),
                status: None,
                schedule_bucket: Some("MustDo".into()),
                deadline: None,
                planned_date: None,
                estimated_minutes: Some(30),
                energy_requirement: Some("Medium".into()),
                notes: None,
            })
            .expect("create task");

        let all = db.list_tasks().expect("list tasks");
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].id, created.id);
        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn reminder_timing_states_and_recurrence() {
        let tmp = std::env::temp_dir().join(format!("wednesday_rem_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");

        let now = DateTime::parse_from_rfc3339("2026-12-17T10:00:00Z")
            .expect("parse")
            .with_timezone(&Utc);

        // 1. Future reminder must not fire early
        let future = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Future check".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-17T12:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("create future");
        assert!(db
            .fire_reminder_if_due_at(&future.id, now)
            .expect("eval future")
            .is_none());

        // 2. Reminder due now must fire, and 5. already fired must not fire again
        let due_now = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Due now".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-17T10:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("create due now");
        assert!(db
            .fire_reminder_if_due_at(&due_now.id, now)
            .expect("fire due now")
            .is_some());
        assert!(db
            .fire_reminder_if_due_at(&due_now.id, now + Duration::minutes(1))
            .expect("no duplicate fire")
            .is_none());

        // 3. Overdue reminder must fire
        let overdue = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Overdue".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-17T08:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("create overdue");
        assert!(db
            .fire_reminder_if_due_at(&overdue.id, now)
            .expect("fire overdue")
            .is_some());

        // 4. Cancelled reminder must not fire
        let cancelled = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Cancelled".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-17T09:00:00Z".into(),
                recurrence_rule: None,
            })
            .expect("create cancelled");
        db.cancel_reminder(&cancelled.id).expect("cancel");
        assert!(db
            .fire_reminder_if_due_at(&cancelled.id, now)
            .expect("cancelled does not fire")
            .is_none());

        // 6. Recurring reminder (hourly, daily, weekly) advances to next future occurrence
        let hourly = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Hourly hydration".into(),
                kind: "Recurring".into(),
                trigger_at: "2026-12-17T09:30:00Z".into(),
                recurrence_rule: Some("hourly".into()),
            })
            .expect("create hourly");
        let fired = db
            .fire_reminder_if_due_at(&hourly.id, now)
            .expect("fire hourly")
            .expect("some");
        assert_eq!(fired.status, "Scheduled");
        assert_eq!(fired.trigger_at, "2026-12-17T10:30:00+00:00");

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn backup_restore_rejects_arbitrary_files_and_restores_valid_backup() {
        let dir = std::env::temp_dir().join(format!("wednesday_bk_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).expect("mkdir");
        let db_path = dir.join("live.db");
        let backup_path = dir.join("backup.db");
        let pre_restore_path = dir.join("pre_restore.db");
        let bogus_path = dir.join("not_a_db.txt");
        std::fs::write(&bogus_path, "arbitrary text").expect("write bogus");

        let db = Database::open(&db_path).expect("open db");
        db.create_task(CreateTaskInput {
            title: "Original Task".into(),
            description: None,
            instructions: None,
            priority: None,
            status: None,
            schedule_bucket: None,
            deadline: None,
            planned_date: None,
            estimated_minutes: None,
            energy_requirement: None,
            notes: None,
        })
        .expect("create original");
        db.backup_to_path(&backup_path).expect("create backup");

        // Reject arbitrary file
        assert!(db
            .restore_from_path(&bogus_path, &pre_restore_path)
            .is_err());

        // Add another task, then restore backup and verify original state returns + pre_restore exists
        db.create_task(CreateTaskInput {
            title: "After Backup Task".into(),
            description: None,
            instructions: None,
            priority: None,
            status: None,
            schedule_bucket: None,
            deadline: None,
            planned_date: None,
            estimated_minutes: None,
            energy_requirement: None,
            notes: None,
        })
        .expect("create second");
        assert_eq!(db.list_tasks().expect("list").len(), 2);

        db.restore_from_path(&backup_path, &pre_restore_path)
            .expect("restore valid backup");
        assert!(pre_restore_path.exists());
        let restored = db.list_tasks().expect("list restored");
        assert_eq!(restored.len(), 1);
        assert_eq!(restored[0].title, "Original Task");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn delivery_lifecycle_tracks_attempts_failures_and_prevents_duplicates() {
        let tmp = std::env::temp_dir().join(format!("wednesday_deliv_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");
        let now = DateTime::parse_from_rfc3339("2026-12-17T10:00:00Z")
            .expect("parse")
            .with_timezone(&Utc);

        let rem = db
            .create_reminder(CreateReminderInput {
                task_id: None,
                title: "Deliver test".into(),
                kind: "OneTime".into(),
                trigger_at: "2026-12-17T09:55:00Z".into(),
                recurrence_rule: None,
            })
            .expect("create");

        // Claim for delivery -> DeliveryAttempted (still not Fired!)
        let claimed = db
            .claim_due_reminder_for_delivery_at(&rem.id, now)
            .expect("claim")
            .expect("some");
        assert_eq!(claimed.delivery_state, "DeliveryAttempted");
        assert_eq!(db.get_reminder(&rem.id).expect("get").status, "Scheduled");

        // Concurrent/duplicate claim while DeliveryAttempted must return None
        assert!(db
            .claim_due_reminder_for_delivery_at(&rem.id, now)
            .expect("dup claim")
            .is_none());

        // Simulated toast failure marks Failed and preserves Scheduled status for inspection/retry
        db.mark_reminder_delivery_failed(&rem.id, "Toast API unavailable")
            .expect("mark failed");
        let failed = db.get_reminder(&rem.id).expect("get failed");
        assert_eq!(failed.delivery_state, "Failed");
        assert_eq!(
            failed.last_delivery_error.as_deref(),
            Some("Toast API unavailable")
        );
        assert_eq!(failed.status, "Scheduled");

        // Retry succeeds -> claim again and mark delivered -> Fired + Delivered
        assert!(db
            .claim_due_reminder_for_delivery_at(&rem.id, now)
            .expect("retry claim")
            .is_some());
        let delivered = db
            .mark_reminder_delivered_at(&rem.id, now)
            .expect("mark delivered");
        assert_eq!(delivered.status, "Fired");
        assert_eq!(delivered.delivery_state, "Delivered");

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn legacy_database_migration_preserves_wal_data_and_original() {
        let dir = std::env::temp_dir().join(format!("wednesday_mig_{}", uuid::Uuid::new_v4()));
        let legacy_dir = dir.join("STEPWISE");
        let wed_dir = dir.join("Wednesday");
        std::fs::create_dir_all(&legacy_dir).expect("mkdir");
        let legacy_db_path = legacy_dir.join("stepwise.db");
        let target_db_path = wed_dir.join("wednesday.db");

        // Create legacy DB in WAL mode with a task
        {
            let legacy_db = Database::open(&legacy_db_path).expect("open legacy");
            legacy_db
                .create_task(CreateTaskInput {
                    title: "Legacy Task".into(),
                    description: None,
                    instructions: None,
                    priority: None,
                    status: None,
                    schedule_bucket: None,
                    deadline: None,
                    planned_date: None,
                    estimated_minutes: None,
                    energy_requirement: None,
                    notes: None,
                })
                .expect("create legacy task");
        }

        migrate_legacy_database(&legacy_db_path, &target_db_path).expect("migrate");
        assert!(legacy_db_path.exists());
        assert!(target_db_path.exists());

        let migrated = Database::open(&target_db_path).expect("open migrated");
        let tasks = migrated.list_tasks().expect("list migrated");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].title, "Legacy Task");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn update_and_delete_task_and_subtasks_persist_cleanly() {
        let tmp = std::env::temp_dir().join(format!("wednesday_crud_{}.db", uuid::Uuid::new_v4()));
        let db = Database::open(&tmp).expect("open db");

        let task = db
            .create_task(CreateTaskInput {
                title: "Initial".into(),
                description: None,
                instructions: Some("Step A".into()),
                priority: Some("Low".into()),
                status: None,
                schedule_bucket: None,
                deadline: None,
                planned_date: Some("2026-12-17".into()),
                estimated_minutes: Some(15),
                energy_requirement: Some("Low".into()),
                notes: None,
            })
            .expect("create task");

        let sub = db.add_subtask(&task.id, "Sub 1").expect("add subtask");
        db.update_subtask(&sub.id, "Sub 1 edited")
            .expect("update subtask");
        db.create_reminder(CreateReminderInput {
            task_id: Some(task.id.clone()),
            title: "Task reminder".into(),
            kind: "OneTime".into(),
            trigger_at: "2026-12-18T10:00:00Z".into(),
            recurrence_rule: None,
        })
        .expect("create reminder");

        db.update_task(
            &task.id,
            UpdateTaskInput {
                title: "Updated".into(),
                instructions: "Step B".into(),
                notes: "Task notes".into(),
                priority: "High".into(),
                energy_requirement: "High".into(),
                estimated_minutes: Some(45),
                planned_date: Some("2026-12-18".into()),
            },
        )
        .expect("update task");

        let listed = db.list_tasks().expect("list");
        assert_eq!(listed[0].title, "Updated");
        assert_eq!(listed[0].priority, "High");
        assert_eq!(listed[0].planned_date.as_deref(), Some("2026-12-18"));
        assert_eq!(listed[0].subtasks[0].title, "Sub 1 edited");

        db.delete_subtask(&sub.id).expect("delete subtask");
        assert!(db.list_tasks().expect("list")[0].subtasks.is_empty());

        db.delete_task(&task.id).expect("delete task");
        assert!(db.list_tasks().expect("list").is_empty());
        assert!(db.list_reminders().expect("reminders").is_empty());

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn goals_rewards_and_preferences_persist_across_reopen() {
        let tmp = std::env::temp_dir().join(format!("pace_grp_{}.db", uuid::Uuid::new_v4()));
        {
            let db = Database::open(&tmp).expect("open db");
            let goal = db
                .create_goal(CreateGoalInput {
                    title: "Solve 5 DSA problems".into(),
                    description: "Practice trees and graphs".into(),
                    duration_type: "Weekly".into(),
                    target_value: 5,
                    unit: "problems".into(),
                    start_date: Some("2026-12-14".into()),
                    target_date: Some("2026-12-20".into()),
                })
                .expect("create goal");
            assert!(db.toggle_goal_completed(&goal.id).expect("complete goal"));

            let reward = db
                .create_reward(CreateRewardInput {
                    goal_id: Some(goal.id.clone()),
                    title: "Iced matcha & movie night".into(),
                    description: "Celebrate weekly milestone".into(),
                    budget: "$15".into(),
                    criteria: "Complete 5 DSA problems".into(),
                })
                .expect("create reward");
            assert!(db.toggle_reward_claimed(&reward.id).expect("claim reward"));

            let prefs = AppPreferences {
                theme: "light".into(),
                onboarding_completed: true,
                widget_always_on_top: false,
                widget_x: Some(1200),
                widget_y: Some(650),
                launch_on_startup: true,
            };
            db.set_app_preferences(&prefs).expect("save prefs");
        }

        let reopened = Database::open(&tmp).expect("reopen db");
        let goals = reopened.list_goals().expect("list goals");
        assert_eq!(goals.len(), 1);
        assert_eq!(goals[0].duration_type, "Weekly");
        assert!(goals[0].completed);

        let rewards = reopened.list_rewards().expect("list rewards");
        assert_eq!(rewards.len(), 1);
        assert!(rewards[0].claimed);

        let prefs = reopened.get_app_preferences().expect("get prefs");
        assert_eq!(prefs.theme, "light");
        assert!(prefs.onboarding_completed);
        assert_eq!(prefs.widget_x, Some(1200));

        let _ = std::fs::remove_file(tmp);
    }
}
