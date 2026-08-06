# Plan 1 — Database Table: Trust & Accessibility (P0)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. **If a referenced line number no longer matches, locate the symbol by name** — earlier plans in this series may have shifted lines.

## Goal

Fix the two P0 gaps from the database-table UX critique (score 17/40):

1. **Every table cell is operable and announced** — keyboard/AT users get meaningful labels; no unnamed interactive controls.
2. **No silent mutation failures** — every save/toggle/action that can fail shows the user an error instead of silently doing nothing.

Plus: relation cells show **human titles** (e.g. "The Great Gatsby") instead of opaque references ("book #4"), using the search index that already exists.

## Architecture

No new components, no new state systems, no new dependencies. Changes stay inside the existing component tree:

- `DatabaseWorkspace` already owns all data (`rows`, `cellsMap`, `columns`) — it becomes the single place that resolves relation titles and surfaces mutation errors.
- `DatabaseTableCanvas` already has a per-row save-error pattern — extend it to cover the checkbox toggle (currently fire-and-forget, see `DatabaseTableCanvas.tsx:221`) and to be per-cell.
- `CellRenderer` already renders relation cells (`CellRenderer.tsx:167`) — accept an optional titles map and fall back to the existing `"task #4"` format.

## Tech Stack

React 18 + TypeScript (strict) + Vite + Tailwind v4 + Vitest + RTL + `userEvent`. Tauri IPC only via the `repo` module (`src/db/repositories/databases`); the table never renders in a plain browser, so **do not attempt browser verification**.

## Global Constraints

- Prefix every shell command with `rtk` (e.g. `rtk npm run test:run`).
- **No browser verification** — validate via component tests, `tsc`, and biome only.
- Do not modify any file outside `src/components/databases/` and `src/db/repositories/search.ts` (read-only for search.ts). Other files have unrelated uncommitted work.
- No new dependencies. Use existing tokens/classes only (`bg-surface-elevated`, `text-danger`, `text-text-tertiary`, `rounded-card`, `shadow-lift`, `border-border`). No new motion/color vocabulary — if you think you need a new token, reuse an existing one instead.
- Write the failing test first (TDD), then the implementation, then run the validation commands for that task.
- Do not commit unless the user asks.

## File Structure

| File | Role |
|---|---|
| `src/components/databases/DatabaseTableCanvas.tsx` | cell buttons, aria labels, per-cell error display, relation titles prop |
| `src/components/databases/CellRenderer.tsx` | relation branch renders human titles |
| `src/components/databases/DatabaseWorkspace.tsx` | relation-title resolution; mutation error surfacing |
| `src/db/repositories/search.ts` | read-only source of `getSearchResultsForRefs` (already exported) |
| `src/components/databases/DatabaseTableCanvas.test.tsx` | new tests (uses `StatefulCanvas` harness, see line 56) |
| `src/components/databases/CellRenderer.test.tsx` | new tests |
| `src/components/databases/DatabaseWorkspace.test.tsx` | new tests |

## Implementation Tasks

### Task 1 — Label every table cell control

- [ ] 1.1 Read `src/components/databases/DatabaseTableCanvas.tsx` lines 180–243 (the `FragmentRow` cell render). Identify the two button variants inside each `<td>`: the editor-launch button (line 217) and the checkbox toggle button (same block).
- [ ] 1.2 Add `aria-label` to the editor-launch button (the non-checkbox one):
  `aria-label={`Edit ${col.name} for ${row.title || "Untitled row"}`}`
  Keep the existing `className="w-full text-left"`.
- [ ] 1.3 For the checkbox branch only: change the `<button>` to `role="checkbox"` with `aria-checked={value === "1"}` and `aria-label={`Toggle ${col.name} for ${row.title || "Untitled row"}`}`.
- [ ] 1.4 Give the `<table>` element an accessible name: add a new optional prop `tableLabel?: string` to `DatabaseTableCanvasProps` (line 14–33) and render `<caption className="sr-only">{tableLabel ?? "Database rows"}</caption>` as the first child of `<table>`. Wire it from `DatabaseWorkspace`'s render of `DatabaseTableCanvas` using the active view name (workspace has `activeView`; fall back to the database name).
- [ ] 1.5 **Tests first**: in `DatabaseTableCanvas.test.tsx`, assert (a) the edit button for a "Text" column of a row titled "Book A" has `aria-label` "Edit Text for Book A"; (b) the checkbox button has `role="checkbox"` and `aria-checked` matching its value; (c) the table has an accessible caption when `tableLabel` is passed.
- [ ] 1.6 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` then `rtk npx biome lint src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseWorkspace.tsx`.

### Task 2 — Surface checkbox save failures (per-cell error)

- [ ] 2.1 In `FragmentRow` (lines 180–241), the current `cellSaveError` is a single `string | null` shared per row and the alert (line 236–240) only renders while `isEditingThis`. Replace with a per-cell pointer:
  ```ts
  const [cellSaveError, setCellSaveError] = useState<{ columnId: number; message: string } | null>(null);
  ```
- [ ] 2.2 Wrap the checkbox save (line 221) in try/catch and set the error on failure:
  ```ts
  try { await onSaveCell(row.id, col.id, value === "1" ? "0" : "1"); }
  catch { setCellSaveError({ columnId: col.id, message: "Could not save this value. Try again." }); }
  ```
  (The editor path at 206–213 already catches — keep it, but write to the new shape.)
- [ ] 2.3 Render the `<p role="alert">` when `cellSaveError?.columnId === col.id` (both when editing and when the checkbox failed), and clear the error on the next successful save of that cell.
- [ ] 2.4 **Tests first**: extend `DatabaseTableCanvas.test.tsx` — make `onSaveCell` reject once; click the checkbox; assert `screen.getByRole("alert")` shows the message and the checkbox `aria-checked` did not change.
- [ ] 2.5 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` and `rtk npx biome lint src/components/databases/DatabaseTableCanvas.tsx`.

### Task 3 — Human labels for relation cells

- [ ] 3.1 Read `src/db/repositories/search.ts` — confirm `getSearchResultsForRefs(refs: RelationRef[]): Promise<SearchResult[]>` exists and returns `{ entity_type, entity_id, title, snippet }`. Read `decodeRelationRefs` in `src/lib/databaseViews.ts` (exported).
- [ ] 3.2 In `DatabaseWorkspace.tsx` add state `const [relationTitles, setRelationTitles] = useState<Map<string, string>>(new Map())` with key `` `${entity_type}:${entity_id}` ``.
- [ ] 3.3 In `loadData` (line 86), after `setCellsMap(cells)` succeeds: gather every relation-typed column (`column_type === "relation"`), decode each cell value with `decodeRelationRefs`, collect the unique refs across all rows, then:
  ```ts
  if (refs.length > 0) {
    const resolved = await getSearchResultsForRefs(refs);
    setRelationTitles(new Map(resolved.map((r) => [`${r.entity_type}:${r.entity_id}`, r.title])));
  } else {
    setRelationTitles(new Map());
  }
  ```
  Wrap in the same try/catch as the rest of `loadData` — on failure leave the map empty (relation cells fall back to the existing format; this is not a user-visible regression).
- [ ] 3.4 Pass `relationTitles={relationTitles}` to `DatabaseTableCanvas`. Add `relationTitles?: Map<string, string>` to `DatabaseTableCanvasProps` and forward it into `CellRenderer` (render sites: the cell button at line 228).
- [ ] 3.5 Add `relationTitles?: Map<string, string>` to `CellRendererProps` (line 6–11) and use it in the relation branch (line 167): look up `` `${entity_type}:${entity_id}` ``; when found render the title; when missing render the current fallback (keep existing format exactly).
- [ ] 3.6 **Tests first**: in `CellRenderer.test.tsx` add a case — relation value with a populated `relationTitles` map renders the title; without the map it renders the existing `"task #4"`-style fallback. In `DatabaseWorkspace.test.tsx`, mock `src/db/repositories/search`'s `getSearchResultsForRefs` to resolve one title and assert the table renders it (mock convention: the workspace test file already `vi.mock`s `../../db/repositories/databases` at module level — add a sibling mock for `../../db/repositories/search`).
- [ ] 3.7 Validation: `rtk npm run test:run -- src/components/databases/CellRenderer.test.tsx src/components/databases/DatabaseWorkspace.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx` then `rtk npm run source:lint`.

### Task 4 — No silent workspace mutations

- [ ] 4.1 Read `DatabaseWorkspace.tsx` mutation handlers: `handleAddRow` (235), `handleUpdateRow` (247), `handleUpdateCell` (255), `handleDuplicateActiveRow` (269), `handleConfirmDeleteRow` (279), `handleDuplicateRow` (296), `handleCellSave` (301), `handleAddColumn` (359), `handleRenameColumn` (382), `handleDeleteColumn` (387), `handleMoveColumn` (394), `handleTypeChange` (408), `confirmTypeChange` (436), `handleDuplicateDatabase` (445), `handleDeleteDatabase` (450), `handleCreateView` (182), `handleUpdateViewConfig` (175), `handleDuplicateView` (206), `handleDeleteView` (213).
- [ ] 4.2 Audit rule: **if the handler already try/catches its repo call and shows an inline error, leave it.** If it awaits without a catch, or `void`s the repo promise, wrap the repo call in try/catch and set workspace state `const [mutationError, setMutationError] = useState<string | null>(null)` (message: `err instanceof Error ? err.message : "Something went wrong"`). Clear `mutationError` at the start of the next successful action.
- [ ] 4.3 Render the error in the workspace toolbar area using the existing `src/components/ui/Notice.tsx` (import `Notice`, `tone="danger"`, with `role="alert"` and `aria-live="polite"` wrapper) — place it directly above the table when `mutationError` is set.
- [ ] 4.4 **Tests first**: in `DatabaseWorkspace.test.tsx`, make the mocked `repo.createRow` reject and assert the Notice text appears; then a succeeding `createRow` clears it.
- [ ] 4.5 Validation: `rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx` and `rtk npm run source:lint`.

## Final Validation

- [ ] `rtk npm run test:run` (entire suite; pre-existing failures elsewhere are out of scope — report them, do not fix)
- [ ] `rtk npm run source:lint` (touched files must be clean)
- [ ] `rtk npm run build` (tsc + vite)
- [ ] Confirm no files outside `src/components/databases/` were modified (`rtk git status` — unrelated dirty files must be untouched)

## Out of Scope (deliberately)

- Editing flow (Tab/Enter navigation, multi-select drafts, undo) → **Plan 2**
- Column config forms, currency/date formatting, select colors, lint hygiene → **Plan 3**
- Board view, record panel, view tabs — only touched if a shared symbol forces it (do not refactor them)
