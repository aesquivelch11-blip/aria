# Databases Tab Refinement

> Date: 2026-08-06  
> Status: Ready for agent
> Refines: `2026-07-30-database-tab-redesign-design.md` (approved)  
> Decisions: ADR-0001 … ADR-0007; glossary: `CONTEXT.md` (Databases context)

## Problem Statement

The Databases tab was built to replicate Notion's database concept without Notion's overwhelm, but it is not fully functional. Filters are effectively broken for structured columns (you must type internal ids/JSON instead of picking a value), the board view loses data and never persists card order, "change column type" silently corrupts values, column configuration is frozen after creation, rows silently stop appearing at 500, and the database list cannot be organized in any way (no reorder, no find-by-name). The tab ships half-finished mechanics instead of a small set of things that all work.

## Solution

A Databases tab where **baseline table mechanics all work**, and **power features are cut or starved unless they pay rent for life-tracking** (ADR-0001). The table becomes a flat, fully-editable grid with working type-aware filters and sort. The board becomes a deliberately minimal kanban: one select-column grouping, drag, no sort. Relations link rows outward to Aria entities only. Schema edits keep values that still fit and clear the rest behind a confirm. The database list is a flat, drag-reordered grid, findable by name in global search. One vocabulary everywhere: Database, Row, Column, Cell, View.

## User Stories

1. As a user, I want every filter to use a control that matches the column type (pick an option for select, pick an entity for relation, toggle for checkbox, date range for date), so that I can filter without knowing internal ids.
2. As a user, I want filter rules combined with AND only, so that the mental model stays simple.
3. As a user, I want `contains` on text/url columns, so that I can fuzzy-match within a saved view.
4. As a user, I want `>`, `<`, `≥`, `≤` on number/currency/rating columns, so that I can ask "rating ≥ 4" or "price < 20".
5. As a user, I want one date-range filter with optional start and/or end bounds, so that I can express "on/after today", "on/before Friday", or "between" with one control.
6. As a user, I want empty cells to always sort last, even in descending order, so that missing data never jumps to the top.
7. As a user, I want to drag rows to reorder them in the table, so that I can arrange by hand.
8. As a user, I want the same manual row order used by the table and the board, so that reordering once sticks everywhere (ADR-0002).
9. As a user, I want to move a card between board columns to change its group value, so that a kanban tracks status flow.
10. As a user, I want to drag a card within a board column to reorder it, so that I can prioritize inside a status.
11. As a user, I want the board to group by exactly one select column, so that grouping is unambiguous.
12. As a user, I want multi-select columns to be ungroupable on the board, so that no drag ever destroys my other selections.
13. As a user, I want the board to have no sort, so that card order is always manual and drag always works.
14. As a user, I want the board to respect the view's filter, so that a board shows the same subset as the table.
15. As a user, I want to choose which properties appear on board cards per view, so that cards show what I scan for.
16. As a user, I want empty card properties to render as nothing, so that cards don't show blank rows.
17. As a user, I want a relation column to link a row to notes, tasks, projects, goals, checkpoints, or missions, so that my databases connect to my life.
18. As a user, I want relations to be outward-only (no database-to-database links), so that rollup/aggregation complexity stays out (ADR-0003).
19. As a user, I want relation chips to show the target entity's title everywhere (table and record panel), so that links are readable.
20. As a user, I want to filter a relation column by picking an entity, so that "books tied to this goal" is one click.
21. As a user, I want to change a column's type to any type including relation, so that a column can grow with my needs.
22. As a user, I want values kept when converting to text or between numeric types, so that safe changes never destroy data (ADR-0005).
23. As a user, I want any change that clears values to confirm first and say how many cells it clears, so that data loss is never silent.
24. As a user, I want to edit select options, currency format, and rating max after column creation, so that a column isn't frozen at birth.
25. As a user, I want to rename a select option without touching existing rows, so that labels can improve safely.
26. As a user, I want deleting a select option in use to clear the affected cells behind a confirm, so that orphans don't linger.
27. As a user, I want the last select option to be undeletable, so that a select column always has at least one choice.
28. As a user, I want shrinking a rating max to clear over-max values (not clamp them), so that data is never silently rewritten.
29. As a user, I want number/currency cells clearable, so that a blank really means empty.
30. As a user, I want to edit the row title inline in the table, so that I don't need the record panel for a rename.
31. As a user, I want arrow-key navigation between cells, so that the table works like a spreadsheet.
32. As a user, I want all my rows visible — no silent 500-row cap — so that the tab never hides data.
33. As a user, I want to change a saved view's type between table and board, so that a wrong layout choice doesn't cost me my filters.
34. As a user, I want filters, sort, and visibility to carry over when a view switches type, so that the change is lossless.
35. As a user, I want the last-active view remembered per database, so that reopening returns to where I was.
36. As a user, I want the default view as fallback (first visit, or remembered view deleted), so that there is always a sensible landing.
37. As a user, I want the default view marked with a badge, so that I know which view is the fallback.
38. As a user, I want a confirmation before deleting a view, so that saved work isn't lost by accident.
39. As a user, I want the ephemeral search query to clear on view switch, so that views don't leak state into each other.
40. As a user, I want column order to be a property of the database (same in every view), so that reordering means one thing (ADR-0007).
41. As a user, I want per-view column visibility only, so that views differ in what shows, not in sequence.
42. As a user, I want resized column widths to reset when switching views, so that stale widths never ghost into another view.
43. As a user, I want to drag-reorder database cards in the list, so that daily-use databases sit on top.
44. As a user, I want databases findable by name in global search, so that I can jump to one from anywhere.
45. As a user, I want no folders or pinning in the database list, so that organization stays flat and obvious (ADR-0006).
46. As a user, I want duplicating a database to copy rows, cells, and views too, so that duplicate means duplicate.
47. As a user, I want one consistent vocabulary (Database, Row, Column) across the UI, so that nothing mixes terms.

## Implementation Decisions

**Directory (ADR-0006).** Flat, manually-ordered card grid. Add a `reorderDatabases` repository function writing `sort_order`; drag-reorder cards. Index database names in the global FTS search index (new migration: `database` entity triggers + backfill). No folders, no pin/favorite, no directory-local search box. Card shows name, icon, row/column counts, updated time; terms on cards change from "records · properties" to "rows · columns".

**Table.** Flat grid, no grouping (the dead table-grouping UI is removed; board owns grouping). Remove the 500-row load limit (load all rows; filtering/sorting/search stay client-side). Wire row drag-reorder to `sort_order` — the single manual row order shared with the board. Add arrow-key cell navigation and inline title editing. Fix empty-cell sort position: empty always last regardless of direction. Fix number/currency clear (blank saves empty, not `"0"`). Reset live column widths on view switch.

**Filters (ADR-0004).** Type-aware value controls per column type (option picker for select/multi_select, entity picker for relation, toggle for checkbox, date control for date, number field for number/currency/rating, text for text/url). Operator set: `is`/`is_not`/`is_empty`/`is_not_empty` everywhere; `contains` on text/url only; `>`,`<`,`≥`,`≤` on number/currency/rating; date uses one `range` operator with optional start/end bounds, inclusive (`before`/`after` removed). AND-only. Evaluation stays client-side in the view engine; values now compare against real ids/values produced by the controls.

**Board (ADR-0002).** Groups by exactly one single-select column; multi-select grouping banned. No sort — card order is always manual row order. Drag between columns writes the group cell; drag within a column writes `sort_order`. Board inherits the view's filter and the table's visible columns; adds a per-view card-properties picker (`cardPropertyIds` in view config; fallback = first three non-empty properties; empty cells render nothing). Board-without-select-column shows its existing empty state.

**Relations (ADR-0003).** Outward-only, forward-only. Solid picker (keyboard-selectable), chips show target titles in table and record panel, filter by picking an entity. No row→row, no reverse view on targets, no rollups.

**Schema edits (ADR-0005).** Change-type allows any target incl. relation; keep values on →text and numeric↔numeric; clear others behind a confirm naming the count. Column config editable after creation (select options, currency symbol/decimals, rating max). Option rename is display-only (cells store option ids). Deleting an in-use option clears affected cells behind confirm. Rating-max shrink clears over-max cells (no clamping). Last select option is undeletable.

**Views.** Type switchable table↔board from the view menu; filters/sort/visibility carry; group-by clears on switch (board without a select column shows its empty state). Last-active view id stored per database in the `_meta` table; fallback chain: remembered → default → first; deleted remembered view falls back; search deep-links override memory. Default-view badge; delete-confirmation dialog; ephemeral search clears on view switch.

**Column order (ADR-0007).** Global only — header drag-reorder writes the column's `sort_order` for all views; the Properties-panel per-view up/down reorder is removed. Per-view visibility stays.

**Cleanup.** Delete the dead checkbox editor branch. Fix duplicate-database to copy rows, cells, and views (currently columns only). Remove the unused view-type field restrictions (`DatabaseViewPatch.view_type` becomes reachable via the new switch).

**Schema changes.** One migration: FTS triggers + backfill for `database` names. Everything else rides existing schema (`sort_order` columns, view-config JSON, `_meta` table). No new tables, no new columns on core tables.

## Testing Decisions

Good tests assert external behavior through the component or the view engine — never implementation details like component state or internal call signatures. Prefer behavioral seams: a filter that matches "rating ≥ 4" is the contract; the storage format of the rule is not.

- **View engine** (`src/lib/databaseViews.test.ts` — prior art exists): the operator/type matrix (every column type × its operators), date-range bound combinations, numeric compare semantics, empty-always-last sort, AND composition, `cardPropertyIds` fallback and rendering inputs.
- **Component tests** (existing files for every component: `DatabaseWorkspace`, `DatabaseTableCanvas`, `DatabaseViewToolbar`, `DatabaseBoard`, `DatabaseViewTabs`, `DatabasesView`, `DatabaseRecordPanel`, `RelationPicker`): drag-reorder rows and cards, type-switch keep/clear confirm flows, option-delete clear + last-option block, view type switch with config carry, default badge, delete confirms, search clears on switch, board single-select-only grouping, inline title edit, arrow-key navigation, clearable number cells, card-properties picker, drag-reorder database cards.
- **Repository tests** (`src/db/repositories/databases.test.ts` — prior art exists): `reorderDatabases` persists, duplicate copies rows/cells/views, no 500-limit, last-active view read/write/fallback in `_meta`.
- **Migration tests** (`src/lib/schemaDrift.test.ts` — prior art exists): the new `database` FTS triggers + backfill replay cleanly and keep the live schema in sync.
- **Accessibility convention** (repo prior art): keyboard reachability for new controls (arrow nav, pickers, drag alternatives).

## Out of Scope

- Row→row (database-to-database) relations; rollups/formulas
- Reverse "linked items" view on goals/tasks/notes
- Folders, pinning, categories, or a search box on the database list
- Table-view grouping; board sort; OR/compound filter groups
- Pagination or virtualization (500-cap removal is the decision; revisit only if a real database strains the tab)
- Gallery/calendar view types; undo/trash for database deletion
- Board card-image headers; rich database templates

## Further Notes

- Glossary: `CONTEXT.md` — Database, Row, Column, Cell, Column type, Select option, Relation, View, Board view, Manual row order, The store. Spec uses this vocabulary; the UI migrates to it (cards: "rows · columns").
- Decisions: ADR-0001 (simplicity senior) through ADR-0007 (column order global). Board card-properties picker amended into ADR-0002.
- Supersedes the 07-30 spec's 500-row "load-more boundary" and its deferred "complex OR filter groups"/"cross-database relations" items are confirmed out of scope.
- No new dependencies; the design rides existing components, the client-side view engine, and one new migration.
