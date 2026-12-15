# SYSTEM_REQUIREMENTS.md
# STEPWISE — System Requirements Specification

**Workspace:** Wednesday  
**Application:** STEPWISE  
**Version:** 1.0  
**Target:** Windows 10/11  
**Status:** Initial implementation specification

---

## 1. Product Overview

STEPWISE is a lightweight, offline-first personal desktop scheduler.

It helps users organize responsibilities, understand the next actionable step, manage unfinished tasks, receive reminders and track meaningful progress.

It must not behave like a rigid calendar or conventional productivity platform.

The product must support inconsistent routines, flexible planning and easy recovery after periods of inactivity.

### Primary objective

Create a desktop companion that helps users consistently make progress without enforcing a fixed daily timetable.

### Product principles

1. Progress over perfection.
2. Flexible scheduling over rigid timetables.
3. Actionable tasks over vague to-do entries.
4. Intelligent backlog management over endless pending lists.
5. User-approved priority changes.
6. Minimal resource consumption.
7. Local-first data ownership.
8. No punishment for missed days.

---

## 2. Target Environment

### Operating system

- Windows 10 and Windows 11, subject to current Tauri support.
- Windows desktop application.
- Single-user installation.
- Local database.
- No mandatory internet connection.

### Hardware considerations

The application must be optimized for laptops with limited RAM and CPU resources.

It must coexist with:
- Browsers.
- Development environments.
- Games, including Valorant.
- Other memory-intensive desktop applications.

### Performance objectives

| Metric | Target |
|---|---|
| Idle RAM | 30–60 MB preferred |
| Idle CPU | Near zero |
| Startup | Under 2 seconds target |
| Task operations | Immediate local response |
| Background polling | Minimal |
| Network dependency | None for core functions |
| Critical memory behaviour | Clean process termination |

These targets must be measured on actual Windows hardware. They are not guaranteed framework specifications.

---

## 3. Technology Requirements

### Required stack

- Tauri 2
- Rust
- React
- TypeScript
- Tailwind CSS
- SQLite
- SQLx or rusqlite
- Zustand
- Zod
- Lucide icons

### Windows integrations

- Windows Task Scheduler.
- Native Windows notifications.
- Windows memory-management APIs.
- System tray.
- Windows startup integration.
- Global keyboard shortcuts.

### Architectural restrictions

- No Electron.
- No separate Express backend.
- No mandatory MongoDB.
- No cloud database.
- No mandatory AI API.
- No unnecessary background services.
- No telemetry or advertising.

---

## 4. Core Functional Requirements

### FR-01: Desktop Widget

The application must have an expandable floating desktop widget.

Requirements:
- Draggable.
- Resizable where appropriate.
- Always-on-top option.
- Persistent position.
- System tray.
- Compact and expanded views.
- Global shortcut.
- Startup with Windows.
- Quick task creation.

Compact view must show:
- Current date.
- Next recommended task.
- Upcoming reminder.
- Today's progress.
- Expand control.

### FR-02: Task Management

Tasks must support:

- Title.
- Description.
- Instructions.
- Category.
- Priority.
- Deadline.
- Planned date.
- Estimated duration.
- Energy requirement.
- Subtasks.
- Notes.
- Status.
- Completion history.

Task statuses:

- Inbox.
- Planned.
- In Progress.
- Completed.
- Archived.
- Blocked.

Priority levels:

- Low.
- Medium.
- High.
- Urgent.

Tasks must support missing deadlines and optional scheduling.

### FR-03: Smart Backlog

The backlog engine must evaluate:

- Original priority.
- Deadline proximity.
- Inactivity.
- Postponement history.
- Dependencies.
- Blocked status.
- Recorded progress.

It must generate priority-change suggestions.

Every suggestion must contain:
- Current priority.
- Suggested priority.
- Explanation.
- Supporting conditions.
- Accept action.
- Reject action.
- Reschedule action.

The system must never silently change user-assigned priorities.

Old tasks without deadlines must not automatically become urgent merely because they are old.

### FR-04: Flexible Scheduler

Provide three task groupings:

1. Must Do.
2. Would Like To Do.
3. If I Have Energy.

Support:
- Daily planning.
- Available-time selection.
- Energy selection.
- Flexible rescheduling.
- Deadline tracking.
- Suggested next steps.

Missed tasks must not automatically create an endless chain of future scheduled tasks.

### FR-05: Next-Step Recommendation

Provide a local recommendation engine.

It must select manageable tasks based on:
- Importance.
- Deadlines.
- Available time.
- Energy.
- Dependencies.
- Progress.
- Postponements.

No external AI API is required for the initial implementation.

### FR-06: Reminder Engine

Support:
- One-time reminders.
- Recurring reminders.
- Deadline reminders.
- Follow-up reminders.
- Snoozing.
- Native notifications.

Reminders must work even when the main application has terminated.

Use Windows Task Scheduler to execute a lightweight notification mode.

The notification process must:
1. Read the reminder identifier.
2. Validate reminder state.
3. Read local task information.
4. Display the notification.
5. Record execution.
6. Exit.

Prevent duplicate and cancelled reminders from being displayed.

### FR-07: Progress Tracking

Track:
- Completed tasks.
- Completed subtasks.
- Active days.
- Weekly progress.
- Monthly progress.
- Time spent, when recorded.
- Goal advancement.
- Activity timeline.

Do not make consecutive-day streaks the primary progress measure.

### FR-08: Goals

Support larger goals containing multiple tasks.

Examples:
- Prepare for interviews.
- Learn a new technology.
- Complete a personal project.
- Improve fitness.
- Develop a consistent learning routine.

Goals must show measurable progression through associated tasks.

### FR-09: Weekly Reflection

Provide optional prompts:

- What did I accomplish?
- What was difficult?
- What did I repeatedly postpone?
- What worked?
- What should I improve?

All reflections remain local.

### FR-10: Resource Guardian

Monitor:
- System-wide available RAM.
- Memory pressure.
- STEPWISE working set.
- STEPWISE private memory.

Implement three states:

**Normal**
- Full widget.

**Low Memory**
- Hide unnecessary animations.
- Stop unnecessary refreshes.
- Reduce background operations.

**Critical Memory**
- Persist data.
- Verify reminder registration.
- Close the main application.
- Terminate the process cleanly.

Suggested initial thresholds:
- Above 4 GB available: Normal.
- 2–4 GB available: Low Memory.
- Below 2 GB available: Critical evaluation.

Use sustained-pressure checks, configurable thresholds and hysteresis.

Do not terminate unrelated applications.

### FR-11: Gaming Mode

Support both automatic and manual activation.

Automatic detection:
- System memory pressure.
- High resource usage.
- Optional known game process detection.

Gaming Mode must:
- Hide the widget.
- Disable animations.
- Stop unnecessary background updates.
- Preserve reminder functionality.
- Avoid competing with games for resources.

Manual activation must be available from the widget and system tray.

### FR-12: Local Data Management

Support:
- SQLite persistence.
- Automatic local backups.
- Manual backup.
- Restore.
- JSON or CSV export where appropriate.
- Database migrations.
- Crash recovery.

Never automatically delete historical completed tasks.

---

## 5. User Experience Requirements

The application must have a calm, minimal and modern visual identity.

### Visual direction

- Charcoal dark theme.
- Warm cream light theme.
- Muted green accent.
- Neutral surfaces.
- Rounded components.
- Compact typography.
- Minimal animations.
- Clear information hierarchy.

### Main sections

1. Home.
2. Tasks.
3. Backlog.
4. Scheduler.
5. Goals.
6. Progress.
7. Settings.

### Interaction principles

- Quick task creation.
- Minimal navigation.
- Clear next-step recommendation.
- Nonjudgmental messaging.
- No forced daily planning.
- No unnecessary notifications.
- Easy task rescheduling.

---

## 6. Data Architecture

Required database entities:

- Tasks.
- Subtasks.
- Categories.
- Goals.
- Goal-task relationships.
- Reminders.
- Activity logs.
- Reflections.
- Settings.
- Priority suggestions.
- Priority decision history.

Use UUID identifiers, UTC timestamps internally, local timezone display and transactional writes.

Use database migrations from the beginning.

---

## 7. Reliability Requirements

The application must:

- Recover from crashes.
- Preserve pending changes.
- Prevent duplicate reminders.
- Maintain database consistency.
- Restore widget state.
- Reconcile scheduled reminders on startup.
- Preserve progress history.
- Support safe application termination.
- Support clean uninstall.

Critical-memory termination must never interrupt an active database transaction.

---

## 8. Security and Privacy

- Local-first storage.
- No mandatory authentication.
- No telemetry.
- No advertising.
- No external AI processing.
- No collection of personal information.
- Least-privilege Windows integration.
- Safe handling of database files.
- Explicit permission for optional integrations.

---

## 9. Acceptance Criteria

The initial stable release must satisfy the following:

1. The desktop widget launches and remains usable.
2. Tasks and subtasks persist across restarts.
3. Priority suggestions explain their reasoning.
4. Users control all priority changes.
5. Daily planning remains flexible.
6. Progress history is preserved.
7. Reminders work with the main process terminated.
8. Gaming Mode works both manually and automatically.
9. Critical memory pressure triggers safe termination.
10. The application can be relaunched without data loss.
11. Backups can be restored.
12. RAM and CPU usage are measured and documented.
13. Installation and uninstallation work correctly.

---

## 10. Scope Restrictions

Do not implement the following in the initial release:

- Mandatory AI assistant.
- Cloud synchronization.
- Multi-user accounts.
- Team collaboration.
- Social features.
- Complex calendar integrations.
- Subscription features.
- Unnecessary gamification.

Future enhancements must not compromise the lightweight architecture.

---

## 11. Product Success Criteria

STEPWISE succeeds when it becomes a reliable, low-resource desktop companion that:

- Keeps important tasks visible.
- Makes the next action clear.
- Prevents backlog accumulation.
- Helps users return after inconsistent periods.
- Preserves a record of genuine progress.
- Consumes minimal system resources.

**The product must help the user take the next step, not demand a perfect schedule.**