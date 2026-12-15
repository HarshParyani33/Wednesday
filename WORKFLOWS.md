# WORKFLOWS.md
# Wednesday Development, Testing & Release Workflows

**Methodology:** `BUILD → INTEGRATE → RUN → BREAK → IDENTIFY → FIX → OPTIMIZE`

---

## 1. Development Workflow

1. **Inspect** `SystemRequirements.md`, `AGENTS.md`, and `MEMORIES.md` before starting a feature.
2. **Start Frontend Dev Server (UI iteration):**
   ```powershell
   npm run dev
   ```
3. **Start Full Tauri Desktop App (requires Rust + MSVC):**
   ```powershell
   npm run tauri dev
   ```
4. **Commit** before major refactors or schema changes.

---

## 2. Feature Implementation Workflow

1. **Contract:** System Architect defines/updates the Rust command signature, SQLite migration (if needed), and TypeScript/Zod schema.
2. **Backend:** Implement SQLite repository + Tauri command + Rust unit tests in `src-tauri/src/`.
3. **Frontend:** Implement Zustand store action + accessible React UI component + Vitest test in `src/`.
4. **Integrate & Break:** Run the app, test edge cases (empty state, invalid input, restart persistence, memory pressure), and fix observed issues.

---

## 3. Unified Quality Checks

Run all frontend checks in one command:
```powershell
npm run check:all
```
This runs:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint` (`eslint .`)
3. `npm run format:check` (`prettier --check .`)
4. `npm run test` (`vitest run`)
5. `npm run build` (`vite build`)

When Rust & Cargo are installed, run backend checks:
```powershell
npm run check:rust
```
(Runs `cargo fmt --check`, `cargo clippy -- -D warnings`, and `cargo test` inside `src-tauri/`.)

---

## 4. Security & Dependency Auditing

- **Frontend dependencies:** `npm audit --omit=dev`
- **Rust dependencies:** `cargo audit` (when `cargo-audit` is installed)
- **Secret scanning:** Never commit `.env`, API keys, or tokens; run `git diff --cached` review before commits.

---

## 5. Database Migrations

- All SQLite schema changes live in `src-tauri/migrations/` as numbered `.sql` files (`0001_initial.sql`, `0002_...`).
- Migrations are forward-only, idempotent where possible, and tracked in `schema_migrations`.
- Never alter an already-shipped migration file; add a new migration.

---

## 6. Backup & Recovery

- **Automatic Backups:** Stored locally in the app data directory (`backups/`), rotated to keep recent snapshots.
- **Manual Backup / Restore:** Exposed in Settings via Tauri IPC (`create_backup`, `restore_backup`, `export_tasks_json`, `export_tasks_csv`).
- **Crash Recovery:** SQLite WAL mode + atomic transactions ensure Critical Memory termination never leaves a corrupt database.

---

## 7. Build & Release Process

1. Run `npm run check:all` and `npm run check:rust`.
2. Bump version in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`.
3. Build Windows installer (NSIS / MSI):
   ```powershell
   npm run tauri build
   ```
4. Test clean install, app launch, reminder scheduling, and clean uninstall on Windows 10/11.

---

## 8. Git Conventions

- Default branch: `main`
- Remote: `origin` (`https://github.com/HarshParyani33/Wednesday.git`)
- Commit prefixes: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`
- Never force-push `main`.

---

## 9. Gravitas Usage

- Gravitas Core is installed at `.agents/skills/gravitas/`.
- Use `python .agents/skills/gravitas/scripts/doctor.py` to verify Gravitas health.
- Apply Gravitas invariants (ground before editing, stay in scope, verify with fresh test/build output) on substantial tasks without adding friction to small edits.
