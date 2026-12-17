# MEMORIES.md
# Wednesday Persistent Project Knowledge

**Last Updated:** 2026-12-17  
**Rule:** Never store secrets, credentials, access tokens, or private keys in this file.

---

## 1. Product Context

- **Product:** STEPWISE — a lightweight, offline-first Windows 10/11 desktop productivity companion.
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

- **Stack:** Tauri 2 + Rust (`src-tauri/`) + React 18 + TypeScript (strict) + Tailwind CSS + Zustand + Zod + Lucide icons + SQLite (`rusqlite` with `bundled` + `backup`).
- **Canonical Database Path:** Both the main Tauri application and headless `--notify <reminder_id>` mode share `canonical_data_dir()` (`%LOCALAPPDATA%\STEPWISE\stepwise.db`, or `STEPWISE_DATA_DIR` override for isolated testing). Previously `setup()` used `app.path().app_data_dir()` while `--notify` used `%LOCALAPPDATA%\STEPWISE`, which would have caused a split-brain DB; this is now unified.
- **Resource Guardian:** Independent Rust background thread (`std::thread::spawn` in `src-tauri/src/lib.rs`) sampling `GlobalMemoryStatusEx` / `GetProcessMemoryInfo` and `CreateToolhelp32Snapshot` every `sample_interval_secs` (default 10s, configurable via SQLite `settings`), emitting `stepwise://telemetry` events only on state/gaming-mode transitions. Critical mode reconciles reminders, flushes SQLite WAL, and exits cleanly (`app.exit(0)`).
- **Reminder Lifecycle:** Supports OneTime, Recurring (`hourly`, `daily`, `weekly`), Deadline, FollowUp, Snooze, and Cancel, backed by SQLite + Windows Task Scheduler (`schtasks.exe`) + PowerShell WinRT toast notifications.

---

## 4. Known Limitations & Unresolved Problems

- `npm audit --omit=dev` flags 1 high-severity advisory on `zod <4.6.6` (major `4.x` upgrade available).
- Live GUI window RAM/CPU profiling (expanded widget vs compact widget vs Gaming Mode while running `VALORANT-Win64-Shipping.exe`) requires launching the interactive desktop window in a user desktop session (`npm run tauri dev` or release binary).
- `restore_backup` UI flow (file picker to replace active DB) is not yet exposed in `SettingsPanel.tsx` (SQLite online backup & JSON/CSV export are implemented).

---

## 5. Implementation Status

- **Workspace Foundation:** Complete (Docs, Audit, Gravitas Core, Agent Roles, References, Quality Config).
- **STEPWISE Application:** Connected frontend (`src/`) and Rust/Tauri 2 backend (`src-tauri/`) with 24 IPC commands, independent Resource Guardian & Gaming Mode monitor, full Reminder lifecycle + `--notify` headless mode, SQLite WAL persistence, and passing unit/lint/typecheck/build suites.
