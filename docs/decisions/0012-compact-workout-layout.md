# 0012 — Compact workout layout

## Context

The owner asked to fit more workout information on a phone, pointing to Hevy's compact headers
and set rows. Forja's reference layout in [0004](0004-m3-page-designs.md) uses larger headings
and retains 44 px touch targets. The density change applies to the workout and routine flows.

## Decision

Use Forja's Geist typography and existing light and dark surfaces. Start with 22–24 px page
titles, 16–18 px exercise names, and 13–14 px column labels and secondary text. Keep editable
inputs at 16 px and interactive targets at least 44 × 44 px. Tighten spacing between headings,
fields and cards, and use a 4 px gap between set rows. Let long names and Spanish labels wrap
without clipping. Preserve zoom, visible focus and bottom clearance for the sticky action.

Compared with shrinking all text and controls, reducing the space above and between controls
recovers vertical space while keeping the logging controls usable one-handed.

See the [paired boards](../assets/post-m3/workout-routines/README.md).

> **Superseded in part (2026-12-16):** the Geist typeface and the type sizes above are replaced by
> [0016](0016-ios-grouped-visual-style.md) (system font, 17 px body). The spacing, row density and wrapping rules stay.

This change ships before M4, the six-week plan.

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| frontend-dev / apps/web | Apply the compact hierarchy to workout entry, edit and detail, and use it for the routine builder. Reuse semantic theme tokens and existing components. |
| backend-dev / apps/web actions and packages/db | Visual change only. |
| domain-dev / packages/core | Visual change only. |
| test-engineer / apps/web and e2e | Compare complete set rows visible at the same phone viewport before and after. Check 44 px targets, long translated labels, zoom, keyboard visibility and both themes. |
| orchestrator / docs | Schedule this as a frontend change. Coordinate the set-number button with decision 0013. |
