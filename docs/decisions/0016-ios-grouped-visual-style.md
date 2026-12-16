# 0016 — iOS grouped visual style

## Context

Forja is used on an iPhone, one-handed, in a gym. A review against Apple's Human Interface Guidelines
(2026-12-16) found the layout sound but the finish weak:

- Cards, inputs, set numbers and secondary buttons all had a 1 px outline, so nothing stood out.
- The blue accent was used in light mode only. Dark mode selected days in white, so the brand changed with
  the theme.
- Sign out and the EN/ES switch sat in the header of every page, although both are rarely used.
- Back navigation looked different on the entry page and the workout page.
- The Reps column moved from card to card on the workout page.
- The interface used Geist at 16 px. Apple recommends the system font on the web and a 17 px body size.

The owner saw a preview build (branch `design/apple-review`) on a phone and approved it on 2026-12-16.

## Decision

Adopt an iOS "grouped" look and keep Forja's identity: navy ink, the metallic logo with the Geist wordmark,
and the W/F set tiles.

- **One accent in both themes**: the steel blue of the logo. It is used for the primary button, the selected
  or today's day, links and text buttons.
  - Light: `#2155d9`, with white text at 6.2:1.
  - Dark: a `#2f62e6` fill with white text at 5.2:1, and `#8aa8ff` text on `#1c1c1e` at 7.4:1.
- **Surfaces instead of strokes.**
  - Light: the page is `#f2f2f7` and cards are `#ffffff`. Dark: the page is `#000000` and cards are `#1c1c1e`.
  - Cards, sheets and secondary buttons have no border. Secondary buttons, segmented-control tracks and
    set-number tiles use a tinted fill.
  - **Text fields keep their 1 px edge.** A control needs a visible boundary of at least 3:1, and fills alone
    do not give it.
- **Type.**
  - The UI uses the system font stack (SF on Apple devices) with a 17 px body. Geist remains only on the
    "Forja" wordmark.
  - The scale, all in rem so browser text zoom keeps working:

    | Use | Size |
    |---|---|
    | Home title | 34 px |
    | Other page titles | 28 px |
    | Exercise and row titles | 17 px semibold |
    | Secondary text | 15 px |
    | Column headers | 13 px, sentence case |

  - Inputs stay at 16 px or larger, so iOS does not zoom into them.
  - This **replaces the type sizes of [0012](0012-compact-workout-layout.md)**: its 22–24 / 16–18 / 13–14 px.
    0012's spacing, set-row density and wrapping rules stay.
- **Header.** The logo and wordmark link home. One account button ("Account and language") opens a sheet with
  the language switch, Sign out and Done. This sheet is the interim home for these controls until the
  Settings tab in PLAN exists. Before, the header itself held them, because Settings was not designed
  (0005).
- **Navigation.** The workout page has a plain accent back link, "‹ History", whose accessible name is
  "Back to history". The entry page has a plain chevron. Every exercise table on the workout page uses the
  same column widths, with reps right-aligned.
- **Floating bars.** The bottom "Log workout" and "Save workout" bars are the only translucent surface in the
  app. A frosted material marks them as a layer that floats above the content.
  - They become solid when the browser has no `backdrop-filter`, when the browser reports Increase Contrast
    (`prefers-contrast: more`), and when it reports Reduce Transparency (`prefers-reduced-transparency`).
  - Safari on iPhone does not report the last one yet. On iPhone, only Increase Contrast makes the bar solid.
  - Text over the bar stays at 4.5:1 or more either way, because the bar is 78% page colour.
- **States are never colour alone.**
  - The selected option of a segmented control (kg/lb, language) has a 2 px accent ring and semibold text.
  - Today in the week strip has an accent ring when it is not the selected day.
- **Set inputs stay 44 px tall.** Other fields are 48 px tall, but the set inputs keep 0012's density.

Not taken:

- A full Apple palette: pure black ink and system blue `#007aff`. White text on system blue is only 4.0:1,
  and it would lose the navy brand.
- Filled text fields without an edge, for the boundary reason above.

## Consequences

| Owner / package | Implementation handoff |
|---|---|
| frontend-dev / apps/web | Tokens in `globals.css` (`fill`, `thumb`, `tint` are new); the type tokens `large-title`, `page-title`, `item-title`, `meta`, `footnote` (all registered in tailwind-merge); `AccountMenu`; `.material-bar`. New screens use these tokens and no borders on cards. |
| test-engineer / e2e | Sign out and in-app language changes go through `e2e/support/account.ts`. The 200% text tests check the account button and the sheet. |
| backend-dev, domain-dev | Visual change only. |
| orchestrator / docs | ARCHITECTURE 4.2 and 4.4 point here, and 0012 carries a superseded note. The token table in `docs/assets/m3-pages/README.md` (Codex) still lists the M3 values and needs a refresh. |
