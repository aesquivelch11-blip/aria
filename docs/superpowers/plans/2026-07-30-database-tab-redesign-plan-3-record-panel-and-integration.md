# Database Tab Redesign Plan 3: Record Panel and Integration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every database row a usable record with a shared side-panel editor, long-form autosaved body, relation properties, and correct search/deep-link behavior across table and board views.

**Architecture:** The workspace owns the active row and all record mutations. `DatabaseRecordPanel` is the only row-detail editor and is opened from both canvases. Relations use the existing FTS search repository and are stored as JSON references in cells. The existing note autosave behavior is generalized once and reused for database title/body saves.

**Tech Stack:** React 18, TypeScript, Tiptap through the existing `NoteEditor`, existing FTS5 search repository, existing `ConfirmDialog`, Vitest, Testing Library, Tailwind CSS 4.

---

## Dependencies and Starting State

Execute this plan only after Plans 1 and 2 pass their exit criteria.

Plan 2 must provide:

- `DatabaseWorkspace` with a selected view and canvas callbacks.
- `DatabaseTableCanvas` and `DatabaseBoard` rendering the current database rows.
- `DatabaseBoard` controlled grouping props.
- `DatabasesView` accepting an optional `initialRowId` prop, even though Plan 2 does not open the row yet.

Plan 1 must provide:

- `DatabaseRow` with `title` and `body`.
- `DatabaseRowPatch` and relation types.
- `updateRow`, `getDatabaseIdForRow`, and saved-view repository functions.
- `encodeRelationRefs` and `decodeRelationRefs` in `src/lib/databaseViews.ts`.

## File Map

- Modify `src/lib/noteAutosave.ts`: add a generic autosave controller while preserving the existing note wrapper API.
- Modify `src/lib/noteAutosave.test.ts`: preserve existing note tests and add one generic record snapshot test.
- Create `src/components/databases/RelationPicker.tsx`: search, select, display, and remove relation references.
- Create `src/components/databases/RelationPicker.test.tsx`.
- Modify `src/db/repositories/search.ts`: resolve existing relation references to current search-index titles.
- Modify `src/db/repositories/search.test.ts`: cover exact entity-reference lookup.
- Create `src/components/databases/DatabaseRecordPanel.tsx`: shared side-panel editor for title, body, properties, links, and row actions.
- Create `src/components/databases/DatabaseRecordPanel.test.tsx`.
- Modify `src/components/databases/CellRenderer.tsx`: render relation values in table cells.
- Modify `src/components/databases/CellEditor.tsx`: edit relation values with `RelationPicker`.
- Modify `src/components/databases/DatabaseTableCanvas.tsx`: open the shared panel from the title and remove temporary row expansion.
- Modify `src/components/databases/DatabaseBoard.tsx`: become a canvas-only component that delegates row opening and mutations to the workspace.
- Modify `src/components/databases/DatabaseWorkspace.tsx`: own active row, panel focus return, body autosave callbacks, row confirmation, and relation-column creation defaults.
- Delete `src/components/databases/DatabaseRowPanel.tsx` after all imports are removed.
- Delete `src/components/databases/RowExpansion.tsx` after all imports are removed.
- Delete `src/components/databases/SortFilterBar.tsx` after all imports are removed; the saved-view toolbar owns the active filter/sort chips.
- Modify `src/views/DatabasesView.tsx`: resolve incoming row ids to database ids and hand the row target to the workspace.
- Modify `src/App.tsx`: carry database row ids separately from database ids.
- Modify `src/App.test.tsx`: cover database-row search routing.
- Modify `src/views/DatabasesView.test.tsx`: cover row-id resolution.
- Modify `src/db/repositories/databases.ts`: add `getRow` if an initial row is outside the first loaded page.
- Modify `src/db/repositories/databases.test.ts`: test `getRow`.

## Global Rules

- Prefix every command with `rtk`.
- Use `NoteEditor` and the existing Markdown conversion. Do not add another editor.
- Use the existing global focus ring and named motion classes. Do not add a new animation unless an existing class cannot express the interaction.
- Use sentence case and no exclamation points in copy.
- Every body/title save must be serialized and flushable before the panel closes.
- A failed autosave keeps the latest failed snapshot available for retry.
- Relation target references do not create database foreign keys. A deleted target becomes an unavailable reference.
- The workspace, not the board or table, owns row CRUD.
- Do not commit unless the user separately requests commits.

## Task 1: Generalize the Existing Autosave Controller

**Files:**
- Modify: `src/lib/noteAutosave.ts`
- Modify: `src/lib/noteAutosave.test.ts`

- [ ] **Step 1: Add a failing generic-controller test**

Append this test to `src/lib/noteAutosave.test.ts` and import `createAutosaveController`:

```typescript
it("serializes database record snapshots and retries the latest failed snapshot", async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(undefined);
  const controller = createAutosaveController(
    save,
    (snapshot: { rowId: number }) => snapshot.rowId,
    1000,
  );
  const snapshot = { rowId: 7, title: "Draft", body: "Body" };

  controller.schedule(snapshot);
  await expect(controller.flush()).rejects.toThrow("offline");
  await controller.retry();

  expect(save).toHaveBeenNthCalledWith(1, snapshot);
  expect(save).toHaveBeenNthCalledWith(2, snapshot);
});
```

- [ ] **Step 2: Run the test and verify it fails**

```bash
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected result before implementation: FAIL because `createAutosaveController` is not exported.

- [ ] **Step 3: Add the generic controller without changing note behavior**

Refactor the current controller implementation in `src/lib/noteAutosave.ts` into this generic shape:

```typescript
export type AutosaveKey = string | number;

export interface AutosaveController<T> {
  schedule(snapshot: T): void;
  flush(): Promise<void>;
  retry(): Promise<void>;
  cancel(key: AutosaveKey): Promise<void>;
  dispose(): Promise<void>;
}

export function createAutosaveController<T>(
  save: (snapshot: T) => Promise<void>,
  getKey: (snapshot: T) => AutosaveKey,
  delayMs = 1000,
): AutosaveController<T> {
  let pending: T | null = null;
  let failed: T | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = async () => {
    clearTimer();
    const snapshot = pending ?? failed;
    if (!snapshot) {
      await queue;
      return;
    }
    if (pending === snapshot) pending = null;
    if (failed === snapshot) failed = null;

    const run = queue.then(() => save(snapshot));
    queue = run.catch(() => undefined);
    try {
      await run;
    } catch (error) {
      if (pending === null) failed = snapshot;
      throw error;
    }
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      if (failed && getKey(failed) === getKey(snapshot)) failed = null;
      clearTimer();
      timer = setTimeout(() => {
        void flush().catch(() => undefined);
      }, delayMs);
    },
    flush,
    retry: flush,
    async cancel(key) {
      if (pending && getKey(pending) === key) {
        pending = null;
        clearTimer();
      }
      if (failed && getKey(failed) === key) failed = null;
      await queue;
    },
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}
```

Keep the existing `NoteSaveSnapshot`, `NoteAutosaveController`, and `createNoteAutosaveController` exports. Implement the existing note function with this wrapper so its public `cancel(noteId: number)` signature stays unchanged:

```typescript
export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  const generic = createAutosaveController(save, (snapshot) => snapshot.noteId, delayMs);
  return {
    schedule: generic.schedule,
    flush: generic.flush,
    retry: generic.retry,
    cancel: (noteId) => generic.cancel(noteId),
    dispose: generic.dispose,
  };
}
```

Existing note tests must remain unchanged and pass.

- [ ] **Step 4: Run all autosave tests**

```bash
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected output: every existing note autosave test and the new generic test pass.

## Task 2: Implement Relation Picker and Relation Cell Rendering

**Files:**
- Create: `src/components/databases/RelationPicker.tsx`
- Create: `src/components/databases/RelationPicker.test.tsx`
- Modify: `src/db/repositories/search.ts`
- Modify: `src/db/repositories/search.test.ts`
- Modify: `src/components/databases/CellRenderer.tsx`
- Modify: `src/components/databases/CellEditor.tsx`

- [ ] **Step 1: Add failing relation picker tests**

Mock `../../db/repositories/search` with `search` and `getSearchResultsForRefs` functions. Use these test cases:

```typescript
it("searches only after the user enters a query and filters target types", async () => {
  const user = userEvent.setup();
  search.mockResolvedValue([
    { entity_type: "note", entity_id: 12, title: "Reading notes", snippet: "" },
    { entity_type: "habit", entity_id: 8, title: "Meditate", snippet: "" },
  ]);
  render(<RelationPicker value="[]" targets={["note"]} onSubmit={vi.fn()} onCancel={vi.fn()} />);
  await user.type(screen.getByRole("searchbox", { name: "Search linked items" }), "reading");
  await waitFor(() => expect(search).toHaveBeenCalledWith("reading"));
  expect(screen.getByRole("button", { name: "Reading notes" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Meditate" })).not.toBeInTheDocument();
});

it("adds and removes relation references", async () => {
  const user = userEvent.setup();
  search.mockResolvedValue([{ entity_type: "task", entity_id: 7, title: "Run", snippet: "" }]);
  const onSubmit = vi.fn();
  render(<RelationPicker value="[]" targets={["task"]} onSubmit={onSubmit} onCancel={vi.fn()} />);
  await user.type(screen.getByRole("searchbox", { name: "Search linked items" }), "run");
  await user.click(await screen.findByRole("button", { name: "Run" }));
  expect(onSubmit).toHaveBeenLastCalledWith('[{"entity_type":"task","entity_id":7}]');
  await user.click(screen.getByRole("button", { name: "Remove Run" }));
  expect(onSubmit).toHaveBeenLastCalledWith("[]");
});

it("resolves existing references when the picker opens", async () => {
  getSearchResultsForRefs.mockResolvedValue([
    { entity_type: "note", entity_id: 12, title: "Reading notes", snippet: "" },
  ]);
  render(
    <RelationPicker
      value='[{"entity_type":"note","entity_id":12}]'
      targets={["note"]}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
  expect(await screen.findByText("Reading notes")).toBeVisible();
  expect(getSearchResultsForRefs).toHaveBeenCalledWith([
    { entity_type: "note", entity_id: 12 },
  ]);
});
```

- [ ] **Step 2: Run relation tests and verify they fail**

```bash
rtk npm run test:run -- src/components/databases/RelationPicker.test.tsx
```

Expected result before implementation: FAIL because `RelationPicker` and `getSearchResultsForRefs` do not exist.

- [ ] **Step 3: Add exact-reference lookup to the search repository**

In `src/db/repositories/search.ts`, import `RelationRef` and add:

```typescript
export async function getSearchResultsForRefs(
  refs: RelationRef[],
): Promise<SearchResult[]> {
  if (refs.length === 0) return [];
  const clauses = refs
    .map((_, index) => `(entity_type = $${index * 2 + 1} AND entity_id = $${index * 2 + 2})`)
    .join(" OR ");
  const values = refs.flatMap((ref) => [ref.entity_type, ref.entity_id]);
  const db = await getDb();
  return db.select<SearchResult[]>(
    `SELECT entity_type, entity_id, title, '' AS snippet
     FROM search_index
     WHERE ${clauses}`,
    values,
  );
}
```

Add a `search.test.ts` case that calls the function with note id 12, mocks one result, and asserts the SQL contains both `entity_type = $1` and `entity_id = $2`, with bind values `["note", 12]`.

- [ ] **Step 4: Implement `RelationPicker`**

Use this public interface:

```typescript
export interface RelationPickerProps {
  value: string | null;
  targets: RelationTargetType[];
  onSubmit: (value: string | null) => void;
  onCancel: () => void;
}
```

Implementation rules:

- Parse `value` with `decodeRelationRefs`; invalid JSON becomes an empty selection.
- On mount and whenever the parsed reference ids change, call `getSearchResultsForRefs(selectedRefs)` and store the returned titles by `entity_type:entity_id`. Cancel stale promises when the value changes.
- Use a `role="searchbox"` input with accessible name `Search linked items`.
- Debounce calls to `search(query)` by 200ms and ignore stale results with a generation counter.
- Filter results to `targets` and exclude already selected entity/id pairs.
- Render selected references as pills. If a reference has no current search result, label it `Unavailable <entity_type> #<entity_id>`.
- A result button uses the result title or `Untitled`, adds the reference, calls `onSubmit(encodeRelationRefs(next))`, and clears the query.
- Each selected pill has a `Remove <title>` button that calls `onSubmit` with the updated JSON array.
- Escape calls `onCancel` unless focus is inside the search input and the query is non-empty; in that case clear the query first.
- Use a small bordered surface suitable for both a panel field and an inline cell editor.

- [ ] **Step 5: Add relation support to `CellRenderer`**

Add a `case "relation"` branch. It must parse the relation JSON and render:

- An em dash for an empty or invalid array.
- One compact accent pill per reference, labeled `<entity_type> #<entity_id>`.
- A maximum of two visible pills followed by `+N` for additional references.

This is the table summary. The record panel will show searchable labels through `RelationPicker`.

- [ ] **Step 6: Add relation support to `CellEditor`**

Add a `case "relation"` branch that parses `config` and renders:

```tsx
<RelationPicker
  value={value}
  targets={cfg.targets ?? ["note", "task", "project", "goal", "checkpoint", "mission"]}
  onSubmit={onSubmit}
  onCancel={onCancel}
/>
```

The `RelationPicker` submit callback must pass through `null` only when the user explicitly clears every reference; otherwise it passes the JSON array string.

- [ ] **Step 7: Run relation, search, and cell tests**

```bash
rtk npm run test:run -- src/components/databases/RelationPicker.test.tsx
rtk npm run test:run -- src/db/repositories/search.test.ts
rtk npm run build
```

Expected output: relation tests pass and TypeScript compilation succeeds.

## Task 3: Implement the Shared Record Panel

**Files:**
- Create: `src/components/databases/DatabaseRecordPanel.tsx`
- Create: `src/components/databases/DatabaseRecordPanel.test.tsx`

- [ ] **Step 1: Add failing record-panel tests**

Mock `NoteEditor` as a controlled textarea in this test file so the panel tests focus on panel behavior:

```typescript
vi.mock("../notes/NoteEditor", () => ({
  NoteEditor: ({ content, onChange }: { content: string; onChange: (value: string) => void }) => (
    <textarea aria-label="Record body" value={content} onChange={(event) => onChange(event.target.value)} />
  ),
}));
```

Add tests:

```typescript
it("renders title, properties, body, and row actions", () => {
  render(<DatabaseRecordPanel {...props} />);
  expect(screen.getByRole("dialog", { name: "Alpha" })).toBeVisible();
  expect(screen.getByDisplayValue("Alpha")).toBeVisible();
  expect(screen.getByLabelText("Record body")).toHaveValue("Context");
  expect(screen.getByText("Status")).toBeVisible();
  expect(screen.getByRole("button", { name: "Duplicate row" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Delete row" })).toBeVisible();
});

it("debounces title/body saves and reports the saved status", async () => {
  vi.useFakeTimers();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const onUpdateRow = vi.fn().mockResolvedValue(undefined);
  render(<DatabaseRecordPanel {...props} onUpdateRow={onUpdateRow} />);
  const title = screen.getByDisplayValue("Alpha");
  await user.clear(title);
  await user.type(title, "Updated");
  await vi.advanceTimersByTimeAsync(700);
  await waitFor(() => expect(onUpdateRow).toHaveBeenCalledWith({ title: "Updated", body: "Context" }));
  expect(screen.getByText("Saved")).toBeVisible();
  vi.useRealTimers();
});

it("keeps the panel open and exposes Retry when body save fails", async () => {
  const onUpdateRow = vi.fn().mockRejectedValue(new Error("offline"));
  render(<DatabaseRecordPanel {...props} onUpdateRow={onUpdateRow} />);
  fireEvent.change(screen.getByLabelText("Record body"), { target: { value: "New body" } });
  await waitFor(() => expect(screen.getByText("Could not save")).toBeVisible());
  expect(screen.getByRole("button", { name: "Retry save" })).toBeVisible();
});

it("returns focus to the trigger when closed", async () => {
  const trigger = document.createElement("button");
  trigger.setAttribute("aria-label", "Open Alpha");
  document.body.appendChild(trigger);
  trigger.focus();
  const onClose = vi.fn();
  render(<DatabaseRecordPanel {...props} onClose={onClose} returnFocusTo={trigger} />);
  fireEvent.click(screen.getByRole("button", { name: "Close record" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  trigger.remove();
});
```

- [ ] **Step 2: Run record-panel tests and verify they fail**

```bash
rtk npm run test:run -- src/components/databases/DatabaseRecordPanel.test.tsx
```

Expected result before implementation: FAIL because `DatabaseRecordPanel` does not exist.

- [ ] **Step 3: Define the panel props**

Use this interface:

```typescript
export interface DatabaseRecordPanelProps {
  row: DatabaseRow;
  columns: DatabaseColumn[];
  cells: DatabaseCell[];
  onUpdateRow: (patch: DatabaseRowPatch) => Promise<void>;
  onUpdateCell: (columnId: number, value: string | null) => Promise<void>;
  onDuplicate: () => Promise<void>;
  onDelete: () => void;
  onClose: () => Promise<void> | void;
  returnFocusTo?: HTMLElement | null;
}
```

- [ ] **Step 4: Implement panel draft state and autosave**

Use local state for `title`, `body`, `draftCells`, and `saveStatus` with values `idle`, `saving`, `saved`, and `error`.

Create one `createAutosaveController` per mounted panel with snapshot shape:

```typescript
type RecordSaveSnapshot = {
  rowId: number;
  title: string;
  body: string;
};
```

The save callback calls `onUpdateRow({ title: snapshot.title.trim() || "Untitled", body: snapshot.body })`. Schedule a snapshot on every title or body change with a 700ms delay. Set `saveStatus` to `saving` when scheduling, `saved` after success, and `error` after failure. Retry calls the controller’s `retry` method.

On unmount, call `dispose()` and ignore a rejected dispose promise after the parent has already closed the panel. On close, await `controller.flush()`. If flush rejects, keep the panel open and show `Could not save`; do not call `onClose` until the pending snapshot succeeds or the user retries successfully.

- [ ] **Step 5: Implement the panel structure and focus behavior**

Render:

- An `aside` with `role="dialog"`, `aria-modal="true"`, `aria-label={row.title || "Untitled"}`, and a stable `data-record-panel` attribute.
- A header with title input, save status, and `Close record` button.
- A scrollable body with grouped property fields.
- A `NoteEditor` using `content={body}` and `onChange={setBodyAndSchedule}`.
- A footer with `Duplicate row` and `Delete row` buttons.

Use `relative` on the workspace wrapper and position the desktop panel at the right edge. Use `w-[min(26rem,100%)]`, `bg-surface`, and `border-l border-border`. Below the desktop layout threshold, use a full-width fixed sheet with a safe scroll body.

Implement focus behavior:

- Save the current active element through `returnFocusTo`.
- Focus the title input after mount.
- Trap Tab and Shift+Tab among panel focusable controls.
- Escape calls `onClose` after the autosave flush rules above.
- On close, focus `returnFocusTo` if it remains connected to the document.

- [ ] **Step 6: Implement property fields**

For every column in column order:

- Read the current value from the local `draftCells` map.
- Render a label with the column name.
- Render `CellRenderer` when not editing.
- Render `CellEditor` when editing and not a checkbox.
- For checkbox, toggle immediately and call `onUpdateCell`.
- For other values, on editor submit update the local map, clear editing state, and call `onUpdateCell`.
- For relation values, use the relation config target list and `RelationPicker` through `CellEditor`.

- [ ] **Step 7: Run panel tests**

```bash
rtk npm run test:run -- src/components/databases/DatabaseRecordPanel.test.tsx
```

Expected output: all panel tests pass, including autosave status and focus return.

## Task 4: Move Row Detail Ownership into the Workspace

**Files:**
- Modify: `src/components/databases/DatabaseWorkspace.tsx`
- Modify: `src/components/databases/DatabaseTableCanvas.tsx`
- Modify: `src/components/databases/DatabaseBoard.tsx`
- Delete: `src/components/databases/DatabaseRowPanel.tsx`
- Delete: `src/components/databases/RowExpansion.tsx`

- [ ] **Step 1: Add active-row state to the workspace**

Add:

```typescript
const [activeRowId, setActiveRowId] = useState<number | null>(null);
const [rowDeleteTarget, setRowDeleteTarget] = useState<DatabaseRow | null>(null);
const [recordTrigger, setRecordTrigger] = useState<HTMLElement | null>(null);
```

Implement `handleOpenRow(rowId, trigger)` to set both the row id and triggering element. Render the panel only when `activeRowId` resolves to a row in the loaded row list.

- [ ] **Step 2: Add workspace record mutation handlers**

Implement:

```typescript
async function handleUpdateRow(rowId: number, patch: DatabaseRowPatch): Promise<void>;
async function handleUpdateCell(rowId: number, columnId: number, value: string | null): Promise<void>;
async function handleDuplicateActiveRow(rowId: number): Promise<void>;
function handleRequestDeleteRow(row: DatabaseRow): void;
async function handleConfirmDeleteRow(): Promise<void>;
```

Rules:

- `handleUpdateRow` calls `repo.updateRow`, then updates the matching local row so the table title and search data refresh without a full database reload.
- `handleUpdateCell` calls `repo.upsertCell`, updates `cellsMap` immutably, and leaves the record panel open.
- Duplicate calls `repo.duplicateRow`, reloads rows/cells, and opens the new row.
- Request delete stores the row in `rowDeleteTarget`; render the existing `ConfirmDialog` with message `Delete <title>? This can't be undone.`.
- Confirm delete calls `repo.deleteRow`, removes the row from local state, clears the active row, and closes the dialog.
- Every failed operation sets the workspace action error and preserves the active panel.

- [ ] **Step 3: Replace table row expansion with the shared panel callback**

Change `DatabaseTableCanvas` so the title button captures `const trigger = event.currentTarget`, calls `onOpenRow(row.id, trigger)`, and no longer renders `RowExpansion`. Keep the row action menu, but route Duplicate and Delete through the workspace callbacks. Add `onRequestDeleteRow` if the table needs to distinguish opening from deleting.

- [ ] **Step 4: Refactor `DatabaseBoard` into a canvas-only component**

Remove its local `panelRowId`, `DatabaseRowPanel` import, and row save/delete/duplicate handlers. Extend its exported props with:

```typescript
onOpenRow: (rowId: number, trigger: HTMLElement) => void;
onAddRow: (groupId: string) => Promise<number>;
onMoveRow: (rowId: number, groupId: string) => Promise<void>;
```

Change behavior:

- Card click calls `onOpenRow(row.id, event.currentTarget)`.
- Drag end calls `onMoveRow(draggedRowId, targetGroupId)`.
- Add row captures `const trigger = event.currentTarget` before awaiting, then calls `const rowId = await onAddRow(groupId); onOpenRow(rowId, trigger)`.
- Remove direct repository imports from `DatabaseBoard.tsx`.
- Remove the board-local panel render.

- [ ] **Step 5: Render `DatabaseRecordPanel` from the workspace**

Place the panel beside `DatabaseCanvas` inside a `relative min-h-0` workspace wrapper. Pass:

- The active row from `rows`.
- `columns` and that row’s cells.
- `handleUpdateRow` and `handleUpdateCell` closures for the active row.
- Duplicate and delete handlers.
- An async close handler that clears `activeRowId`.
- `recordTrigger` as `returnFocusTo`.

Use the same panel for table and board. Do not leave a second row editor mounted anywhere in the database route.

- [ ] **Step 6: Add relation as an add-property option**

In the workspace’s add-column form:

- Add `Relation` to the type select.
- When creating a relation column, pass `config: JSON.stringify({ targets: ["note", "task", "project", "goal", "checkpoint", "mission"] })`.
- Keep existing default configs for other types.
- Update the form test or workspace test to assert the relation option exists.

- [ ] **Step 7: Remove legacy detail files after a production import search**

Run:

```bash
rtk grep "DatabaseRowPanel|RowExpansion|SortFilterBar" src
```

Expected output: no production imports. Delete the three files only after the search is empty. If a test still imports one, migrate that test to the replacement workspace or record-panel behavior before deleting.

- [ ] **Step 8: Run all database component tests and build**

```bash
rtk npm run test:run -- src/components/databases
rtk npm run build
```

Expected output: all database component tests pass and the build completes without unused legacy imports.

## Task 5: Handle Initial Rows and Search Deep Links Correctly

**Files:**
- Modify: `src/db/repositories/databases.ts`
- Modify: `src/db/repositories/databases.test.ts`
- Modify: `src/views/DatabasesView.tsx`
- Modify: `src/views/DatabasesView.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Add a row lookup test**

Add this test to `src/db/repositories/databases.test.ts`:

```typescript
it("gets a row by id for deep-link opening", async () => {
  mockSelect.mockResolvedValue([
    {
      id: 8,
      database_id: 3,
      title: "Deep linked row",
      body: "Body",
      sort_order: 0,
      created_at: "2026-07-30T00:00:00Z",
      updated_at: "2026-07-30T00:00:00Z",
    },
  ]);
  await expect(getRow(8)).resolves.toMatchObject({ id: 8, database_id: 3 });
});
```

- [ ] **Step 2: Implement `getRow`**

Add to `src/db/repositories/databases.ts`:

```typescript
export async function getRow(id: number): Promise<DatabaseRow | null> {
  const rows = await (await getDb()).select<DatabaseRow[]>(
    "SELECT * FROM database_rows WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
}
```

- [ ] **Step 3: Resolve row targets in `DatabasesView`**

Add `initialRowId?: number | null` and `onInitialRowHandled?: () => void` to `DatabasesViewProps`.

When `initialRowId` is non-null and no database is selected:

1. Call `getDatabaseIdForRow(initialRowId)`.
2. If it returns a database id, set `selectedDatabaseId` and retain the row id for the workspace.
3. If it returns null or rejects, set a visible load/action error and call `onInitialRowHandled` so App does not retry forever.
4. Pass `initialRowId` and a callback to `DatabaseWorkspace`.
5. The workspace calls `onInitialRowHandled` only after it opens the row panel or determines that the row no longer exists.

When `DatabaseWorkspace` finishes its normal first-page load, check whether `initialRowId` is already in `rows`. If it is not, call `repo.getRow(initialRowId)` and `repo.getCells(initialRowId)`. Append the returned row and cells to local state before opening the panel. If `getRow` returns null, call `onInitialRowHandled` and show `This row is no longer available.` instead of opening an empty panel.

Do not pass the row id as `initialDatabaseId`.

- [ ] **Step 4: Add a view-level deep-link test**

Mock `getDatabaseIdForRow` to resolve 3 and mock `DatabaseWorkspace` to render its received props. Assert that rendering `DatabasesView initialRowId={8}` eventually renders `DatabaseWorkspace databaseId={3} initialRowId={8}`.

- [ ] **Step 5: Carry row ids through App state**

In `src/App.tsx`:

- Add this state beside the existing pending navigation state:

```typescript
const [pendingDatabaseRowId, setPendingDatabaseRowId] = useState<number | null>(null);
```

- Replace the database-row use of `pendingDatabaseId` with `pendingDatabaseRowId`.
- Keep `pendingDatabaseId` only if another real caller still uses database-level navigation. Search `src` before removing it.
- Change the `database_row` branch in `SearchPalette.onNavigate` to:

```typescript
setPendingDatabaseRowId(result.entity_id);
setActiveView("databases");
```

- Pass `initialRowId={pendingDatabaseRowId}` to `DatabasesView`.
- Clear it from `onInitialRowHandled` after the workspace opens the panel.

- [ ] **Step 6: Extend App tests for database-row navigation**

Add a `DatabasesView` mock to `src/App.test.tsx` that displays the received `initialRowId` and includes a button to call `onInitialRowHandled`. Add a database-row button to the mocked `SearchPalette`:

```tsx
<button
  type="button"
  onClick={() => onNavigate({ entity_type: "database_row", entity_id: 55 })}
>
  Search: database row result
</button>
```

Add this test:

```typescript
it("routes a database-row search result with the row id", async () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Search: database row result" }));
  expect(await screen.findByText("Databases (initial row: 55)")).toBeInTheDocument();
});
```

Add a second click on the mocked handled button and assert the text changes to `Databases (initial row: none)`.

- [ ] **Step 7: Run deep-link tests**

```bash
rtk npm run test:run -- src/db/repositories/databases.test.ts src/views/DatabasesView.test.tsx src/App.test.tsx
```

Expected output: row lookup, database resolution, and App routing tests pass. No test should assert that a row id is a database id.

## Task 6: Verify Relation, Panel, Board, and Workspace Integration

**Files:**
- All files changed in Tasks 1–5.

- [ ] **Step 1: Run focused database tests**

```bash
rtk npm run test:run -- src/components/databases src/db/repositories/databases.test.ts src/lib/noteAutosave.test.ts src/lib/databaseViews.test.ts
```

Expected output: all focused tests pass.

- [ ] **Step 2: Run the full frontend check**

```bash
rtk npm run check
```

Expected output: build, identity, token, contrast, UI-pattern, motion, CSP, capture, and Vitest checks all pass.

- [ ] **Step 3: Run Rust formatting and tests**

```bash
rtk cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
rtk cargo test --manifest-path src-tauri/Cargo.toml
```

Expected output: formatting is clean and all Rust tests pass.

- [ ] **Step 4: Verify responsive behavior manually**

Start the app:

```bash
rtk npm run dev -- --host 127.0.0.1
```

At 800px, 1024px, and a wide desktop width, verify:

- The table remains horizontally scrollable with the Title column sticky.
- The record panel does not create a third persistent pane.
- The panel becomes a full-height sheet at the narrow layout.
- The title input, body editor, properties, relation picker, and footer actions remain reachable without clipping.
- View tabs and toolbar controls wrap or scroll rather than overlap.
- Closing the panel returns focus to the title cell or board card that opened it.

Stop the dev server after verification.

- [ ] **Step 5: Run a final diff review**

```bash
rtk git diff --check
rtk git status --short
rtk grep "DatabaseRowPanel|RowExpansion|initialDatabaseId.*database_row" src
```

Expected output:

- `git diff --check` produces no output.
- The only new/modified files are the database redesign files, migration files, related tests, and the approved plan/spec docs.
- The final grep produces no legacy panel import and no code path that routes a `database_row` result into `initialDatabaseId`.

## Plan 3 Exit Criteria

Plan 3 is complete only when all of these are true:

- The same `DatabaseRecordPanel` opens from table titles and board cards.
- Title and body autosave through a serialized, retryable controller.
- The panel traps focus, supports Escape, and returns focus on close.
- Typed properties and relation properties can be edited without closing the panel.
- Relation references search existing Aria entities and tolerate missing targets.
- Board drag/add/open behavior is owned by the workspace and no duplicate panel remains.
- Database-row search results open the owning database and the exact row panel.
- Existing database, note autosave, frontend, Rust, and responsive checks pass.
