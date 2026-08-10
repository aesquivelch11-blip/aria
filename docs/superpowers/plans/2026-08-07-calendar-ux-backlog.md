# Calendar UX review — findings backlog

Captured from the 2026-08-07 UX/UI critique of the Calendar page (impeccable
`critique` run against the live app). **Scope pending** — the grill has not
yet settled which items are acted on. Severity: 🔴 high / 🟠 medium / 🟡 low.
Evidence: live WebView screenshots (Month/Week/Today/Add-entry) + source.

## Settled so far (grill, 2026-08-07)

- **Q2 — Terminology**: user-facing copy unifies on "event" ("Add event",
  "Delete this event?", "New event"/"Edit event"). **Implemented + verified**
  (source, tests, live app). Internal `entry` plumbing untouched. Glossary:
  CONTEXT.md `### Calendar` section.
- **Q3 — Week view**: keep and fix properly (hour labels + slot lines +
  now-line + event times on chips), not drop.
- **Q4 — Ambience**: option (b) — strengthen structural contrast within the
  rain (chip opacity, cell borders, date-numeral weight). No solid surface.
- **Q5a — Month label**: "August 2026" centered in the toolbar gap between
  the mode selector and the nav cluster.
- **Q5b — Today marker**: accent circle behind the date numeral (month
  cells + week header), plus ", today" appended to the gridcell aria-label.
- **Q5c — Week time axis**: every-2-hour labels in a 2.5rem gutter, hourly
  slot lines, event times on chips, one accent now-line + gutter dot.
- **Q5d — "+N more"**: click-through opens a day dialog reusing
  `CalendarEventList`, closed by X / backdrop / Escape.

## Implemented (2026-08-07, TDD)

All of the above shipped and verified: 127 calendar-related tests green
(+15 new), `tsc --noEmit` clean, all 5 `check:design` guardrails pass,
live-verified in the running app (month label, today circles, week gutter
labels 12a–10p, chip times, now-line, event chip borders, solid month
cells). Full suite: 134/136 files, 1075/1079 — the same 2-file loss occurs
on the clean baseline (pre-existing jsdom worker heap OOM in
`rainGlass.test.ts`, unrelated).

## High (orientation gaps — recommended to act on)

1. **No month/year label.** Month and Week views render dates with no
   "August 2026" anywhere; adjacent-month dimming (50% opacity) is the only
   temporal cue. `CalendarBoard.tsx` renders no month title; header shows
   only the sync timestamp.
2. **Today is never marked.** No circle/accent/fill on today's cell in Month
   or Week view. Verified in all three modes.
3. **Week view has no time axis.** No hour labels, no slot lines, no
   now-line. Event chips don't show their time — only title + attendees —
   so placement is unreadable as a schedule. Inner column is a fixed
   `min-h-[480px]` with % positioning behind no ruler.
4. **"+N more" is dead text.** Month view caps events at 3/day and renders
   `+N more` with no interaction; hidden events are unreachable (and
   unannounced to screen readers). Fix path: click-through to the day —
   `CalendarEventList` (the Home "Schedule" card) already renders a full
   day view and can be reused or the board's Today mode anchored to the
   date.

## Medium

5. **Redundant "Today" controls.** The mode segmented control and the nav
   button both say "Today" (one switches view, one jumps to today).
   Consider renaming the nav button or dropping it once today is marked
   in-grid.
6. **Hover-only edit/delete actions.** 12px icon buttons revealed on
   `group-hover` only; no labels, low discoverability.
7. **Event titles truncate with no tooltip.** Month cells show
   "Alejan…", "Yale S…" — `EventCard` has no `title` attribute.
8. **Empty state breaks DESIGN.md contract.** Today view shows bare "No
   events" text; DESIGN.md requires `EmptyState` with icon + action.
9. **Ambience legibility in the grid.** Rain-on-glass (the signature,
   keep it) plus 15% accent-tint chips and 1px borders makes grid
   structure faint. Options: strengthen chip opacity/borders/date numerals
   (recommended) vs. solid surface behind the board (breaks the app-wide
   bare-surface pattern).

## Low

10. **No date shown on Today view.** Heading is just "Calendar"; the
    selected "Today" mode never says which day.
11. **Sync timestamp placement.** "Last synced …" floats under the left of
    the toolbar with no structural anchor (placement was a deliberate
    2026-07-29 relayout decision — style only, not position).
12. **Fixed cell heights.** Month cells `min-h-[100px]`, week `min-h-[120px]`
    + inner 480px → large empty bands on sparse months; week grid doesn't
    fill the window.
13. **Out-of-month days at 50% opacity** — readable but, without a month
    label, ambiguous which month they belong to.

## Deliberately not touching (prior decisions)

- Toolbar arrangement: "Add entry" in the nav row, sync timestamp near top,
  no wrap — settled in `2026-07-29-layout-relayout-plan-3-calendar.md`.
- Week/Month positioning math and grid ARIA semantics — settled in
  `2026-07-23-calendar-board-navigation-design-fixes.md`.
- Rain ambience behind content: the signature (DESIGN.md); Home "quiet
  zone" cards were reverted (2026-08-06 design record).
