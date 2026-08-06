# Plan 2 — Database Table: Editing & Control (P1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. **If a referenced line number no longer matches, locate the symbol by name** — earlier plans in this series may have shifted lines.

## Goal

Close the P1 editing/control gaps from the database-table UX critique:

1. **Directional commit** — Enter/Tab move the editor to the next cell instead of dumping the user back into navigation (works in table view only).
2. **Multi-select cells commit once** — toggling pills no longer writes to the database per click; one explicit Apply.
3. **Single-step undo** of the last cell edit, reachable from the toolbar.
4. **Search survives mutations** — typing a search no longer wipes it when a row/cell is added, edited, or deleted.
5. **Sort & filter control** — active sort/filter state is visible as dismissible summary chips; sort can be cleared.
6. **Filter writes are debounced** — typing in a text filter no longer writes the config to the database on every keystroke.
7. **Column move buttons disable at edges** instead of no-oping.

## Architecture

No new components or dependencies. Everything reuses existing seams:

- `CellEditor` (src/components/databases/CellEditor.tsx) gains one optional prop `onMove?: (dir: "up" | "down" | "left" | "right") => void`. The editors that currently commit on Enter/Tab call it after a successful commit. `DatabaseTableCanvas` wires `onMove` to `onEditCell` on the next row/column — the existing edit-cell API already supports this, so no new data flow.
- `DatabaseWorkspace` already routes every save through `handleCellSave` (line 301) — capture the previous value there for undo; keep a single-entry `lastCellEdit` state (no history stack).
- `DatabaseViewToolbar` gets two small props for undo and shows summary chips computed from `config.sort` / `config.filters` — all rendering is derived, no new state.
- Filter debounce is a local concern of `FilterRow` (line 414), mirroring the debounce pattern already used in `RelationPicker.tsx` (~line 84).

## Tech Stack

React 18 + TypeScript (strict) + Vite + Tailwind v4 + Vitest + RTL + `userEvent`. Tauri IPC via `src/db/repositories/databases`; **no browser verification** (table never renders in a plain browser).

## Global Constraints

- Prefix every shell command with `rtk`.
- **No browser verification** — component tests + `tsc` + biome only.
- Do not modify files outside `src/components/databases/` (unrelated uncommitted work elsewhere).
- No new dependencies. Existing tokens/classes only. If a new icon is needed, use a lucide icon already imported elsewhere in the databases folder (check `src/components/ui/IconButton.tsx` and the lucide imports in `DatabaseTableCanvas.tsx`).
- TDD: failing test first, then implementation, then that task's validation commands.
- Do not commit unless the user asks.

## File Structure

| File | Role |
|---|---|
| `src/components/databases/CellEditor.tsx` | `onMove` prop; drafts in `MultiSelectEditor` |
| `src/components/databases/DatabaseTableCanvas.tsx` | direction→cell mapping; `onMove` wiring |
| `src/components/databases/DatabaseWorkspace.tsx` | undo state + handler; keep search across reloads |
| `src/components/databases/DatabaseViewToolbar.tsx` | undo button, summary chips, clear sort, debounce |
| `src/components/databases/ColumnHeader.tsx` | disabled edge moves |
| `src/components/databases/DatabaseTableCanvas.test.tsx` | navigation + multi-select tests |
| `src/components/databases/DatabaseViewToolbar.test.tsx` | chips/undo/clear-sort tests |
| `src/components/databases/DatabaseWorkspace.test.tsx` | search persistence + undo tests |

## Implementation Tasks

### Task 1 — Directional commit (Enter = down, Tab = right)

- [ ] 1.1 Add to `CellEditorProps` (lines 20–26): `onMove?: (dir: "up" | "down" | "left" | "right") => void`.
- [ ] 1.2 In `TextEditor` (line 36): change the Enter keydown handler so that after a successful commit it calls `onMove?.("down")`; add Tab handling (`e.preventDefault()`, commit, `onMove?.("right")`) and Shift+Tab (`e.preventDefault()`, commit, `onMove?.("left")`). Escape keeps cancelling (existing). Note: `commit()` is sync at line 54 — if the prop is present, the parent owns awaiting the save (see 1.4), so the editor just signals intent.
- [ ] 1.3 Repeat the same pattern for `NumberEditor` (line 76) and `DateEditor` (line 118). For `SelectEditor` (line 148) and `MultiSelectEditor` (line 186): Enter/Tab after commit move right/down the same way. Leave `CheckboxEditor`, `RatingEditor`, and the relation branch unchanged (they already commit via their own controls).
- [ ] 1.4 Wire in `DatabaseTableCanvas.tsx` at the editor render site (line 202): pass
  ```ts
  onMove={(dir) => {
    void (async () => {
      try {
        await onSaveCell(row.id, col.id, valueRef.current); // see 1.5
        const next = nextCell(dir, row, col);               // see 1.6
        if (next) onEditCell(next.rowId, next.columnId);
      } catch { /* existing per-cell error already renders */ }
    })();
  }}
  ```
- [ ] 1.5 Because `onMove` needs the editor's committed value, the cleanest path: have each editor accept the shared `onMove` and call it **after** its own commit; for `TextEditor`/`NumberEditor`/`DateEditor` the commit value is local. Pass `onMove` through `CellEditor` to each editor unchanged (the editors call `onMove?.("down")` etc. inside their commit path). The `valueRef` indirection in 1.4 is **not** needed — remove it; 1.4's wiring is simply:
  ```ts
  onMove={(dir) => {
    const next = nextCell(dir, row, col);
    if (next) onEditCell(next.rowId, next.columnId);
  }}
  ```
  The save is already awaited inside the editor's commit (the parent's `onSubmit` is the async `onSaveCell` wrapper at line 206); the move only fires after that await resolves. Keep the existing per-cell error rendering.
- [ ] 1.6 Add a helper inside `DatabaseTableCanvas.tsx` (module scope, above `DatabaseTableCanvas`):
  `function nextCell(dir: "up" | "down" | "left" | "right", row: DatabaseRow, col: DatabaseColumn, rows: DatabaseRow[], visibleColumns: DatabaseColumn[]): { rowId: number; columnId: number } | null`
  Rules: "down" → next row in `rows` (same column); "up" → previous row; "right" → next column in `visibleColumns`, wrapping to the first column of the next row (and to `null` after the last row); "left" → previous column, wrapping to the last column of the previous row (null before the first row). Return `null` when there is no next cell (stay in edit mode is acceptable — the editor simply does not move).
- [ ] 1.7 **Tests first** (in `DatabaseTableCanvas.test.tsx`, using the `StatefulCanvas` harness): (a) press Enter in a text editor → the editor moves to the same column, next row; (b) press Tab → editor moves to the next column, same row, wrapping to the next row after the last column; (c) on a rejected save the editor stays open and does not move.
- [ ] 1.8 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` then `rtk npx biome lint src/components/databases/CellEditor.tsx src/components/databases/DatabaseTableCanvas.tsx`.

### Task 2 — Multi-select commits once (draft + Apply)

- [ ] 2.1 Read `MultiSelectEditor` (CellEditor.tsx 186–241). Currently every pill toggle calls `onSubmit` (committing to the DB per click). Change to a draft pattern:
  - keep local `draft` state (a `Set` or `string[]`) initialized from `value` on mount;
  - pill clicks toggle only the draft;
  - an explicit **Apply** button (existing Done button, relabel if needed) calls `onSubmit(draft)` once and then the move/close behavior of the parent;
  - **Cancel** (Escape or the existing cancel path) discards the draft and calls `onCancel`.
- [ ] 2.2 `SelectEditor` (single select, line 148) keeps commit-on-change — single choice is unambiguous; do not change it.
- [ ] 2.3 **Tests first** (DatabaseTableCanvas.test.tsx): open a multi-select cell, toggle two pills, assert `onSaveCell` was **not** called yet, click Apply, assert `onSaveCell` called exactly once with both values; a second test: toggle pills then Escape → `onSaveCell` never called.
- [ ] 2.4 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` and `rtk npm run source:lint`.

### Task 3 — Single-step undo of last cell edit

- [ ] 3.1 In `DatabaseWorkspace.tsx`: add state `const [lastCellEdit, setLastCellEdit] = useState<{ rowId: number; columnId: number; previousValue: string | null } | null>(null)`.
- [ ] 3.2 In `handleCellSave` (line 301): before the repo call, capture the previous value (read from `cellsMap` the same way the table's `getCellVal` does; fall back to `null` when absent). On success, `setLastCellEdit({ rowId, columnId, previousValue })`. On failure, leave `lastCellEdit` unchanged.
- [ ] 3.3 Add handler `handleUndoCellEdit()`: guard `if (!lastCellEdit) return;` → `await repo.upsertCell(lastCellEdit.rowId, lastCellEdit.columnId, lastCellEdit.previousValue)` (the repo already accepts `null` to clear a cell — verify by reading `upsertCell` in `src/db/repositories/databases.ts`), then `setLastCellEdit(null)` and reload silently (`loadData({ silent: true })`). Wrap in try/catch → on failure set `mutationError` if the Plan 1 task added it, else swallow with an inline `role="alert"` paragraph near the button.
- [ ] 3.4 Toolbar wiring: add to `DatabaseViewToolbarProps`: `canUndoCellEdit: boolean` and `onUndoCellEdit: () => void`. Render, when `canUndoCellEdit`, a ghost `IconButton` labeled "Undo cell edit" (lucide `Undo2`; import it in `DatabaseViewToolbar.tsx`) placed in the toolbar's button cluster (next to the Properties button, before it). Wire from workspace: `canUndoCellEdit={lastCellEdit !== null}` and `onUndoCellEdit={() => void handleUndoCellEdit()}`.
- [ ] 3.5 **Tests first**: in `DatabaseWorkspace.test.tsx` — save a cell value via the table editor (mock repo success), assert the toolbar Undo button appears; click it; assert `repo.upsertCell` was called with the previous value and the button disappears. In `DatabaseViewToolbar.test.tsx` — the button renders only when `canUndoCellEdit` is true and fires `onUndoCellEdit`.
- [ ] 3.6 Validation: `rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx` then `rtk npm run source:lint`.

### Task 4 — Search survives mutations

- [ ] 4.1 Read `loadData` in `DatabaseWorkspace.tsx` (line 86): it ends with `setQuery("")` at line 114. Remove that line — the query must persist across reloads.
- [ ] 4.2 Investigate the deliberate "clear search when it has no matches" behavior (existing test `DatabaseWorkspace.test.tsx:115` "clears a temporary search that has no matches"). Find the mechanism (likely an effect watching filtered results). Keep it exactly as is; after 4.1 the test must still pass. If it fails after 4.1, restore only the no-match clearing, never a blanket reset.
- [ ] 4.3 **Tests first**: add a test — type a query, then trigger a mutation (e.g. `repo.createRow` resolves), assert the search input still shows the query and filtering still applies after reload.
- [ ] 4.4 Validation: `rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx`.

### Task 5 — Visible, dismissible sort/filter summary + clear sort

- [ ] 5.1 Read `DatabaseViewToolbar.tsx` — `applyConfig` (line 95) persists config changes; `config.sort` and `config.filters` are the active rules (types in `src/db/types.ts`, `DatabaseSortRule`/`DatabaseFilterRule`).
- [ ] 5.2 Render a summary row directly under the toolbar's main row (inside the component's root, above the panels): when `config.sort.length > 0` or `config.filters.length > 0`, show chips. Each chip: sort → `"Sorted by {columnName} {↑|↓}"`; filter → `"{columnName} {operator} {value}"` (reuse `typeOf` and `OPERATORS_BY_TYPE` for label text). Each chip has an `×` button (aria-label `Clear {chip label}`) that calls `applyConfig` with that rule removed. When more than one rule is active, add a trailing ghost text button "Clear all" (aria-label "Clear all sort and filters") that resets both arrays.
- [ ] 5.3 Confirm the existing sort panel (test at `DatabaseViewToolbar.test.tsx:38`) still opens and changes sort — the chips are derived UI, no state changes.
- [ ] 5.4 **Tests first**: with a `config` containing one sort rule and one filter rule, assert both chips render with `×` buttons; clicking a chip's `×` calls `onConfigChange` with that rule removed; "Clear all" removes both.
- [ ] 5.5 Validation: `rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx` and `rtk npm run source:lint`.

### Task 6 — Debounce filter text writes

- [ ] 6.1 Read `FilterRow` (line 414) and the filter panel (lines ~220–330). Find where text inputs call `onChangeRule`/`applyConfig` per keystroke (this writes `config.filters` to the DB on every keystroke).
- [ ] 6.2 Debounce only the **text/url** filter inputs: keep a local input value synced from the rule, and on change schedule the rule update with a 300ms timeout (clear the previous timeout on each change — `useRef<number | undefined>`). Select/date/checkbox filter controls stay immediate. Mirror the debounce style already present in `RelationPicker.tsx` (~line 84, its query debounce).
- [ ] 6.3 **Tests first**: with fake timers (pattern in `DatabaseRecordPanel.test.tsx:154`, `vi.advanceTimersByTimeAsync`), type into the filter input, assert `onConfigChange` not called before 300ms and called once after; typing again before the timer resets it.
- [ ] 6.4 Validation: `rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx` and `rtk npm run source:lint`.

### Task 7 — Column move buttons disable at edges

- [ ] 7.1 Read `ColumnHeader.tsx` (props at line 46) and its menu (lines 56+). Add `canMoveLeft: boolean` and `canMoveRight: boolean` props; apply `disabled={!canMoveLeft}` / `disabled={!canMoveRight}` to the move-left/move-right menu buttons, using the same disabled styling the codebase uses elsewhere for menu buttons (search `disabled:` in `src/components/databases/` and reuse that class; if none exists use `disabled:opacity-40`).
- [ ] 7.2 In `DatabaseTableCanvas.tsx` header map (the `visibleColumns.map` that renders `ColumnHeader`), pass `canMoveLeft={index > 0}` and `canMoveRight={index < visibleColumns.length - 1}`.
- [ ] 7.3 **Tests first** (DatabaseTableCanvas.test.tsx): with three visible columns, the first header's move-left button is disabled and the last header's move-right is disabled; middle column has both enabled.
- [ ] 7.4 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` and `rtk npm run source:lint`.

## Final Validation

- [ ] `rtk npm run test:run` (entire suite; pre-existing failures elsewhere are out of scope — report, don't fix)
- [ ] `rtk npm run source:lint` (touched files clean)
- [ ] `rtk npm run build`
- [ ] `rtk git status` — confirm no files outside `src/components/databases/` were touched

## Out of Scope (deliberately)

- Accessibility labels, relation titles, mutation error surfacing → **Plan 1** (assumed merged first; if Plan 1 is not yet merged, Tasks 1–3 still work — they only add to existing patterns)
- Column config forms, currency/date formatting, select colors, lint hygiene → **Plan 3**
- Board view interactions, view tabs, record panel — untouched
