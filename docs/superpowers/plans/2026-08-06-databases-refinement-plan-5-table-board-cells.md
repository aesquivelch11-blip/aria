# Databases Refinement — Plan 5: Table & Board Cells (grid editing, drag, type-aware filters, schema-edit UI)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the table a complete flat grid (clearable number cells, arrow-key navigation, inline title editing, row drag-reorder, widths that reset per view), give filters type-aware value controls, turn the board into the starved kanban of ADR-0002 (single-select grouping, manual card order, per-view card properties), wire ADR-0005's keep/clear schema edits behind confirms that name the count, and show relation titles with a keyboard-selectable picker.

**Architecture:** All UI work in `src/components/databases/*` — the canvas owns grid mechanics (editors, drag, widths) and calls workspace-owned mutation handlers; the toolbar owns filter/sort/group/property panels; the workspace owns all repository calls, confirm dialogs, and the keep/clear cell transforms (using Plan 4's pure decision functions). The board never sorts: it renders the view's filtered rows in manual `sort_order` order and persists drag via the same `reorderRows` path the table uses. dnd-kit (already installed) follows the `TaskList.tsx` precedent.

**Tech Stack:** React 18 + TypeScript strict, Vitest 2 + React Testing Library + `@testing-library/user-event`, dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`), lucide-react.

## Global Constraints

- Node 22; TypeScript strict; React 18; Vitest 2; Biome format/lint.
- Run one test file: `npx vitest run <path>`; one test: add `-t "<name>"`. Typecheck: `npm run build`.
- Component tests use React Testing Library + `@testing-library/user-event`. The SQL layer is mocked; repository modules are mocked per-test with `vi.mock`. Do NOT run project-wide lint/format; commit only the task's files.
- Terminology (locked): user-facing UI says **Row**/**Column** (not record/property). Where the current UI shows "records"/"properties", change to "rows"/"columns".

## Contracts from Plans 1-4 (already exist when this plan runs — consume, do NOT reimplement)

- Repository `src/db/repositories/databases.ts`: `reorderDatabases(orderedIds: number[]): Promise<void>`; `reorderRows(databaseId: number, orderedIds: number[]): Promise<void>` (already exists); `duplicateDatabase` (full copy); `getRows(databaseId)` now loads ALL rows (no cap); `getLastActiveViewId(databaseId: number): Promise<number | null>`; `setLastActiveViewId(databaseId: number, viewId: number): Promise<void>`; `updateColumn(id, patch)`; `updateView(id, patch)` (patch supports `view_type`).
- Engine `src/lib/databaseViews.ts`: `evaluateFilterRule(value: string | null, rule: DatabaseFilterRule, columnType?: ColumnType): boolean`; `parseDatabaseViewConfig` now returns optional `cardPropertyIds?: number[]`.
- Types `src/db/types.ts`: `DatabaseFilterOperator` now includes `"gt"|"lt"|"gte"|"lte"|"range"` (plus legacy `before`/`after`, which the UI must NOT offer); `DatabaseFilterRule` has optional `value2?: string | null` (range end bound); `DatabaseViewConfig` has optional `cardPropertyIds?: number[]`.
- Schema-edit logic `src/lib/databaseSchemaEdits.ts`: `typeChangeKeepsValues(from: ColumnType, to: ColumnType): boolean`; `isNumericColumnType(t): boolean`; `valueAfterOptionDelete(value: string | null, columnType: ColumnType, deletedOptionId: string): string | null`; `canDeleteOption(remainingOptionCount: number): boolean`; `valueAfterRatingMaxShrink(value: string | null, newMax: number): string | null`.
- Cell value encodings: select = option id string; multi_select = JSON array of option id strings; relation = JSON array of `{entity_type, entity_id}` (use `encodeRelationRefs`/`decodeRelationRefs` from databaseViews.ts); checkbox = "1"/"0"; number/currency/rating = numeric string; date = "YYYY-MM-DD". FILTER value encodings the toolbar controls MUST produce: select/multi_select = option id; relation = `"<entity_type>:<entity_id>"`; date range = `value`=start, `value2`=end (either may be empty).

## File Structure

- `src/components/databases/CellEditor.tsx` — MODIFY: clearable NumberEditor, arrow keys, dead CheckboxEditor removal.
- `src/components/databases/DatabaseTableCanvas.tsx` — MODIFY: title editing, row drag-reorder, width reset, new props.
- `src/components/databases/DatabaseWorkspace.tsx` — MODIFY: `handleReorderRows`, change-type keep/clear confirm, `EditColumnForm`, board wiring, record-panel titles.
- `src/components/databases/DatabaseViewToolbar.tsx` — MODIFY: type-aware filter controls + operator set, group-by single-select, card-properties picker, per-view reorder removal.
- `src/components/databases/DatabaseBoard.tsx` — MODIFY: single-select grouping, manual order, within-column reorder, `cardPropertyIds` cards.
- `src/components/databases/ColumnHeader.tsx` — MODIFY: "Edit config" menu item.
- `src/components/databases/DatabaseRecordPanel.tsx` — MODIFY: `relationTitles` prop.
- `src/components/databases/RelationPicker.tsx` — MODIFY: keyboard selection (listbox pattern).
- Tests: `DatabaseTableCanvas.test.tsx`, `DatabaseWorkspace.test.tsx`, `DatabaseViewToolbar.test.tsx`, `DatabaseBoard.test.tsx`, `DatabaseRecordPanel.test.tsx`, `RelationPicker.test.tsx` — MODIFY (append tests; add dnd-kit mocks where noted).

---

### Task 1: Clearable number/currency cells + delete the dead CheckboxEditor

**Files:**
- Modify: `src/components/databases/CellEditor.tsx:109-118` (NumberEditor `commit`), `src/components/databases/CellEditor.tsx:333-345` (delete `CheckboxEditor`), `src/components/databases/CellEditor.tsx:465-466` (delete `case "checkbox"`)
- Test: `src/components/databases/DatabaseTableCanvas.test.tsx` (append tests)

**Interfaces:**
- Consumes: nothing new. `NumberEditor` already serves both `number` and `currency` (CellEditor switch, lines 122-130).
- Produces: a blank number/currency cell saves as `null` (empty means empty, story 29); checkbox cells never route through `CellEditor` (the canvas toggles them in the renderer and the record panel toggles them directly — verified: `DatabaseTableCanvas.tsx:446` renders editors only when `col.column_type !== "checkbox"`, and `DatabaseRecordPanel.tsx:244-253` toggles checkboxes without `CellEditor`, so the `CheckboxEditor` branch is unreachable; the only references are its definition and the switch case).

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseTableCanvas.test.tsx` (the `props` fixture already exists):

```tsx
  it("saves a cleared number cell as null", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const numCol = {
      ...columns[0],
      name: "Count",
      column_type: "number" as const,
      config: "{}",
    };
    const cellsMap = new Map([
      [1, [{ id: 1, row_id: 1, column_id: 1, value: "5" }]],
    ]);
    render(
      <StatefulCanvas
        {...props}
        columns={[numCol]}
        visibleColumns={[numCol]}
        cellsMap={cellsMap}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Count for Alpha" }));
    await user.clear(screen.getByRole("spinbutton"));
    await user.keyboard("{Enter}");
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, null);
  });

  it("toggles checkbox cells without ever opening an editor", async () => {
    const user = userEvent.setup();
    const checkColumn = {
      ...columns[0],
      column_type: "checkbox" as const,
      config: "{}",
    };
    const { container } = render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkColumn]}
        visibleColumns={[checkColumn]}
      />,
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Toggle Status for Alpha" }),
    );
    expect(container.querySelector("input")).toBeNull();
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "saves a cleared number cell"`
Expected: FAIL — today `Number("")` is `0`, not NaN, so the commit submits `"0"` and `onSaveCell` is called with `"0"`, not `null`.

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "toggles checkbox cells"`
Expected: PASS (this test is a regression guard for the deletion below; it passes both before and after).

- [x] **Step 3: Make the number editor commit `null` for a blank draft**

In `src/components/databases/CellEditor.tsx`, replace the `commit` body inside `NumberEditor` (lines 109-118):

```ts
  async function commit(moveDir?: MoveDir) {
    if (submitted.current) return;
    submitted.current = true;
    try {
      // ponytail: reject partial inputs like "." or "1."
      const num = Number(draft);
      await onSubmit(Number.isNaN(num) ? value : String(num));
      if (moveDir) onMove?.(moveDir);
    } catch {
      // per-cell error already renders; stay in place
    }
  }
```

with:

```ts
  async function commit(moveDir?: MoveDir) {
    if (submitted.current) return;
    submitted.current = true;
    try {
      if (draft.trim() === "") {
        // A blank number/currency cell really means empty (story 29).
        await onSubmit(null);
      } else {
        // ponytail: reject partial inputs like "." or "1."
        const num = Number(draft);
        await onSubmit(Number.isNaN(num) ? value : String(num));
      }
      if (moveDir) onMove?.(moveDir);
    } catch {
      // per-cell error already renders; stay in place
    }
  }
```

- [x] **Step 4: Delete the dead `CheckboxEditor`**

In `src/components/databases/CellEditor.tsx`, delete the whole `CheckboxEditor` function (lines 333-345):

```ts
function CheckboxEditor({
  value,
  onSubmit,
}: {
  value: string;
  onSubmit: (v: string) => void;
}) {
  useEffect(() => {
    onSubmit(value === "1" ? "0" : "1");
    // ponytail: fire once on mount, no cleanup needed
  }, [value, onSubmit]);
  return null;
}
```

Then delete the switch case (lines 464-467):

```ts
    case "checkbox":
      return <CheckboxEditor value={safeValue} onSubmit={absorb} />;
```

- [x] **Step 5: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx`
Expected: PASS (all, including the existing checkbox toggle tests).

- [x] **Step 6: Commit**

```bash
git add src/components/databases/CellEditor.tsx src/components/databases/DatabaseTableCanvas.test.tsx
git commit -m "feat(db): clearable number cells, remove dead checkbox editor"
```

---

### Task 2: Arrow-key cell navigation in the table grid

**Files:**
- Modify: `src/components/databases/CellEditor.tsx` — `TextEditor` onKeyDown (lines 77-84), `NumberEditor` onKeyDown (lines 129-136), `DateEditor` onKeyDown (lines 178-186), `SelectEditor` onKeyDown (lines 217-225), `MultiSelectEditor` root onKeyDown (lines 295-302), `RatingEditor` signature (lines 346-358) + root div (lines 373-374), `CellEditor` rating case (lines 468-473)
- Test: `src/components/databases/DatabaseTableCanvas.test.tsx` (append tests)

**Interfaces:**
- Consumes: the existing `nextCell` helper and `onMove` prop wiring in `DatabaseTableCanvas.tsx:469-472` (already used by Enter/Tab).
- Produces: ArrowUp/ArrowDown always move to the next cell; ArrowLeft/ArrowRight move only at the caret edges in text/number editors (so typing arrows still edit), and always in date/select/multi-select/rating editors. Enter/Tab/Escape behavior is unchanged.

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseTableCanvas.test.tsx`:

```tsx
  it("moves the editor down with ArrowDown", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={
          new Map([[2, [{ id: 2, row_id: 2, column_id: 1, value: "Beta val" }]]])
        }
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "X");
    await user.keyboard("{ArrowDown}");
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, "X");
    expect(await screen.findByDisplayValue("Beta val")).toBeVisible();
  });

  it("moves the editor right with ArrowRight at the end of the text", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={
          new Map([
            [1, [{ id: 1, row_id: 1, column_id: 2, value: "Row1 C2" }]],
            [2, [{ id: 2, row_id: 2, column_id: 1, value: "Row2 C1" }]],
          ])
        }
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "A");
    await user.keyboard("{ArrowRight}");
    expect(await screen.findByDisplayValue("Row1 C2")).toBeVisible();
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "ArrowDown"`
Expected: FAIL — ArrowDown is not handled today, so the editor stays put and `findByDisplayValue("Beta val")` times out.

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "ArrowRight at the end"`
Expected: FAIL — same reason.

- [x] **Step 3: Add arrow handling to the text and number editors**

In `src/components/databases/CellEditor.tsx`, replace the `TextEditor` onKeyDown (lines 77-84):

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void commit(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
      }}
```

with:

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void commit(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
        // Spreadsheet arrows: up/down always navigate; left/right only at
        // the caret edges so in-cell text editing keeps working.
        else if (e.key === "ArrowDown") {
          e.preventDefault();
          void commit("down");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          void commit("up");
        } else if (
          e.key === "ArrowRight" &&
          e.currentTarget.selectionStart === e.currentTarget.value.length
        ) {
          e.preventDefault();
          void commit("right");
        } else if (e.key === "ArrowLeft" && e.currentTarget.selectionStart === 0) {
          e.preventDefault();
          void commit("left");
        }
      }}
```

Replace the `NumberEditor` onKeyDown (lines 129-136):

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void commit(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
      }}
```

with the same replacement block (identical code; the arrow rules match `TextEditor`):

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") void commit(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void commit(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
        // Spreadsheet arrows: up/down always navigate; left/right only at
        // the caret edges so in-cell text editing keeps working.
        else if (e.key === "ArrowDown") {
          e.preventDefault();
          void commit("down");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          void commit("up");
        } else if (
          e.key === "ArrowRight" &&
          e.currentTarget.selectionStart === e.currentTarget.value.length
        ) {
          e.preventDefault();
          void commit("right");
        } else if (e.key === "ArrowLeft" && e.currentTarget.selectionStart === 0) {
          e.preventDefault();
          void commit("left");
        }
      }}
```

- [x] **Step 4: Add arrow handling to the date and select editors**

In `src/components/databases/CellEditor.tsx`, replace the `DateEditor` onKeyDown (lines 178-186):

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") onMove?.(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          onMove?.(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
      }}
```

with:

```ts
      onKeyDown={(e) => {
        if (e.key === "Enter") onMove?.(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          onMove?.(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
        // Date commits on change, so arrows are pure navigation.
        else if (e.key === "ArrowDown") {
          e.preventDefault();
          onMove?.("down");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          onMove?.("up");
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onMove?.("right");
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onMove?.("left");
        }
      }}
```

Replace the `SelectEditor` onKeyDown (lines 217-225) — it is textually identical to the `DateEditor` block shown above — with the same replacement block (identical code).

- [x] **Step 5: Add arrow handling to the multi-select editor**

In `src/components/databases/CellEditor.tsx`, replace the `MultiSelectEditor` root onKeyDown (lines 295-302):

```tsx
      onKeyDown={(e) => {
        if (e.key === "Enter") void apply(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void apply(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
      }}
```

with:

```tsx
      onKeyDown={(e) => {
        if (e.key === "Enter") void apply(e.shiftKey ? "up" : "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          void apply(e.shiftKey ? "left" : "right");
        } else if (e.key === "Escape") onCancel();
        else if (e.key === "ArrowDown") {
          e.preventDefault();
          void apply("down");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          void apply("up");
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          void apply("right");
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          void apply("left");
        }
      }}
```

- [x] **Step 6: Add arrow handling to the rating editor**

In `src/components/databases/CellEditor.tsx`, replace the `RatingEditor` signature (lines 346-358):

```ts
function RatingEditor({
  value,
  max,
  onSubmit,
  onCancel,
}: {
  value: string;
  max: number;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
```

with:

```ts
function RatingEditor({
  value,
  max,
  onSubmit,
  onCancel,
  onMove,
}: {
  value: string;
  max: number;
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
```

and replace its root div opening tag:

```tsx
  return (
    <div ref={rootRef} className="flex gap-1">
```

with:

```tsx
  return (
    <div
      ref={rootRef}
      className="flex gap-1"
      onKeyDown={(e) => {
        // Star clicks commit instantly, so arrows are pure navigation.
        if (e.key === "ArrowDown") {
          e.preventDefault();
          onMove?.("down");
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          onMove?.("up");
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onMove?.("right");
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onMove?.("left");
        }
      }}
    >
```

- [x] **Step 7: Pass `onMove` to `RatingEditor`**

In `src/components/databases/CellEditor.tsx`, replace the rating case (lines 468-473):

```ts
    case "rating":
      return (
        <RatingEditor
          value={safeValue}
          max={cfg.max ?? 5}
          onSubmit={absorb}
          onCancel={onCancel}
        />
      );
```

with:

```ts
    case "rating":
      return (
        <RatingEditor
          value={safeValue}
          max={cfg.max ?? 5}
          onSubmit={absorb}
          onCancel={onCancel}
          onMove={onMove}
        />
      );
```

- [x] **Step 8: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx`
Expected: PASS (all — the existing Enter/Tab navigation tests still pass).

- [x] **Step 9: Commit**

```bash
git add src/components/databases/CellEditor.tsx src/components/databases/DatabaseTableCanvas.test.tsx
git commit -m "feat(db): arrow-key navigation between table cells"
```

---

### Task 3: Inline row-title editing in the table grid

**Files:**
- Modify: `src/components/databases/DatabaseTableCanvas.tsx:1-2` (lucide import), `:87-111` (props), `:113-145` (destructure), `:312-339` (tbody rows → pass props), `:349-375` (FragmentRow props), `:428-437` (title cell)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:768-803` (tableProps wiring)
- Test: `src/components/databases/DatabaseTableCanvas.test.tsx` (append), `src/components/databases/DatabaseWorkspace.test.tsx` (mock block + append)

**Interfaces:**
- Consumes: `handleUpdateRow(rowId, patch)` in `DatabaseWorkspace.tsx:334-342` — the existing row title update path (rethrows; workspace surfaces the error banner).
- Produces: `DatabaseTableCanvasProps.onUpdateRowTitle: (rowId: number, title: string) => Promise<void>`. The sticky title cell gains a hover-visible "Rename row" affordance that swaps the open-row button for an input; Enter/blur saves, Escape cancels. Single-click still opens the record panel.

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseTableCanvas.test.tsx`:

```tsx
  it("renames a row title inline and saves via onUpdateRowTitle", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseTableCanvas {...props} onUpdateRowTitle={onUpdateRowTitle} />,
    );
    await user.click(screen.getByRole("button", { name: "Rename row: Alpha" }));
    const input = screen.getByLabelText("Title of Alpha");
    await user.clear(input);
    await user.type(input, "Beta");
    await user.keyboard("{Enter}");
    expect(onUpdateRowTitle).toHaveBeenCalledWith(1, "Beta");
  });

  it("cancels inline title editing on Escape", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn();
    render(
      <DatabaseTableCanvas {...props} onUpdateRowTitle={onUpdateRowTitle} />,
    );
    await user.click(screen.getByRole("button", { name: "Rename row: Alpha" }));
    await user.type(screen.getByLabelText("Title of Alpha"), "Beta");
    await user.keyboard("{Escape}");
    expect(onUpdateRowTitle).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Open Alpha" })).toBeVisible();
  });
```

In `src/components/databases/DatabaseWorkspace.test.tsx`, add `updateRow: vi.fn(),` to the `vi.mock("../../db/repositories/databases", ...)` factory (alphabetical, next to `upsertCell`), then append:

```tsx
  it("renames a row from the table title cell", async () => {
    const user = userEvent.setup();
    const { updateRow } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateRow.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "Rename row: Alpha" }),
    );
    await user.clear(screen.getByLabelText("Title of Alpha"));
    await user.type(screen.getByLabelText("Title of Alpha"), "Beta");
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(updateRow).toHaveBeenCalledWith(1, { title: "Beta" }),
    );
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "renames a row title"`
Expected: FAIL — no "Rename row: Alpha" button exists yet. (The file also fails to compile until Step 3 adds the prop and Step 4 updates the shared `props` fixture.)

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "renames a row from the table title"`
Expected: FAIL — same reason.

- [x] **Step 3: Update the shared `props` fixture**

The new `onUpdateRowTitle` prop is required, so every test that spreads `props` must compile. In the shared fixture (after `onDuplicateRow: vi.fn(),`), insert:

```tsx
  onUpdateRowTitle: vi.fn(),
```

- [x] **Step 4: Add the `onUpdateRowTitle` prop to the canvas**

In `src/components/databases/DatabaseTableCanvas.tsx`, replace line 1:

```ts
import { ArrowDown, ArrowUp, MoreHorizontal } from "lucide-react";
```

with:

```ts
import { ArrowDown, ArrowUp, GripVertical, MoreHorizontal, Pencil } from "lucide-react";
```

In the props interface, after `onDuplicateRow` (line 101), insert:

```ts
  onUpdateRowTitle: (rowId: number, title: string) => Promise<void>;
```

In the destructure list, after `onDuplicateRow` (line 129), insert:

```ts
  onUpdateRowTitle,
```

- [x] **Step 5: Thread the prop to `FragmentRow` and add the editable title cell**

In the tbody block (lines 312-339), add the two props to the `FragmentRow` element:

```tsx
          {rows.map((row) => {
            return (
              <FragmentRow
                key={row.id}
                row={row}
                rows={rows}
                visibleColumns={visibleColumns}
                rowMenuId={rowMenuId}
                setRowMenuId={setRowMenuId}
                getCellVal={getCellVal}
                editingCell={editingCell}
                relationTitles={relationTitles}
                onOpenRow={onOpenRow}
                onEditCell={onEditCell}
                onCancelCellEdit={onCancelCellEdit}
                onSaveCell={onSaveCell}
                onDuplicateRow={onDuplicateRow}
                onUpdateRowTitle={onUpdateRowTitle}
                onRequestDeleteRow={onRequestDeleteRow}
              />
            );
          })}
```

In the `FragmentRow` signature (lines 349-375), after `onDuplicateRow`, add:

```ts
  onUpdateRowTitle: (rowId: number, title: string) => Promise<void>;
```

to both the parameter list and the props type.

- [x] **Step 6: Implement the editable title cell in `FragmentRow`**

In `FragmentRow`, after the existing `rowCellSignature` effect (lines 418-424), insert:

```ts
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(row.title);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  async function commitTitle() {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (!trimmed || trimmed === row.title) return;
    try {
      await onUpdateRowTitle(row.id, trimmed);
    } catch {
      // workspace surfaces the error banner; the row keeps its old title
    }
  }
```

Replace the sticky title cell (lines 428-437):

```tsx
      <td className="sticky left-0 z-10 bg-surface-elevated px-3 py-2">
        <button
          type="button"
          aria-label={`Open ${row.title}`}
          onClick={(event) => onOpenRow(row.id, event.currentTarget)}
          className="block w-full truncate text-left font-medium text-text hover:text-accent"
        >
          {row.title || "Untitled"}
        </button>
      </td>
```

with:

```tsx
      <td className="sticky left-0 z-10 bg-surface-elevated px-3 py-2">
        {editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            aria-label={`Title of ${row.title || "Untitled row"}`}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void commitTitle();
              else if (e.key === "Escape") {
                setTitleDraft(row.title);
                setEditingTitle(false);
              }
            }}
            className="w-full rounded-sm border border-accent bg-surface-elevated px-1 py-0.5 text-sm font-medium text-text outline-none"
          />
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Open ${row.title}`}
              onClick={(event) => onOpenRow(row.id, event.currentTarget)}
              className="block w-full truncate text-left font-medium text-text hover:text-accent"
            >
              {row.title || "Untitled"}
            </button>
            <button
              type="button"
              aria-label={`Rename row: ${row.title || "Untitled"}`}
              onClick={() => {
                setTitleDraft(row.title);
                setEditingTitle(true);
              }}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text group-hover:opacity-100 group-focus-within:opacity-100"
            >
              <Pencil size={12} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        )}
      </td>
```

- [x] **Step 7: Wire the workspace handler**

In `src/components/databases/DatabaseWorkspace.tsx`, in the `tableProps` object, after `onDuplicateRow: handleDuplicateRow,` (line 791), insert:

```ts
              onUpdateRowTitle: (rowId, title) =>
                handleUpdateRow(rowId, { title }),
```

- [x] **Step 8: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all).

- [x] **Step 9: Commit**

```bash
git add src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): inline row title editing in the table"
```

---

### Task 4: Row drag-reorder in the table (dnd-kit) + `reorderRows` wiring

**Files:**
- Modify: `src/components/databases/DatabaseTableCanvas.tsx:1-16` (imports), `:87-111` (props), `:113-145` (destructure), `:192-201` (`handleColumnDragEnd` → unified `handleDragEnd`), `:312-339` (tbody SortableContext), `:349-375` (FragmentRow props), `:557-576` (actions cell grip), `:581-590` (tr opening tag)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:541-546` (add `handleReorderRows` after `handleReorderColumns`), `:768-803` (tableProps wiring)
- Test: `src/components/databases/DatabaseTableCanvas.test.tsx` (dnd mock already present; append tests), `src/components/databases/DatabaseWorkspace.test.tsx` (add dnd-kit mock block; append test)

**Interfaces:**
- Consumes: `repo.reorderRows(databaseId, orderedIds)` (exists); dnd-kit pattern from `src/components/tasks/TaskList.tsx` (`useSortable`, `arrayMove` in `onDragEnd`); `mergeReorderedColumnIds` (existing column drag).
- Produces: `DatabaseTableCanvasProps.onReorderRows: (orderedIds: number[]) => Promise<void>` — required. Row drags use string ids `"row-<id>"` so they can never collide with numeric column ids in the shared `DndContext`; reorder is only offered when `sort` is empty (manual order only, ADR-0002). Workspace implements it as `handleReorderRows` (calls `repo.reorderRows(databaseId, orderedIds)` then reloads).

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseTableCanvas.test.tsx` (the file already mocks `@dnd-kit/core` and `@dnd-kit/sortable` and captures `capturedOnDragEnd`):

```tsx
  it("persists the row order when a row is dragged", () => {
    const twoRows = [
      { ...rows[0], id: 11, title: "Alpha" },
      { ...rows[0], id: 12, title: "Beta" },
    ];
    const onReorderRows = vi.fn();
    render(
      <DatabaseTableCanvas
        {...props}
        rows={twoRows}
        onReorderRows={onReorderRows}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Reorder row: Alpha" }),
    ).toBeVisible();
    capturedOnDragEnd?.({
      active: { id: "row-11" },
      over: { id: "row-12" },
    } as DragEndEvent);
    expect(onReorderRows).toHaveBeenCalledWith([12, 11]);
  });

  it("hides the row drag handle while a sort is applied", () => {
    render(
      <DatabaseTableCanvas
        {...props}
        sort={[{ columnId: 1, dir: "ASC" }]}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Reorder row: Alpha" }),
    ).not.toBeInTheDocument();
  });
```

In `src/components/databases/DatabaseWorkspace.test.tsx`, add the dnd-kit mocks at the top of the file (after the existing `vi.mock` blocks), plus the captured-handler plumbing:

```tsx
import type { Active, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";

let capturedOnDragEnd: ((event: DragEndEvent) => void) | null = null;

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  DndContext: (props: { children: ReactNode; onDragEnd?: (e: DragEndEvent) => void }) => {
    capturedOnDragEnd = props.onDragEnd ?? null;
    return <>{props.children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  })),
  horizontalListSortingStrategy: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
  arrayMove: (arr: number[], from: number, to: number) => {
    const copy = [...arr];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    return copy;
  },
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn(() => "") } },
}));
```

Append the workspace test:

```tsx
  it("persists a table row drag through reorderRows", async () => {
    const { reorderRows } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    reorderRows.mockResolvedValue(undefined);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    getRows.mockResolvedValue(twoRows);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(await screen.findByRole("button", { name: "Open Alpha" })).toBeVisible();
    capturedOnDragEnd?.({
      active: { id: "row-1" },
      over: { id: "row-2" },
    } as DragEndEvent);
    await waitFor(() =>
      expect(reorderRows).toHaveBeenCalledWith(1, [2, 1]),
    );
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "persists the row order"`
Expected: FAIL — no `onReorderRows` prop and no row drag handle yet (TS error until Steps 3-4 add the prop and update the fixture; after the prop exists the handle assertion still fails).

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "persists a table row drag"`
Expected: FAIL — `handleReorderRows` not wired.

- [x] **Step 3: Update the shared `props` fixture**

`onReorderRows` is required, so every test that spreads `props` must compile. In the shared fixture (after `onReorderColumns: vi.fn(),`), insert:

```tsx
  onReorderRows: vi.fn(),
```

- [x] **Step 4: Add the `onReorderRows` prop and unified drag handler**

In `src/components/databases/DatabaseTableCanvas.tsx`, replace the dnd imports (lines 1-16) — add `useSortable`, `verticalListSortingStrategy`, and `CSS`:

```ts
import { ArrowDown, ArrowUp, GripVertical, MoreHorizontal, Pencil } from "lucide-react";
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
```

In the props interface, after `onReorderColumns` (line 110), insert:

```ts
  onReorderRows: (orderedIds: number[]) => Promise<void>;
```

In the destructure list, after `onReorderColumns` (line 136), insert:

```ts
  onReorderRows,
```

Replace `handleColumnDragEnd` (lines 192-201):

```ts
  function handleColumnDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const visibleIds = visibleColumns.map((c) => c.id);
    const oldIndex = visibleIds.indexOf(active.id as number);
    const newIndex = visibleIds.indexOf(over.id as number);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(visibleIds, oldIndex, newIndex);
    void onReorderColumns(mergeReorderedColumnIds(columns, reordered));
  }
```

with a dispatcher that handles both row and column drags:

```ts
  // One DndContext drives two SortableContexts: the header (columns) and the
  // body (rows). Row ids are string-prefixed ("row-<id>") so row and column
  // ids can never collide in the shared context.
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    if (typeof active.id === "string" && active.id.startsWith("row-")) {
      // Manual order only applies when no explicit sort is applied.
      if (sort.length > 0) return;
      const overId = typeof over.id === "string" ? over.id : "";
      if (!overId.startsWith("row-")) return;
      const activeRowId = Number(active.id.slice(4));
      const overRowId = Number(overId.slice(4));
      const oldIndex = rows.findIndex((r) => r.id === activeRowId);
      const newIndex = rows.findIndex((r) => r.id === overRowId);
      if (oldIndex < 0 || newIndex < 0) return;
      void onReorderRows(arrayMove(rows.map((r) => r.id), oldIndex, newIndex));
      return;
    }

    const visibleIds = visibleColumns.map((c) => c.id);
    const oldIndex = visibleIds.indexOf(active.id as number);
    const newIndex = visibleIds.indexOf(over.id as number);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(visibleIds, oldIndex, newIndex);
    void onReorderColumns(mergeReorderedColumnIds(columns, reordered));
  }
```

In the render, change the column `DndContext`'s `onDragEnd` (line 230):

```tsx
        onDragEnd={handleColumnDragEnd}
```

to:

```tsx
        onDragEnd={handleDragEnd}
```

- [x] **Step 5: Wrap the tbody rows in a SortableContext**

Replace the tbody block (lines 312-339) with:

```tsx
        <tbody>
          <SortableContext
            items={rows.map((r) => `row-${r.id}`)}
            strategy={verticalListSortingStrategy}
          >
            {rows.map((row) => {
              return (
                <FragmentRow
                  key={row.id}
                  row={row}
                  rows={rows}
                  visibleColumns={visibleColumns}
                  rowMenuId={rowMenuId}
                  setRowMenuId={setRowMenuId}
                  getCellVal={getCellVal}
                  editingCell={editingCell}
                  relationTitles={relationTitles}
                  onOpenRow={onOpenRow}
                  onEditCell={onEditCell}
                  onCancelCellEdit={onCancelCellEdit}
                  onSaveCell={onSaveCell}
                  onDuplicateRow={onDuplicateRow}
                  onUpdateRowTitle={onUpdateRowTitle}
                  onRequestDeleteRow={onRequestDeleteRow}
                  canReorderRows={sort.length === 0}
                />
              );
            })}
          </SortableContext>
        </tbody>
```

- [x] **Step 6: Make `FragmentRow` sortable and add the grip**

In `FragmentRow`'s props type and destructure (lines 349-375), after `onRequestDeleteRow?: (row: DatabaseRow) => void;`, add:

```ts
  canReorderRows: boolean;
```

At the top of `FragmentRow`'s body (before the existing `cellSaveError` state, line ~356), add:

```ts
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: `row-${row.id}` });
```

Replace the `<tr>` opening tag (lines 426-427):

```tsx
  return (
    <tr className="group border-b border-border transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated">
```

with:

```tsx
  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "group motion-sortable-item border-b border-border transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated",
        isDragging && "relative z-10 opacity-80",
      )}
    >
```

Replace the actions cell wrapper (lines 571-572):

```tsx
      <td className="w-8 px-1 py-2">
        <div className="relative">
```

with:

```tsx
      <td className="w-8 px-1 py-2">
        <div className="relative flex items-center justify-end gap-0.5">
          {canReorderRows && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder row: ${row.title || "Untitled"}`}
              className="flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
            >
              <GripVertical size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
```

- [x] **Step 7: Implement `handleReorderRows` in the workspace**

In `src/components/databases/DatabaseWorkspace.tsx`, after `handleReorderColumns` (lines 541-546), insert:

```ts
  async function handleReorderRows(orderedIds: number[]) {
    await wrapMutation(async () => {
      await repo.reorderRows(databaseId, orderedIds);
      await loadData({ silent: true });
    });
  }
```

In `tableProps`, after `onReorderColumns: handleReorderColumns,` (line 796), insert:

```ts
              onReorderRows: handleReorderRows,
```

- [x] **Step 8: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all — the existing column-drag test still routes through the same captured handler).

- [x] **Step 9: Commit**

```bash
git add src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): drag rows to reorder the table manually"
```

---

### Task 5: Reset live column widths on view switch

**Files:**
- Modify: `src/components/databases/DatabaseTableCanvas.tsx:87-111` (props), `:113-145` (destructure), `:168-176` (width state + reset effect)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:768-803` (tableProps wiring)
- Test: `src/components/databases/DatabaseTableCanvas.test.tsx` (append)

**Interfaces:**
- Consumes: `activeView.id` in the workspace (already the active view's id).
- Produces: `DatabaseTableCanvasProps.viewId: number` — required. An effect resets the optimistic `liveWidths` map when `viewId` changes, so resized widths never ghost into another view (story 42). Persisted widths (`columnWidths`) still apply per view.

- [x] **Step 1: Write the failing test**

Append to `src/components/databases/DatabaseTableCanvas.test.tsx`:

```tsx
  it("resets live column widths when the view changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<StatefulCanvas {...props} viewId={1} />);
    const separator = screen.getAllByRole("separator", {
      name: "Resize column",
    })[0];
    separator.focus();
    await user.keyboard("{ArrowRight}");
    expect(separator).toHaveAttribute("aria-valuenow", "256");
    rerender(<StatefulCanvas {...props} viewId={2} />);
    await waitFor(() =>
      expect(
        screen.getAllByRole("separator", { name: "Resize column" })[0],
      ).toHaveAttribute("aria-valuenow", "240"),
    );
  });
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx -t "resets live column widths"`
Expected: FAIL — the keyboard nudge sets the live title width to 256, and re-rendering with a new `viewId` keeps `liveWidths` (no reset), so `aria-valuenow` stays `"256"`. (The file also fails to compile until Steps 3-4 add the prop and update the fixture.)

- [x] **Step 3: Update the shared `props` fixture**

`viewId` is required, so every test that spreads `props` must compile. In the shared fixture (after `databaseId: 1,`), insert:

```tsx
  viewId: 1,
```

- [x] **Step 4: Add the `viewId` prop and reset effect**

In `src/components/databases/DatabaseTableCanvas.tsx`, in the props interface, after `databaseId: number;` (line 88), insert:

```ts
  viewId: number;
```

In the destructure list, after `databaseId,` (line 114), insert:

```ts
  viewId,
```

After the `liveWidths` state declaration (lines 168-176):

```ts
  // Column widths are applied optimistically: dragging updates local state
  // immediately for smooth feedback, while the persisted value (saved to
  // the view config on drag end) supplies the width on the next load.
  const [liveWidths, setLiveWidths] = useState<Record<string, number>>({});
```

insert the reset effect:

```ts
  // Reset optimistic widths when the active view changes so stale widths
  // never ghost into another view (story 42).
  useEffect(() => {
    setLiveWidths({});
  }, [viewId]);
```

- [x] **Step 5: Wire the workspace**

In `src/components/databases/DatabaseWorkspace.tsx`, in `tableProps`, after `databaseId,` (line 770), insert:

```ts
              viewId: activeView.id,
```

- [x] **Step 6: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all).

- [x] **Step 7: Commit**

```bash
git add src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseTableCanvas.test.tsx
git commit -m "fix(db): reset live column widths on view switch"
```

---

### Task 6: Type-aware filter value controls + new operator set

**Files:**
- Modify: `src/components/databases/DatabaseViewToolbar.tsx:1-26` (imports), `:46-59` (`OPERATORS_BY_TYPE`), `:510-631` (`FilterRow`: value2 state + handlers, column-change value reset, operator labels, value control)
- Test: `src/components/databases/DatabaseViewToolbar.test.tsx` (mock search; append tests)

**Interfaces:**
- Consumes: `evaluateFilterRule`/`decodeRelationRefs` contracts (Plan 3); `DatabaseFilterRule.value2` (Plan 3); `RelationPicker` (task 12 improves its keyboard support, but the existing API is already sufficient here).
- Produces: filter value encodings per ADR-0004 — select/multi_select = option id, relation = `"<entity_type>:<entity_id>"`, checkbox = `"1"`/`"0"`, date range = `value`+`value2` (either may be empty), number/currency/rating = numeric string, text/url = text. `OPERATORS_BY_TYPE` drops `contains` from select/multi_select, drops `before`/`after` from date (replaced by `range`), and adds `gt`/`lt`/`gte`/`lte` to number/currency/rating. `is_empty`/`is_not_empty` show no value control. Changing the filter column resets `value`/`value2`.

- [x] **Step 1: Write the failing tests**

In `src/components/databases/DatabaseViewToolbar.test.tsx`, add the search mock after the existing imports:

```tsx
vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

const { search } = vi.mocked(await import("../../db/repositories/search"));
```

Append to the `describe` block (the `columns` fixture already has Status = select and Priority = number):

```tsx
  it("picks a select option id as the filter value", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 1, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Value"), "done");
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [expect.objectContaining({ columnId: 1, value: "done" })],
      }),
    );
  });

  it("filters a relation column by a picked entity", async () => {
    const user = userEvent.setup();
    const relationCol = {
      id: 5,
      database_id: 1,
      name: "Linked",
      column_type: "relation" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    search.mockResolvedValue([
      { entity_type: "task", entity_id: 7, title: "Run", snippet: "" },
    ]);
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, relationCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 5, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "run",
    );
    await user.click(await screen.findByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(onConfigChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: [expect.objectContaining({ columnId: 5, value: "task:7" })],
        }),
      ),
    );
  });

  it("toggles a checkbox filter value to 1", async () => {
    const user = userEvent.setup();
    const checkCol = {
      id: 6,
      database_id: 1,
      name: "Done",
      column_type: "checkbox" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, checkCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 6, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(screen.getByRole("checkbox", { name: "Value" }));
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [expect.objectContaining({ columnId: 6, value: "1" })],
      }),
    );
  });

  it("writes a date range filter from Start and End inputs", async () => {
    const user = userEvent.setup();
    const dateCol = {
      id: 7,
      database_id: 1,
      name: "Read on",
      column_type: "date" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, dateCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 7, operator: "range", value: "", value2: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(screen.getByLabelText("Start"), "2026-06-15");
    await user.type(screen.getByLabelText("End"), "2026-06-30");
    expect(onConfigChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: [
          expect.objectContaining({ value: "2026-06-15", value2: "2026-06-30" }),
        ],
      }),
    );
  });

  it("offers gt/lt/gte/lte on number columns and hides before/after on dates", async () => {
    const user = userEvent.setup();
    const dateCol = {
      id: 7,
      database_id: 1,
      name: "Read on",
      column_type: "date" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, dateCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 2, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    const numberOps = Array.from(
      screen.getByLabelText("Operator").querySelectorAll("option"),
    ).map((o) => o.textContent);
    expect(numberOps).toEqual(
      expect.arrayContaining([">", "<", "≥", "≤"]),
    );
    await user.selectOptions(screen.getByLabelText("Property"), "7");
    const dateOps = Array.from(
      screen.getByLabelText("Operator").querySelectorAll("option"),
    ).map((o) => o.textContent);
    expect(dateOps).toContain("range");
    expect(dateOps).not.toContain("before");
    expect(dateOps).not.toContain("after");
  });

  it("hides the value control for is_empty and shows it for is_not_empty", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 1, operator: "is_empty", value: null }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.queryByLabelText("Value")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Operator"), "is");
    expect(screen.getByLabelText("Value")).toBeVisible();
  });

  it("resets the filter value when the column changes", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: "title", operator: "is", value: "Beta" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Property"), "1");
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [
          expect.objectContaining({ columnId: 1, operator: "is", value: null }),
        ],
      }),
    );
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx -t "filter"`
Expected: FAIL — the value control is still a plain text input for every type, operators are the old set, and the column change keeps the old value.

- [x] **Step 3: Replace `OPERATORS_BY_TYPE` and add operator labels**

In `src/components/databases/DatabaseViewToolbar.tsx`, replace lines 46-59:

```ts
const OPERATORS_BY_TYPE: Record<ColumnType, DatabaseFilterOperator[]> = {
  text: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  url: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  select: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  multi_select: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  number: ["is", "is_not", "is_empty", "is_not_empty"],
  currency: ["is", "is_not", "is_empty", "is_not_empty"],
  rating: ["is", "is_not", "is_empty", "is_not_empty"],
  checkbox: ["is", "is_not", "is_empty", "is_not_empty"],
  date: ["is", "is_not", "before", "after", "is_empty", "is_not_empty"],
  relation: ["is", "is_not", "is_empty", "is_not_empty"],
};
```

with:

```ts
// ADR-0004: contains only on text/url; gt/lt/gte/lte on numerics; range (not
// before/after) on dates. is/is_not/is_empty/is_not_empty exist everywhere.
const OPERATORS_BY_TYPE: Record<ColumnType, DatabaseFilterOperator[]> = {
  text: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  url: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  select: ["is", "is_not", "is_empty", "is_not_empty"],
  multi_select: ["is", "is_not", "is_empty", "is_not_empty"],
  number: ["is", "is_not", "gt", "lt", "gte", "lte", "is_empty", "is_not_empty"],
  currency: ["is", "is_not", "gt", "lt", "gte", "lte", "is_empty", "is_not_empty"],
  rating: ["is", "is_not", "gt", "lt", "gte", "lte", "is_empty", "is_not_empty"],
  checkbox: ["is", "is_not", "is_empty", "is_not_empty"],
  date: ["is", "is_not", "range", "is_empty", "is_not_empty"],
  relation: ["is", "is_not", "is_empty", "is_not_empty"],
};

const OPERATOR_LABELS: Record<DatabaseFilterOperator, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  is_empty: "is empty",
  is_not_empty: "is not empty",
  gt: ">",
  lt: "<",
  gte: "≥",
  lte: "≤",
  range: "range",
  // Legacy; never offered by the toolbar.
  before: "before",
  after: "after",
};
```

- [x] **Step 4: Update imports**

Replace the toolbar imports (lines 1-26):

```ts
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Filter,
  FolderKanban,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  ColumnType,
  DatabaseColumn,
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabaseSortRule,
  DatabaseViewConfig,
  DatabaseViewType,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { InputField, SelectInput, TextInput } from "../ui/InputField";
```

with:

```ts
import {
  Columns3,
  Filter,
  FolderKanban,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ColumnType,
  DatabaseColumn,
  DatabaseColumnConfig,
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabaseSortRule,
  DatabaseViewConfig,
  DatabaseViewType,
  RelationTargetType,
} from "../../db/types";
import { decodeRelationRefs } from "../../lib/databaseViews";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { InputField, SelectInput, TextInput } from "../ui/InputField";
import { RelationPicker } from "./RelationPicker";
```

- [x] **Step 5: Update `FilterRow` (value2 state, value reset, operator labels)**

In `FilterRow`, replace the state + handler block (lines 527-560):

```ts
  // ponytail: text/url values debounce so typing doesn't write the config to
  // the database per keystroke; select/date/checkbox controls stay immediate.
  const isDebounced = colType === "text" || colType === "url";
  const [draftValue, setDraftValue] = useState(rule.value ?? "");
  const debounceTimer = useRef<number | undefined>(undefined);
  const ruleIdRef = useRef(`${rule.columnId}-${rule.operator}`);

  // ponytail: cancel pending debounce when the rule identity changes so
  // stale closures can't overwrite operator/column switches. The value-only
  // case must NOT reset the timer (the timer callback IS the value write).
  const currentId = `${rule.columnId}-${rule.operator}`;
  if (ruleIdRef.current !== currentId) {
    window.clearTimeout(debounceTimer.current);
    ruleIdRef.current = currentId;
  }

  useEffect(() => {
    setDraftValue(rule.value ?? "");
  }, [rule.value]);

  useEffect(() => {
    return () => window.clearTimeout(debounceTimer.current);
  }, []);

  function handleValueChange(value: string) {
    setDraftValue(value);
    if (!isDebounced) {
      onChange({ ...rule, value });
      return;
    }
    window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      onChange({ ...rule, value });
    }, 300);
  }
```

with:

```ts
  // ponytail: text/url values debounce so typing doesn't write the config to
  // the database per keystroke; select/date/checkbox controls stay immediate.
  const isDebounced = colType === "text" || colType === "url";
  const [draftValue, setDraftValue] = useState(rule.value ?? "");
  const [draftValue2, setDraftValue2] = useState(rule.value2 ?? "");
  const debounceTimer = useRef<number | undefined>(undefined);
  const ruleIdRef = useRef(`${rule.columnId}-${rule.operator}`);

  // ponytail: cancel pending debounce when the rule identity changes so
  // stale closures can't overwrite operator/column switches. The value-only
  // case must NOT reset the timer (the timer callback IS the value write).
  const currentId = `${rule.columnId}-${rule.operator}`;
  if (ruleIdRef.current !== currentId) {
    window.clearTimeout(debounceTimer.current);
    ruleIdRef.current = currentId;
  }

  useEffect(() => {
    setDraftValue(rule.value ?? "");
  }, [rule.value]);

  useEffect(() => {
    setDraftValue2(rule.value2 ?? "");
  }, [rule.value2]);

  useEffect(() => {
    return () => window.clearTimeout(debounceTimer.current);
  }, []);

  function handleValueChange(value: string) {
    setDraftValue(value);
    if (!isDebounced) {
      onChange({ ...rule, value });
      return;
    }
    window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      onChange({ ...rule, value });
    }, 300);
  }

  function handleValue2Change(value: string) {
    setDraftValue2(value);
    onChange({ ...rule, value2: value });
  }
```

Replace the property select `onChange` (lines 571-580):

```ts
            onChange={(e) => {
              const columnId =
                e.target.value === "title" ? "title" : Number(e.target.value);
              const nextType = typeOf(columnId, columns);
              const validOps = OPERATORS_BY_TYPE[nextType] ?? ["is", "is_not"];
              const operator = validOps.includes(rule.operator)
                ? rule.operator
                : validOps[0];
              onChange({ ...rule, columnId, operator });
            }}
```

with:

```ts
            onChange={(e) => {
              const columnId =
                e.target.value === "title" ? "title" : Number(e.target.value);
              const nextType = typeOf(columnId, columns);
              const validOps = OPERATORS_BY_TYPE[nextType] ?? ["is", "is_not"];
              const operator = validOps.includes(rule.operator)
                ? rule.operator
                : validOps[0];
              // The new column's value encoding differs; always start fresh.
              onChange({ columnId, operator, value: null, value2: undefined });
            }}
```

Replace the operator option label (lines 612-616):

```ts
          {operators.map((op) => (
            <option key={op} value={op}>
              {op.replace(/_/g, " ")}
            </option>
          ))}
```

with:

```ts
          {operators.map((op) => (
            <option key={op} value={op}>
              {OPERATOR_LABELS[op]}
            </option>
          ))}
```

- [x] **Step 6: Replace the value control with `FilterValueControl`**

Replace the value block (lines 619-631):

```tsx
      {needsValue && (
        <InputField id={`filter-val-${index}`} label="Value">
          <TextInput
            id={`filter-val-${index}`}
            value={draftValue}
            onChange={(e) => handleValueChange(e.target.value)}
            density="compact"
          />
        </InputField>
      )}
```

with:

```tsx
      {needsValue && (
        <FilterValueControl
          colType={colType}
          column={columns.find((c) => c.id === rule.columnId)}
          rule={rule}
          index={index}
          draftValue={draftValue}
          draftValue2={draftValue2}
          onValueChange={handleValueChange}
          onValue2Change={handleValue2Change}
        />
      )}
```

- [x] **Step 7: Add `FilterValueControl`, `RelationFilterValue`, and helpers**

Append to the end of `src/components/databases/DatabaseViewToolbar.tsx`:

```tsx
const ALL_RELATION_TARGETS: RelationTargetType[] = [
  "note",
  "task",
  "project",
  "goal",
  "checkpoint",
  "mission",
];

function parseColumnConfig(config: string | undefined): DatabaseColumnConfig {
  if (!config) return {};
  try {
    return JSON.parse(config) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function FilterValueControl({
  colType,
  column,
  rule,
  index,
  draftValue,
  draftValue2,
  onValueChange,
  onValue2Change,
}: {
  colType: ColumnType;
  column: DatabaseColumn | undefined;
  rule: DatabaseFilterRule;
  index: number;
  draftValue: string;
  draftValue2: string;
  onValueChange: (value: string) => void;
  onValue2Change: (value: string) => void;
}) {
  if (colType === "select" || colType === "multi_select") {
    const options = parseColumnConfig(column?.config).options ?? [];
    return (
      <InputField id={`filter-val-${index}`} label="Value">
        <SelectInput
          id={`filter-val-${index}`}
          value={draftValue}
          onChange={(e) => onValueChange(e.target.value)}
          density="compact"
        >
          <option value="">None</option>
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </SelectInput>
      </InputField>
    );
  }

  if (colType === "relation") {
    return (
      <InputField id={`filter-val-${index}`} label="Value">
        <RelationFilterValue value={rule.value} onChange={onValueChange} />
      </InputField>
    );
  }

  if (colType === "checkbox") {
    return (
      <InputField id={`filter-val-${index}`} label="Value">
        <input
          id={`filter-val-${index}`}
          type="checkbox"
          checked={draftValue === "1"}
          onChange={(e) => onValueChange(e.target.checked ? "1" : "0")}
          className="mt-1 h-4 w-4 accent-accent"
        />
      </InputField>
    );
  }

  if (colType === "date") {
    if (rule.operator === "range") {
      return (
        <div className="flex gap-2">
          <InputField
            id={`filter-val-${index}`}
            label="Start"
            className="min-w-0 flex-1"
          >
            <TextInput
              id={`filter-val-${index}`}
              type="date"
              value={draftValue}
              onChange={(e) => onValueChange(e.target.value)}
              density="compact"
            />
          </InputField>
          <InputField
            id={`filter-val2-${index}`}
            label="End"
            className="min-w-0 flex-1"
          >
            <TextInput
              id={`filter-val2-${index}`}
              type="date"
              value={draftValue2}
              onChange={(e) => onValue2Change(e.target.value)}
              density="compact"
            />
          </InputField>
        </div>
      );
    }
    return (
      <InputField id={`filter-val-${index}`} label="Value">
        <TextInput
          id={`filter-val-${index}`}
          type="date"
          value={draftValue}
          onChange={(e) => onValueChange(e.target.value)}
          density="compact"
        />
      </InputField>
    );
  }

  const isNumeric =
    colType === "number" || colType === "currency" || colType === "rating";
  return (
    <InputField id={`filter-val-${index}`} label="Value">
      <TextInput
        id={`filter-val-${index}`}
        type={isNumeric ? "number" : "text"}
        value={draftValue}
        onChange={(e) => onValueChange(e.target.value)}
        density="compact"
      />
    </InputField>
  );
}

// Single-entity picker for relation filters. Reuses RelationPicker (chips +
// search + keyboard selection) and converts its encoded ref array to the
// filter's "<entity_type>:<entity_id>" value (Plan 3 contract).
function RelationFilterValue({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string) => void;
}) {
  const ref = useMemo(() => {
    if (!value) return null;
    const idx = value.indexOf(":");
    if (idx <= 0) return null;
    return {
      entity_type: value.slice(0, idx) as RelationTargetType,
      entity_id: Number(value.slice(idx + 1)),
    };
  }, [value]);

  return (
    <RelationPicker
      value={ref ? JSON.stringify([ref]) : "[]"}
      targets={ALL_RELATION_TARGETS}
      onSubmit={(encoded) => {
        const refs = decodeRelationRefs(encoded);
        onChange(
          refs.length > 0
            ? `${refs[refs.length - 1].entity_type}:${refs[refs.length - 1].entity_id}`
            : "",
        );
      }}
      // The popover's outside-click handler closes the whole panel; the
      // picker itself must stay open while the user searches.
      onCancel={() => {}}
    />
  );
}
```

- [x] **Step 8: Use `OPERATOR_LABELS` in the filter summary chips**

In the `activeChips` filter label (line ~150), replace:

```ts
      const label = `${colName} ${rule.operator.replace(/_/g, " ")}${
        rule.value != null && rule.value !== "" ? ` ${rule.value}` : ""
      }`;
```

with:

```ts
      const label = `${colName} ${OPERATOR_LABELS[rule.operator]}${
        rule.value != null && rule.value !== "" ? ` ${rule.value}` : ""
      }`;
```

- [x] **Step 9: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx`
Expected: PASS (all — the existing debounce and chip tests still pass: title/text keeps the text input and "contains" keeps its label).

- [x] **Step 10: Commit**

```bash
git add src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseViewToolbar.test.tsx
git commit -m "feat(db): type-aware filter value controls and operator set"
```

---

### Task 7: Board grouping offers single-select columns only

**Files:**
- Modify: `src/components/databases/DatabaseViewToolbar.tsx:89-92` (`selectColumns` + `showGroup`)
- Modify: `src/components/databases/DatabaseBoard.tsx:207-216` (`selectColumns`), `:229-233` (empty-state text)
- Test: `src/components/databases/DatabaseViewToolbar.test.tsx` (append), `src/components/databases/DatabaseBoard.test.tsx` (append)

**Interfaces:**
- Consumes: nothing new.
- Produces: multi_select columns are never offered as a board group (ADR-0002 — dragging a card between groups can no longer destroy a multi-select cell's other selections, because multi_select cells are never grouped).

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseViewToolbar.test.tsx`:

```tsx
  it("offers only single-select columns for board grouping", async () => {
    const user = userEvent.setup();
    const multiCol = {
      id: 3,
      database_id: 1,
      name: "Tags",
      column_type: "multi_select" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    renderToolbar({ viewType: "board", columns: [multiCol] });
    expect(
      screen.queryByRole("button", { name: "Group" }),
    ).not.toBeInTheDocument();

    renderToolbar({ viewType: "board", columns: [...columns, multiCol] });
    await user.click(screen.getByRole("button", { name: "Group" }));
    expect(screen.getByRole("button", { name: "Status" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tags" })).not.toBeInTheDocument();
  });
```

Append to `src/components/databases/DatabaseBoard.test.tsx`:

```tsx
  it("shows the empty state when only multi_select columns exist", () => {
    const multiCol = {
      id: 3,
      database_id: 1,
      name: "Tags",
      column_type: "multi_select",
      config: JSON.stringify({ options: [] }),
      sort_order: 0,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[multiCol]}
        rows={[]}
        cellsMap={new Map()}
        groupColumnId={3}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("Add a select column to use board view")).toBeVisible();
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx -t "only single-select"` and `npx vitest run src/components/databases/DatabaseBoard.test.tsx -t "only multi_select"`
Expected: FAIL — the toolbar currently lists multi_select in the Group panel (and shows the Group button for it), and the board currently accepts multi_select as a group column.

- [x] **Step 3: Restrict the toolbar's group columns**

In `src/components/databases/DatabaseViewToolbar.tsx`, replace lines 89-92:

```ts
  const selectColumns = columns.filter(
    (c) => c.column_type === "select" || c.column_type === "multi_select",
  );
  const showGroup = viewType === "board" && selectColumns.length > 0;
```

with:

```ts
  // ADR-0002: only single-select columns can group the board.
  const selectColumns = columns.filter((c) => c.column_type === "select");
  const showGroup = viewType === "board" && selectColumns.length > 0;
```

- [x] **Step 4: Restrict the board's group columns and update the empty state**

In `src/components/databases/DatabaseBoard.tsx`, replace lines 207-216:

```ts
  const selectColumns = useMemo(
    () => columns.filter((c) => c.column_type === "select" || c.column_type === "multi_select"),
    [columns],
  );

  const activeGroupCol = useMemo(
    () =>
      selectColumns.find((c) => c.id === groupColumnId) ?? selectColumns[0],
    [selectColumns, groupColumnId],
  );
```

with:

```ts
  // ADR-0002: the board groups by exactly one single-select column.
  const selectColumns = useMemo(
    () => columns.filter((c) => c.column_type === "select"),
    [columns],
  );

  const activeGroupCol = useMemo(
    () =>
      selectColumns.find((c) => c.id === groupColumnId) ?? selectColumns[0],
    [selectColumns, groupColumnId],
  );
```

Replace the empty-state description (line 230):

```ts
        description="Add a select or multi-select column to use board view"
```

with:

```ts
        description="Add a select column to use board view"
```

- [x] **Step 5: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseBoard.test.tsx`
Expected: PASS (all).

- [x] **Step 6: Commit**

```bash
git add src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseBoard.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseBoard.test.tsx
git commit -m "feat(db): board groups by single-select columns only"
```

---

### Task 8: Board — manual card order, card properties, within-column drag persistence

**Files:**
- Modify: `src/components/databases/DatabaseBoard.tsx:1-16` (imports), `:30-41` (props), `:195-206` (destructure), `:121-132` (`metadata.slice(0, 3)` removal), `:267-276` (`getRowMetadata`), `:279-297` (`handleDragEnd`)
- Modify: `src/components/databases/DatabaseViewToolbar.tsx:397-445` (Properties panel — append card-properties section)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:120-127` (boardRows memo after `visibleRows` memo), `:805-816` (boardProps wiring)
- Test: `src/components/databases/DatabaseBoard.test.tsx` (add dnd-kit mock block + tests), `src/components/databases/DatabaseViewToolbar.test.tsx` (append), `src/components/databases/DatabaseWorkspace.test.tsx` (append)

**Interfaces:**
- Consumes: `handleReorderRows` (Task 4), `config.cardPropertyIds` (Plan 3), `visibleColumns` (workspace already computes it).
- Produces: `DatabaseBoardProps.onReorderRows: (orderedIds: number[]) => Promise<void>` (required), `cardPropertyIds?: number[]`, `visibleColumns?: DatabaseColumn[]` (falls back to `columns`). The board never sorts: the workspace passes the filtered rows in manual order (`sort` cleared). `getRowMetadata` renders exactly `cardPropertyIds` (skipping empty cells) or the first three non-empty properties; `BoardCard` drops its hard `slice(0, 3)`. Dragging within a column persists order via `onReorderRows`; dragging between columns still writes the group cell via `onMoveCell`.

- [x] **Step 1: Write the failing tests**

In `src/components/databases/DatabaseBoard.test.tsx`, add the dnd-kit mock block after the existing imports (mirroring `DatabaseTableCanvas.test.tsx`):

```tsx
import type { Active, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { waitFor } from "@testing-library/react";

let capturedOnDragEnd: ((event: DragEndEvent) => void) | null = null;

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  useDroppable: vi.fn(() => ({ isOver: false, setNodeRef: vi.fn() })),
  DndContext: (props: { children: ReactNode; onDragEnd?: (e: DragEndEvent) => void }) => {
    capturedOnDragEnd = props.onDragEnd ?? null;
    return <>{props.children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  })),
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
  arrayMove: (arr: number[], from: number, to: number) => {
    const copy = [...arr];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    return copy;
  },
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn(() => "") } },
}));
```

The two pre-existing board tests render `DatabaseBoard` without the new required `onReorderRows` prop, so they stop compiling once Step 3 adds it. Update each existing `render(<DatabaseBoard ... />)` call in this file to include `onReorderRows={vi.fn()}` (before the closing `/>`):

```tsx
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
```

Append to the board describe block:

```tsx
  const selectCol = {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "select" as const,
    config: JSON.stringify({
      options: [
        { id: "reading", label: "Reading", color: "sage" },
        { id: "done", label: "Done", color: "green" },
      ],
    }),
    sort_order: 0,
    created_at: "",
  };
  const row = (id: number, title: string) => ({
    id,
    database_id: 1,
    title,
    body: "",
    sort_order: id,
    created_at: "",
    updated_at: "",
  });
  const cell = (rowId: number, columnId: number, value: string) => ({
    id: rowId * 10 + columnId,
    row_id: rowId,
    column_id: columnId,
    value,
  });

  it("persists within-column card order via onReorderRows", async () => {
    const onReorderRows = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha"), row(2, "Beta")]}
        cellsMap={
          new Map([
            [1, [cell(1, 1, "reading")]],
            [2, [cell(2, 1, "reading")]],
          ])
        }
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={onReorderRows}
      />,
    );
    capturedOnDragEnd?.({ active: { id: 1 }, over: { id: 2 } } as DragEndEvent);
    await waitFor(() => expect(onReorderRows).toHaveBeenCalledWith([2, 1]));
  });

  it("writes the group cell when a card is dragged between columns", async () => {
    const onMoveCell = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 1, "reading")]]])}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={onMoveCell}
        onReorderRows={vi.fn()}
      />,
    );
    capturedOnDragEnd?.({ active: { id: 1 }, over: { id: "done" } } as DragEndEvent);
    await waitFor(() => expect(onMoveCell).toHaveBeenCalledWith(1, 1, "done"));
  });

  it("renders cardPropertyIds and skips empty cells", () => {
    const textCol = {
      id: 2,
      database_id: 1,
      name: "Notes",
      column_type: "text" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const emptyCol = {
      id: 3,
      database_id: 1,
      name: "Empty",
      column_type: "text" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol, textCol, emptyCol]}
        visibleColumns={[selectCol, textCol, emptyCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 2, "Some notes")]]])}
        groupColumnId={1}
        cardPropertyIds={[3, 2]}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("Some notes")).toBeVisible();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("falls back to the first three non-empty properties", () => {
    const textCol = {
      id: 2,
      database_id: 1,
      name: "Notes",
      column_type: "text" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const emptyCol = {
      id: 3,
      database_id: 1,
      name: "Empty",
      column_type: "text" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const numCol = {
      id: 4,
      database_id: 1,
      name: "Rating",
      column_type: "number" as const,
      config: "{}",
      sort_order: 3,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol, textCol, emptyCol, numCol]}
        visibleColumns={[selectCol, textCol, emptyCol, numCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 4, "42")]]])}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("42")).toBeVisible();
  });
```

Append to `src/components/databases/DatabaseViewToolbar.test.tsx`:

```tsx
  it("picks card properties for board views", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({ viewType: "board", onConfigChange });
    await user.click(screen.getByRole("button", { name: "Properties" }));
    await user.click(screen.getByLabelText("Show on cards: Status"));
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({ cardPropertyIds: [1] }),
    );
  });
```

Append to `src/components/databases/DatabaseWorkspace.test.tsx`:

```tsx
  it("keeps board cards in manual order even when the view has a sort", async () => {
    const user = userEvent.setup();
    const boardView = {
      ...views[0],
      id: 2,
      name: "Board",
      view_type: "board" as const,
      config: JSON.stringify({
        visibleColumnIds: [1],
        sort: [{ columnId: "title", dir: "DESC" }],
        filters: [],
        groupByColumnId: 1,
      }),
    };
    getViews.mockResolvedValue([boardView]);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Zeta" },
    ];
    getRows.mockResolvedValue(twoRows);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    const openButtons = await screen.findAllByRole("button", {
      name: /^Open: /,
    });
    expect(openButtons.map((b) => b.textContent)).toEqual(["Alpha", "Zeta"]);
  });
```

The workspace test file's `@dnd-kit/core` mock (added in Task 4) must also provide `useDroppable`, because the board's `BoardColumn` uses it. Extend that mock block:

```tsx
vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  useDroppable: vi.fn(() => ({ isOver: false, setNodeRef: vi.fn() })),
  DndContext: (props: { children: ReactNode; onDragEnd?: (e: DragEndEvent) => void }) => {
    capturedOnDragEnd = props.onDragEnd ?? null;
    return <>{props.children}</>;
  },
}));
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseBoard.test.tsx -t "onReorderRows"`
Expected: FAIL — TS error (no `onReorderRows` prop) until Step 3; then the drag does not reorder.

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx -t "card properties"`
Expected: FAIL — no "Show on cards" control exists.

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "manual order"`
Expected: FAIL — the board currently receives sorted `visibleRows`, so "Zeta" renders before "Alpha".

- [x] **Step 3: Extend the board props**

In `src/components/databases/DatabaseBoard.tsx`, replace the props interface (lines 30-41):

```ts
export interface DatabaseBoardProps {
  databaseId: number;
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  onRefresh: () => void;
  groupColumnId: number | null;
  onAddColumn: () => void;
  onAddRow: (groupId: string) => Promise<number | undefined>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onMoveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
}
```

with:

```ts
export interface DatabaseBoardProps {
  databaseId: number;
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  onRefresh: () => void;
  groupColumnId: number | null;
  onAddColumn: () => void;
  onAddRow: (groupId: string) => Promise<number | undefined>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onMoveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onReorderRows: (orderedIds: number[]) => Promise<void>;
  // Per-view card fields (ADR-0002); undefined = first three non-empty.
  cardPropertyIds?: number[];
  // Falls back to `columns` for callers that don't pass visibility.
  visibleColumns?: DatabaseColumn[];
}
```

In the destructure (lines 195-206), replace:

```ts
export function DatabaseBoard({
  databaseId,
  columns,
  rows,
  cellsMap,
  onRefresh,
  groupColumnId,
  onAddColumn,
  onAddRow,
  onOpenRow,
  onMoveCell,
}: DatabaseBoardProps) {
```

with:

```ts
export function DatabaseBoard({
  databaseId,
  columns,
  rows,
  cellsMap,
  onRefresh,
  groupColumnId,
  onAddColumn,
  onAddRow,
  onOpenRow,
  onMoveCell,
  onReorderRows,
  cardPropertyIds,
  visibleColumns,
}: DatabaseBoardProps) {
```

Add `arrayMove` to the `@dnd-kit/sortable` import (lines 10-16):

```ts
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
```

- [x] **Step 4: Implement `cardPropertyIds` card metadata**

Replace `getRowMetadata` (lines 267-276):

```ts
  function getRowMetadata(row: DatabaseRow) {
    return columns
      .filter((c) => c.id !== activeGroupCol?.id && c.column_type !== "text")
      .slice(0, 3)
      .map((c) => ({
        columnId: c.id,
        value: getCellVal(cellsMap, row.id, c.id),
        columnType: c.column_type,
        config: c.config,
      }));
  }
```

with:

```ts
  // ADR-0002: cards show exactly the view's picked properties (skipping
  // empty cells), or fall back to the first three non-empty properties.
  function getRowMetadata(row: DatabaseRow) {
    const candidates =
      cardPropertyIds !== undefined
        ? cardPropertyIds
            .map((id) => columns.find((c) => c.id === id))
            .filter(
              (c): c is DatabaseColumn =>
                c !== undefined && c.id !== activeGroupCol?.id,
            )
        : (visibleColumns ?? columns).filter(
            (c) => c.id !== activeGroupCol?.id,
          );
    const entries: {
      columnId: number;
      value: string | null;
      columnType: string;
      config: string;
    }[] = [];
    for (const col of candidates) {
      const value = getCellVal(cellsMap, row.id, col.id);
      if (value === null || value === "") continue;
      entries.push({
        columnId: col.id,
        value,
        columnType: col.column_type,
        config: col.config,
      });
      // The fallback is capped at three; an explicit pick is not.
      if (cardPropertyIds === undefined && entries.length === 3) break;
    }
    return entries;
  }
```

In `BoardCard`, remove the hard cap (lines 120-132):

```tsx
        {metadata.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {metadata.slice(0, 3).map((m) => (
              <span key={m.columnId} className="text-xs text-text-tertiary">
                <CellRenderer
                  columnType={m.columnType as DatabaseColumn["column_type"]}
                  config={m.config}
                  value={m.value}
                />
              </span>
            ))}
          </div>
        )}
```

with:

```tsx
        {metadata.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {metadata.map((m) => (
              <span key={m.columnId} className="text-xs text-text-tertiary">
                <CellRenderer
                  columnType={m.columnType as DatabaseColumn["column_type"]}
                  config={m.config}
                  value={m.value}
                />
              </span>
            ))}
          </div>
        )}
```

- [x] **Step 5: Persist within-column drags**

Replace `handleDragEnd` (lines 279-297):

```ts
  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const draggedRowId = Number(active.id);
    const targetGroupId = resolveBoardDropGroup(groups, over.id);
    if (targetGroupId !== null) {
      const newValue = targetGroupId === "__uncategorized__" ? null : targetGroupId;
      try {
        await onMoveCell(draggedRowId, activeGroupCol.id, newValue);
        onRefresh();
      } catch {
        // ponytail: retain current UI; next refresh restores persisted state
      }
    }
  }
```

with:

```ts
  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const draggedRowId = Number(active.id);
    const targetGroupId = resolveBoardDropGroup(groups, over.id);
    if (targetGroupId === null) return;

    const currentValue = getCellVal(cellsMap, draggedRowId, activeGroupCol.id);
    const currentGroup =
      currentValue && groups.has(currentValue)
        ? currentValue
        : "__uncategorized__";

    if (targetGroupId === currentGroup) {
      // Same column: only a card-over-card drop reorders (ADR-0002: the
      // board's order is always the manual sort_order).
      if (typeof over.id !== "number") return;
      const overRowId = Number(over.id);
      const draggedIndex = rows.findIndex((r) => r.id === draggedRowId);
      const overIndex = rows.findIndex((r) => r.id === overRowId);
      if (draggedIndex < 0 || overIndex < 0) return;
      try {
        await onReorderRows(
          arrayMove(rows.map((r) => r.id), draggedIndex, overIndex),
        );
        onRefresh();
      } catch {
        // ponytail: retain current UI; next refresh restores persisted state
      }
      return;
    }

    // Between columns: write the group cell (the single-select value).
    const newValue =
      targetGroupId === "__uncategorized__" ? null : targetGroupId;
    try {
      await onMoveCell(draggedRowId, activeGroupCol.id, newValue);
      onRefresh();
    } catch {
      // ponytail: retain current UI; next refresh restores persisted state
    }
  }
```

- [x] **Step 6: Add the card-properties picker to the toolbar**

In `src/components/databases/DatabaseViewToolbar.tsx`, inside the Properties panel, after the visibility `columns.map(...)` block and before the "Add property" button (lines ~444-448), insert:

```tsx
              {viewType === "board" && (
                <div className="space-y-2 border-t border-border pt-2">
                  <p className="text-xs font-medium text-text-tertiary">
                    Card properties
                  </p>
                  {columns
                    .filter((c) => c.id !== config.groupByColumnId)
                    .map((col) => (
                      <label
                        key={col.id}
                        className="flex items-center gap-2 text-sm text-text"
                      >
                        <input
                          type="checkbox"
                          aria-label={`Show on cards: ${col.name}`}
                          checked={
                            config.cardPropertyIds?.includes(col.id) ?? false
                          }
                          onChange={(e) => {
                            const current = config.cardPropertyIds ?? [];
                            const ids = e.target.checked
                              ? [...current, col.id]
                              : current.filter((id) => id !== col.id);
                            applyConfig({ ...config, cardPropertyIds: ids });
                          }}
                        />
                        <span className="truncate">{col.name}</span>
                      </label>
                    ))}
                  {config.cardPropertyIds === undefined && (
                    <p className="text-xs text-text-tertiary">
                      Unset — cards show the first three non-empty properties.
                    </p>
                  )}
                </div>
              )}
```

- [x] **Step 7: Pass the manual-order rows and new props from the workspace**

In `src/components/databases/DatabaseWorkspace.tsx`, after the `visibleRows` memo (lines 120-127):

```ts
  const { rows: visibleRows, visibleColumns } = useMemo(
    () => applyDatabaseView(rows, columns, cellsMap, config, query),
    [rows, columns, cellsMap, config, query],
  );
```

insert:

```ts
  // ADR-0002: the board never sorts — card order is always the manual
  // sort_order order. Filters and search still apply.
  const { rows: boardRows } = useMemo(
    () => applyDatabaseView(rows, columns, cellsMap, { ...config, sort: [] }, query),
    [rows, columns, cellsMap, config, query],
  );
```

Replace the `boardProps` object (lines 805-816):

```ts
            boardProps={{
              databaseId,
              columns,
              rows: visibleRows,
              cellsMap,
              onRefresh: () => void loadData({ silent: true }),
              groupColumnId: config.groupByColumnId,
              onAddColumn: () => openAddColumn("select"),
              onAddRow: handleBoardAddRow,
              onOpenRow: handleOpenRow,
              onMoveCell: handleUpdateCell,
            }}
```

with:

```ts
            boardProps={{
              databaseId,
              columns,
              visibleColumns,
              rows: boardRows,
              cellsMap,
              cardPropertyIds: config.cardPropertyIds,
              onRefresh: () => void loadData({ silent: true }),
              groupColumnId: config.groupByColumnId,
              onAddColumn: () => openAddColumn("select"),
              onAddRow: handleBoardAddRow,
              onOpenRow: handleOpenRow,
              onMoveCell: handleUpdateCell,
              onReorderRows: handleReorderRows,
            }}
```

- [x] **Step 8: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all).

- [x] **Step 9: Commit**

```bash
git add src/components/databases/DatabaseBoard.tsx src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): board manual order, card properties, within-column drag"
```

---

### Task 9: Remove the Properties-panel per-view column up/down reorder

**Files:**
- Modify: `src/components/databases/DatabaseViewToolbar.tsx:1-8` (lucide imports), `:410-446` (Properties panel rows), `:500-508` (delete `moveVisibleColumn`)
- Test: `src/components/databases/DatabaseViewToolbar.test.tsx` (append)

**Interfaces:**
- Consumes: ADR-0007 — column order is global (header drag-reorder in the canvas); per-view control is visibility only.
- Produces: the Properties panel shows visibility checkboxes only; the per-view up/down controls and `moveVisibleColumn` are gone (the `ArrowUp`/`ArrowDown` imports become unused and are removed).

- [x] **Step 1: Write the failing test**

Append to `src/components/databases/DatabaseViewToolbar.test.tsx`:

```tsx
  it("removes per-view order controls but keeps visibility checkboxes", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({ onConfigChange });
    await user.click(screen.getByRole("button", { name: "Properties" }));
    expect(
      screen.queryByRole("button", { name: /Move up/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Move down/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Priority"));
    expect(onConfigChange).toHaveBeenCalledWith({
      ...baseConfig,
      visibleColumnIds: [1],
    });
  });
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx -t "removes per-view order controls"`
Expected: FAIL — "Move up" buttons are still rendered.

- [x] **Step 3: Remove the up/down buttons**

In `src/components/databases/DatabaseViewToolbar.tsx`, replace the Properties-panel `columns.map` block (lines 403-448):

```tsx
              {columns.map((col, i) => {
                const index = config.visibleColumnIds.indexOf(col.id);
                const visible = index !== -1;
                return (
                  <div key={col.id} className="flex items-center gap-1">
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-text">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => {
                          const ids = e.target.checked
                            ? [...config.visibleColumnIds, col.id]
                            : config.visibleColumnIds.filter(
                                (id) => id !== col.id,
                              );
                          applyConfig({ ...config, visibleColumnIds: ids });
                        }}
                      />
                      <span className="truncate">{col.name}</span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Move up: ${col.name}`}
                      disabled={!visible || index === 0}
                      onClick={() => moveVisibleColumn(index, -1)}
                      className="rounded-button p-1 text-text-tertiary hover:text-text disabled:opacity-40"
                    >
                      <ArrowUp size={12} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move down: ${col.name}`}
                      disabled={!visible || index === config.visibleColumnIds.length - 1}
                      onClick={() => moveVisibleColumn(index, 1)}
                      className="rounded-button p-1 text-text-tertiary hover:text-text disabled:opacity-40"
                    >
                      <ArrowDown
                        size={12}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
```

with:

```tsx
              {columns.map((col) => {
                const visible = config.visibleColumnIds.includes(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex items-center gap-2 text-sm text-text"
                  >
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...config.visibleColumnIds, col.id]
                          : config.visibleColumnIds.filter(
                              (id) => id !== col.id,
                            );
                        applyConfig({ ...config, visibleColumnIds: ids });
                      }}
                    />
                    <span className="truncate">{col.name}</span>
                  </label>
                );
              })}
```

- [x] **Step 4: Delete `moveVisibleColumn` and the unused imports**

Delete the `moveVisibleColumn` function (lines 500-508):

```ts
  function moveVisibleColumn(index: number, dir: -1 | 1) {
    if (index === -1) return;
    const target = index + dir;
    const ids = [...config.visibleColumnIds];
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    applyConfig({ ...config, visibleColumnIds: ids });
  }
```

Remove `ArrowDown` and `ArrowUp` from the lucide import (lines 1-12):

```ts
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Filter,
  FolderKanban,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
```

becomes:

```ts
import {
  Columns3,
  Filter,
  FolderKanban,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
```

- [x] **Step 5: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseViewToolbar.test.tsx`
Expected: PASS (all).

- [x] **Step 6: Commit**

```bash
git add src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseViewToolbar.test.tsx
git commit -m "feat(db): column order is global; views control visibility only"
```

---

### Task 10: Change-type keep/clear with a count-naming confirm + relation target

**Files:**
- Modify: `src/components/databases/DatabaseWorkspace.tsx:4-6` (import), `:131-132` (new state), `:548-587` (replace dead `handleTypeChange`, update `confirmTypeChange`), `:854-894` (form: button + relation option), `:900-905` (ConfirmDialog render)
- Test: `src/components/databases/DatabaseWorkspace.test.tsx` (mock block + append)

**Interfaces:**
- Consumes: `typeChangeKeepsValues(from, to)` (Plan 4); `repo.updateColumn`, `repo.deleteCellsForColumn` (exist).
- Produces: any target type including `relation` in the change-type form; when `typeChangeKeepsValues` is false, a `ConfirmDialog` naming the non-empty cell count opens and, on confirm, the column type is updated AND the column's cells are cleared (`deleteCellsForColumn`). `handleTypeChange` (dead code — the canvas wires `onChangeType: setChangingTypeCol` directly) is deleted; the form's Change type button now calls `requestTypeChange()`.

- [x] **Step 1: Write the failing tests**

In `src/components/databases/DatabaseWorkspace.test.tsx`, add `deleteCellsForColumn: vi.fn(),` to the repositories mock factory (alphabetical, after `createView`), then append:

```tsx
  it("confirms and clears cells before a lossy type change", async () => {
    const user = userEvent.setup();
    const { updateColumn, deleteCellsForColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    deleteCellsForColumn.mockResolvedValue(undefined);
    getCellsForRows.mockResolvedValue(
      new Map([
        [1, [{ id: 9, row_id: 1, column_id: 1, value: "reading" }]],
      ]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Change type" }));
    await user.selectOptions(screen.getByLabelText("New type"), "number");
    await user.click(screen.getByRole("button", { name: "Change type" }));

    const dialog = await screen.findByRole("dialog", { name: "Clear values" });
    expect(dialog).toHaveTextContent("1 cell");
    await user.click(screen.getByRole("button", { name: "Clear and change" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(1, {
        column_type: "number",
      }),
    );
    expect(deleteCellsForColumn).toHaveBeenCalledWith(1);
  });

  it("changes type to text without clearing values", async () => {
    const user = userEvent.setup();
    const { updateColumn, deleteCellsForColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Change type" }));
    await user.selectOptions(screen.getByLabelText("New type"), "text");
    await user.click(screen.getByRole("button", { name: "Change type" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(1, { column_type: "text" }),
    );
    expect(deleteCellsForColumn).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Clear values" }),
    ).not.toBeInTheDocument();
  });

  it("offers relation as a change-type target", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Change type" }));
    expect(
      screen.getByRole("option", { name: "Relation" }),
    ).toBeInTheDocument();
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "lossy type change"`
Expected: FAIL — the form applies the change immediately with no confirm and no cell clear.

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "relation as a change-type target"`
Expected: FAIL — the form's type select has no `relation` option.

- [x] **Step 3: Import the decision function and add the confirm state**

In `src/components/databases/DatabaseWorkspace.tsx`, after the `databaseViews` import (lines 3-7):

```ts
import {
  applyDatabaseView,
  decodeRelationRefs,
  parseDatabaseViewConfig,
} from "../../lib/databaseViews";
```

insert:

```ts
import { typeChangeKeepsValues } from "../../lib/databaseSchemaEdits";
```

After the `changingTypeCol` state (lines 131-132):

```ts
  const [changingTypeCol, setChangingTypeCol] =
    useState<DatabaseColumn | null>(null);
```

insert:

```ts
  // Non-null while the lossy-change confirm is open: the number of
  // non-empty cells the change will clear (ADR-0005).
  const [typeChangeClearCount, setTypeChangeClearCount] = useState<
    number | null
  >(null);
```

- [x] **Step 4: Replace the dead `handleTypeChange` with the keep/clear decision**

Replace lines 548-587:

```ts
  async function handleTypeChange(columnId: number, newType: string) {
    const col = columns.find((c) => c.id === columnId);
    if (!col) return;

    const lossyConversions = new Set([
      "text->checkbox", "text->number", "text->date",
      "number->checkbox", "number->date",
      "date->checkbox", "date->number",
      "select->checkbox", "select->number",
      "multi_select->checkbox", "multi_select->number",
      "url->checkbox", "url->number",
      "currency->checkbox", "rating->checkbox",
    ]);

    const conversionKey = `${col.column_type}->${newType}`;
    if (lossyConversions.has(conversionKey)) {
      setChangingTypeCol({
        ...col,
        column_type: newType as DatabaseColumn["column_type"],
      });
    } else {
      await wrapMutation(async () => {
        await repo.updateColumn(columnId, {
          column_type: newType as DatabaseColumn["column_type"],
        });
        await loadData({ silent: true });
      });
    }
  }

  async function confirmTypeChange() {
    if (!changingTypeCol) return;
    await wrapMutation(async () => {
      await repo.updateColumn(changingTypeCol.id, {
        column_type: changingTypeCol.column_type,
      });
      setChangingTypeCol(null);
      await loadData({ silent: true });
    });
  }
```

with:

```ts
  // ADR-0005: a type change keeps values that still fit (→text, numeric↔
  // numeric) and clears the rest behind a confirm that names the count.
  function countNonEmptyCells(columnId: number): number {
    let count = 0;
    for (const rowCells of cellsMap.values()) {
      const cell = rowCells.find((c) => c.column_id === columnId);
      if (cell && cell.value !== null && cell.value !== "") count += 1;
    }
    return count;
  }

  function requestTypeChange() {
    if (!changingTypeCol) return;
    const from = columns.find((c) => c.id === changingTypeCol.id);
    if (!from) return;
    if (typeChangeKeepsValues(from.column_type, changingTypeCol.column_type)) {
      setTypeChangeClearCount(null);
      void confirmTypeChange();
    } else {
      setTypeChangeClearCount(countNonEmptyCells(from.id));
    }
  }

  async function confirmTypeChange() {
    if (!changingTypeCol) return;
    const clearCells = typeChangeClearCount !== null;
    await wrapMutation(async () => {
      await repo.updateColumn(changingTypeCol.id, {
        column_type: changingTypeCol.column_type,
      });
      if (clearCells) {
        await repo.deleteCellsForColumn(changingTypeCol.id);
      }
      setChangingTypeCol(null);
      setTypeChangeClearCount(null);
      await loadData({ silent: true });
    });
  }
```

- [x] **Step 5: Wire the form button, add the relation option, and render the confirm**

In the change-type form (lines 854-894), replace the header action (line 860):

```tsx
          headerAction={
            <Button onClick={() => void confirmTypeChange()}>
              Change type
            </Button>
          }
```

with:

```tsx
          headerAction={
            <Button onClick={requestTypeChange}>Change type</Button>
          }
```

After the rating option (line 891):

```tsx
                <option value="rating">Rating</option>
              </SelectInput>
```

insert the relation option:

```tsx
                <option value="rating">Rating</option>
                <option value="relation">Relation</option>
              </SelectInput>
```

After the `changingTypeCol` form block (line ~900), insert the confirm dialog:

```tsx
      {changingTypeCol && typeChangeClearCount !== null && (
        <ConfirmDialog
          open={true}
          title="Clear values"
          message={`Changing this column's type clears ${typeChangeClearCount} ${typeChangeClearCount === 1 ? "cell" : "cells"} that can't convert.`}
          confirmLabel="Clear and change"
          onConfirm={() => void confirmTypeChange()}
          onCancel={() => setTypeChangeClearCount(null)}
        />
      )}
```

- [x] **Step 6: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all).

- [x] **Step 7: Commit**

```bash
git add src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): change-type keeps or clears values behind a named confirm"
```

---

### Task 11: Editable column config after creation (options, currency, rating max)

**Files:**
- Modify: `src/components/databases/ColumnHeader.tsx:40-53` (props), `:57-68` (destructure), `:212-221` (menu item after "Change type")
- Modify: `src/components/databases/DatabaseTableCanvas.tsx:87-111` (props), `:113-145` (destructure), `:296-301` (ColumnHeader usage)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:1-2` (lucide import), `:13-27` (types import), `:131-133` (state), `:547` (handler area), `:900-905` (render: form + confirm), `:1056-1170` (append `EditColumnForm`)
- Test: `src/components/databases/DatabaseWorkspace.test.tsx` (append)

**Interfaces:**
- Consumes: `valueAfterOptionDelete`, `canDeleteOption`, `valueAfterRatingMaxShrink` (Plan 4); `repo.updateColumn`, `repo.upsertCell` (exist).
- Produces: `DatabaseTableCanvasProps.onEditColumnConfig: (column: DatabaseColumn) => void`; `ColumnHeaderProps.onEditConfig: () => void` + an "Edit config" menu item. `EditColumnForm` (in `DatabaseWorkspace.tsx`) edits select/multi_select options (rename = display-only, delete = per-cell transform, last option undeletable), currency symbol/decimals, and rating max; any change that rewrites/clears stored cells goes through a `ConfirmDialog` naming the count.

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseWorkspace.test.tsx`:

```tsx
  it("renames a select option without touching cells", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Edit config" }));
    const labelInput = screen.getByLabelText("Option label: Reading");
    await user.clear(labelInput);
    await user.type(labelInput, "Currently Reading");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          config: JSON.stringify({
            options: [{ id: "reading", label: "Currently Reading", color: "" }],
          }),
        }),
      ),
    );
    expect(upsertCell).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Update column" }),
    ).not.toBeInTheDocument();
  });

  it("deleting an in-use option clears the cell behind a confirm", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const twoOptionColumn = {
      ...columns[0],
      config: JSON.stringify({
        options: [
          { id: "reading", label: "Reading", color: "" },
          { id: "done", label: "Done", color: "" },
        ],
      }),
    };
    getColumns.mockResolvedValue([twoOptionColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([
        [1, [{ id: 9, row_id: 1, column_id: 1, value: "reading" }]],
      ]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Edit config" }));
    await user.click(
      screen.getByRole("button", { name: "Delete option: Reading" }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Update column",
    });
    expect(dialog).toHaveTextContent("1 cell");
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          config: JSON.stringify({
            options: [{ id: "done", label: "Done", color: "" }],
          }),
        }),
      ),
    );
    expect(upsertCell).toHaveBeenCalledWith(1, 1, null);
  });

  it("keeps a multi_select cell's remaining options when one is deleted", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const multiColumn = {
      ...columns[0],
      column_type: "multi_select" as const,
      config: JSON.stringify({
        options: [
          { id: "a", label: "A", color: "" },
          { id: "b", label: "B", color: "" },
        ],
      }),
    };
    getColumns.mockResolvedValue([multiColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([
        [1, [{ id: 9, row_id: 1, column_id: 1, value: JSON.stringify(["a", "b"]) }]],
      ]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Edit config" }));
    await user.click(screen.getByRole("button", { name: "Delete option: A" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("dialog", { name: "Update column" });
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(upsertCell).toHaveBeenCalledWith(
        1,
        1,
        JSON.stringify(["b"]),
      ),
    );
  });

  it("blocks deleting the last select option", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Edit config" }));
    expect(
      screen.getByRole("button", { name: "Delete option: Reading" }),
    ).toBeDisabled();
  });

  it("shrinking the rating max clears over-max cells behind a confirm", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const ratingColumn = {
      ...columns[0],
      column_type: "rating" as const,
      config: JSON.stringify({ max: 5 }),
    };
    getColumns.mockResolvedValue([ratingColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([
        [1, [{ id: 9, row_id: 1, column_id: 1, value: "5" }]],
      ]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("button", { name: "Edit config" }));
    await user.clear(screen.getByLabelText("Maximum"));
    await user.type(screen.getByLabelText("Maximum"), "3");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("dialog", { name: "Update column" });
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ config: JSON.stringify({ max: 3 }) }),
      ),
    );
    expect(upsertCell).toHaveBeenCalledWith(1, 1, null);
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "Edit config"`
Expected: FAIL — no "Edit config" menu item exists. (The canvas test file also fails to compile until Steps 4-5 add the prop and update the fixture.)

- [x] **Step 3: Update the shared `props` fixture**

`onEditColumnConfig` is required, so every test that spreads `props` must compile. In the shared fixture (after `onChangeType: vi.fn(),`), insert:

```tsx
  onEditColumnConfig: vi.fn(),
```

- [x] **Step 4: Add `onEditConfig` to `ColumnHeader`**

In `src/components/databases/ColumnHeader.tsx`, in the props interface after `onChangeType: () => void;` (line 43), insert:

```ts
  onEditConfig: () => void;
```

In the destructure after `onChangeType,` (line 59), insert:

```ts
  onEditConfig,
```

After the "Change type" menu item (lines 212-221):

```tsx
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onChangeType();
              }}
            >
              Change type
            </button>
```

insert:

```tsx
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onEditConfig();
              }}
            >
              Edit config
            </button>
```

- [x] **Step 5: Thread `onEditColumnConfig` through the canvas**

In `src/components/databases/DatabaseTableCanvas.tsx`, in the props interface after `onChangeType: (column: DatabaseColumn) => void;` (line 106), insert:

```ts
  onEditColumnConfig: (column: DatabaseColumn) => void;
```

In the destructure after `onChangeType,` (line 132), insert:

```ts
  onEditColumnConfig,
```

In the `ColumnHeader` usage (lines 296-301), after:

```tsx
                    onChangeType={() => onChangeType(col)}
```

insert:

```tsx
                    onEditConfig={() => onEditColumnConfig(col)}
```

- [x] **Step 6: Add workspace state, imports, and handlers**

In `src/components/databases/DatabaseWorkspace.tsx`:

- Replace line 1:

```ts
import { MoreHorizontal, Plus, Table2 } from "lucide-react";
```

with:

```ts
import { MoreHorizontal, Plus, Table2, X } from "lucide-react";
```

- In the types import (lines 10-22), add `DatabaseColumnConfig`:

```ts
import type {
  ColumnType,
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseColumnConfig,
  DatabaseRow,
  DatabaseRowPatch,
  DatabaseView,
  DatabaseViewConfig,
  DatabaseViewType,
  RelationRef,
  SelectOption,
} from "../../db/types";
```

- Extend the `databaseSchemaEdits` import (added in Task 10):

```ts
import { typeChangeKeepsValues } from "../../lib/databaseSchemaEdits";
```

becomes:

```ts
import {
  canDeleteOption,
  typeChangeKeepsValues,
  valueAfterOptionDelete,
  valueAfterRatingMaxShrink,
} from "../../lib/databaseSchemaEdits";
```

- After the `changingTypeCol` state (line 132), insert:

```ts
  const [editingColumn, setEditingColumn] = useState<DatabaseColumn | null>(
    null,
  );
  const [columnConfigPending, setColumnConfigPending] = useState<{
    columnId: number;
    config: string;
    affected: { rowId: number; value: string | null }[];
  } | null>(null);
```

- After `handleReorderRows` (Task 4), insert the save + confirm handlers:

```ts
  // ADR-0005: editing a column's config keeps cells that still fit; cells
  // that stop fitting (deleted option, over-max rating) are rewritten or
  // cleared behind a confirm that names the count.
  async function handleSaveColumnConfig(
    columnId: number,
    config: string,
    meta: { deletedOptionIds: string[]; newRatingMax: number | null },
  ) {
    const column = columns.find((c) => c.id === columnId);
    if (!column) return;

    const affected: { rowId: number; value: string | null }[] = [];
    for (const [rowId, rowCells] of cellsMap) {
      const cell = rowCells.find((c) => c.column_id === columnId);
      if (!cell || cell.value === null || cell.value === "") continue;
      let next: string | null = cell.value;
      for (const optionId of meta.deletedOptionIds) {
        next = valueAfterOptionDelete(next, column.column_type, optionId);
      }
      if (meta.newRatingMax !== null) {
        next = valueAfterRatingMaxShrink(next, meta.newRatingMax);
      }
      if (next !== cell.value) affected.push({ rowId, value: next });
    }

    if (affected.length === 0) {
      await wrapMutation(async () => {
        await repo.updateColumn(columnId, { config });
        setEditingColumn(null);
        await loadData({ silent: true });
      });
      return;
    }
    setColumnConfigPending({ columnId, config, affected });
  }

  async function confirmColumnConfig() {
    if (!columnConfigPending) return;
    const { columnId, config, affected } = columnConfigPending;
    await wrapMutation(async () => {
      await repo.updateColumn(columnId, { config });
      for (const change of affected) {
        await repo.upsertCell(change.rowId, columnId, change.value);
      }
      setColumnConfigPending(null);
      setEditingColumn(null);
      await loadData({ silent: true });
    });
  }
```

- In `tableProps`, after `onChangeType: setChangingTypeCol,` (line 794), insert:

```ts
              onEditColumnConfig: setEditingColumn,
```

- [x] **Step 7: Render the edit form and its confirm dialog**

After the `changingTypeCol` form block + its confirm dialog (from Task 10, ~line 905), insert:

```tsx
      {editingColumn && (
        <EditColumnForm
          column={editingColumn}
          onSave={(config, meta) =>
            handleSaveColumnConfig(editingColumn.id, config, meta)
          }
          onCancel={() => setEditingColumn(null)}
        />
      )}

      {columnConfigPending && (
        <ConfirmDialog
          open={true}
          title="Update column"
          message={`Saving will update ${columnConfigPending.affected.length} ${columnConfigPending.affected.length === 1 ? "cell" : "cells"} that reference removed options or exceed the new maximum.`}
          confirmLabel="Update"
          onConfirm={() => void confirmColumnConfig()}
          onCancel={() => setColumnConfigPending(null)}
        />
      )}
```

- [x] **Step 8: Add the `EditColumnForm` component**

At the end of `src/components/databases/DatabaseWorkspace.tsx`, after `AddColumnForm`, insert:

```tsx
function EditColumnForm({
  column,
  onSave,
  onCancel,
}: {
  column: DatabaseColumn;
  onSave: (
    config: string,
    meta: { deletedOptionIds: string[]; newRatingMax: number | null },
  ) => Promise<void>;
  onCancel: () => void;
}) {
  const cfg = useMemo(() => {
    try {
      return JSON.parse(column.config) as DatabaseColumnConfig;
    } catch {
      return {};
    }
  }, [column.config]);
  const [options, setOptions] = useState<SelectOption[]>(cfg.options ?? []);
  const [symbol, setSymbol] = useState(cfg.symbol ?? "$");
  const [decimals, setDecimals] = useState(String(cfg.decimals ?? 2));
  const [max, setMax] = useState(String(cfg.max ?? 5));
  const [newOptionLabel, setNewOptionLabel] = useState("");
  const [busy, setBusy] = useState(false);

  function renameOption(id: string, label: string) {
    setOptions((prev) =>
      prev.map((o) => (o.id === id ? { ...o, label } : o)),
    );
  }

  function removeOption(id: string) {
    setOptions((prev) => prev.filter((o) => o.id !== id));
  }

  function addOption() {
    const label = newOptionLabel.trim();
    if (!label) return;
    setOptions((prev) => {
      const baseId = slugify(label);
      let id = baseId;
      let suffix = 2;
      while (prev.some((o) => o.id === id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      return [...prev, { id, label, color: "" }];
    });
    setNewOptionLabel("");
  }

  async function handleSave() {
    if (busy) return;
    setBusy(true);
    try {
      if (
        column.column_type === "select" ||
        column.column_type === "multi_select"
      ) {
        const deletedOptionIds = (cfg.options ?? [])
          .filter((o) => !options.some((n) => n.id === o.id))
          .map((o) => o.id);
        await onSave(JSON.stringify({ options }), {
          deletedOptionIds,
          newRatingMax: null,
        });
      } else if (column.column_type === "rating") {
        const clamped = Math.min(10, Math.max(1, Number(max) || 5));
        await onSave(JSON.stringify({ max: clamped }), {
          deletedOptionIds: [],
          newRatingMax: clamped,
        });
      } else {
        const clampedDecimals = Math.min(2, Math.max(0, Number(decimals) || 0));
        await onSave(JSON.stringify({ symbol, decimals: clampedDecimals }), {
          deletedOptionIds: [],
          newRatingMax: null,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const isSelect =
    column.column_type === "select" || column.column_type === "multi_select";

  return (
    <InlineForm
      title={`Edit column: ${column.name}`}
      onClose={onCancel}
      closeLabel="Cancel edit column"
      headerAction={
        <Button onClick={() => void handleSave()} disabled={busy}>
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        {isSelect && (
          <div className="space-y-2">
            <p className="text-xs text-text-tertiary">
              Renaming an option is safe; deleting one clears the cells that
              use it.
            </p>
            {options.map((opt) => (
              <div key={opt.id} className="flex items-center gap-1">
                <TextInput
                  aria-label={`Option label: ${opt.label}`}
                  value={opt.label}
                  onChange={(e) => renameOption(opt.id, e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`Delete option: ${opt.label}`}
                  disabled={!canDeleteOption(options.length)}
                  onClick={() => removeOption(opt.id)}
                  className="shrink-0 rounded-button p-1 text-text-tertiary hover:text-danger disabled:opacity-40"
                >
                  <X size={14} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1">
              <TextInput
                aria-label="New option label"
                placeholder="New option"
                value={newOptionLabel}
                onChange={(e) => setNewOptionLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addOption();
                  }
                }}
              />
              <Button
                variant="secondary"
                onClick={addOption}
                disabled={!newOptionLabel.trim()}
              >
                Add
              </Button>
            </div>
          </div>
        )}
        {column.column_type === "rating" && (
          <InputField id="edit-col-max" label="Maximum">
            <TextInput
              id="edit-col-max"
              type="number"
              min={1}
              max={10}
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </InputField>
        )}
        {column.column_type === "currency" && (
          <div className="flex gap-3">
            <InputField id="edit-col-symbol" label="Symbol" className="flex-1">
              <TextInput
                id="edit-col-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              />
            </InputField>
            <InputField
              id="edit-col-decimals"
              label="Decimals"
              className="flex-1"
            >
              <TextInput
                id="edit-col-decimals"
                type="number"
                min={0}
                max={2}
                value={decimals}
                onChange={(e) => setDecimals(e.target.value)}
              />
            </InputField>
          </div>
        )}
      </div>
    </InlineForm>
  );
}
```

- [x] **Step 9: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx`
Expected: PASS (all).

- [x] **Step 10: Commit**

```bash
git add src/components/databases/ColumnHeader.tsx src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): edit column config after creation with clear confirms"
```

---

### Task 12: Relation titles in the record panel + keyboard-selectable relation picker

**Files:**
- Modify: `src/components/databases/DatabaseRecordPanel.tsx:18-31` (props), `:254-258` + `:277-281` (CellRenderer calls)
- Modify: `src/components/databases/RelationPicker.tsx:29-46` (state), `:170-196` (input + results list)
- Modify: `src/components/databases/DatabaseWorkspace.tsx:830-842` (record panel wiring)
- Test: `src/components/databases/DatabaseRecordPanel.test.tsx` (append), `src/components/databases/RelationPicker.test.tsx` (append)

**Interfaces:**
- Consumes: `resolveRelationTitles` + `relationTitles` map already computed in `DatabaseWorkspace` (lines 54-77, 164); `decodeRelationRefs` (Plan 3).
- Produces: `DatabaseRecordPanelProps.relationTitles?: Map<string, string>` — passed through to both `CellRenderer` calls so relation chips show target titles. `RelationPicker` results become a proper listbox: ArrowDown/ArrowUp move an `aria-selected` active option, Enter selects it, chips/Escape behave as before.

- [x] **Step 1: Write the failing tests**

Append to `src/components/databases/DatabaseRecordPanel.test.tsx`:

```tsx
  it("renders relation chips with resolved titles", () => {
    const relationColumn = {
      id: 2,
      database_id: 1,
      name: "Linked",
      column_type: "relation" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const relationCells = [
      {
        id: 2,
        row_id: 1,
        column_id: 2,
        value: JSON.stringify([{ entity_type: "task", entity_id: 4 }]),
      },
    ];
    render(
      <DatabaseRecordPanel
        row={row}
        columns={[columns[0], relationColumn]}
        cells={relationCells}
        relationTitles={new Map([["task:4", "The Great Gatsby"]])}
        onUpdateRow={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("The Great Gatsby")).toBeVisible();
  });
```

Append to `src/components/databases/RelationPicker.test.tsx`:

```tsx
  it("selects a result with ArrowDown and Enter", async () => {
    const user = userEvent.setup();
    search.mockResolvedValue([
      { entity_type: "task", entity_id: 7, title: "Run", snippet: "" },
      { entity_type: "note", entity_id: 8, title: "Notes", snippet: "" },
    ]);
    const onSubmit = vi.fn();
    render(
      <RelationPicker
        value="[]"
        targets={["task", "note"]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "r",
    );
    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(2);
    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenLastCalledWith(
      '[{"entity_type":"task","entity_id":7}]',
    );
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/components/databases/DatabaseRecordPanel.test.tsx -t "relation chips"`
Expected: FAIL — the chip renders "task #4" because no `relationTitles` are passed.

Run: `npx vitest run src/components/databases/RelationPicker.test.tsx -t "ArrowDown"`
Expected: FAIL — results are plain buttons, not listbox options; ArrowDown does not move an active option.

- [x] **Step 3: Pass `relationTitles` through the record panel**

In `src/components/databases/DatabaseRecordPanel.tsx`, in the props interface after `cells: DatabaseCell[];` (line 21), insert:

```ts
  relationTitles?: Map<string, string>;
```

In the destructure after `cells,` (line 55), insert:

```ts
  relationTitles,
```

In both `CellRenderer` calls (lines 254-258 and 277-281), add the prop:

```tsx
                        <CellRenderer
                          columnType={col.column_type}
                          config={col.config}
                          value={value}
                          relationTitles={relationTitles}
                        />
```

- [x] **Step 4: Wire the workspace**

In `src/components/databases/DatabaseWorkspace.tsx`, in the `DatabaseRecordPanel` usage (lines 830-842), after `cells={cellsMap.get(activeRow.id) ?? []}` (line 834), insert:

```ts
          relationTitles={relationTitles}
```

- [x] **Step 5: Add listbox keyboard selection to `RelationPicker`**

In `src/components/databases/RelationPicker.tsx`, after the `generation` ref (line 53):

```ts
  const generation = useRef(0);
```

insert:

```ts
  const [activeIndex, setActiveIndex] = useState(-1);
```

In the debounced-search effect, reset the active option with the results:

```ts
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const current = ++generation.current;
    const timer = setTimeout(() => {
      void search(query.trim()).then((all) => {
        if (generation.current !== current) return;
        setResults(
          all.filter(isTarget).filter((r) => targets.includes(r.entity_type)),
        );
        setActiveIndex(-1);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [query, targets]);
```

In `addRef`, after `setResults([]);` (line ~87), insert:

```ts
    setActiveIndex(-1);
```

Replace the search input + results list (lines 163-196):

```tsx
      <input
        ref={inputRef}
        type="search"
        aria-label="Search linked items"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (query) {
              setQuery("");
              setResults([]);
            } else {
              onCancel();
            }
          }
        }}
        placeholder="Search linked items"
        className="w-full rounded-sm border border-border bg-surface px-2 py-1 text-sm text-text outline-none focus:border-accent"
      />
      {visibleResults.length > 0 && (
        <ul className="max-h-40 space-y-1 overflow-y-auto">
          {visibleResults.map((result) => (
            <li key={refKey(result)}>
              <button
                type="button"
                onClick={() => addRef(result)}
                className={cn(
                  "w-full rounded-sm px-2 py-1 text-left text-sm text-text hover:bg-surface",
                )}
              >
                {result.title}
              </button>
            </li>
          ))}
        </ul>
      )}
```

with:

```tsx
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search linked items"
        aria-expanded={visibleResults.length > 0}
        aria-controls="relation-results"
        aria-activedescendant={
          activeIndex >= 0 ? `relation-result-${activeIndex}` : undefined
        }
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && visibleResults.length > 0) {
            e.preventDefault();
            setActiveIndex(
              (i) => (i + 1) % visibleResults.length,
            );
          } else if (e.key === "ArrowUp" && visibleResults.length > 0) {
            e.preventDefault();
            setActiveIndex(
              (i) => (i - 1 + visibleResults.length) % visibleResults.length,
            );
          } else if (e.key === "Enter" && activeIndex >= 0) {
            e.preventDefault();
            addRef(visibleResults[activeIndex]);
          } else if (e.key === "Escape") {
            if (query) {
              setQuery("");
              setResults([]);
              setActiveIndex(-1);
            } else {
              onCancel();
            }
          }
        }}
        placeholder="Search linked items"
        className="w-full rounded-sm border border-border bg-surface px-2 py-1 text-sm text-text outline-none focus:border-accent"
      />
      {visibleResults.length > 0 && (
        <ul
          id="relation-results"
          role="listbox"
          aria-label="Search results"
          className="max-h-40 space-y-1 overflow-y-auto"
        >
          {visibleResults.map((result, i) => (
            <li
              key={refKey(result)}
              id={`relation-result-${i}`}
              role="option"
              aria-selected={i === activeIndex}
            >
              <button
                type="button"
                onClick={() => addRef(result)}
                onMouseEnter={() => setActiveIndex(i)}
                className={cn(
                  "w-full rounded-sm px-2 py-1 text-left text-sm text-text hover:bg-surface",
                  i === activeIndex && "bg-surface",
                )}
              >
                {result.title}
              </button>
            </li>
          ))}
        </ul>
      )}
```

- [x] **Step 6: Run the tests and verify they pass**

Run: `npx vitest run src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/RelationPicker.test.tsx src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all — the existing RelationPicker click tests still pass).

- [x] **Step 7: Commit**

```bash
git add src/components/databases/DatabaseRecordPanel.tsx src/components/databases/RelationPicker.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/RelationPicker.test.tsx
git commit -m "feat(db): relation titles in record panel, keyboard-selectable picker"
```

---

## Self-Review

- **Spec coverage:** clearable number/currency cells (story 29) — Task 1; arrow-key navigation (31) — Task 2; inline title editing (30) — Task 3; table row drag-reorder (7, 8) — Task 4; widths reset on view switch (42) — Task 5; type-aware filter controls + operator set, `range` replaces `before`/`after`, AND-only preserved (1, 3, 4, 5, 20) — Task 6; board groups by exactly one single-select column, multi_select ungroupable (11, 12) — Task 7; board no sort, manual order shared with the table, between-column drag writes the group cell, within-column drag persists order, per-view card properties with fallback and empty-cell skipping (9, 10, 13, 14, 15, 16) — Task 8; per-view reorder removed, visibility kept, global header drag stays (40, 41) — Task 9; change-type to any type incl. relation, keep/clear with count-naming confirm (21, 22, 23) — Task 10; editable column config with option rename/delete guards and rating-shrink clears behind confirms (24, 25, 26, 27, 28) — Task 11; relation chips show titles in the record panel, keyboard-selectable picker (19) — Task 12. Dead checkbox editor branch removed (spec Cleanup) — Task 1.
- **Placeholder scan:** none — every modify step shows the exact current snippet and the full replacement; every test is verbatim.
- **Type consistency:** `onReorderRows(orderedIds: number[])` is identical on `DatabaseTableCanvasProps`, `DatabaseBoardProps`, and the workspace handler `handleReorderRows`. `viewId`, `onUpdateRowTitle`, `onEditColumnConfig` are required canvas props, all wired in `tableProps`. `cardPropertyIds?: number[]` matches Plan 3's `DatabaseViewConfig` field; `value2` matches Plan 3's `DatabaseFilterRule`. `handleReorderRows` (Task 4) is reused by Task 8's board. `FilterValueControl`/`RelationFilterValue` produce exactly the filter encodings from the Plan 3 contract (`"<entity_type>:<entity_id>"`, option ids, `value`/`value2` dates).
- **Dependency note:** Depends on Plans 2, 3, 4 — repository contracts (Plan 2), the view-engine contracts incl. `evaluateFilterRule`, `value2`, `cardPropertyIds` (Plan 3), and the schema-edit decision functions (Plan 4). The component files this plan modifies are untouched by Plans 1-4, so their line numbers stay valid. Shares `DatabaseWorkspace.tsx` with Plan 6 in DIFFERENT regions: Plan 5 touches the cell-save/change-type/column-row mutation handlers and the `DatabaseCanvas` props block (lines ~768-842), while Plan 6 owns active-view resolution, view CRUD handlers, and search-query reset. Plan 6 must also update `handleCreateView`'s board default group (lines ~262-269) to pick a single-select column only (multi_select grouping is banned by Task 7) — that line sits in Plan 6's region. Task 12's record-panel test lives in `DatabaseRecordPanel.test.tsx`; the workspace-level title test already exists in `DatabaseWorkspace.test.tsx` ("renders relation cells with human titles from the search index") and continues to pass.
