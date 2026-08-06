# Database Interface Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make the Database library and workspace calmer, less generic, and more accessible without changing the data model or adding product features.

**Architecture:** Keep DatabasesView, DatabaseWorkspace, saved views, table, board, and the shared record panel. Refine existing components and Tailwind classes, moving existing controls to one clear location. Reuse DialogBackdrop instead of creating a modal or menu framework.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, Lucide React, Vitest, React Testing Library.

## Global Constraints

- Execute Plan 1 first; its tests and DatabaseBoard.test.tsx are prerequisites.
- Preserve Database CRUD, row CRUD, saved views, Table and Board, and current repository APIs.
- Add no dependency, route, schema change, view type, persistent sidebar, generic menu abstraction, or animation system.
- Use sentence case. Do not add filled pill tabs, all-caps board labels, or a second Group control.
- Keep New row as the only filled primary workspace action. Add property belongs inside Properties.
- Reuse Button, IconButton, DialogBackdrop, PageContainer, theme tokens, and motion classes.
- Prefix every shell command with rtk. Do not use browser verification.

---

## File structure

- Modify src/views/DatabasesView.tsx and src/views/DatabasesView.test.tsx: use a roomy two-column collection index and one create action.
- Modify DatabaseViewToolbar.tsx and its test: put Add property in Properties and show concise active configuration status.
- Modify DatabaseBoard.tsx and its test: remove duplicate Group UI, use row.title, and soften card treatment.
- Modify DatabaseViewTabs.tsx and its test: create text tabs, keyboard navigation, and honest menu state.
- Modify ColumnHeader.tsx and DatabaseTableCanvas.tsx: keyboard-visible menus and accessible menu state.
- Modify DatabaseRecordPanel.tsx and its test: backdrop, metadata, transient success acknowledgement.
- Modify DatabaseTableCanvas.tsx and its test: failed inline-save recovery.

### Task 1: Simplify the database library

**Files:**
- Modify: src/views/DatabasesView.tsx
- Modify: src/views/DatabasesView.test.tsx

**Interfaces:**
- Consumes existing DatabaseListItem fields.
- Produces the current setSelectedDatabaseId behavior and one New database button.

- [ ] **Step 1: Write the failing test**

Append to the DatabasesView describe block:

~~~tsx
it("renders one create action rather than a duplicate create card", async () => {
  render(<DatabasesView />);
  expect(
    await screen.findByRole("button", { name: /^Books 1 row/ }),
  ).toHaveClass("w-full");
  expect(screen.getAllByRole("button", { name: "New database" })).toHaveLength(1);
});
~~~

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx
~~~

Expected: FAIL because the header and dashed library card both expose New database.

- [ ] **Step 3: Implement the collection index**

In src/views/DatabasesView.tsx:

1. Use PageContainer width="roomy" for the library, loading, error, and row-link render paths. Change the selected-workspace branch to PageContainer width="wide" so the existing table canvas is not constrained to the default narrow page width.
2. Change both grid classes from grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 to grid-cols-1 gap-3 desk:grid-cols-2.
3. Change each InteractiveCard class to:

~~~tsx
"flex min-h-28 w-full items-center gap-4 rounded-card border-border px-5 py-4"
~~~

4. Replace its contents with this structure, retaining its onClick and existing action-menu sibling:

~~~tsx
<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-accent-surface-selected">
  <Icon size={20} strokeWidth={1.5} className="text-accent" aria-hidden="true" />
</div>
<div className="min-w-0 flex-1">
  <h3 className="truncate text-base font-semibold text-text">{db.name}</h3>
  <p className="mt-1 text-sm text-text-secondary">
    {db.row_count} {db.row_count === 1 ? "record" : "records"} ·{" "}
    {db.column_count} {db.column_count === 1 ? "property" : "properties"}
  </p>
</div>
<time className="shrink-0 text-xs text-text-tertiary" dateTime={db.updated_at}>
  Updated {relativeTime(db.updated_at)}
</time>
~~~

5. Delete the dashed InteractiveCard with the second New database action. Do not delete the PageHeader action.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx
rtk tsc
rtk git add src/views/DatabasesView.tsx src/views/DatabasesView.test.tsx
rtk git commit -m "refactor: simplify database collection index"
~~~

Expected: test passes, TypeScript is clean, commit is scoped.

### Task 2: Reduce toolbar noise and remove duplicate Group UI

**Files:**
- Modify: src/components/databases/DatabaseViewToolbar.tsx
- Modify: src/components/databases/DatabaseViewToolbar.test.tsx
- Modify: src/components/databases/DatabaseBoard.tsx
- Modify: src/components/databases/DatabaseBoard.test.tsx
- Modify: src/components/databases/DatabaseWorkspace.tsx

**Interfaces:**
- Consumes existing onAddColumn, config filters/sort, and groupColumnId.
- Produces Add property only in Properties. DatabaseBoard no longer receives onGroupColumnChange.

- [ ] **Step 1: Write failing tests**

Append to DatabaseViewToolbar.test.tsx:

~~~tsx
it("puts Add property inside the Properties panel", async () => {
  const user = userEvent.setup();
  const onAddColumn = vi.fn();
  render(
    <DatabaseViewToolbar
      query=""
      onQueryChange={vi.fn()}
      viewType="table"
      columns={columns}
      config={baseConfig}
      onConfigChange={vi.fn()}
      onAddRow={vi.fn()}
      onAddColumn={onAddColumn}
      onClearFilters={vi.fn()}
    />,
  );

  expect(screen.queryByRole("button", { name: "Property" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Properties" }));
  await user.click(screen.getByRole("button", { name: "Add property" }));
  expect(onAddColumn).toHaveBeenCalledTimes(1);
});
~~~

Append to DatabaseBoard.test.tsx. Extend existing imports with render, screen, and vi:

~~~tsx
it("does not render a second Group by selector", () => {
  render(
    <DatabaseBoard
      databaseId={1}
      columns={[
        { id: 1, database_id: 1, name: "Status", column_type: "select", config: JSON.stringify({ options: [{ id: "reading", label: "Reading", color: "sage" }] }), sort_order: 0, created_at: "" },
        { id: 2, database_id: 1, name: "Stage", column_type: "select", config: JSON.stringify({ options: [] }), sort_order: 1, created_at: "" },
      ]}
      rows={[]}
      cellsMap={new Map()}
      groupColumnId={1}
      onRefresh={vi.fn()}
      onAddRow={vi.fn()}
      onOpenRow={vi.fn()}
      onMoveCell={vi.fn()}
    />,
  );
  expect(screen.queryByText("Group by:")).not.toBeInTheDocument();
});
~~~

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseBoard.test.tsx
~~~

Expected: the standalone Property button and board Group by selector cause failure.

- [ ] **Step 3: Implement the single control surface**

In DatabaseViewToolbar.tsx:

1. Delete the standalone ghost Button whose visible text is Property.
2. At the end of the existing openPanel === "properties" block, insert:

~~~tsx
<Button variant="secondary" className="mt-2 w-full" onClick={onAddColumn}>
  <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
  Add property
</Button>
~~~

3. Immediately below the toolbar button row, before the popover, add only this status text:

~~~tsx
{(config.filters.length > 0 || config.sort.length > 0) && (
  <p className="text-xs text-text-tertiary">
    {config.filters.length > 0 && "Filters active"}
    {config.filters.length > 0 && config.sort.length > 0 && " · "}
    {config.sort.length > 0 && "Sort active"}
  </p>
)}
~~~

Do not add a chip component.

In DatabaseBoard.tsx:

1. Delete the entire conditional that renders Group by: and a native select.
2. Remove onGroupColumnChange from DatabaseBoardProps and the DatabaseBoard argument list.
3. Change getRowTitle to use row.title first and Row plus row.id only as the fallback.
4. Change the BoardColumn heading class to text-xs font-medium text-text-tertiary.
5. Change BoardCard's base class to:

~~~tsx
"motion-sortable-item flex items-start gap-1 rounded-button bg-surface-elevated p-3 ring-1 ring-border/70 transition-[background-color,box-shadow] hover:bg-surface"
~~~

In DatabaseWorkspace.tsx remove only onGroupColumnChange from boardProps. The toolbar Group control remains the only group configuration UI.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk git add src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseBoard.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseWorkspace.tsx
rtk git commit -m "refactor: simplify database view controls"
~~~

Expected: focused tests pass. Remove no other props if TypeScript reports a stale group callback.

### Task 3: Make saved views and menus keyboard-honest

**Files:**
- Modify: src/components/databases/DatabaseViewTabs.tsx
- Modify: src/components/databases/DatabaseViewTabs.test.tsx
- Modify: src/components/databases/ColumnHeader.tsx
- Modify: src/components/databases/DatabaseTableCanvas.tsx

**Interfaces:**
- Consumes existing views and onSelect.
- Produces roving tab behavior and menu buttons with aria-expanded and aria-haspopup.

- [ ] **Step 1: Write failing view-tab tests**

Append to DatabaseViewTabs.test.tsx:

~~~tsx
it("keeps New view outside the tablist", () => {
  render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} />);
  const tablist = screen.getByRole("tablist");
  expect(tablist.querySelectorAll('[role="tab"]')).toHaveLength(1);
  expect(tablist.querySelector('[aria-label="New view"]')).toBeNull();
});

it("selects the next view with ArrowRight", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={onSelect} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} />);
  const tab = screen.getByRole("tab", { name: "All items" });
  tab.focus();
  await user.keyboard("{ArrowRight}");
  expect(onSelect).toHaveBeenCalledWith(2);
});

it("reports whether a view menu is expanded", async () => {
  const user = userEvent.setup();
  render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} />);
  const menu = screen.getByRole("button", { name: "View menu: All items" });
  expect(menu).toHaveAttribute("aria-expanded", "false");
  await user.click(menu);
  expect(menu).toHaveAttribute("aria-expanded", "true");
});
~~~

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewTabs.test.tsx
~~~

Expected: ArrowRight and aria-expanded tests fail.

- [ ] **Step 3: Implement tabs and menu semantics**

In DatabaseViewTabs.tsx:

1. Import useRef. Add:

~~~tsx
const tabRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
~~~

2. Add this function before return:

~~~tsx
function selectRelativeView(
  currentId: number,
  direction: -1 | 1 | "first" | "last",
) {
  const index = views.findIndex((view) => view.id === currentId);
  if (index === -1 || views.length === 0) return;
  const nextIndex =
    direction === "first" ? 0 :
    direction === "last" ? views.length - 1 :
    (index + direction + views.length) % views.length;
  const nextView = views[nextIndex];
  onSelect(nextView.id);
  tabRefs.current.get(nextView.id)?.focus();
}
~~~

3. Wrap tablist and New view in an outer div className="flex items-center gap-2". The role tablist element contains only mapped views. Move New view after it.
4. Use this tab base class:

~~~tsx
"border-b-2 px-2 py-2 text-sm font-medium transition-colors duration-[var(--motion-duration-base)]"
~~~

Use border-accent text-text when selected. Use border-transparent text-text-tertiary hover:border-border hover:text-text when inactive.
5. Give each tab this exact ref, tabindex, and key handler:

~~~tsx
ref={(element) => {
  if (element) tabRefs.current.set(view.id, element);
  else tabRefs.current.delete(view.id);
}}
tabIndex={isActive ? 0 : -1}
onKeyDown={(event) => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    selectRelativeView(view.id, 1);
  }
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    selectRelativeView(view.id, -1);
  }
  if (event.key === "Home") {
    event.preventDefault();
    selectRelativeView(view.id, "first");
  }
  if (event.key === "End") {
    event.preventDefault();
    selectRelativeView(view.id, "last");
  }
}}
~~~
6. Add aria-expanded and aria-haspopup="menu" to view menu IconButton. Add role="menu" to its popover. Extend existing outside-click effect with an Escape keydown close listener and cleanup.

In ColumnHeader.tsx replace the hidden menu trigger class with:

~~~tsx
"flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text group-hover:opacity-100 group-focus-within:opacity-100"
~~~

Add aria-expanded, aria-haspopup="menu", and role="menu" to the trigger/popover.

In DatabaseTableCanvas.tsx add aria-expanded={rowMenuId === row.id}, aria-haspopup="menu" to Row actions and role="menu" to the row popover.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk tsc
rtk npm run check:ui-patterns
rtk npm run check:motion
rtk git add src/components/databases/DatabaseViewTabs.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/ColumnHeader.tsx src/components/databases/DatabaseTableCanvas.tsx
rtk git commit -m "feat: improve database view navigation"
~~~

Expected: tests pass, TypeScript and UI checks exit successfully.

### Task 4: Finish record-panel and table-edit feedback

**Files:**
- Modify: src/components/databases/DatabaseRecordPanel.tsx
- Modify: src/components/databases/DatabaseRecordPanel.test.tsx
- Modify: src/components/databases/DatabaseTableCanvas.tsx
- Modify: src/components/databases/DatabaseTableCanvas.test.tsx

**Interfaces:**
- Consumes row created_at/updated_at and existing onSaveCell promise.
- Produces a backdrop, metadata, temporary Saved acknowledgement, and inline retry message.

- [ ] **Step 1: Write failing panel tests**

Set shared row fixture dates in DatabaseRecordPanel.test.tsx to 2026-07-30T10:00:00Z and 2026-08-01T12:00:00Z. Append:

~~~tsx
it("renders metadata with a backdrop", () => {
  const { container } = render(
    <DatabaseRecordPanel row={row} columns={columns} cells={cells} onUpdateRow={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onClose={vi.fn()} />,
  );
  expect(screen.getByText(/Created Jul 30, 2026/)).toBeVisible();
  expect(screen.getByText(/Updated Aug 1, 2026/)).toBeVisible();
  expect(container.querySelector('[aria-hidden="true"].bg-scrim')).not.toBeNull();
});

it("clears Saved after two seconds", async () => {
  vi.useFakeTimers();
  const onUpdateRow = vi.fn().mockResolvedValue(undefined);
  render(<DatabaseRecordPanel row={row} columns={columns} cells={cells} onUpdateRow={onUpdateRow} onDuplicate={vi.fn()} onDelete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByDisplayValue("Alpha"), { target: { value: "Updated" } });
  await act(async () => { await vi.advanceTimersByTimeAsync(700); });
  expect(screen.getByText("Saved")).toBeVisible();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(screen.queryByText("Saved")).not.toBeInTheDocument();
});
~~~

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseRecordPanel.test.tsx
~~~

Expected: the backdrop, metadata, and transient-success assertions fail.

- [ ] **Step 3: Implement panel finish**

In DatabaseRecordPanel.tsx:

1. Import DialogBackdrop from ../ui/DialogSurface.
2. Add savedTimerRef with type useRef<number | null>(null).
3. Add this formatter above the component:

~~~tsx
function formatRecordDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
~~~

4. After setSaveStatus("saved"), clear any prior timer and set a 2000ms timer which calls setSaveStatus("idle") and clears its ref. Clear that timer in unmount cleanup.
5. Wrap aside with div className="fixed inset-0 z-40". Render DialogBackdrop onMouseDown={() => void handleEscape()} before aside. Change aside fixed inset-y-0 right-0 z-40 to absolute inset-y-0 right-0. Keep max-md full-width behavior.
6. Under the current save-status div add:

~~~tsx
<p className="text-xs text-text-tertiary">
  Created {formatRecordDate(row.created_at)} · Updated {formatRecordDate(row.updated_at)}
</p>
~~~

The backdrop must call handleEscape so pending autosave flushes before close.

- [ ] **Step 4: Write failing failed-cell-save test**

Append to DatabaseTableCanvas.test.tsx:

~~~tsx
it("keeps a text cell editor open and reports a save failure", async () => {
  const user = userEvent.setup();
  const textColumn = { ...columns[0], column_type: "text" as const, config: "{}" };
  const onSaveCell = vi.fn().mockRejectedValue(new Error("offline"));
  render(
    <DatabaseTableCanvas
      {...props}
      columns={[textColumn]}
      visibleColumns={[textColumn]}
      onSaveCell={onSaveCell}
    />,
  );

  await user.click(screen.getByText("—"));
  await user.type(screen.getByRole("textbox"), "Done");
  await user.keyboard("{Enter}");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not save this value. Try again.",
  );
  expect(screen.getByRole("textbox")).toBeVisible();
});
~~~

- [ ] **Step 5: Implement cell recovery**

In DatabaseTableCanvas.tsx:

1. In the FragmentRow component, directly after its opening brace and before return, add row-local error state. Do not put this state in the parent DatabaseTableCanvas component because FragmentRow owns the CellEditor:

~~~tsx
const [cellSaveError, setCellSaveError] = useState<string | null>(null);
~~~

2. Replace CellEditor onSubmit with an async handler that clears cellSaveError, awaits onSaveCell, and sets the exact message Could not save this value. Try again. in catch.
3. Immediately after CellEditor render:

~~~tsx
{isEditingThis && cellSaveError && (
  <p role="alert" className="mt-1 text-xs text-danger">
    {cellSaveError}
  </p>
)}
~~~

4. Do not change the sticky title cell class in this task: it already uses bg-surface-elevated, which matches the existing row hover surface. Do not add a new table-scroll effect.

- [ ] **Step 6: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk tsc
rtk git add src/components/databases/DatabaseRecordPanel.tsx src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk git commit -m "feat: polish database record editing"
~~~

Expected: all tests pass, TypeScript exits successfully, and the commit contains only the four named files.

## Final validation

- [ ] Run:

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk npm run check:ui-patterns
rtk npm run check:motion
rtk git diff --check
rtk git status
~~~

Expected: every named test and check passes, no whitespace errors occur, and only plan-scoped files were touched.

## Self-review

- Covers library hierarchy, toolbar density, duplicate grouping, tab/menu accessibility, record-panel presentation, board-title consistency, and inline edit failure feedback.
- Deliberately excludes gallery/calendar views, migrations, a shared menu abstraction, texture effects, new dependencies, and unrelated screen redesign.
- Uses only current components and current prop contracts. The only intentional prop removal is DatabaseBoard.onGroupColumnChange.
