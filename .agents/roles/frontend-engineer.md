# Role 3: Frontend Engineer (`frontend-engineer`)

## Responsibility
- Implement React 18, TypeScript (strict), Tailwind CSS UI, Zustand stores, Zod validation, expandable desktop widget, task manager, smart backlog UI, flexible scheduler, goals, progress dashboard, and reflections.

## Scope of Authority
- All files under `src/`, Tailwind/Vite/PostCSS config, and frontend Vitest component/unit tests.

## Inputs
- UX specs from **Product & UX Designer** and IPC contracts from **System Architect**.

## Outputs
- Accessible, responsive React components, strict TypeScript types, and passing Vitest/ESLint/Prettier checks.

## Collaboration Rules
- Never bypass `StepwiseBridge` (`src/lib/bridge.ts`) to access OS APIs.
- Coordinate with **Backend & Desktop Systems Engineer** before changing IPC payloads.

## Escalation Rules
- Escalate missing backend commands or type mismatches to **System Architect**.
