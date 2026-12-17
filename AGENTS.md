# AGENTS.md
# Wednesday Engineering Constitution & Agent Standards

**Workspace:** Wednesday (`H:\StepWise`)  
**Product:** Wednesday (Windows 10/11 Desktop Productivity Companion)  
**Methodology:** `BUILD → INTEGRATE → RUN → BREAK → IDENTIFY → FIX → OPTIMIZE`

---

## 1. Core Engineering Standards

### SOLID Principles
- **Single Responsibility:** Keep UI components, Zustand stores, Rust Tauri commands, SQLite repositories, and Windows OS adapters focused on one clear job. Avoid overengineering simple helpers.
- **Open/Closed:** Extend behavior (e.g., backlog scoring rules, notification triggers, resource policies) via data-driven rules or trait/interface boundaries rather than rewriting core orchestration.
- **Liskov Substitution:** Implementations of persistence or OS-integration traits must honor the same error, nullability, and side-effect contracts.
- **Interface Segregation:** Keep Tauri IPC commands and TypeScript props narrow and task-specific rather than passing monolithic state blobs.
- **Dependency Inversion:** Domain logic (Smart Backlog, Next-Step Recommendation, Resource Guardian state machine) must depend on clean abstractions rather than concrete UI or raw Win32 handle details.

### Coding & Type-Safety Rules
- **TypeScript:** `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess` where practical. Validate IPC boundaries with `zod`.
- **Rust:** Prefer explicit `Result<T, AppError>` over `.unwrap()` / `.expect()` in production paths. Format with `cargo fmt` and lint with `cargo clippy -- -D warnings`.
- **DRY & Modularity:** Share pure domain helpers and formatting utilities; never duplicate business rules between React and Rust without an explicit single source of truth.
- **Minimal Dependencies:** Only add crates or npm packages that directly serve `SystemRequirements.md` and keep RAM/binary footprint small.

---

## 2. Architecture Boundaries

1. **React (`src/`):** Presentation, state orchestration (Zustand), form validation (Zod), accessible UI, and user-facing interactions. **Never** access the filesystem or Windows registry directly from React.
2. **Rust (`src-tauri/src/`):** Native desktop capabilities, SQLite persistence (`rusqlite`), migrations, Resource Guardian, Gaming Mode detection, Windows Task Scheduler integration, native notifications, and tray/window lifecycle.
3. **SQLite:** Single source of truth for persistent user data. All timestamps stored in UTC ISO-8601; UUID v4 identifiers; transactional writes; forward-only SQL migrations from day one.
4. **Windows Isolation:** All `windows` / Win32 API calls and `schtasks` / Registry interactions must live under `src-tauri/src/windows/` behind clean Rust modules so non-OS unit tests can run cleanly.
5. **No Unnecessary Services:** No Electron, no Express/Node backend, no cloud sync, no telemetry, no background polling loops when idle.

---

## 3. Operational & Data-Safety Rules

- **Inspect Before Editing:** Always read target files and their callers before modifying interfaces.
- **No Mocked Production Claims:** Never report mocked or stubbed behavior as implemented production functionality.
- **User-Approved Priorities Only:** The Smart Backlog engine may suggest priority changes with explanations, but must **never** silently mutate user-assigned task priorities.
- **No Punitive Mechanics:** Never auto-delete completed tasks or punish missed days.
- **Safe Shutdown & Resource Guardian:** Critical memory shutdown must flush/commit active SQLite transactions, verify reminder registration, and exit cleanly without touching unrelated processes.
- **Protected History:** Preserve existing `Readme.md` and `SystemRequirements.md`. Do not store secrets, tokens, or private keys in the repository.

---

## 4. Accessibility Standards (WCAG 2.1 AA Baseline)

- Full keyboard navigation (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`) for all interactive controls, widget compact/expanded views, and modals.
- Visible focus indicators (`focus-visible`) on every interactive element.
- Semantic HTML (`button`, `nav`, `main`, `section`, `dialog`) and `aria-label` / `aria-live` announcements for reminders, status updates, and priority suggestions.
- Sufficient color contrast in both Charcoal Dark and Warm Cream Light themes.
- Respect `prefers-reduced-motion` and Resource Guardian / Gaming Mode animation-disable flags.

---

## 5. Production Readiness & Git Conventions

- **Logging & Diagnostics:** Structured local logging with rotation; no sensitive user content in crash summaries.
- **Backup & Recovery:** Automatic + manual SQLite backup/restore and JSON/CSV export.
- **Git Conventions:**
  - Default branch: `main`.
  - Conventional-style concise commit messages (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`).
  - Commit before risky refactors; never force-push `main`.

---

## 6. Specialized Agent Collaboration Rules

Five specialized roles operate in this workspace (defined in `.agents/roles/`):
1. **Product & UX Designer** (`product-ux-designer`)
2. **System Architect** (`system-architect`)
3. **Frontend Engineer** (`frontend-engineer`)
4. **Backend & Desktop Systems Engineer** (`backend-systems-engineer`)
5. **QA, Security & Deployment Engineer** (`qa-security-deployment`)

- **Single Writer per File:** Two agents must never edit the same file concurrently without coordination.
- **Contract First:** Cross-layer IPC changes (`src-tauri` ↔ `src/`) require System Architect alignment on command names and Zod/Serde schemas.
- **Escalation:** Architectural conflicts, data-loss risks, or failing security checks escalate to System Architect and QA/Security before merging.
