-- 0003_pace_goals_rewards_and_prefs.sql
-- Extends goals for durations/targets, adds optional rewards table, and indexes.

ALTER TABLE goals ADD COLUMN duration_type TEXT NOT NULL DEFAULT 'Custom'
    CHECK (duration_type IN ('Daily', 'Weekly', 'Monthly', 'Custom'));
ALTER TABLE goals ADD COLUMN target_value INTEGER NOT NULL DEFAULT 1;
ALTER TABLE goals ADD COLUMN unit TEXT NOT NULL DEFAULT 'tasks';
ALTER TABLE goals ADD COLUMN start_date TEXT;
ALTER TABLE goals ADD COLUMN completed INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY NOT NULL,
    goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    budget TEXT NOT NULL DEFAULT '',
    criteria TEXT NOT NULL DEFAULT '',
    claimed INTEGER NOT NULL DEFAULT 0,
    claimed_at TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rewards_goal ON rewards(goal_id);
CREATE INDEX IF NOT EXISTS idx_tasks_completed_at ON tasks(completed_at);
