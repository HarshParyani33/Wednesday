# MEMORIES.md
# Wednesday Persistent Project Knowledge

**Last Updated:** 2026-12-17  
**Rule:** Never store secrets, credentials, access tokens, or private keys in this file.

---

## 1. Product Context

- **Product:** **Wednesday** — a lightweight, offline-first Windows 10/11 desktop productivity companion (formerly scaffolded under the working name STEPWISE).
- **Core Philosophy:** Progress over perfection; flexible scheduling (`Must Do`, `Would Like To Do`, `If I Have Energy`); actionable task instructions; user-approved priority suggestions (never silent priority changes); no punishment for missed days; Resource Guardian & Gaming Mode for low-RAM coexistence (e.g., alongside Valorant and dev tools).
- **Source of Truth:** `Readme.md` and `SystemRequirements.md` in `H:\StepWise`.

---

## 2. Environment Discoveries

- **Project Root:** `H:\StepWise` (Git initialized on `main`, remote `origin` → `https://github.com/HarshParyani33/Wednesday.git`).
- **Installed & Working:** Node.js `v24.11.1`, npm `11.6.2`, Python `3.11.9` / `3.14.2`, Git `2.52.0.windows.1`, `winget` `v1.30.320`, Rust `rustc 1.100.1` / `cargo 1.100.1` (`C:\Users\Harsh\.cargo\bin`), Visual Studio 2022 Build Tools.
- **Missing Optional Tools:** `ponytail`, `rtk`, `gh` CLI, and `agy` CLI are not installed on this machine.
- **Gravitas:** Project-scoped Core skill installed at `.agents/skills/gravitas/` and verified via `doctor.py`.

---

## 3. Architectural Knowledge

- **Stack:** Tauri 2 + Rust (`src-tauri/`) + React 18 + TypeScript (strict) + Tailwind CSS + Zustand + Zod (`^4.6.7`) + Lucide icons + SQLite (`rusqlite` with `bundled` + `backup`).
- **Canonical Database Path & Legacy Compatibility:** Both the main Tauri application and headless `--notify <reminder_id>` mode share `canonical_data_dir()` (`%LOCALAPPDATA%\Wednesday\wednesday.db`, overridable via `WEDNESDAY_DATA_DIR` or legacy `STEPWISE_DATA_DIR`). If `%LOCALAPPDATA%\Wednesday\wednesday.db` does not exist and `%LOCALAPPDATA%\STEPWISE\stepwise.db` exists, it is safely copied once without deleting the original.
- **Reminder Scheduling Consistency & Early-Fire Prevention:**
  - `create_reminder`, `snooze_reminder`, and `cancel_reminder` use `ReminderScheduler` (`WindowsReminderScheduler` via `schtasks.exe`) with rollback/revert semantics so SQLite and Windows Task Scheduler never drift on failure.
  - `fire_reminder_if_due_at` rejects early execution (`trigger_at > now`), prevents duplicates (`Cancelled` / `Fired`), and advances `Recurring` reminders (`hourly`, `daily`, `weekly`) to the next future occurrence.
- **Safe Backup Restoration:** `restore_from_path` validates `PRAGMA integrity_check == 'ok'` and required tables (`schema_migrations`, `tasks`, `reminders`), creates an automatic `wednesday_pre_restore_<ts>.db` backup, checkpoints WAL, restores into the live connection, and reconciles scheduled reminders.
- **Resource Guardian:** Independent Rust background thread (`std::thread::spawn` in `src-tauri/src/lib.rs`) sampling `GlobalMemoryStatusEx` / `GetProcessMemoryInfo` and `CreateToolhelp32Snapshot` every `sample_interval_secs` (default 10s), emitting `stepwise://telemetry` only on transitions.

---

## 4. Known Limitations & Unresolved Problems

- Live GUI window RAM/CPU profiling (expanded widget vs compact widget vs Gaming Mode while running `VALORANT-Win64-Shipping.exe`) requires launching the interactive desktop window in a user desktop session (`npm run tauri dev` or release binary).
- `npm audit` (including devDependencies) reports moderate dev-only advisories in `esbuild`/`@vitest/mocker` (`vitest 5.x` major bump); production `npm audit --omit=dev` has **0 vulnerabilities** after upgrading `zod` to `^4.6.7`.

---

## 5. Implementation Status

- **Workspace Foundation:** Complete.
- **Wednesday Application:** Hardened P0–P3 implementation with atomic reminder scheduling, early-fire prevention, `hourly`/`daily`/`weekly` recurrence UI, validated SQLite backup restoration, 0 production npm vulnerabilities, and passing frontend/Rust/Windows CLI integration checks.
