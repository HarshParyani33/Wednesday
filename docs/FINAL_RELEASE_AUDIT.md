# FINAL_RELEASE_AUDIT.md
# Wednesday — Final Release & Hardening Audit

**Audit Date:** 2026-12-17  
**Workspace:** `H:\StepWise`  
**Branch:** `main`  
**Official Product Name:** Wednesday  

---

## 1. Executive Summary

This audit covers the final reliability, data-integrity, Windows integration, security, and branding hardening pass for **Wednesday**. All automated frontend checks, Rust `clippy` (`--all-targets --all-features -- -D warnings`), 12 Rust unit/integration tests, production Vite build, `npm audit --omit=dev` (0 vulnerabilities), and headless Windows CLI `--notify` + `schtasks.exe` integration tests **PASS**. Interactive GUI window behaviors (live tray clicks, native file dialog UI interaction, live Valorant process launch/exit, and NSIS/MSI installer execution) were **NOT VERIFIED** in this headless session and are explicitly listed below.

---

## 2. Issues Discovered, Root Causes & Fixes Implemented

| # | Issue | Root Cause | Fix Implemented | Status |
|---|---|---|---|---|
| 1 | Silent Task Scheduler failures | `create_reminder`, `snooze_reminder`, `cancel_reminder`, and `reconcile_all_reminders` used `let _ =` on `schtasks` results | Added `ReminderScheduler` trait, durable `sync_state`/`last_sync_error` columns (`0002_reminder_sync_and_delivery.sql`), rollback + `SyncFailed` fallback, and isolated per-reminder `ReconcileReport` | **PASS** |
| 2 | Locale-dependent `schtasks /SD` failure | Hardcoded `MM/DD/YYYY` failed on `dd-MMM-yy` locales; UTF-8 XML failed MSXML encoding switch | Switched to `schtasks /Create /F /TN Wednesday_Reminder_<id> /XML` with **UTF-16 LE BOM** (`encoding="UTF-16"`) and ISO-8601 `StartBoundary` | **PASS** |
| 3 | Early reminder execution | `fire_reminder_if_due()` did not compare `trigger_at` against current UTC time | Replaced with 3-step delivery lifecycle (`claim_due_reminder_for_delivery_at` → toast → `mark_reminder_delivered_at` / `mark_reminder_delivery_failed`), rejecting `trigger_dt > now` | **PASS** |
| 4 | Unsafe legacy DB copy | `std::fs::copy` ignored SQLite `-wal`/`-shm` files, silently ignored errors, and skipped integrity checks | Implemented `migrate_legacy_database()` using `PRAGMA wal_checkpoint(TRUNCATE)` + `rusqlite::backup::Backup` to `.migrating` + `PRAGMA integrity_check` + atomic rename | **PASS** |
| 5 | Manual backup path input | Settings used a plain text input for backup restore without native file picker or confirmation | Integrated `@tauri-apps/plugin-dialog` (`dialog:allow-open`), `.db` filter, selected filename display, and explicit `Confirm Restore` step | **PASS** |
| 6 | Premature `Fired` marking on toast failure | `--notify` marked reminders `Fired` before calling `show_native_notification` and swallowed errors | Claim sets `DeliveryAttempted`; toast failure marks `delivery_state = 'Failed'` + logs to `wednesday.log` + exits `1`; success marks `Fired`/`Delivered` or advances `Recurring` | **PASS** |
| 7 | Residual `STEPWISE` branding | `AGENTS.md` and `capabilities/default.json` still had `STEPWISE` product text | Updated `AGENTS.md`, `capabilities/default.json`, `Cargo.toml`, `tauri.conf.json`, `package.json`, `index.html`, and UI to **Wednesday** while keeping legacy data/env compatibility | **PASS** |

---

## 3. Verification Results

### Automated Frontend & Security Checks
| Check | Status | Observed Output |
|---|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** | 0 errors |
| `npm run lint` (`eslint .`) | **PASS** | 0 errors, 0 warnings |
| `npm run format:check` (`prettier --check .`) | **PASS** | All matched files formatted |
| `npm run test` (`vitest run`) | **PASS** | 2 test files, 4 tests passed |
| `npm run build` (`vite build`) | **PASS** | `dist/assets/index-BT6DEnV8.js` (`298.15 kB`, `86.36 kB` gzip) |
| `npm audit --omit=dev` | **PASS** | `found 0 vulnerabilities` (`zod@^4.6.7`) |
| `npm audit` (incl. devDependencies) | **PASS** (dev-only advisories noted) | 6 moderate/critical advisories in dev-only `esbuild`/`vitest` chain (`vitest 5.x` major bump) |

### Automated Rust Checks
| Check | Status | Observed Output |
|---|---|---|
| `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | **PASS** | Exit code `0` |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings` | **PASS** | Exit code `0` (0 warnings) |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **PASS** | **12/12 tests passed** (`backlog`, `guardian`, `db`, `commands` failure-path & reconciliation, `windows::tests::windows_task_scheduler_registers_and_cancels_xml_task`) |
| `cargo build --manifest-path src-tauri/Cargo.toml` | **PASS** | Built `wednesday.exe` |
| `cargo audit` | **NOT VERIFIED** | `cargo-audit` binary is not installed in environment |

### Windows Integration Results
| Check | Status | Details |
|---|---|---|
| Windows Task Scheduler XML registration & cancellation | **PASS** | Executed real `schtasks /Create /XML` (UTF-16 LE BOM) and `schtasks /Delete` via `cargo test` |
| Headless `--notify` early-fire, due, duplicate & weekly recurrence | **PASS** | Executed `wednesday.exe --notify` against isolated `WEDNESDAY_DATA_DIR`: future stayed `Scheduled`, due became `Fired`/`Delivered`, duplicate did not re-fire, weekly advanced to `2026-12-23T00:00:00+00:00` |
| Legacy WAL migration (`STEPWISE/stepwise.db` → `Wednesday/wednesday.db`) | **PASS** | Verified via `legacy_database_migration_preserves_wal_data_and_original` |
| SQLite backup & restore validation | **PASS** | Verified via `backup_restore_rejects_arbitrary_files_and_restores_valid_backup` |
| Interactive GUI window, tray menu, native file picker, live Valorant Gaming Mode, NSIS/MSI installer & uninstall | **NOT VERIFIED** | Requires interactive Windows desktop session (`npm run tauri dev` / `npm run tauri build`) |

---

## 4. Remaining Limitations & Known Risks

1. **Windows Toast Delivery Guarantee:** WinRT `ToastNotificationManager::Show` confirms handoff to the Windows Notification platform, not whether the user visually saw or dismissed the toast (e.g., Focus Assist / Quiet Hours).
2. **Dev-Only `npm audit` Advisories:** `esbuild`/`@vitest/mocker` dev dependencies have moderate advisories requiring a breaking `vitest 5.x` upgrade; production bundle (`--omit=dev`) has 0 vulnerabilities.
3. **Interactive GUI Verification Pending:** Live WebView2 RAM/CPU profiling, tray interaction, native file dialog UX, and NSIS/MSI install/uninstall must be run manually in a desktop session.

---

## 5. Release Readiness Verdict

- **Core Backend, Data Integrity, Scheduler & Build Gates:** **PASS**
- **Full End-User Desktop Release Sign-Off:** **NOT VERIFIED** (pending interactive GUI + NSIS/MSI installer verification in a Windows desktop session)
