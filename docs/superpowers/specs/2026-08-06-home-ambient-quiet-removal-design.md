# Home ambient-quiet card removal — design record

Grill: **settled**. Design: **settled**. Implemented via TDD, reviewed
(Standards + Spec) before commit. This is a completed record, not a
forward plan — see "Outcome" at the bottom.

## User's original request
Home page has a few glassmorphic components that don't look good / aren't
consistent with Aria's look and feel. Example: "the tab heading has a weird
glassmorphic container." User attached two screenshots:
1. The date + "Good afternoon" header strip (top of Home).
2. The right-hand rail card containing "Goals" and "Recent Notes".

## Facts gathered from the codebase (grounded, not assumed)

- **Exactly one CSS class produces this look**: `.home-ambient-quiet`
  (`src/index.css:219-223`):
  ```css
  .home-ambient-quiet {
    border: 1px solid color-mix(in srgb, var(--border) 52%, transparent);
    border-radius: var(--radius-card);
    background: color-mix(in srgb, var(--bg) 72%, transparent);
  }
  ```
  Translucent background (72% of `--bg`) + translucent border. Not
  `backdrop-filter` (no blur), just alpha-blended flat color — the ambient
  scene behind it (rain-on-glass WebGL shader, `src/components/ambience/`)
  shows through, muddying contrast on both text and the container edge.

- **Exactly two usages, both in `src/views/HomeView.tsx`, both on Home only**:
  - Line 166: `<header className="home-ambient-quiet px-4 py-3">` — wraps the
    date label + "Good afternoon" H1. This is what the user called "the tab
    heading" (Home is a sidebar nav item i.e. a "tab"; this is that tab's
    page heading).
  - Line 387: `<aside data-testid="home-secondary" className="home-ambient-quiet
    min-w-0 space-y-8 p-4">` — wraps `GoalPulse` + `RecentNotesCard`.
  - No other view or component uses this class. Scope is naturally contained
    to `HomeView.tsx` + `index.css`.

- **Existing design-system alternative already used elsewhere on the same
  page**: `Card` component (`src/components/ui/Card.tsx`), variants
  `panel` (`bg-surface` + border), `plain` (transparent), `elevated`
  (`bg-surface-elevated` + border + `shadow-lift`). `HomeView.tsx:186` uses
  `<Card variant="elevated">` for the task list — solid, opaque, no
  translucency, and it's the highest-hierarchy card on the page.

- **Test coverage that pinned the previous class**: `HomeView.test.tsx`
  asserted `header` and the `aside` (`aria-label="Home supporting
  information"`) both had class `home-ambient-quiet`, and that
  `home-task-surface` had `shadow-lift`. Updated as part of this change.

- **Both light and dark theme tokens exist** for `--glass`/`--glass-border`/
  `--bg` (`index.css:70-130`) — verified in both.

- **Ambience is user-toggleable**: `src/stores/ambience.tsx` — mode is
  `"rain" | "off"`, defaults to `"rain"`, persisted to `localStorage`. So
  the fix must read correctly in **4 combinations**: {rain, off} ×
  {light, dark}.

## Audit finding: this was a real, planned, tested feature — not accidental drift

Correcting an earlier working assumption: `.home-ambient-quiet` was not an
ad-hoc improvisation. It was implemented per
`docs/superpowers/plans/2026-08-05-home-theme-ambience-readability.md`
("Home Theme Frame and Ambience Readability Implementation Plan"), Task 2
("Add Home quiet zones around text that sits over rain ambience"),
committed as `fd5ddbe` ("feat: protect Home content from ambient rain",
2026-08-05) via a proper TDD task (failing test → implementation → passing
test → commit).

That plan's stated goal: "preserve rain ambience without allowing it to
compete with Home's orientation and support content" — i.e., a genuine
legibility concern, not decoration for its own sake.

However:
- `DESIGN.md`'s "Home tab contract" section (last touched 2026-07-25, 11
  days *before* this plan shipped) states: "Greeting and daily focus remain
  the open emotional entry; no card surrounds them." / "Goals, Reminders,
  Schedule, and Recent Notes use divided open lists instead of nested
  bordered mini-cards." DESIGN.md was never updated after the plan shipped
  — the two documents have been in unresolved disagreement since 2026-08-05.
- `AmbienceLayer.tsx`'s global scrim (`SCRIM_COLOR`, 42% dark / 38% light,
  full-viewport, sits behind all app content) predates the quiet-zone plan
  by two weeks (`94aed35`, 2026-07-21) — an app-wide legibility answer
  already existed before the per-component treatment was added on top of it.
- `PageHeader` (`PageContainer.tsx:36`, used by every other view — Tasks,
  Notes, Goals, etc.) sits directly on the ambient background with no card,
  border, background, or text-shadow — bare-text-over-ambience is the
  app's one other working, established pattern.
- Most importantly: **the user did not know this component existed and
  does not want it.** Their own words: "The components I don't like were
  introduced without me actually knowing what they were. Therefore, they
  are not in line with what I want." Regardless of how carefully the
  originating plan was executed, the user is the final authority on Aria's
  look and feel, and this is a direct product decision, not a process
  failure to relitigate.

**Decision: revert.** Drop `.home-ambient-quiet` from both call sites,
delete the class, restore bare markup matching pre-`fd5ddbe` code and the
DESIGN.md contract that was already correct. No new legibility mechanism —
the pre-existing global scrim (`AmbienceLayer.tsx`) is the app's answer,
same as every other page.

`docs/superpowers/plans/2026-08-05-home-theme-ambience-readability.md`
Task 2 is marked superseded by this document (see that file); Task 1 of
that plan (native window theme synchronization in `src/stores/theme.tsx`)
is unrelated and unaffected — it stays shipped.

## Grill Q&A (settled)

**Q1 — Scope.** Confirmed exactly 2 usages of `.home-ambient-quiet`
(HomeView.tsx header + aside), nothing else on Home or elsewhere.
→ **Answer: scoped to just these 2 spots.** The global `.glass` utility
(SearchPalette) is explicitly out of scope.

**Q2 — Direction (initial).** Solid opaque surface vs. restyled
translucency (keep the rain visible through the container, fix what reads
as generic iOS-glassmorphism).
→ **Initial answer: restyled translucency.** *(Superseded — see audit
finding above and Q2-final below.)*

**Q3 — Interaction.** Is this visual-only (no behavior change to Today/
Tomorrow tabs, layout, or content)?
→ **Answer: correct, visual-only.** Container styling only.

**Q4 — Verification.** Full 4-way (rain/off × light/dark) screenshot review
with user sign-off before commit, vs. spot-check 1-2 combos and ship once it
matches the design note.
→ **Answer: spot-check 1-2 combos**, no full review round-trip required.

**Q5 — Header/rail differentiation.** Keep both identical or let them
diverge?
→ **Answer: let the design pass decide.** Resolved as moot: neither spot
gets a container, so there's nothing to differentiate.

**Q2 — Direction (final, post-audit).** Presented the DESIGN.md contract
conflict + plan-doc history + global-scrim precedent as a direction-
changing finding.
→ **User's answer: the `.home-ambient-quiet` components were introduced
without their knowledge/approval and are not what they want; DESIGN.md is
authoritative.** Final direction: **no card.**

## Design note (impeccable audit-first pass — final)

**Direction.** Subtractive, not additive: remove `.home-ambient-quiet`
from both call sites in `HomeView.tsx` and delete the class from
`index.css`. This is a revert to the pre-`fd5ddbe` (2026-08-05) markup,
which is also exactly what `DESIGN.md`'s "Home tab contract" already
specifies. No new component, no new CSS, no new visual language — the
fix is bringing the code back into line with the documented and
already-proven-elsewhere pattern (`PageHeader`, used by every other view,
sits directly on the ambient background with zero special treatment).

**Tokens.** None added, none needed. `.home-ambient-quiet`
(`border`/`border-radius`/`background` using `--border`, `--radius-card`,
`--bg`) is deleted outright — a single-purpose class with exactly two,
now-reverted, call sites becomes dead code. No other token in `index.css`
or `@theme`/`@theme inline` changes. `--glass`/`--glass-border` are
untouched — they remain reserved for `SearchPalette` only, per DESIGN.md's
enforced rule, and were never actually consumed by `.home-ambient-quiet`
in the first place (it used `--bg` + `--border` directly, not `--glass`).

**Hierarchy.** Unchanged from the documented contract: "Greeting and
daily focus remain the open emotional entry" (header: no card, serif
H1 stays the emotional anchor) → "The elevated Today's Tasks surface is
Home's single visual anchor" (`Card variant="elevated"` at
`HomeView.tsx:186`, untouched, remains the *only* bordered/filled card on
the page) → "Goals, Reminders, Schedule, and Recent Notes use divided open
lists instead of nested bordered mini-cards" (rail: no card;
`GoalPulse`/`RecentNotesCard` keep their existing internal treatment,
unaffected). Net effect: exactly one card-like surface on Home post-fix,
as documented. Removing the two extra bordered boxes increases the
contrast between "anchor" and "supporting content" — the hierarchy
DESIGN.md specifies, which the Aug 5 plan flattened by giving
header/rail/task-surface three competing container treatments.

**States.** No interactive states involved — both spots are static
containers (a heading and a layout `<aside>`); loading/error states for
content *inside* the rail (`GoalPulse`, `RecentNotesCard`) are owned by
those components and untouched. The only state axis that matters is the
ambience × theme matrix (rain/off × light/dark) — verified as bare
text/layout with no container, already the app's working pattern in these
exact 4 combinations on every other page.

## Constraints carried into implementation

- Touch only `src/index.css` (delete `.home-ambient-quiet`) and
  `src/views/HomeView.tsx` (revert the two `className` values), plus
  `src/views/HomeView.test.tsx` for the corresponding assertion. No new
  dependencies, no new CSS, no new tokens.
- Run `npm run check:design` (DESIGN.md guardrails) and the test suite
  before commit.
- After implementation, run impeccable's mechanical detector against the
  changed files.

## Outcome

- `src/index.css`: `.home-ambient-quiet` deleted.
- `src/views/HomeView.tsx`: header reverted to `className="pt-2"`; aside
  reverted to `className="min-w-0 space-y-8"`.
- `src/views/HomeView.test.tsx`: assertion updated to confirm the class is
  *absent* and the bare classes are present; `home-task-surface` still
  asserted to carry `shadow-lift`.
- `npm run check:design` — all 5 guardrails pass.
- `npx vitest run` — 1035/1036 pass; 1 failure is a pre-existing,
  unrelated `AntiGoalList.test.tsx` timing flake (passes in isolation),
  confirmed unaffected by this change.
- Impeccable `detect.mjs` — 2 findings, both at `src/index.css:471` and
  `:663`, both pre-existing and untouched by this diff.
- Visual spot-check (rain+dark, rain+light) via the Vite dev server
  (`localhost:1420`) confirms bare header/rail text reads cleanly against
  the ambient rain scene in both themes, matching every other page's
  `PageHeader` pattern.
- Two-axis code review (Standards + Spec subagents) run against the diff;
  see review notes folded into this document and into the plan-doc
  supersession note.
