# MEMORIES.md
# Wednesday Persistent Project Knowledge

**Last Updated:** 2026-12-15  
**Rule:** Never store secrets, credentials, access tokens, or private keys in this file.

---

## 1. Product Context

- **Product:** STEPWISE — a lightweight, offline-first Windows 10/11 desktop productivity companion.
- **Core Philosophy:** Progress over perfection; flexible scheduling (`Must Do`, `Would Like To Do`, `If I Have Energy`); actionable task instructions; user-approved priority suggestions (never silent priority changes); no punishment for missed days; Resource Guardian & Gaming Mode for low-RAM coexistence (e.g., alongside Valorant and dev tools).
- **Source of Truth:** `Readme.md` and `SystemRequirements.md` in `H:\StepWise`.

---

## 2. Environment Discoveries

- **Project Root:** `H:\StepWise` (Git initialized on `main`, remote `origin` → `https://github.com/HarshParyani33/Wednesday.git`).
- **Installed & Working:** Node.js `v24.11.1`, npm `11.6.2`, Python `3.11.9` / `3.14.2`, Git `2.52.0.windows.1`, `winget` `v1.30.320`.
- **Missing for Native Tauri Compilation:** `rustc`, `cargo`, `rustup`, `cargo-tauri`, and MSVC C++ Build Tools (`cl.exe`). Frontend TypeScript/React/Vite/Vitest/ESLint work immediately; Rust/Tauri compilation requires installing Rust + VS Build Tools.
- **Missing Optional Tools:** `ponytail`, `rtk`, `gh` CLI, and `agy` CLI are not installed on this machine.
- **Gravitas:** Project-scoped Core skill installed at `.agents/skills/gravitas/` and verified via `doctor.py`.

---

## 3. Architectural Knowledge

- **Stack:** Tauri 2 + Rust (`src-tauri/`) + React 18 + TypeScript (strict) + Tailwind CSS + Zustand + Zod + Lucide icons + SQLite (`rusqlite`).
- **Data Model:** UUID v4 IDs, UTC ISO-8601 timestamps internally, local timezone display in UI, forward-only SQL migrations in `src-tauri/migrations/`.
- **Reminder Execution:** Reminders must fire even when the main app is closed, using Windows Task Scheduler (`schtasks`) launching `stepwise.exe --notify <reminder_id>` (validate state → read task → show Windows toast → record execution → exit).
- **Resource Guardian:** Three states (`Normal` > 4 GB available, `LowMemory` 2–4 GB, `Critical` < 2 GB) with hysteresis and sustained-pressure checks. Critical mode flushes DB, verifies reminder registration, and exits cleanly.

---

## 4. Known Limitations & Unresolved Problems

- Native `cargo check` / `cargo test` / `tauri build` cannot run on this machine until Rust (`rustup`) and Visual Studio C++ Build Tools are installed.
- GitHub push to `https://github.com/HarshParyani33/Wednesday.git` requires valid Git credentials / Git Credential Manager authentication for `HarshParyani33`.

---

## 5. Implementation Status

- **Workspace Foundation:** Initialized (Docs, Audit, Gravitas Core, Agent Roles, References, Quality Config).
- **STEPWISE Application:** Scaffolded with full React + TypeScript + Tailwind UI, Zustand store, Smart Backlog & Next-Step engine, SQLite schema & migrations, and Rust/Tauri 2 backend modules (Task CRUD, Backlog, Scheduler, Reminders, Resource Guardian, Gaming Mode, Backup/Restore).
