-- 0002_reminder_sync_and_delivery.sql
-- Adds durable Task Scheduler sync tracking and notification delivery lifecycle states.

ALTER TABLE reminders ADD COLUMN sync_state TEXT NOT NULL DEFAULT 'Synced'
    CHECK (sync_state IN ('Synced', 'PendingRegister', 'PendingCancel', 'SyncFailed'));
ALTER TABLE reminders ADD COLUMN last_sync_error TEXT;
ALTER TABLE reminders ADD COLUMN delivery_state TEXT NOT NULL DEFAULT 'Pending'
    CHECK (delivery_state IN ('Pending', 'DeliveryAttempted', 'Delivered', 'Failed'));
ALTER TABLE reminders ADD COLUMN last_delivery_error TEXT;
