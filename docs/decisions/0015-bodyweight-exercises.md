# 0015 — Bodyweight exercises

## Context

Dips, push-ups, pull-ups and chin-ups are done with your own body as the load. Sometimes there is extra weight,
such as a belt, a vest or a dumbbell between the feet, but usually there is none. The app has two load modes
(2.9b, [0010](0010-dumbbell-weight-copy.md)): `total` (**Entered weight**) and `per_side` (**Plates per side**).
Today the custom-exercise sheet makes you pick one of them. Every set also needs a weight, so a bodyweight set
can only be logged as `0` under Entered weight. That works, but it is awkward. The history shows "0 kg". Nothing
records that the exercise is a bodyweight one, so M4 would try to propose a weight increase from zero. The
catalogue has no bodyweight exercises.

## Decision

On 2026-12-11 the owner chose:

1. **A third load mode, `bodyweight`**, shown as **Body weight / Peso corporal**. For these exercises the
   weight box holds the **added load only**. Leaving it blank means body weight only, and that is stored as
   `0` in the row's unit. A typed value is extra load (`+10 kg`). Sets keep the shape they have today: one row
   per set, with `weight` + `unit` stored as entered (rules 4 and 5).
2. **Assisted machines are left out.** These are counterweight machines where more weight means less effort.
   For now they are logged as ordinary `total` machine exercises.
3. **No body mass is stored.** Comparisons use the added load first and then reps. `heaviestSet` already
   breaks ties by reps, so "Last time" for a bodyweight-only session is the set with the most reps. Weight
   proposals (Epley or percentage) are **refused** for `bodyweight` exercises: Epley on the added load alone
   would ignore the body, which is most of the load. M4 decides how these exercises progress, for example by
   reps first and then adding load (PLAN section 8, question 17).

Details:

- The **custom-exercise sheet** gets a third radio choice after the other two. It has a short explanation
  that names dips, push-ups and pull-ups and says to leave the weight blank or enter the extra load. As in
  0010, no choice starts selected, and equipment never preselects a mode. Only Plates per side shows the bar
  fields.
- **Equipment** gets a new value, `bodyweight` (**Body weight / Peso corporal**), so catalogue and custom
  exercises can be described honestly instead of as "Other". It is only a description, as before (0004).
- **Entry**: for a `bodyweight` exercise the weight column is labelled as added load. A row with reps and a
  blank weight is a complete set (weight 0). A row with a weight and no reps is still incomplete, and a row
  with neither is still empty. The kg/lb toggle still applies, to the added load.
- **Display** everywhere a set or "Last time" is shown: `0` reads **Body weight** / **Peso corporal**, and a
  value above 0 reads **+10 kg**.
- **Database**: migration 0006 adds the enum value and rewrites the check `exercises_bar_weight_matches_load_mode`
  to read `load_mode = 'per_side'` → bar set, `load_mode <> 'per_side'` → no bar. Postgres refuses to *use* a
  new enum value in the same transaction that added it, and drizzle runs all pending migrations in one
  transaction. Writing the check without naming `'bodyweight'` avoids that. The migration only adds things,
  so no existing row changes, and the previous build keeps working against the new database (it would treat
  a `bodyweight` exercise as Entered weight).
- **Catalogue**: Dips (triceps), Push-up (chest), Pull-up (back) and Chin-up (back), each with equipment
  `bodyweight` and load mode `bodyweight`, plus their Spanish names and common spellings as aliases (rule 12).
  The release's existing catalogue seed step adds them; no user data changes.

Existing exercises the owner logged as `0` under Entered weight stay as they are. Switching an exercise's mode
is not part of this change.

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| domain-dev / packages/core | Add `bodyweight` to `LOAD_MODES` and `bodyweight` to `EQUIPMENT`. `defaultWeightStep` treats it like `total`. `heaviestSet` and `representativeSet` keep comparing the entered number, then reps. `proposeNextWeight` and both strategies throw a `RangeError` for `bodyweight`. |
| backend-dev / packages/db, apps/web/src/server, catalogue JSON | Migration 0006 (enum value + check rewrite, as above), schema check updated to match, the four catalogue entries, and the exercise action refusing a bar weight for any mode except `per_side`. |
| frontend-dev / apps/web | Third choice in the sheet, the optional weight in `readSet` for bodyweight exercises, the added-load column label, and **Body weight** / **+N unit** display in the entry card, set-details sheet and workout detail page, in English and Spanish. |
| test-engineer | Core unit tests, a migration test on PGlite (old rows untouched, the new value accepted, bar refused), draft tests, and an e2e flow: add a bodyweight custom exercise, log blank and weighted sets, see them on the detail page. |
| orchestrator | ARCHITECTURE 2.9b and PLAN updated in the same PR, and question 17 opened for M4. |
