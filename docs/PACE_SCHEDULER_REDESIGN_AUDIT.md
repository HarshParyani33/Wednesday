# PACE — Scheduler Page UX/UI Redesign & Implementation Audit

**Date:** 2026-12-18  
**Scope:** Scheduler workspace (`SchedulerPanel.tsx`), reminder editing (`update_reminder`), planning controls, recurrence configuration, empty states, theme consistency, and test verification.

---

## 1. Problems Identified in the Original Scheduler Page

1. **Sparse, fragmented header & unused space:** No dedicated "Your Schedule" heading, tagline, today/selected-scope indicator, or daily completion summary; large empty areas between cards and reminder form.
2. **Passive planning cards:** Bucket cards (`Must Do`, `Would Like To Do`, `If I Have Energy`) lacked task completion checkboxes, clickable task titles to open details, priority/duration metadata, counts, and actionable empty states (only passive `"No tasks assigned"` text).
3. **Unclear planning controls:** Focus time and energy controls needed explicit labelling (`Estimated focus time`, `Current energy`) and a clear visual link to the recommended next task.
4. **Cramped horizontal reminder form:** Inputs were squeezed onto a single row, used an opaque `15` minutes label or raw datetime-local input without clear local date/time fields, lacked loading/disabled submission guards, and did not explain recurrence units.
5. **Flat reminder list without editing:** Reminders were shown in a single list without structured sections (`Failed Delivery`, `Overdue`, `Upcoming`, `Completed & Cancelled History`), and there was no `update_reminder` command in Rust/SQLite/Zustand to edit an existing reminder.
6. **UTC vs. Local Date mismatch in seed data:** `src/lib/bridge.ts` (`seedInitialData()`) used `now.slice(0, 10)` (UTC date) instead of local calendar date, causing today's seeded tasks to disappear from the `Today` scope after midnight UTC in non-UTC timezones (e.g., IST +05:30).

---

## 2. UI/UX & Backend Changes Made

### Frontend (`src/`)
- **`src/components/SchedulerPanel.tsx`:**
  - **Your Schedule Header:** Displays `"Your Schedule"`, tagline `"Make space for what matters. Plan around your time and energy."`, today's formatted local date, `Today` / `All Open` scope toggle, completion count (`X/Y done`), and a restrained progress bar using `var(--sw-accent)`.
  - **Planning Controls & Best-Fit Card:** Explicit `Estimated focus time` (`10m` / `15m` / `20m` / `30m` / `45m` / `60m`) and `Current energy` (`Low` / `Medium` / `High`) selectors wired directly to `recommendNextTask` (`getRecommendedTask()`), plus a clickable best-fit task link (`openTaskInPanel`).
  - **Interactive Planning Buckets:** `Must Do` (Core commitments), `Would Like To Do` (Meaningful progress if time permits), and `If I Have Energy` (Optional, low-pressure activities) cards with task counts, completion toggle buttons, clickable titles (`openTaskInPanel`), priority + estimated duration metadata, inline bucket-move `<select>`, and intentional empty states with a functional `"Add a task"` button.
  - **Responsive Reminder Creation & Edit Form:** Vertical/grid-responsive layout with **Reminder message**, **Linked task**, **Local date**, **Local time**, and **Recurrence** (`One-time`, `Hourly`, `Daily`, `Weekly`) with explicit unit help text, inline validation alerts, disabled/saving state (`remSaving`) to prevent duplicate submissions, and **Edit** / **Cancel Edit** flow.
  - **Structured Reminder Lifecycle Sections:** Separate sections for **Failed Delivery**, **Overdue**, **Upcoming**, and **Completed & Cancelled History**, each displaying message, formatted local date/time, linked task (clickable), recurrence badge, status/delivery badge, and **Edit**, **Snooze (+15m)**, and **Cancel** actions.
- **`src/types/stepwise.ts`, `src/lib/bridge.ts`, `src/store/useStepwiseStore.ts`:**
  - Added `UpdateReminderInput` type, `StepwiseBridge.updateReminder(reminderId, input)` (validated with `CreateReminderInputSchema`), and `useStepwiseStore.updateReminder` (awaiting backend persistence before updating Zustand/localStorage).
  - Fixed `seedInitialData()` in `src/lib/bridge.ts` to compute local `YYYY-MM-DD` for seeded `plannedDate` and `startDate`.

### Backend (`src-tauri/src/`)
- **`src-tauri/src/models.rs`:** Added `UpdateReminderInput`.
- **`src-tauri/src/db.rs`:** Added `update_reminder` (validates `kind`, RFC3339 `trigger_at`, and `hourly`/`daily`/`weekly` recurrence; resets `snoozed_until`, `status = 'Scheduled'`, `delivery_state = 'Pending'`) and `restore_full_reminder` helper for rollback.
- **`src-tauri/src/commands.rs` & `src-tauri/src/lib.rs`:** Added `update_reminder_with_scheduler` (rolls back SQLite via `restore_full_reminder` if `scheduler.register` fails, or records `SyncFailed`), exposed `#[tauri::command] pub fn update_reminder`, and registered it in `tauri::generate_handler![]`.

---

## 3. Preserved Reminder Reliability

- Windows Task Scheduler XML registration & reconciliation (`reconcile_reminders_with_scheduler`, `reconcile_all_reminders`) preserved.
- Early-fire prevention (`trigger_at <= now` check) and duplicate prevention preserved.
- Delivery lifecycle tracking (`Pending`, `Attempted`, `Delivered`, `Failed`) and `SyncFailed` outbox recovery preserved.
- Atomic-style SQLite rollback on Task Scheduler failure extended to `update_reminder_with_scheduler`.

---

## 4. Tests & Verification Executed

| Check / Suite | Command | Result | Notes |
| --- | --- | --- | --- |
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **PASS** | 0 errors |
| ESLint | `npm run lint` (`eslint .`) | **PASS** | 0 errors (3 pre-existing warnings in `HomeDashboard.tsx`) |
| Prettier | `npm run format:check` | **PASS** | All matched files formatted |
| Vitest | `npm run test` (`vitest run`) | **PASS** | 3 files, 10 tests passed (including 4 new `SchedulerPanel.test.tsx` tests covering buckets, empty states, completion, planning controls, reminder validation/create/edit/cancel, and Carbon dark vs Warm Paper light themes) |
| Vite Production Build | `npm run build` | **PASS** | Built `dist/` cleanly |
| Rust Format | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | **PASS** | Exit code 0 |
| Rust Clippy | `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings` | **PASS** | 0 warnings/errors |
| Rust Unit & Integration Tests | `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** | 14 passed, 0 failed (includes `update_reminder` rollback test) |
| Tauri Release Build | `npm run tauri build -- --no-bundle` | **PASS** | Updated `src-tauri/target/release/pace.exe` and `app/pace.exe` |

---

## 5. Remaining Limitations & Manual Windows Verification

The following real-desktop behaviors were **NOT VERIFIED** interactively in a live Windows GUI session during this automated pass and should be manually checked on Windows:
1. Visual inspection of `app/pace.exe` Scheduler layout at narrow and wide window sizes in both **Carbon & Crisp Emerald** and **Warm Paper & Terracotta** themes.
2. Live Windows Task Scheduler (`schtasks`) creation, edit update, snooze, and cancellation via the updated Scheduler UI.
3. Headless `--notify` toast delivery after creating/editing a reminder in the redesigned UI.
