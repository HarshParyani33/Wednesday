# DECISIONS.md
# Architecture Decision Records (ADR)

---

## ADR-001: Preserve `H:\StepWise` as Canonical Project Root
- **Date:** 2026-12-15
- **Context:** Initial instructions mentioned `%USERPROFILE%\Downloads\Wednesday`, while the active workspace `H:\StepWise` already contained `Readme.md` and `SystemRequirements.md`.
- **Options Considered:** (A) Create a new folder in Downloads, (B) Use `H:\StepWise` directly.
- **Decision:** Use `H:\StepWise` as the single project root and initialize Git on `main` pointing to `HarshParyani33/Wednesday.git`.
- **Reasoning:** Preserves user source-of-truth files and avoids duplicate workspaces.
- **Consequences:** All docs, `.agents/`, `src/`, `src-tauri/`, and `references/` live in `H:\StepWise`.
- **Status:** Accepted.

---

## ADR-002: Tauri 2 + Rust + React + TypeScript + SQLite Stack
- **Date:** 2026-12-15
- **Context:** STEPWISE targets 30–60 MB idle RAM, < 2s startup, offline-first SQLite persistence, and native Windows integration.
- **Options Considered:** (A) Electron + Node, (B) Tauri 2 + Rust + React/Vite.
- **Decision:** Tauri 2 with Rust backend and React + TypeScript + Tailwind CSS frontend.
- **Reasoning:** Directly required by `SystemRequirements.md`; avoids Chromium/Node runtime overhead per process.
- **Consequences:** Requires Rust toolchain + MSVC Build Tools on build machines.
- **Status:** Accepted.

---

## ADR-003: `rusqlite` (Bundled SQLite) with Forward-Only SQL Migrations
- **Date:** 2026-12-15
- **Context:** Needed deterministic, zero-config local SQLite persistence with transactional safety and minimal binary overhead.
- **Options Considered:** (A) `sqlx` async pool, (B) `rusqlite` with `bundled` feature and explicit migration runner.
- **Decision:** Use `rusqlite` (`bundled`) with a lightweight `schema_migrations` table and embedded SQL migrations.
- **Reasoning:** Simpler synchronous transactional guarantees during Critical Memory shutdown, smaller compile footprint, no external SQLite DLL dependency on Windows.
- **Consequences:** All DB writes run through a mutex-guarded `Database` service in Rust.
- **Status:** Accepted.

---

## ADR-004: Gravitas Core Skill Only (Project-Scoped)
- **Date:** 2026-12-15
- **Context:** Gravitas offers both a Core skill (`npx skills add`) and a Native Antigravity plugin (`agy plugin install`).
- **Options Considered:** (A) Force-install Native plugin without `agy`, (B) Install project-scoped Core skill and verify with `doctor.py`.
- **Decision:** Install project-scoped Core skill at `.agents/skills/gravitas`; defer Native hooks until `agy` CLI is available.
- **Reasoning:** `agy` CLI is not present in the environment; preserves global config and avoids broken hook state.
- **Consequences:** Gravitas operates as workflow guidance without mechanical `PreToolUse` hooks.
- **Status:** Accepted.

---

## ADR-005: Dual-Mode Frontend Store (Tauri IPC + Browser Preview Fallback)
- **Date:** 2026-12-15
- **Context:** Developers and tests need to run and test the React UI both inside Tauri and in standard browser/Vitest environments (including when Rust toolchain isn't installed yet).
- **Options Considered:** (A) Hard-couple UI to `@tauri-apps/api` invoke calls, (B) Abstract persistence behind a `StepwiseBridge` interface with Tauri IPC implementation + in-memory/localStorage fallback for browser/test mode.
- **Decision:** Implement `StepwiseBridge` in `src/lib/bridge.ts` that detects `window.__TAURI_INTERNALS__` and routes to Tauri commands in desktop mode or local storage in browser/test mode.
- **Reasoning:** Enables immediate `npm run dev` / `npm test` verification while keeping Tauri IPC as the real desktop persistence path.
- **Consequences:** Must clearly distinguish browser-fallback tests from native Tauri integration tests.
- **Status:** Accepted.

---

## ADR-006: Unify Main App & `--notify` Database Path via `canonical_data_dir()`
- **Date:** 2026-12-17
- **Context:** Initial scaffold used Tauri's `app.path().app_data_dir()` (`%APPDATA%\com.wednesday.stepwise`) in `setup()`, while headless `--notify` mode used `%LOCALAPPDATA%\STEPWISE`.
- **Options Considered:** (A) Replicate Tauri's Roaming path in `--notify`, (B) Use a single `canonical_data_dir()` (`%LOCALAPPDATA%\STEPWISE`, overridable via `STEPWISE_DATA_DIR`) in both paths.
- **Decision:** Use `canonical_data_dir()` in both `setup()` and `run_notify_mode()`.
- **Reasoning:** Guarantees the main app and Windows Task Scheduler `--notify` process read/write the exact same `stepwise.db` file and allows deterministic CLI testing via `STEPWISE_DATA_DIR`.
- **Consequences:** Local app data lives in `%LOCALAPPDATA%\STEPWISE\stepwise.db`.
- **Status:** Accepted.

---

## ADR-007: Canonical Documentation Naming (`Readme.md` / `SystemRequirements.md`)
- **Date:** 2026-12-17
- **Context:** Workspace docs referenced both `README.md`/`Readme.md` and `SYSTEM_REQUIREMENTS.md`/`SystemRequirements.md`.
- **Decision:** Standardize all workspace documentation references on `Readme.md` and `SystemRequirements.md` (matching the preserved user-provided filenames on disk).
- **Reasoning:** Avoids renaming protected source-of-truth files while keeping cross-references consistent.
- **Status:** Accepted.

---

## ADR-008: Official Product Branding (`Wednesday`) with Non-Destructive Legacy Migration
- **Date:** 2026-12-17
- **Context:** The application was initially scaffolded under the working name `STEPWISE` (`%LOCALAPPDATA%\STEPWISE\stepwise.db`, `STEPWISE_Reminder_*`), while the official product name is **Wednesday**.
- **Decision:** Rebrand all UI, window titles, tray menu, toast notifications, Cargo/npm/Tauri metadata, and new database/task paths to **Wednesday** (`%LOCALAPPDATA%\Wednesday\wednesday.db`, `Wednesday_Reminder_*`), while preserving `STEPWISE_DATA_DIR`, one-time non-destructive copy from `%LOCALAPPDATA%\STEPWISE\stepwise.db`, and cleanup of legacy `STEPWISE_Reminder_*` tasks.
- **Consequences:** Existing users keep all data and reminders without manual steps; new installations use `Wednesday` paths.
- **Status:** Accepted.

---

## ADR-009: Upgrade Direct Dependency `zod` to `^4.6.7`
- **Date:** 2026-12-17
- **Context:** `npm audit --omit=dev` reported high-severity advisory `GHSA-mrhx-c7xc-m3w5` on `zod <4.6.6` (no patched `3.x` release exists).
- **Decision:** Upgrade direct dependency `zod` from `^3.24.1` to `^4.6.7`.
- **Consequences:** Resolves the only production vulnerability (`npm audit --omit=dev` → 0 vulnerabilities) with full schema compatibility.
- **Status:** Accepted.
