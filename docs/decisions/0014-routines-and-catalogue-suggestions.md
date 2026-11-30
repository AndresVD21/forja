# 0014 — Routines and exercise catalogue suggestions

## Context

The owner wants to build a routine once and quickly start workouts with its exercises and
rep targets loaded. They also want shared exercise discovery, technique guidance and a way
for users to contribute. Custom exercises are private under [0004](0004-m3-page-designs.md).
The owner selected explicit suggestions with review.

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
  Technique guidance starts with short, original, reviewed bilingual cues for selected catalogue
  entries. Show a simple unavailable state when no guide exists. No media is required to start.
- Creating a custom exercise still saves it privately and makes it immediately usable.
  An explicit **Suggest to catalogue / Sugerir al catálogo** action previews what will be
  shared before submitting. Include exercise name and the catalogue metadata needed to
  identify and log the movement. Workouts, notes, gym history, routines, rep targets and
  reference weights stay outside the suggestion payload.
- Keep suggestions visible to the submitter and authorized reviewers only while pending.
  Show Pending review, Added to catalogue, Already in catalogue or Declined. Reviewers check
  normalized names and aliases, equipment and load semantics, then approve a new shared entry,
  match an existing one, or decline. Approval publishes a separate shared record or links the
  suggestion to a match. Existing private exercise IDs and their workout/routine references
  stay intact. Handle repeated submissions and concurrent approvals idempotently. Suggestions
  for the same reviewed submission cannot publish duplicates.
- Publishing every custom exercise would grow the library faster and expose typos, duplicates
  and personal exercise names as soon as they are saved. Explicit review keeps the current
  privacy contract and gives contributors a path to improve the shared catalogue.

See the [paired boards](../assets/post-m3/workout-routines/README.md).

### Open implementation decisions

Reviewer identity and authorization, ownership and initial coverage of the bilingual technique
cues, and whether manual logging also has a Confirm column are open. The boards show confirmation
in the routine case. Release order and routine integration with the six-week plan are also open.
See [PLAN section 8](../PLAN.md#open-decisions-for-post-m3-and-m4).

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| frontend-dev / apps/web | Design/build the routine list and editor, filtered multi-select picker, technique view, start and edit flows, and explicit contribution preview and status. Use next-intl and preserve focus and navigation through sheets. |
| backend-dev / apps/web actions and packages/db | Add owner-scoped routine storage and transactional writes. Validate referenced exercise visibility for routine and workout. Add scoped suggestion storage and reviewer-authorized transitions with duplicate protection and sanitized public metadata. Preserve private references. |
| domain-dev / packages/core | Specify and validate ordered routine targets, set confirmation and the distinction between planned and performed sets. Reuse catalogue matching rules and existing weight semantics. |
| test-engineer / apps/web, packages/core, packages/db and e2e | Cover create/edit/start, ordered picker selections, session changes independent of template, unconfirmed sets, existing draft recovery, cross-user isolation, opt-in preview, role checks, approval and duplicate races, both themes and locales. |
| orchestrator / docs | Sequence set types first, then routine contracts and picker. Assign an authorized catalogue reviewer and bilingual exercise-guide owner before enabling contributions. Carry routine/plan integration as a distinct M4 decision. |
