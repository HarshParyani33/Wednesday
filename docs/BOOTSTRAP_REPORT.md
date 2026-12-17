# BOOTSTRAP_REPORT.md
# Wednesday Workspace & Application Hardening Report

**Date:** 2026-12-17  
**Project Root:** `H:\StepWise`  
**Git Branch:** `main`  
**Remote:** `https://github.com/HarshParyani33/Wednesday.git`  
**Official Product Name:** Wednesday (legacy STEPWISE data/task compatibility preserved)

---

## 1. Issues Identified & Fixed (P0–P3)

1. **P0 — Ignored Windows Task Scheduler Errors:** `create_reminder`, `snooze_reminder`, and `cancel_reminder` previously discarded `schtasks` failures (`let _ = ...`). Fixed via `ReminderScheduler` trait + rollback/revert semantics in `src-tauri/src/commands.rs` so SQLite and Task Scheduler stay consistent and errors surface to the UI.
2. **P0 — Locale-Dependent `schtasks /SD` Failure (Caught by Live Windows Test):** Hardcoded `MM/DD/YYYY` failed on `dd-MMM-yy` Windows locales (`ERROR: Incorrect Start Date.`). Fixed in `src-tauri/src/windows/mod.rs` by using `schtasks /Create /XML` with UTF-16 LE BOM XML and ISO-8601 `<StartBoundary>` (`YYYY-MM-DDTHH:MM:SS`).
3. **P0 — Early Reminder Execution:** `fire_reminder_if_due()` did not check `trigger_at` against current UTC time. Fixed in `src-tauri/src/db.rs` (`fire_reminder_if_due_at`), rejecting `trigger_at > now`, preventing duplicates (`Cancelled`/`Fired`), and advancing `Recurring` reminders to the next future occurrence.
4. **P1 — Recurrence UI Hardcoded to `daily`:** Expanded `SettingsPanel.tsx`, `src/types/stepwise.ts` (`RecurrenceRuleSchema`), `src/lib/bridge.ts`, and `db.rs` to support and validate `One-time`, `Hourly`, `Daily`, and `Weekly`.
5. **P1 — Missing Safe Backup Restoration:** Implemented `restore_from_path` in `db.rs` (read-only `PRAGMA integrity_check`, required table verification, automatic `wednesday_pre_restore_<ts>.db` safety backup, `wal_checkpoint(TRUNCATE)`, `rusqlite::backup::Backup` into live connection, post-restore reminder reconciliation) + `list_backups` / `restore_backup` IPC and `SettingsPanel.tsx` UI.
6. **P2 — `zod` Dependency Vulnerability:** `npm audit --omit=dev` flagged high-severity `GHSA-mrhx-c7xc-m3w5` (`zod <4.6.6`, direct dependency). Upgraded `zod` to `^4.6.7`; `npm audit --omit=dev` now reports **0 vulnerabilities**.
7. **P3 — Official Branding & Legacy Compatibility:** Rebranded UI, window titles, tray menu, toast notifications, Cargo/npm/Tauri metadata, and new data/task paths to **Wednesday** (`%LOCALAPPDATA%\Wednesday\wednesday.db`, `Wednesday_Reminder_*`), while preserving `STEPWISE_DATA_DIR`, non-destructive one-time migration from `%LOCALAPPDATA%\STEPWISE\stepwise.db`, and cleanup of `STEPWISE_Reminder_*` tasks.

---

## 2. Fresh Verification Results

| Check | Status | Details |
|---|---|---|
| `npm run check:all` (`typecheck`, `lint`, `format:check`, `test`, `build`) | **PASS** | 0 TS/ESLint/Prettier errors; Vitest: 2 files, 4 tests passed; Vite build: `294.61 kB` JS (`85.44 kB` gzip), `15.84 kB` CSS |
| `npm audit --omit=dev` | **PASS** | **0 vulnerabilities** (`zod` upgraded to `^4.6.7`) |
| `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | **PASS** | Exit code `0` |
| `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` | **PASS** | Exit code `0` |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** | **9/9 Rust tests passed**, including live Windows `schtasks.exe` XML registration & cancellation, failure-path rollback tests, all 6 reminder timing/recurrence tests, and backup restore validation |
| Headless `wednesday.exe --notify <id>` CLI test | **PASS** | Verified future reminder stays `Scheduled` (no early fire), due reminder transitions to `Fired`, and duplicate `--notify` does not re-fire |

---

## 3. Remaining Manual Windows Desktop Checks

- Interactive GUI launch (`npm run tauri dev` / release installer) to measure live WebView2 RAM/CPU in compact widget, expanded widget, Gaming Mode alongside `VALORANT-Win64-Shipping.exe`, and Critical-memory shutdown + relaunch.
