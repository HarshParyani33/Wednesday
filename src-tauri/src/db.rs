use std::path::Path;
use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{params, Connection};

use crate::error::{AppError, AppResult};
use crate::models::{CreateTaskInput, Goal, Reflection, Reminder, Subtask, Task};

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

        let applied: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = '0001_initial')",
            [],
            |row| row.get(0),
        )?;

        if !applied {
            let sql = include_str!("../migrations/0001_initial.sql");
            conn.execute_batch(sql)?;
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params!["0001_initial", Utc::now().to_rfc3339()],
            )?;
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
            "SELECT id, title, description, target_date, archived, created_at, updated_at FROM goals ORDER BY created_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Goal {
                id: r.get(0)?,
                title: r.get(1)?,
                description: r.get(2)?,
                target_date: r.get(3)?,
                archived: r.get::<_, i32>(4)? != 0,
                task_ids: Vec::new(),
                created_at: r.get(5)?,
                updated_at: r.get(6)?,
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
            "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status, last_fired_at, created_at
             FROM reminders ORDER BY trigger_at ASC",
        )?;
        let rows = stmt.query_map([], |r| {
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
            })
        })?;

        let mut reminders = Vec::new();
        for rem in rows {
            reminders.push(rem?);
        }
        Ok(reminders)
    }

    pub fn fire_reminder_if_due(&self, reminder_id: &str) -> AppResult<Option<Reminder>> {
        let now = Utc::now().to_rfc3339();
        let mut conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;

        let tx = conn.transaction()?;
        let reminder: Option<Reminder> = tx
            .query_row(
                "SELECT id, task_id, title, kind, trigger_at, recurrence_rule, snoozed_until, status, last_fired_at, created_at
                 FROM reminders WHERE id = ?1",
                params![reminder_id],
                |r| {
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
                    })
                },
            )
            .ok();

        if let Some(rem) = reminder {
            if rem.status == "Cancelled" || rem.status == "Fired" {
                return Ok(None);
            }
            tx.execute(
                "UPDATE reminders SET status = 'Fired', last_fired_at = ?1 WHERE id = ?2",
                params![now, reminder_id],
            )?;
            tx.commit()?;
            return Ok(Some(rem));
        }

        Ok(None)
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

    pub fn flush(&self) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| AppError::Validation("Database lock poisoned".into()))?;
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
        Ok(())
    }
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
}
