# Aria Databases Grid — AG Grid Prototype Handoff

Portable context for the throwaway prototype answering one question: **does an
AG Grid Community table, skinned with Aria's design language and carrying
Aria's ten column types, feel frictionless and calm enough to replace the
hand-rolled `DatabaseTableCanvas`?**

Research: `docs/research/2026-08-06-notion-like-table-components.md` (22
candidates; verdict: no permissively-licensed embeddable Notion-like database
component exists — build on an MIT grid primitive. AG Grid Community is the
pick: DOM virtualization, editing, sort/filter, keyboard nav, portaled menus,
CSS-var theming, MIT, actively maintained).

## Settled decisions (grill round 1-3, user-confirmed)

- **Scope**: grid layer only. Workspace/view-engine/schema/filter architecture
  (8 ADRs, `DatabaseWorkspace.tsx`, `src/lib/databaseViews.ts`) stays.
- **Pain buckets**: (a) janky interactions, (d) capability gaps, (e)
  hand-rolled grid fights every change. NOT (c) look & feel — the design
  language itself is not the complaint.
- **Confirmed bug**: column-header menu renders truncated — `absolute top-full`
  popover inside the `overflow-x-auto` scroll wrapper
  (`DatabaseTableCanvas.tsx:245` clips it; `ColumnHeader.tsx:157-192`). AG Grid
  portals menus; this bug class dies.
- **Capability gap**: adding columns lives behind Toolbar → Columns panel →
  form (`DatabaseViewToolbar.tsx:477`); adding rows only surfaces in the empty
  state (`DatabaseWorkspace.tsx:868`). Target: Notion/Airtable edge
  affordances — "+" at the end of the header row (inline type picker), live
  last row that becomes a row on type.
- **Notion-like line (in)**: edge "+" for rows/columns, click-to-edit on every
  cell, type-aware filters + sort, table + board views, ten column types,
  relations one-way (ADR-0003).
- **Notion-like line (out)**: formulas, rollups, linked-record databases,
  gallery/timeline/calendar views, extra per-view config.
- **Criteria** (user asked for recommendation; given): simplicity of owned
  code, design fit, license/maintenance, speed, features — in that order.
  Board view stays hand-rolled on `@dnd-kit` (already in repo) — NOT in this
  prototype.

## Prototype contract

- **Location**: vite multi-entry page `prototype-ag-grid.html` (root, next to
  `capture.html` precedent) + `src/prototype/ag-grid/` mount. Add the entry to
  `rollupOptions.input` in `vite.config.ts`. Everything clearly marked
  PROTOTYPE.
- **Branch**: `prototype/ag-grid-table` (already created). Prototype lives on
  this branch; main keeps only the validated decision later.
- **Deps**: `npm install @ag-grid-community/react @ag-grid-community/styles`
  (MIT). No other new deps.
- **Data**: in-memory mock of a realistic "Books" database — columns Title
  (text), Author (text), Status (select w/ colored options: Reading / Want to
  read / Done), Rating (rating 1-5), Started (date), URL (url), Favourite
  (checkbox), Price (currency), Tags (multi_select), Related note (relation →
  mock entity titles). 15-25 rows. No persistence, no Tauri calls.
- **Variants** (radically different, `?variant=A|B|C`):
  - **A — Aria skin + edge affordances** (the target): AG Grid themed with
    Aria tokens (read `src/index.css`, `src/designTokens`-adjacent files,
    `DESIGN.md` — Bricolage Grotesque, calm palette, soft borders), custom
    cell renderers for all ten types (relation pills, star rating, colored
    select chips, currency, url, checkbox), header "+" that adds a column via
    inline quick type picker, bottom "+" row that adds a row, AG Grid native
    drag for row/column reorder.
  - **B — Stock AG Grid, thin skin**: default theme, tokens only, no custom
    cells, no edge affordances. Shows what the engine gives naked.
  - **C — Aria skin, no edge affordances**: same skin as A but pills/buttons
    for add row/column (approximation of today's pattern on the new engine).
    Tests the edge-vs-pill question directly.
- **Switcher**: fixed bottom-center pill bar (left/right arrows, variant
  label, `←`/`→` keys, skip when input focused), updates `?variant=` URL
  param, dev-gated. Shared component in `src/prototype/ag-grid/`.
- **Rules**: throwaway code (no tests, no error handling beyond runnable, no
  abstractions); state surfaced (edits persist in memory only); skip
  formatters/linters/build checks.

## Acceptance (for the builder)

- `npm run dev` serves `http://localhost:1420/prototype-ag-grid.html` with
  zero Tauri dependency.
- All three variants render the mock Books table; A and C carry the Aria skin;
  A has working edge "+" affordances and custom cells; B is stock.
- Switcher bar cycles variants, survives reload via `?variant=`.
- Committed on `prototype/ag-grid-table`.

## Verdict (user, after first pass)

**A wins.** Refinements requested (iterating on the same branch):

1. "+" placement: floating ghost "+" buttons at grid edges (header right end
   for columns, last-row side / bottom-left for rows), hover-revealed like a
   tooltip — not persistent buttons.
2. Multi-select editor defect: built-in v32 select popup truncates and shows
   raw option ids → custom dropdown editor with checkboxes + colored chips.
3. Checkbox defect: `agCheckboxCellRenderer` string not registered in
   community v32 → custom renderer/editor wired to the store.

Remaining (per user): "typical UX/UI polishes — motion, micro interactions"
→ spec fodder for /implement (row hover, cell transitions, menu entrance,
button feedback), not prototype work.

## Handoff back (final, 2026-08-06)

**Verdict: A wins — user-approved after one fix iteration.** All prototype
fixes verified in a real browser (1440x900) by the main thread:

- Checkbox toggles in place (custom renderer/editor, no edit-mode hijack).
- Multi-select opens an untruncated popup dropdown (6 checkbox options,
  colored chips, Enter commits / Escape reverts / click-outside commits).
- Column "+": ghost button reveals on header hover; click opens the 10-type
  inline picker; pick adds the column live.
- Row "+": hot zone at the visible bottom-left reveals the ghost without
  scrolling (original defect: reveal keyed to off-screen `.ag-row-last`);
  click adds a row and auto-focuses the title cell.
- **Single-click edit decided** (Notion/Airtable semantics): `singleClickEdit`
  on the grid at implement time.

**Findings that must land in the /implement spec:**

1. Bundle: grid chunk +891 kB raw / +233 kB gzip → lazy-load behind the
   Databases tab (route is already lazy in App.tsx).
2. AG Grid v32 community gotchas: registration =
   `CommunityFeaturesModule` + `ClientSideRowModelModule`;
   `agSetColumnFilter` is enterprise (use `agTextColumnFilter` + label value
   getters); `agCheckboxCellRenderer` string unregistered (use own renderer);
   `startEditingCell(rowKey)` unreliable → rowIndex; row drag needs
   `rowDragManaged` for order persistence.
3. React's delegated events do not reach body-portaled content in this app
   (Tauri WebView2) — portal popovers need native document-level listeners
   (prototype fixed the picker this way). Real bug class, not prototype-only.
4. Token seam: ~25 `--ag-*` CSS-var overrides over Quartz map the whole grid
   (background → `var(--surface)`, text, borders, hover/selection → accent
   alpha mixes, menus → `var(--surface-elevated)`) — implement as the
   databases-scoped theme file on the same tokens; repo check scripts
   (`check-token-contract`, `check-contrast`, `check-ui-patterns`) enforce it.
5. Dark mode was NOT exercised in the prototype — implement spec requires a
   dark-mode verification pass.
6. `DatabaseTableCanvas.test.tsx` (808 lines) contracts — cell save/move/fail,
   checkbox toggle, column/row reorder, widths reset, title rename, a11y —
   are the acceptance criteria for the new grid, rewritten against it.
7. Board view: no library ships one; stays hand-rolled on `@dnd-kit` over the
   same typed-row model (ADR-0002).
8. Prototype branch `prototype/ag-grid-table` (commits daaf6b9, 07939f0,
   7ccc813) is the primary source; implement references it from the ticket.
