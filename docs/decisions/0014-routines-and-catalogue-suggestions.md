# 0014 — Routines and opt-in catalogue sharing

## Context

The owner wants to build a routine once and quickly start workouts with its exercises and
rep targets loaded. They also want shared exercise discovery, technique guidance and a way
for users to contribute. Custom exercises are private under [0004](0004-m3-page-designs.md).
The owner selected explicit sharing during creation, with immediate publication after a duplicate check.

## Decision

### Routines

- Provide a personal **Routines / Rutinas** list with Create routine, Edit routine and Start
  routine. Save a title, ordered exercise references and ordered set targets per exercise.
  Require at least one exercise and one valid target set per exercise. Target reps and set
  type are editable per row. Support adding, replacing, removing and ordering exercises;
  keyboard-operable move actions are sufficient. Weight targets can wait for a later design.
- Start routine opens the existing workout editor with the exercises and set rows already in
  order. Preload editable target reps and show them as planned until the user confirms a set.
  Actual weight starts blank, with the existing Last time reference separate. Keep planned
  Warm-up as the initial type. A planned Failure row gets a target cue, and actual failure is
  only recorded when explicitly selected. Unconfirmed rows cannot become saved sets. Show a
  clear row confirmation and allow the user to revise or unconfirm it before saving.
  Confirm appears only in workouts started from a routine. Manual logging saves complete
  rows through its existing validation and save flow.
- Use a fresh session draft. The existing unsaved-workout conflict flow offers resuming it or
  explicitly replacing it before starting a different workout. The date defaults to today
  and remains editable. One-session changes never write back to the template. Editing the
  routine changes the next start, while in-progress and saved workouts retain their own data.
  Routines describe one repeatable session and can be used independently of the six-week plan.

### Discover and contribute exercises

- **Add exercises / Agregar ejercicios** opens a searchable picker over shared catalogue entries
  and the signed-in user's private exercises. Reuse names and aliases, offer equipment and
  muscle filters, and let users select several exercises before adding them in selection order.
  Keep the selection while changing filters or opening **How to / Cómo se hace** for an exercise.
  Start technique coverage with the initial catalogue seeded from the owner's logged exercises.
  Research the specific movement and equipment using published exercise guides, then write short
  original cues in English and Spanish. Keep the source alongside the draft. Show an unavailable
  state if no suitable guide exists. No media is required. See the [source examples](../assets/post-m3/workout-routines/technique-references.md).

- Seed the initial catalogue from the distinct exercises already logged under the owner's account.
  Include shared exercise metadata only. Match seeded exercise names and aliases to avoid duplicates.
  Preserve original private exercise IDs and historical references. Workouts, notes, gym history,
  routines, rep targets and reference weights remain private.
- During custom exercise creation, offer an unchecked **Share with catalogue / Compartir con el
  catálogo** control. Show the metadata that will be shared before saving. With sharing off,
  follow the existing private creation flow.
- With sharing on, check the shared catalogue server-side using normalized names and aliases.
  When a match could be a duplicate, show the existing exercise and let the user select it,
  revise the proposed name or save privately where the existing private creation rules allow.
  A matching exercise never creates a second shared entry. With no match, validate and publish the
  new catalogue entry immediately. Run duplicate checking and publication with concurrency
  protection. Use the returned shared exercise in the draft after publishing.
- A human review queue and reviewer roles were considered. Explicit opt-in and an immediate
  duplicate check let users share an exercise in the same flow they use to create it.

See the [paired boards](../assets/post-m3/workout-routines/README.md).

### Release and open questions

Routines, catalogue sharing and technique guidance ship after M4. Technique author/reviewer
assignment and integration between routines and the six-week plan remain open in
[PLAN section 8](../PLAN.md#open-decisions-for-post-m3-and-m4).

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| frontend-dev / apps/web | Design/build the routine list and editor, filtered multi-select picker, technique view, start and edit flows, and explicit sharing preview and duplicate-match state. Use next-intl and preserve focus and navigation through sheets. |
| backend-dev / apps/web actions and packages/db | Add owner-scoped routine storage and transactional writes. Validate referenced exercise visibility for routine and workout. Seed approved metadata from the owner’s distinct logged exercises. Validate and publish opt-in entries atomically with shared name and alias duplicate protection. Preserve private references. |
| domain-dev / packages/core | Specify and validate ordered routine targets, set confirmation and the distinction between planned and performed sets. Reuse catalogue matching rules and existing weight semantics. |
| test-engineer / apps/web, packages/core, packages/db and e2e | Cover create/edit/start, ordered picker selections, session changes independent of template, unconfirmed sets, existing draft recovery, cross-user isolation, opt-in preview, shared name and alias matches, seed scope and concurrent publication, both themes and locales. |
| orchestrator / docs | Sequence set types first, then routine contracts and picker. Schedule routines after M4 and assign bilingual exercise-guide authorship and review. Carry routine/plan integration as a distinct M4 decision. |
