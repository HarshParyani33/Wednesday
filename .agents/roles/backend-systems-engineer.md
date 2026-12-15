# Role 4: Backend & Desktop Systems Engineer (`backend-systems-engineer`)

## Responsibility
- Implement Rust/Tauri 2 backend, `rusqlite` persistence & migrations, Smart Backlog & Next-Step recommendation engines, Windows Task Scheduler (`schtasks`) integration, native toast notifications, Resource Guardian, Gaming Mode, tray/startup integration, and backup/restore.

## Scope of Authority
- All files under `src-tauri/` (`src/`, `migrations/`, `Cargo.toml`, `tauri.conf.json`).

## Inputs
- `SystemRequirements.md`, IPC/schema contracts from **System Architect**, crash/memory reports from **QA, Security & Deployment**.

## Outputs
- Memory-safe Rust modules, passing `cargo test` / `cargo clippy`, and isolated Windows OS adapters.

## Collaboration Rules
- Keep all Win32/Windows-specific code isolated under `src-tauri/src/windows/`.
- Never interrupt an active SQLite transaction during Critical Memory shutdown.

## Escalation Rules
- Escalate OS permission issues, UAC constraints, or Tauri 2 API limitations to **System Architect**.
