# Databases Grid — AG Grid Implementation

**Date:** 2026-08-06
**Status:** ready for implementation (prototype-validated)
**Vocabulary:** use the Databases glossary in `CONTEXT.md` (Database, Row, Column, Cell, Column type, Select option, Relation, View, Board view, Manual row order, The store).

## Problem Statement

The tables in the Databases tab are not what they should be. They feel janky
rather than frictionless: cell interactions misbehave, a reproducible bug
truncates the column menu, adding Columns and Rows is unintuitive (buried in a
toolbar panel and a pill button rather than offered by the table itself), and
the grid is hand-rolled — every interaction (editing, menus, drag, popovers)
is custom plumbing that fights every change. The goal is a table that feels
like the calm, deliberately-simpler-than-Notion tool Aria is meant to be
(ADR-0001): frictionless to read, edit, and grow, without importing Notion's
machinery.

## Solution

Replace the hand-rolled table grid with **AG Grid Community (MIT)** — the
research-verified choice (see Further Notes) — skinned entirely with Aria's
design tokens and carrying Aria's ten Column types as custom cell renderers
and editors. Rows and Columns grow from the table's edges via hover-revealed
ghost "+" buttons (Notion/Airtable pattern). Cells edit on a single click.
Menus are portaled and can never truncate. The grid is a dumb renderer below
an unchanged workspace: `DatabaseWorkspace` keeps owning The store, repo
calls, view engine, and dialogs. The Board view and everything above the
workspace seam are untouched.

## User Stories

1. As a user, I want a Database's Rows to render in a fast, calm table, so
   that reading my data feels effortless even with hundreds of Rows
   (virtualized scrolling, no jank).
2. As a user, I want to edit any Cell with a single click, so that updating a
   value is one gesture (Notion/Airtable semantics).
3. As a user, I want text and number Cells to edit inline, so that I can type
   a value in place and commit with Enter or clicking away.
4. As a user, I want a date Cell to open a calm date picker, so that setting
   a date matches Aria's existing date interactions.
5. As a user, I want a select Cell to open a dropdown that shows option
   labels — never raw ids — so that I can pick a Status without guessing.
6. As a user, I want a multi_select Cell to open an untruncated dropdown with
   checkboxes and colored chips, so that I can see and toggle all options.
7. As a user, I want Escape to revert an edit and Enter to commit it, so that
   mistakes are cheap.
8. As a user, I want a checkbox Cell to toggle on click and on Space, so that
   quick toggling (Favourite, Done) is one keypress.
9. As a user, I want a rating Cell to show stars and let me pick a value by
   clicking a star, so that ratings feel tactile.
10. As a user, I want a url Cell to show a clean link and open it, so that
    references are usable without copy-paste.
11. As a user, I want a currency Cell to format with the Column's symbol and
    decimals, so that amounts read correctly at a glance.
12. As a user, I want a Relation Cell to show the target entity's human
    title, so that links to Notes, Tasks, and Projects are readable
    (ADR-0003, outward-only).
13. As a user, I want the column menu (⋮) to open fully — never truncated —
    even on the last Column of a wide table, so that sort, rename, type
    change, config, move, and delete are always reachable.
14. As a user, I want the Row actions menu to open fully, so that duplicate
    and delete work from any Row.
15. As a user, I want to add a Column via a ghost "+" at the end of the
    header Row, revealed on hover, that opens an inline picker of the ten
    Column types, so that growing the table happens where the table ends.
16. As a user, I want to add a Row via a ghost "+" at the bottom-left of the
    table (no scrolling required), so that a new Row appears with its Title
    Cell focused and ready to type.
17. As a user, I want to drag Rows to reorder them, so that Manual row order
    reflects my intent (ADR-0002 — the same order the Board uses).
18. As a user, I want to drag Columns to reorder them, so that my preferred
    column order persists (ADR-0007 — column order is global).
19. As a user, I want to resize Column widths by dragging, with the widths
    persisting in the View config, so that my table layout stays mine.
20. As a user, I want to rename a Column inline and change its type from the
    column menu, with schema edits clearing values that no longer fit
    (ADR-0005).
21. As a user, I want sorting via the Column header to cycle asc/desc/off,
    type-aware, so that ordering feels native.
22. As a user, I want the View's filters and sort to keep working exactly as
    they do today, since the view engine is unchanged (ADR-0004).
23. As a user, I want keyboard navigation: Tab/arrows between Cells, Enter to
    edit, Escape to cancel, Space to toggle checkboxes, so that I can work
    without the mouse.
24. As a user, I want the grid to follow Aria's theme — surfaces, borders,
    text, accent — in both light and dark mode, so that the table feels part
    of the app, not bolted on.
25. As a user, I want menus and editors to animate gently per Aria's motion
    language (hover reveal, entrance), so that interactions feel considered.
26. As a user, I want per-Cell save status and save errors to remain visible
    when persistence fails, so that I never silently lose a value.
27. As a user, I want an empty Database to offer adding the first Row, so
    that starting a new Database is obvious.
28. As a user, I want the Board view to keep working unchanged, sharing the
    same Rows and Manual row order, so that switching views never surprises
    me.
29. As a user, I want screen-reader labels on Cells, menus, and the edge "+"
    buttons, so that the Databases tab stays accessible.
30. As a user, I want opening the Databases tab to stay fast — the grid
    loads with the tab, not with the app — so that startup is unaffected.

## Implementation Decisions

1. **Grid engine: AG Grid Community v32** (MIT), registered with
   `CommunityFeaturesModule` + `ClientSideRowModelModule`. No enterprise
   modules (row grouping, pivot, range selection, Excel export — none
   needed; research file lists the feature split). Single-click editing via
   the grid's single-click edit mode.
2. **One seam: `DatabaseWorkspace` ↔ the table canvas.** The workspace keeps
   all repo calls, optimistic save status, dialogs, and the view engine
   (type-aware filters/sort, `databaseViews.ts`, ADR-0004). The canvas is
   re-cut to AG Grid's grain: it receives Rows already sorted/filtered by the
   view engine (AG Grid's own sort/filter UI suppressed), and emits
   `onCellValueChanged`, `onRowDragEnd`, `onAddColumn`, `onAddRow` (edge
   "+"), and the existing column/row menu intents. The workspace never
   imports AG Grid.
3. **Cell editors:** port `CellEditor.tsx`'s per-type editors (text, number,
   date, select, multi_select, rating, relation, checkbox, url, currency) as
   AG Grid cell editors with `onValueChange`/commit/revert semantics. Commit
   flows through `onCellValueChanged` into the workspace's existing
   optimistic save path; on failure the Cell shows the existing error state.
4. **Select and multi_select editors are custom popups** (prototype-validated
   shape): untruncated dropdown panel, labels not ids, checkboxes + colored
   chips for multi_select, click-outside commits, Escape reverts. Select
   options come from the Column's Select options (label + color).
5. **Checkbox Cells:** custom renderer — a real HTML checkbox with an
   aria-label — that toggles the store directly without entering edit mode;
   Space toggles when the Cell is focused. (The community
   `agCheckboxCellRenderer` string is not registered in v32; ship our own.)
6. **Edge "+" affordances** (prototype-validated): ghost buttons overlaid on
   the grid wrapper — Column "+" at the header's right end, revealed on
   header hover, opening an inline picker of the ten Column types; Row "+" at
   the bottom-left of the visible rows area (hover hot zone; no scrolling
   required), adding a Row and auto-focusing its Title Cell via
   row-index-based editing API (`startEditingCell` by row key is unreliable
   in v32). Reveal uses opacity/scale transitions, `:focus-within` included
   for keyboard users.
7. **Menus are AG Grid popups** (portaled): the truncation bug class dies.
   Because React's delegated events do not reach body-portaled content in
   this app (WebView2; prototype-proven), portal popovers use native
   document-level click listeners, not React synthetic handlers.
8. **Row reorder** uses AG Grid row drag (`rowDragManaged`) with
   `onRowDragEnd` persisting Manual row order through the existing reorder
   path (ADR-0002 — the same order the Board view uses). **Column reorder**
   uses AG Grid header drag persisting global column order (ADR-0007).
   **Column widths** persist via the View config parser that already exists.
9. **Token seam:** one databases-scoped theme file mapping the AG Grid CSS
   variables to Aria tokens — `--ag-background-color: var(--surface)`,
   foreground/borders/header/hover/selection/menus/radii per the
   prototype's ~25 validated overrides. The file must pass the repo's token
   contract, contrast, and UI-pattern checks, and be verified in both light
   and dark mode (dark mode was not exercised in the prototype; it is a
   required verification pass here).
10. **Bundle:** the grid chunk (~233 kB gzip) loads with the lazy Databases
    tab route, never at app startup.
11. **Dead code removed:** the hand-rolled `<table>` renderer, the
    `editingCell` round-trip state, old popover/menu plumbing, the
    toolbar-panel add-Column flow and pill add-Row flow, and their tests.
12. **Board view unchanged** (dnd-kit, ADR-0002): same typed Row model and
    Manual row order — a Board is just another View renderer over the same
    Rows.

## Testing Decisions

- **A good test defends external behavior** — what the user sees and does
  (click a Cell → editor opens; pick an option → value commits; drag a Row →
  order persists) — never AG Grid internals or DOM implementation details.
- **Prior art:** `DatabaseWorkspace.test.tsx` (integration-style with mocked
  repo), `DatabaseViewTabs.test.tsx`, and the pure-function tests for the
  view engine and schema edits. Workspace tests stay green with minimal
  changes — the workspace contract is the seam.
- **New canvas tests defend:** single-click opens the right editor per Column
  type; Enter commits / Escape reverts; checkbox toggles on click and Space;
  multi_select dropdown lists options with labels and commits via chips;
  edge "+" adds a Column through the type picker and adds a focused Row; Row
  and Column drag reorder persist (Manual row order, global column order);
  width changes persist; save failure surfaces the per-Cell error; menu
  roles and a11y labels exist.
- **jsdom cannot see layout**: clipping/truncation (the original bug class)
  and hover-reveal are not testable in jsdom (no layout engine). Those
  behaviors are covered by (a) the fixed popover pattern, and (b) a
  browser-verification checklist attached to the ticket — mirroring how the
  old truncation bug escaped the 808-line suite.
- **Gates:** `npm run check` (build, token contract, contrast, UI patterns,
  motion, full test suite) must pass; the grid theme file is covered by the
  token-contract and contrast checks.

## Out of Scope

- Board view changes (starved kanban stays per ADR-0002).
- New Column types beyond the ten; formulas, rollups, linked-record
  Databases, gallery/timeline/calendar Views, extra per-View config — the
  explicit exclusions from the design interview.
- Changes to the view engine (filters/sort), the Database directory
  (`DatabasesView`), or the workspace's dialogs and repo layer.
- Record-panel/detail-view work.
- AG Grid Enterprise features and any further grid vendors.
- CSV/XLSX import-export.

## Further Notes

- **Evidence chain:** research
  `docs/research/2026-08-06-notion-like-table-components.md` (22 candidates;
  verdict: no permissively-licensed embeddable Notion-like database
  component exists — build on an MIT grid primitive); prototype branch
  `prototype/ag-grid-table` (commits daaf6b9, 07939f0, 7ccc813) is the
  primary source and reference implementation; handoff
  `docs/superpowers/handoff-2026-08-06-ag-grid-table-prototype.md` carries
  the verdict and implement findings.
- **User-approved decisions:** grid-scope rework; Notion-like line (edge "+",
  click-to-edit, ten types, table + board; no formulas/rollups/extra views);
  criteria order simplicity → design fit → license/maintenance → speed →
  features; **single-click editing**.
- **Acceptance criteria:** the behaviors in `DatabaseTableCanvas.test.tsx`
  (808 lines) — cell save/move/fail, checkbox toggle, column/row reorder,
  widths reset, title rename, a11y — rewritten against the new contract, plus
  the truncation bug explicitly regression-checked in a real browser, plus
  dark-mode verification.
- **Tracker:** this repo has no issue tracker; specs live in
  `docs/superpowers/specs/`, and `/to-tickets` will split this spec into
  tracer-bullet tickets with blocking edges.
