# Working with multiple agents

How development, testing and deployment are split between agents, and which model each one runs on.

## Roles

Definitions live in `.claude/agents/`. The model is set in each file's frontmatter and can be changed there.

| Agent | Model | Job | Writes to |
|-------|-------|-----|-----------|
| *orchestrator* (the main session) | Opus | Breaks a milestone into tasks, hands them out, merges results, explains decisions to you | docs, task list, small changes (see below) |
| `scaffolder` | Haiku | Mechanical setup: configs, scripts, CI files, dependency bumps | root, `packages/config`, `.github` |
| `domain-dev` | Sonnet | Pure logic in `packages/core` | `packages/core` |
| `backend-dev` | Sonnet | Schema, migrations, repositories, server actions, auth | `packages/db`, `apps/web/**/actions` |
| `frontend-dev` | Sonnet | Pages, components, styling | `apps/web` (not actions) |
| `test-engineer` | Sonnet | Unit, integration and e2e tests; reports bugs rather than fixing them | `**/*.test.ts`, `e2e` |
| `reviewer` | Opus | Reads the diff for bugs, security (user scoping!), and rule violations; read-only | nothing |
| `release-manager` | Sonnet | Migrations, deploy checks, release notes; never deploys without your OK | `docs/releases` |
| *Codex* (separate tool, opened by the owner) | — | Design decisions and artwork: explores options with the owner, records the outcome, supplies approved visuals | `docs/decisions`, `docs/ARCHITECTURE.md`, `docs/assets` |

**Why these models**: design and review need the strongest reasoning and happen rarely, so they get the
largest models. Implementation is the bulk of the tokens and is well-specified by the time it is handed out,
so it runs on Sonnet. Setup chores need speed, not depth, so Haiku.

The orchestrator's model is whatever the main session runs on; it is not set in a file. It moved from Fable
to Opus on 2026-11-19 because Fable is no longer available on the owner's plan. Nothing else changed:
the reviewer was already on Opus, and every agent file names its own model, so subagents never inherit the
main session's. The reviewer now runs on the same model as the orchestrator, but it still starts with a fresh
context and sees only the diff and the docs, which is what keeps the review independent.

**If a model becomes unavailable**, change this table and the `model:` line in the affected
`.claude/agents/*.md` files in the same pull request, and record the date and reason in this paragraph.

## The loop for one task

```
plan task ─► implement ─► tests ─► review ─► you approve ─► merge ─► preview deploy
(orchestrator) (dev agent) (test-engineer) (reviewer)        (CI)      (Vercel)
```

1. The orchestrator writes a brief: goal, files in scope, acceptance criteria, what *not* to touch.
2. One dev agent implements on its own branch (`feat/<milestone>-<slug>`).
3. `test-engineer` adds or extends tests; failures go back to the dev agent.
4. `reviewer` reads the diff. Findings go back to the dev agent until clean.
5. A pull request is opened. CI runs lint, typecheck, unit, integration, e2e.
6. You read the PR summary (which includes a "what you can learn here" section) and merge.

## Which changes take the full loop

| Change | Who writes it | Who checks it |
|--------|---------------|---------------|
| **Small**: one package, no migration, no sign-in or user-scoping code, no new decision | The orchestrator, code and test together | `reviewer`, then CI |
| **Everything else** | The dev agents and `test-engineer`, as in the loop above | `reviewer`, then CI |

A handoff costs a brief, a cold start and a report. That pays off for a feature, not for a two-line fix. The
review is never skipped: a fresh reader catches what the author can't see. If a small change grows past its
row, it moves to the full loop.

**Milestones with domain rules (M4 first): rules, then slices.**

1. The orchestrator writes the rules as test cases: a table of inputs and expected results, using the owner's
   own examples (60 kg × 12 to failure → 65 kg for 8 reps).
2. The owner approves or corrects the table. Nothing is built before that.
3. The cases become failing tests in `packages/core`, and the work arrives in small pull requests that turn
   them green.

**Visual changes: one critique round.** A fresh agent critiques the screens at phone width, the findings are
fixed, and then the owner gets a preview link. The owner can answer with marked-up screenshots; anything
unmarked stays as it is.

How much each agent tests is capped in `CLAUDE.md` ("How much to test").

## Rules that make parallel work safe

- **One writer per package at a time.** `domain-dev` and `frontend-dev` can run together; two agents in
  `apps/web` cannot.
- **The same rule holds across tools.** Codex and Claude Code never edit the same file at the same time:
  each works on its own branch, and neither touches a file that an open pull request from the other changes.
- **Contracts first.** Types and Zod schemas in `packages/core` are agreed before UI and DB work start in
  parallel, so both sides build against the same shapes.
- **Small pull requests.** One task, one PR, ideally one package.
- **No agent merges, deploys to production, or changes secrets.** Those stay with you.
- **Every PR explains itself**: what changed, why, and which concept from `ARCHITECTURE.md` it applies.

## Two tools, one set of docs

The owner also opens this project in **Codex** to work through design decisions. Claude Code reads
`CLAUDE.md`; Codex reads `AGENTS.md`, which is only a pointer to `CLAUDE.md` plus Codex's own lane, so the
context exists once. The hand-over between the tools is a decision record:

1. Codex and the owner settle a decision; Codex writes `docs/decisions/NNNN-<slug>.md` and updates the
   matching section of `ARCHITECTURE.md`, on a `docs/<slug>` branch, as a pull request.
2. The owner merges it.
3. The orchestrator reads the record's "Consequences" and turns them into tasks for the dev agents.

Artwork follows the same path: Codex delivers approved files in `docs/assets/` (first case: the logo,
[decision 0001](decisions/0001-metallic-barbell-logo.md)); `frontend-dev` copies them into `apps/web` and
wires them in, without redrawing them or imitating them in CSS. A visual change goes back to Codex and the owner.

Codex does not write code, and the Claude agents do not change a decision without a record (rule 13).
`.codex/agents/` mirrors `.claude/agents/`; when a role changes, change both.

## Gates

| Gate | Checked by | Blocks |
|------|-----------|--------|
| Lint + typecheck + unit tests | CI | merge |
| Integration + e2e tests | CI | merge |
| Review pass | `reviewer` | PR being marked ready |
| Human approval | you | merge and production deploy |
