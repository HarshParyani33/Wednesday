# Wednesday

**The engineering workspace for STEPWISE.**

Wednesday is the project workspace containing the product requirements, engineering standards, agent definitions, technical decisions, development workflows, tools, skills and references needed to build STEPWISE.

## What are we building?

STEPWISE is a lightweight, offline-first Windows desktop productivity companion.

It is designed to help one person:
- Organize tasks with actionable instructions.
- Manage deadlines and priorities.
- Prevent an endless backlog.
- Plan flexibly without rigid timetables.
- Receive reminders independently of the main application.
- Track actual progress.
- Reduce its own resource consumption when the computer is under memory pressure.
- Enter Gaming Mode when demanding applications are running.

## Product philosophy

**Build fast. Fail fast. Fix fast. Improve continuously.**

We prefer working product functionality and real-world feedback over excessive upfront planning.

We do not compromise on user data integrity, security, or critical application reliability.

## Technology stack

| Component | Technology |
|---|---|
| Desktop framework | Tauri 2 |
| Backend | Rust |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| Database | SQLite |
| State management | Zustand |
| Validation | Zod |
| Platform | Windows 10/11 |

## Workspace documentation

| File | Purpose |
|---|---|
| `README.md` | Project introduction and navigation |
| `SYSTEM_REQUIREMENTS.md` | Product requirements and acceptance criteria |
| `AGENTS.md` | Engineering standards and coding rules |
| `MEMORIES.md` | Persistent project knowledge and context |
| `DECISIONS.md` | Technical decisions and their rationale |
| `WORKFLOWS.md` | Development, testing, debugging and deployment |
| `references/` | Verified technical documentation |

## Specialized engineering roles

The project uses five specialized roles:

1. Product & UX Designer.
2. System Architect.
3. Frontend Engineer.
4. Backend & Desktop Systems Engineer.
5. QA, Security & Deployment Engineer.

Agents must coordinate through documented interfaces, shared decisions and clear task ownership.

## Engineering philosophy

- SOLID principles.
- Separation of concerns.
- Accessibility-first design.
- Production-conscious implementation.
- Local-first data architecture.
- Minimal dependencies.
- Resource-aware engineering.
- Automated testing, linting and type checking.
- Evidence-based completion claims.

## Agent tooling

The workspace should audit and integrate:

- Available Antigravity repositories.
- Installed tools and MCP servers.
- Available skills.
- Ponytail and RTK, if confirmed to be the intended installed tools.
- GRAVITAS from `udaysharmadev/Gravitas`.

Gravitas provides additional reliability guidance and workflow checks for coding agents.

## Development approach

BUILD → INTEGRATE → RUN → BREAK → IDENTIFY → FIX → OPTIMIZE.

Avoid excessive verification gates between individual components. Validate meaningful integrations and prioritize critical data, security and reliability checks.

## Getting started

1. Read `SYSTEM_REQUIREMENTS.md`.
2. Read `AGENTS.md`.
3. Review `MEMORIES.md` and `DECISIONS.md`.
4. Follow `WORKFLOWS.md`.
5. Inspect available skills and tools before implementation.
6. Build the application incrementally.
7. Record important decisions and discoveries.

## Project success

Wednesday is successful when STEPWISE becomes a genuinely useful, lightweight desktop application that helps its user make consistent progress without imposing a rigid routine.

**One step at a time.**