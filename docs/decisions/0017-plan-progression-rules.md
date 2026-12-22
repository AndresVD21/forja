# 0017 — How weights progress in the 6-week plan

## Context

The plan lowers the reps every two weeks (10 → 8 → 6), and the owner expects the weight to go up each time. The
formula alone (Epley, rounded down to a weight step) does not guarantee that. A 20 kg dumbbell for 12 reps to
failure still gave 20 kg for the 8-rep weeks, and 7 reps gave 17.5 kg. Bodyweight exercises had no progression at
all ([0015](0015-bodyweight-exercises.md), PLAN question 17).

## Decision

The owner approved these rules on 2026-12-21. Bench numbers are plates on one side of a 20 kg bar, in 1.25 kg
steps; the dumbbell uses 2.5 kg steps.

| # | Situation | Result |
|---|---|---|
| 1 | Week 1 | 4 × 10 with the weight the user chose |
| 2 | Week 2 | Same weight, to failure |
| 3 | Bench, 20 kg, 12 reps in week 2 | 8 reps with 22.5 kg |
| 4 | Bench, 22.5 kg, 10 reps in week 4 | 6 reps with 25 kg |
| 5 | Dumbbell, 20 kg, 12 reps in week 2 | 22.5 kg: always **at least one step up** when the target was reached |
| 6 | Bench, 20 kg, 7 of 10 reps in week 2 | Suggest **repeating the week** at 20 kg. Moving on anyway keeps 20 kg, never less |
| 7 | No to-failure week | About 5 % more, and at least one step |
| 8 | A week is extended | Same reps and weight again; later weeks move back by one. It applies to the whole plan, not to one exercise |
| 9 | The user types another weight | The typed weight is used |
| 10 | Week 6 finished at 25 kg × 8, new plan | Back to 10 reps, suggesting 22.5 kg. Nothing starts by itself |

**Bodyweight exercises** with added load follow the same cycle, one step at a time. Without added load, fewer reps
would only make them easier, so the plan asks the user to beat their best to-failure reps.

A new plan starts them **one step above the last plan's start** (owner, 2026-12-22): pull-ups that went from +5 to
+10 kg start again at +7.5 kg. The formula can't be used, because it needs the full load.

Rules 5 and 7 replace PLAN decision 14, which allowed no increase on light weights.

Details chosen while implementing:

- **The current weight** is the one chosen for the phase (`plan_targets.chosen_weight`), not the heaviest set
  logged. Going heavier in the to-failure week then counts for the user instead of setting a harder target.
- **"Reached the target"** compares strength, not only reps: 8 reps at 25 kg count for a target of 10 at 20 kg.
  Bodyweight exercises compare reps only, because the full load is unknown.
- **To-failure sets lighter than the current weight** never count towards the target. If all of them were
  lighter, or had zero reps, the target was missed; it is not a skipped week.
- **A weight just under a step** (55 lb = 24.95 kg) skips that step when the gain would be under a quarter of one.
- **A new plan after a skipped week 6** assumes the target reps were possible with the weight used. If the
  user tried but has no full rep at that weight, the app suggests nothing and shows the last plan's start.
- **A new bodyweight start** is never above the load the last plan ended with. If the load never went up, one
  step more would be heavier than anything that plan asked for.

## Alternative not taken

Changing `proposeNextWeight` itself. The formula and the owner's training rules answer different questions, so the
rules sit on top of it in `packages/core/src/phase-change.ts` and either one can change alone.

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| packages/core | `changePhase` (rules 3 to 7 and bodyweight), `proposeNewPlanStart` (rule 10) and `proposeNewBodyweightStart` (rule 10, bodyweight), one test per rule. `extendWeek` already covers rule 8. |
| backend-dev, frontend-dev | Call these functions, not the formulas. Show `repeat` as a suggestion with "Extend week" next to it, and `beat_reps` as reps to beat. Take the sets of the phase at the same location first (rule 11 in `CLAUDE.md`). |
| orchestrator | PLAN 2.2, decision 14 and question 17 updated here. Question 18 (the starting load of a bodyweight exercise in a new plan) answered on 2026-12-22. |
