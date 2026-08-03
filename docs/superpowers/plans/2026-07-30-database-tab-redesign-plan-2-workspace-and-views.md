# Database Tab Redesign Plan 2: Workspace and Saved Views

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the spreadsheet-first database detail route with a workspace shell that has a database header, saved-view tabs, progressive toolbar controls, and table/board canvases driven by persisted view configuration.

**Architecture:** `DatabaseWorkspace` becomes the stateful parent. `DatabaseViewTabs` and `DatabaseViewToolbar` are focused controls, while `DatabaseCanvas` selects `DatabaseTableCanvas` or `DatabaseBoard`. The table keeps inline property editing and the board keeps drag-and-drop, but both consume one derived view state from the workspace.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 4, existing Lucide icons, existing database repository, existing `@dnd-kit` board implementation, Vitest and Testing Library.

---

## Dependencies and Starting State

Execute this plan after Plan 1 has passed its focused TypeScript and Rust checks.

Plan 1 must provide:

- `DatabaseView`, `DatabaseViewConfig`, `DatabaseFilterRule`, and `DatabaseSortRule` in `src/db/types.ts`.
- `getViews`, `createView`, `updateView`, `deleteView`, `duplicateView`, `setDefaultView`, `updateRow`, and `getDatabaseIdForRow` in `src/db/repositories/databases.ts`.
- `parseDatabaseViewConfig` and `applyDatabaseView` in `src/lib/databaseViews.ts`.

The current detail route is rendered by `DatabasesView.tsx` and imports `DatabaseTable.tsx`. The current `DatabaseTable.tsx` owns loading, table markup, row/column CRUD, sorting, inline edits, add-column forms, and the Table/Board toggle. This plan replaces that file with focused workspace/canvas components.

Do not implement the final record side panel or relation picker in this plan. Plan 3 will replace the temporary row-detail adapter with the shared record panel.

## File Map

- Create `src/components/databases/DatabaseWorkspace.tsx`: workspace state, data loading, view selection, view persistence, row/column mutations, and error states.
- Create `src/components/databases/DatabaseViewTabs.tsx`: named view tabs and view menus.
- Create `src/components/databases/DatabaseViewToolbar.tsx`: ephemeral search and progressive filter/sort/group/property controls.
- Create `src/components/databases/DatabaseCanvas.tsx`: choose table or board renderer.
- Create `src/components/databases/DatabaseTableCanvas.tsx`: table markup and inline cell editing.
- Modify `src/components/databases/DatabaseBoard.tsx`: consume the selected view’s group column instead of owning a separate unsaved group state.
- Keep `src/components/databases/ColumnHeader.tsx`, `CellRenderer.tsx`, `CellEditor.tsx`, `SortFilterBar.tsx`, and `RowExpansion.tsx` until Plan 3 removes or replaces the legacy detail behavior.
- Delete `src/components/databases/DatabaseTable.tsx` after all imports are migrated.
- Modify `src/views/DatabasesView.tsx`: render `DatabaseWorkspace` and pass the existing database deep-link props.
- Create `src/components/databases/DatabaseWorkspace.test.tsx`.
- Create `src/components/databases/DatabaseViewTabs.test.tsx`.
- Create `src/components/databases/DatabaseViewToolbar.test.tsx`.
- Create `src/components/databases/DatabaseTableCanvas.test.tsx`.
- Create `src/views/DatabasesView.test.tsx`.

## Global Rules

- Prefix every command with `rtk`.
- Use existing `Button`, `IconButton`, `InlineForm`, `InputField`, `TextInput`, `SelectInput`, `EmptyState`, and `LoadErrorNotice` components.
- Use the existing tokens and named motion classes. Do not add hardcoded hex values, `transition-all`, or bare `rounded` classes.
- Use sentence case for user-facing copy and no exclamation points.
- Keep search ephemeral. Do not write the current search query into `database_views.config`.
- Persist view configuration after the repository call succeeds. If persistence fails, keep the previous valid configuration and show a recoverable error.
- Keep title visible in every table view. Hidden-property controls may only hide custom columns.
- Grouping is available only for Board views and only for select or multi-select columns.
- Do not add a new dependency.
- Do not commit unless the user separately requests commits.

## Task 1: Add Failing Tests for the Workspace Contract

**Files:**
- Create: `src/components/databases/DatabaseWorkspace.test.tsx`
- Create: `src/components/databases/DatabaseViewTabs.test.tsx`
- Create: `src/components/databases/DatabaseViewToolbar.test.tsx`

- [ ] **Step 1: Create shared test fixtures and repository mocks**

At the top of each new component test, mock the database repository with the functions used by that test. Use this fixture shape:

```typescript
const database = {
  id: 1,
  name: "Books",
  icon: "Book",
  sort_order: 0,
  created_at: "2026-07-30T00:00:00Z",
  updated_at: "2026-07-30T00:00:00Z",
};

const columns = [
  {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "select" as const,
    config: JSON.stringify({ options: [{ id: "reading", label: "Reading", color: "sage" }] }),
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
  },
];

const views = [
  {
    id: 1,
    database_id: 1,
    name: "All items",
    view_type: "table" as const,
    config: JSON.stringify({ visibleColumnIds: [1], sort: [], filters: [], groupByColumnId: null }),
    is_system: 1 as const,
    is_default: 1 as const,
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
    updated_at: "2026-07-30T00:00:00Z",
  },
];
```

Mock `getDatabase`, `getColumns`, `getViews`, `getRows`, and `getCellsForRows` to resolve these values. Mock `createView`, `updateView`, `deleteView`, `duplicateView`, and `setDefaultView` with `vi.fn()`.

- [ ] **Step 2: Add workspace behavior tests**

Create tests that assert:

```typescript
it("renders the database name and protected All items view", async () => {
  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
  expect(await screen.findByRole("heading", { name: "Books" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "All items" })).toBeVisible();
});

it("creates and selects a new view", async () => {
  const user = userEvent.setup();
  createView.mockResolvedValue(2);
  getViews.mockResolvedValueOnce(views).mockResolvedValueOnce([
    ...views,
    { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
  ]);

  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "New view" }));
  await user.type(screen.getByLabelText("View name"), "Reading");
  await user.click(screen.getByRole("button", { name: "Create view" }));

  expect(createView).toHaveBeenCalledWith(expect.objectContaining({ database_id: 1, name: "Reading" }));
  expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
});

it("shows an error and keeps the previous view when saving a view fails", async () => {
  const user = userEvent.setup();
  updateView.mockRejectedValue(new Error("write failed"));
  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Sort" }));
  await user.selectOptions(screen.getByLabelText("Sort property"), "1");
  expect(await screen.findByRole("alert")).toHaveTextContent("write failed");
});
```

Use `vi.mock("../../db/repositories/databases", () => ({ ... }))` and import `userEvent`, `render`, and `screen` from the project’s existing Testing Library setup.

- [ ] **Step 3: Add tabs behavior tests**

In `DatabaseViewTabs.test.tsx`, test:

- Every view is rendered as a `role="tab"`.
- Clicking a tab calls `onSelect` with its id.
- The system view menu does not expose a Delete action.
- A user-created view menu exposes Rename, Duplicate, Set as default, and Delete.
- `New view` opens a form with a required name and Table/Board choice.

- [ ] **Step 4: Add toolbar behavior tests**

In `DatabaseViewToolbar.test.tsx`, test:

- Typing in Search calls `onQueryChange` and does not call `onConfigChange`.
- Filter creates an AND rule with selected property, operator, and value.
- Sort creates a direction rule and calls `onConfigChange`.
- Properties cannot uncheck the title sentinel and can hide a custom column.
- Group is absent for table views and present for board views with a select column.

- [ ] **Step 5: Run the tests and verify they fail before implementation**

Run:

```bash
rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx
```

Expected result before implementation: FAIL because the new components and workspace exports do not exist.

## Task 2: Implement Saved-View Tabs

**Files:**
- Create: `src/components/databases/DatabaseViewTabs.tsx`
- Test: `src/components/databases/DatabaseViewTabs.test.tsx`

- [ ] **Step 1: Add the component props**

Use this exact public interface:

```typescript
interface DatabaseViewTabsProps {
  views: DatabaseView[];
  activeViewId: number | null;
  onSelect: (viewId: number) => void;
  onCreate: (name: string, type: DatabaseViewType) => Promise<void>;
  onRename: (view: DatabaseView) => void;
  onDuplicate: (viewId: number) => Promise<void>;
  onDelete: (view: DatabaseView) => Promise<void>;
  onSetDefault: (viewId: number) => Promise<void>;
}
```

- [ ] **Step 2: Render accessible tabs and the create form**

Implement these behaviors:

- Wrap the tab list in a horizontally scrollable `div` with `role="tablist"` and `aria-label="Database views"`.
- Render each tab as a button with `role="tab"`, `aria-selected`, and an id derived from the view id.
- Render a `New view` button after the tabs. Its accessible label must be exactly `New view`.
- The create form uses the existing `InlineForm`, a `TextInput` labeled `View name`, and a `SelectInput` labeled `Layout` with `table` and `board` options.
- Disable `Create view` until the trimmed name is non-empty.
- On submit, call `onCreate(name.trim(), type)` and close the form only after the promise resolves.
- The system view’s menu has Rename, Duplicate, and Set as default, but not Delete.
- User-created views have Rename, Duplicate, Set as default, and Delete.
- Use `data-view-menu` for outside-click handling and close the menu after every action.
- Keep menu buttons keyboard reachable and give the active tab visible focus through existing global styles.

- [ ] **Step 3: Run the tabs tests**

```bash
rtk npm run test:run -- src/components/databases/DatabaseViewTabs.test.tsx
```

Expected output: all tabs tests pass.

## Task 3: Implement the Progressive View Toolbar

**Files:**
- Create: `src/components/databases/DatabaseViewToolbar.tsx`
- Test: `src/components/databases/DatabaseViewToolbar.test.tsx`

- [ ] **Step 1: Define the toolbar props**

Use this interface:

```typescript
interface DatabaseViewToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  viewType: DatabaseViewType;
  columns: DatabaseColumn[];
  config: DatabaseViewConfig;
  onConfigChange: (next: DatabaseViewConfig) => Promise<void>;
  onAddRow: () => Promise<void>;
  onAddColumn: () => void;
  onClearFilters: () => Promise<void>;
}
```

- [ ] **Step 2: Implement the compact toolbar row**

Render:

- A search input labeled `Search this database` with `value={query}` and `onChange={onQueryChange}`.
- Buttons named `Filter`, `Sort`, and `Properties`.
- A `Group` button only when `viewType === "board"` and at least one select/multi-select column exists.
- A ghost `Property` button that calls `onAddColumn`.
- A primary `New row` button that calls `onAddRow`.
- A `Clear filters` button only when `config.filters.length > 0`.

Use `flex-wrap`, `min-w-0`, and `gap-2`; do not hard-code a viewport width into the toolbar.

- [ ] **Step 3: Implement Filter popover behavior**

The Filter popover must:

- Render one row per current `config.filters` entry.
- Provide a property select from custom columns plus the title sentinel `title`.
- Provide operators allowed by the selected column type:
  - Text, URL, and relation: `is`, `is not`, `contains`, `is empty`, `is not empty`.
  - Number, currency, and rating: `is`, `is not`, `before`, `after`, `is empty`, `is not empty`.
  - Date: `is`, `before`, `after`, `is empty`, `is not empty`.
  - Select and multi-select: `is`, `is not`, `is empty`, `is not empty`.
  - Checkbox: `is`, `is not` with `true` and `false` values.
- Hide the value input for empty operators.
- Use a native select for select/multi-select options where the config has options.
- Add a new rule with `Add filter` and remove a rule with an accessible `Remove filter` button.
- Call `onConfigChange` with a new config object and await its promise before closing after a successful update.
- Show a small inline error if `onConfigChange` rejects; retain the previous local control state.

- [ ] **Step 4: Implement Sort popover behavior**

The Sort popover must:

- Show up to two sort rows.
- Each row has a property select including title and custom columns and a direction select with `Ascending` and `Descending`.
- Give the first property select the exact accessible label `Sort property` and give additional rows labels `Sort property 2`, etc. Use `InputField` with matching ids or `aria-label`; do not rely on placeholder text for these labels.
- `Add sort` is disabled once two rows exist.
- Remove buttons update the config without mutating the previous array.
- Every change calls `onConfigChange` with the complete next `DatabaseViewConfig`.

- [ ] **Step 5: Implement Properties and Board Group popovers**

Properties behavior:

- Render title as a disabled checked checkbox labeled `Title`.
- Render one checked checkbox for each custom column in current column order.
- Unchecking removes the id from `visibleColumnIds`; checking appends it.
- Include Move up and Move down buttons for custom columns. These update the order of `visibleColumnIds` without affecting the underlying database column order.

Group behavior:

- Render only select and multi-select columns.
- Store the selected id in `groupByColumnId`.
- Include `No grouping` as a null option.

- [ ] **Step 6: Run the toolbar tests**

```bash
rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx
```

Expected output: all toolbar tests pass.

## Task 4: Implement the Table Canvas

**Files:**
- Create: `src/components/databases/DatabaseTableCanvas.tsx`
- Create: `src/components/databases/DatabaseTableCanvas.test.tsx`
- Reuse: `src/components/databases/ColumnHeader.tsx`, `CellRenderer.tsx`, `CellEditor.tsx`, `RowExpansion.tsx`

- [ ] **Step 1: Define the table canvas props**

Export and use this interface:

```typescript
export interface DatabaseTableCanvasProps {
  databaseId: number;
  columns: DatabaseColumn[];
  visibleColumns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  sort: DatabaseSortRule[];
  expandedRowId: number | null;
  editingCell: { rowId: number; columnId: number } | null;
  onSortChange: (sort: DatabaseSortRule[]) => Promise<void>;
  onOpenRow: (rowId: number) => void;
  onEditCell: (rowId: number, columnId: number) => void;
  onCancelCellEdit: () => void;
  onSaveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onSaveExpandedRow: (rowId: number, cells: { columnId: number; value: string | null }[]) => Promise<void>;
  onDeleteRow: (rowId: number) => Promise<void>;
  onDuplicateRow: (rowId: number) => Promise<void>;
}
```

- [ ] **Step 2: Render the title-first table**

Implement a real `<table>` with:

- A sticky first `<th>` labeled `Title`.
- One `ColumnHeader` per `visibleColumns` entry.
- A row-actions column at the far right.
- A title cell that displays `row.title || "Untitled"`, opens the row via `onOpenRow`, and uses `font-medium` text.
- Custom cells rendered through the existing `CellRenderer` and `CellEditor` components.
- Checkbox cells toggled immediately; other custom cells enter edit mode on click.
- The current row action menu with Duplicate and Delete.
- In the Plan 2 interim state, clicking the Title cell calls `onOpenRow(row.id)` and the workspace maps that callback to `expandedRowId` so `RowExpansion` opens.
- Plan 3 removes `RowExpansion` and changes the same callback signature to `onOpenRow(row.id, trigger)` for the shared record panel.

Use `min-w-0` on flexible content and `overflow-x-auto` around the table. Keep sticky cells on the same surface background so horizontal scrolling does not reveal text under them.

- [ ] **Step 3: Add table canvas tests**

Test:

```typescript
it("renders the title column before visible custom properties", () => {
  render(<DatabaseTableCanvas {...props} />);
  const headers = screen.getAllByRole("columnheader");
  expect(headers[0]).toHaveTextContent("Title");
  expect(headers[1]).toHaveTextContent("Status");
});

it("opens a row from its title", async () => {
  const user = userEvent.setup();
  render(<DatabaseTableCanvas {...props} />);
  await user.click(screen.getByRole("button", { name: "Open Alpha" }));
  expect(props.onOpenRow).toHaveBeenCalledWith(1);
});
```

Also assert that a hidden custom column is not rendered and that a checkbox cell calls `onSaveCell` with `"1"` or `"0"`.

- [ ] **Step 4: Run the table canvas tests**

```bash
rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx
```

Expected output: all table canvas tests pass.

## Task 5: Make the Board Consume Saved View Grouping

**Files:**
- Modify: `src/components/databases/DatabaseBoard.tsx`

- [ ] **Step 1: Replace local group state with controlled props**

Export `DatabaseBoardProps` and change it to include:

```typescript
export interface DatabaseBoardProps {
  databaseId: number;
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  onRefresh: () => void;
  groupColumnId: number | null;
  onGroupColumnChange: (columnId: number | null) => Promise<void>;
}
```

Remove the local `groupColumnId` state. Compute `activeGroupCol` from the supplied id, falling back to the first select/multi-select column when the supplied id is null or invalid.

- [ ] **Step 2: Persist group changes from the existing select**

When the board’s `Group by` select changes, call `onGroupColumnChange(Number(event.target.value))`. If the option is `No grouping`, call `onGroupColumnChange(null)` and show the board’s existing no-select empty state.

Do not change drag-and-drop behavior in this plan. Keep `onRefresh` for row moves and row creation.

- [ ] **Step 3: Run the existing board tests or TypeScript build**

There is no current board test file. Run:

```bash
rtk npm run build
```

Expected output: the board compiles with the new controlled props. Any caller compile error means the workspace has not been wired yet and should be fixed in Task 6.

## Task 6: Implement the Workspace and Canvas Boundary

**Files:**
- Create: `src/components/databases/DatabaseCanvas.tsx`
- Create: `src/components/databases/DatabaseWorkspace.tsx`
- Modify: `src/components/databases/DatabaseBoard.tsx`
- Modify: `src/components/databases/DatabaseViewTabs.tsx`
- Modify: `src/components/databases/DatabaseViewToolbar.tsx`

- [ ] **Step 1: Implement `DatabaseCanvas`**

Export and use this interface:

```typescript
import type { DatabaseBoardProps } from "./DatabaseBoard";
import type { DatabaseTableCanvasProps } from "./DatabaseTableCanvas";

export interface DatabaseCanvasProps {
  viewType: DatabaseViewType;
  tableProps: DatabaseTableCanvasProps;
  boardProps: DatabaseBoardProps;
}
```

Return `DatabaseTableCanvas` for `viewType === "table"` and `DatabaseBoard` for `viewType === "board"`. Do not duplicate conditional data logic in this component.

- [ ] **Step 2: Implement workspace loading state**

`DatabaseWorkspace` receives:

```typescript
interface DatabaseWorkspaceProps {
  databaseId: number;
  onBack: () => void;
  initialRowId?: number | null;
}
```

On mount, load in parallel:

```typescript
const [db, cols, savedViews, loadedRows] = await Promise.all([
  repo.getDatabase(databaseId),
  repo.getColumns(databaseId),
  repo.getViews(databaseId),
  repo.getRows(databaseId),
]);
```

If `db` is null, throw `new Error("Database not found")`. Load cells after rows are available with `repo.getCellsForRows(loadedRows.map((row) => row.id))`. Store loading and error state at the workspace level.

While loading, render a skeleton header, two tab bars, a toolbar skeleton, and three canvas row skeletons. On error, render `LoadErrorNotice` with the workspace reload function.

- [ ] **Step 3: Implement active-view state**

After loading views:

- Select the view whose `is_default === 1`; if none exists, select the first view.
- If no view exists, call `repo.createView` with `name: "All items"`, `view_type: "table"`, and config `{}`; reload views and select the returned id.
- Parse the selected view with `parseDatabaseViewConfig(view.config, columns)`.
- Keep `query` in local state and reset it when the active database changes, not when the view changes.
- Derive `{ rows: visibleRows, visibleColumns }` with `applyDatabaseView(rows, columns, cellsMap, config, query)`.

- [ ] **Step 4: Implement view mutation handlers**

Implement these workspace handlers:

```typescript
async function handleCreateView(name: string, viewType: DatabaseViewType): Promise<void>;
async function handleUpdateViewConfig(next: DatabaseViewConfig): Promise<void>;
async function handleRenameView(view: DatabaseView): Promise<void>;
async function handleDuplicateView(viewId: number): Promise<void>;
async function handleDeleteView(view: DatabaseView): Promise<void>;
async function handleSetDefaultView(viewId: number): Promise<void>;
```

Rules:

- New views start with `JSON.stringify(config)` from the current view, except a new Board view must set `groupByColumnId` to the first select/multi-select column id or null.
- After creating or duplicating a view, reload views and select the new id.
- After a config update, replace the active view’s `config` in local state only after `repo.updateView` resolves.
- If a view is deleted, select the returned default view after reload.
- All failures call `setActionError` with a sentence-case recovery message and leave the last valid state visible.

- [ ] **Step 5: Implement the workspace header and controls**

Render this order:

1. Back button labeled `Back to databases`.
2. Database icon and `<h2>` with the database name.
3. Row count as muted metadata.
4. Overflow menu for duplicate and delete database actions.
5. `DatabaseViewTabs`.
6. `DatabaseViewToolbar`.
7. `DatabaseCanvas`.

Use `flex-wrap` on the header actions at narrow widths. Keep `New row` as the only primary action.

- [ ] **Step 6: Wire table and board callbacks**

Connect row and cell operations to the existing repository functions:

- Add row: call `createRow(databaseId)`, reload data, then open the returned row through the `onOpenRow` slot. Plan 3 will render the final panel.
- In this interim plan, implement `onOpenRow(rowId)` as `setExpandedRowId(rowId)` for table rows and the existing board row panel. Plan 3 changes this handler to capture a trigger element and set `activeRowId` for `DatabaseRecordPanel`.
- Save cell: call `upsertCell`, clear editing state, reload cells/rows.
- Delete row: call `deleteRow`, clear active/expanded state, reload.
- Duplicate row: call `duplicateRow`, reload.
- Add column: preserve the current `AddColumnForm` behavior and reload columns/views after creation.
- Rename, move, change type, and delete columns: preserve the current handlers and keep the existing data-loss confirmation.
- Board group change: update the selected view config’s `groupByColumnId` through `handleUpdateViewConfig`.

- [ ] **Step 7: Run workspace tests**

```bash
rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx
```

Expected output: workspace loading, view creation, active-view selection, and failed-save tests pass.

## Task 7: Integrate the New Workspace into DatabasesView

**Files:**
- Modify: `src/views/DatabasesView.tsx`
- Delete: `src/components/databases/DatabaseTable.tsx`
- Create: `src/views/DatabasesView.test.tsx`

- [ ] **Step 1: Replace the detail import and render**

Change the import from:

```typescript
import { DatabaseTable } from "../components/databases/DatabaseTable";
```

to:

```typescript
import { DatabaseWorkspace } from "../components/databases/DatabaseWorkspace";
```

Replace the selected-database return with:

```tsx
if (selectedDatabaseId !== null) {
  return (
    <PageContainer>
      <DatabaseWorkspace
        databaseId={selectedDatabaseId}
        initialRowId={initialRowId}
        onBack={() => setSelectedDatabaseId(null)}
      />
    </PageContainer>
  );
}
```

Keep the existing library loading, error, create, edit, duplicate, and delete behavior unchanged.

- [ ] **Step 2: Add the initial-row prop without opening it yet**

Add `initialRowId?: number | null` to `DatabasesViewProps`, pass it to `DatabaseWorkspace`, and leave the callback that clears it for Plan 3. In this plan, the workspace may hold the value but must not silently treat it as a database id.

- [ ] **Step 3: Add view-level tests**

Mock `DatabaseWorkspace` and assert:

```typescript
it("opens the selected database with the workspace component", async () => {
  // render the library with getAllDatabases resolving one database
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: /Books/i }));
  expect(screen.getByTestId("database-workspace")).toBeVisible();
});
```

Use a test id only on the mocked workspace component. Do not add test ids to production UI solely for this test.

- [ ] **Step 4: Remove the old monolithic file**

Delete `src/components/databases/DatabaseTable.tsx` only after `rtk grep "DatabaseTable" src` confirms no production import remains. `DatabaseTableCanvas` is a different component and must not be removed.

- [ ] **Step 5: Run integration tests and build**

```bash
rtk npm run test:run -- src/views/DatabasesView.test.tsx src/components/databases/DatabaseWorkspace.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk npm run build
```

Expected output: all focused UI tests pass and the build completes without references to the deleted file.

## Task 8: Validate Responsive Workspace Structure

**Files:**
- Modify only the workspace, tabs, toolbar, canvas, or database CSS classes if validation identifies a real issue.

- [ ] **Step 1: Run the UI pattern checks**

```bash
rtk npm run check:ui-patterns
rtk npm run check:tokens
rtk npm run check:motion
```

Expected output: all checks pass. Fix any new violations in the database components rather than weakening the scripts.

- [ ] **Step 2: Manually verify the required widths**

Start the app with:

```bash
rtk npm run dev -- --host 127.0.0.1
```

Check the Databases route at 800px, 1024px, and a wide desktop width. Verify:

- Header actions wrap without overlapping.
- View tabs can scroll horizontally.
- Toolbar controls wrap without clipping labels.
- The table scrolls horizontally while the Title header and cells remain sticky.
- Board columns scroll horizontally and do not force a persistent third pane.

Stop the dev server after verification.

## Plan 2 Exit Criteria

Plan 2 is complete only when all of these are true:

- `DatabasesView` renders `DatabaseWorkspace` instead of `DatabaseTable`.
- The workspace has a database header, named view tabs, progressive toolbar, and canvas.
- `All items` is selected by default and cannot be deleted.
- Users can create, rename, duplicate, select, configure, set default, and delete saved views.
- Search is ephemeral; filters, sorts, visible properties, and board grouping persist in the active view.
- Table views render the dedicated Title column first and retain inline property editing.
- Board grouping is controlled by the saved view config.
- Loading, error, empty, and no-filter-results states are explicit.
- Focused tests, build, token checks, motion checks, and UI pattern checks pass.
