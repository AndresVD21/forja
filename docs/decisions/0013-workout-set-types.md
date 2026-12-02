# 0013 — Workout set types

## Context

Workout sets currently use a boolean failure flag. The owner wants to classify consecutive
rows as warm-up, normal or to failure and asked for a visible cue on the set number.
[0004](0004-m3-page-designs.md) defines the existing details sheet and its draft Undo.

## Decision

- Tap the set number to open the existing details sheet. The button's accessible name includes
  its number, exercise and current type. Move the old ellipsis entry point to this button.
  Show neutral numbers for normal sets, amber with W (Spanish C) for warm-up and red with F for
  failure. Keep the actual number alongside the marker. Saved detail uses the same markings as
  read-only content and exposes the full type in text to screen readers.
- Replace the failure switch with a single radio group, **Warm-up / Calentamiento**,
  **Normal / Normal**, **To failure / Al fallo**. New manually added rows start Normal. Type
  selection changes the draft immediately. Done closes the sheet and returns focus to the row.
  Unit-change preview, per-row units, delete and persistent Undo follow 0004. Undo restores
  the set type along with values and position. Type alone never makes an empty row saveable.
- Retain exercise-level failure shortcuts in the exercise options, with wording that makes
  their scope clear. Mark working sets to failure affects current Normal rows and leaves
  Warm-up rows alone. Clear failure marks changes current Failure rows to Normal. Both leave
  deleted snapshots intact.
- Store one type (`warm_up`, `normal`, `failure`) on each saved set. Keep the plan-week failure
  boolean, which describes a planned week. Vercel runs migrations before the new app serves
  traffic, so the previous app can still read and write during rollout. Use two append-only
  migration releases.
  - **Expand.** Add the set type column. Backfill historical true as Failure and false as
    Normal. Keep `workout_sets.to_failure` readable and writable during the rollout.
    Maintain compatibility in both directions so writes by the old app still get the correct
    set type and the legacy flag remains valid for writes by the new app.
  - **Contract.** In a later release, once all serving and rollback versions can operate
    without the legacy workout-set flag, drop `workout_sets.to_failure`. The set type becomes
    the single stored classification.
- Keep warm-ups in the workout record. Exclude them from representative Last time weights and
  progression inputs. A warm-up-only workout does not displace the last eligible working sets
  within the existing location-first order. Actual Failure sets remain eligible for the
  failure-based proposal. The set type never changes that row's reps, weight or unit.

One choice represents the three mutually exclusive values directly. Two switches would need
rules for clearing one when the other is selected. See the [paired boards](../assets/post-m3/workout-routines/README.md).

This change ships before M4, the six-week plan.

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| frontend-dev / apps/web | Reuse the details sheet and draft mechanics with a set-number trigger, type selector, localized markers and working-set bulk actions. Round-trip type through create, edit, details, draft recovery and deletion Undo. |
| backend-dev / apps/web actions and packages/db | Add and backfill the set type through the expand and contract releases. Validate the type in owner-scoped writes and reads. Ensure source lookup can skip warm-up-only records. |
| domain-dev / packages/core | Define the type and shared eligibility rules for representative weights and proposals. Preserve the plan-week intent and formulas. |
| test-engineer / apps/web, packages/core, packages/db and e2e | Cover migration and old writes during the expand rollout, type exclusivity, mixed units, warm-up-only history, proposal selection, bulk actions, repeated Undo and both locales and themes. |
| orchestrator / docs | Agree on the set contract and deployment sequence before parallel implementation. Carry the selection rules into M4. |
