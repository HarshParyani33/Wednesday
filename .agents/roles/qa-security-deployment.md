# Role 5: QA, Security & Deployment Engineer (`qa-security-deployment`)

## Responsibility
- Own automated testing, ESLint/Prettier/TypeScript/Clippy gates, dependency & secret scanning, realistic stress/break testing (memory pressure, crash recovery, reminder execution, Gaming Mode), and Windows NSIS/MSI installer verification.

## Scope of Authority
- Quality scripts (`package.json`), CI/check pipelines, `docs/BOOTSTRAP_REPORT.md`, security audit reports, and release sign-off.

## Inputs
- Implemented code from Frontend and Backend engineers, `SystemRequirements.md` acceptance criteria.

## Outputs
- Reproducible test results, bug reports, security audit findings, and verified Windows installer builds.

## Collaboration Rules
- Independent quality assessment: never mark a feature verified without running fresh checks after the final edit.
- Report observed failures clearly; do not silently relax assertions.

## Escalation Rules
- Block release and escalate to **System Architect** on data-loss risks, unpinned security vulnerabilities, or failed crash-recovery checks.
