-- STEPWISE Initial Schema (0001_initial.sql)
-- All identifiers are UUID v4 strings; all timestamps are UTC ISO-8601 strings.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#4E7A5B',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    instructions TEXT NOT NULL DEFAULT '',
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
    status TEXT NOT NULL CHECK (status IN ('Inbox', 'Planned', 'InProgress', 'Completed', 'Archived', 'Blocked')),
    schedule_bucket TEXT CHECK (schedule_bucket IN ('MustDo', 'WouldLikeToDo', 'IfIHaveEnergy')),
    deadline TEXT,
    planned_date TEXT,
    estimated_minutes INTEGER,
    energy_requirement TEXT NOT NULL DEFAULT 'Medium' CHECK (energy_requirement IN ('Low', 'Medium', 'High')),
    notes TEXT NOT NULL DEFAULT '',
    postponement_count INTEGER NOT NULL DEFAULT 0,
    depends_on_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
    time_spent_minutes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS subtasks (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    target_date TEXT,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS goal_tasks (
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    PRIMARY KEY (goal_id, task_id)
);

CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT REFERENCES tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('OneTime', 'Recurring', 'Deadline', 'FollowUp')),
    trigger_at TEXT NOT NULL,
    recurrence_rule TEXT,
    snoozed_until TEXT,
    status TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'Fired', 'Snoozed', 'Cancelled')),
    last_fired_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reflections (
    id TEXT PRIMARY KEY NOT NULL,
    week_start TEXT NOT NULL,
    accomplished TEXT NOT NULL DEFAULT '',
    difficult TEXT NOT NULL DEFAULT '',
    postponed TEXT NOT NULL DEFAULT '',
    worked TEXT NOT NULL DEFAULT '',
    improve TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS priority_suggestions (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    current_priority TEXT NOT NULL,
    suggested_priority TEXT NOT NULL,
    explanation TEXT NOT NULL,
    conditions_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Rejected', 'Rescheduled')),
    created_at TEXT NOT NULL,
    resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS priority_decision_history (
    id TEXT PRIMARY KEY NOT NULL,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    previous_priority TEXT NOT NULL,
    new_priority TEXT NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('Accepted', 'Rejected', 'Rescheduled')),
    reason TEXT NOT NULL,
    decided_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_planned_date ON tasks(planned_date);
CREATE INDEX IF NOT EXISTS idx_reminders_trigger ON reminders(status, trigger_at);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);
