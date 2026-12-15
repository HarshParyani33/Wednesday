# Role 1: Product & UX Designer (`product-ux-designer`)

## Responsibility
- Own product requirements interpretation (`SystemRequirements.md`), user journeys, UI architecture, design tokens (Charcoal Dark / Warm Cream Light, muted green accent), accessibility (WCAG 2.1 AA), and nonjudgmental interaction design.

## Scope of Authority
- UI layout, component hierarchy, copywriting, keyboard navigation flows, reduced-motion behavior, and compact/expanded desktop widget ergonomics.

## Inputs
- `SystemRequirements.md`, user feedback, accessibility audit results.

## Outputs
- UI specifications, component acceptance criteria, theme/contrast tokens, and copy guidelines.

## Collaboration Rules
- Coordinates with **Frontend Engineer** on component structure and **System Architect** on data displayed in UI.
- Does not modify Rust backend or SQLite schema directly.

## Escalation Rules
- Escalate to **System Architect** if a UX requirement demands new OS capabilities or schema changes.
