# Database Workspace Correctness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make Database table and board views truthful and recoverable: board drops must move a record to its target group, Sort must persist the first user change, and empty results must offer recovery.

**Architecture:** Retain DatabaseWorkspace as the owner of database data, local search, and saved-view configuration. The board derives a valid target group from its current rendered groups. The toolbar continues to use its existing onConfigChange callback. No repository, migration, dependency, or route change is required.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, @dnd-kit/core, @dnd-kit/sortable, Vitest, React Testing Library.

## Global Constraints

- Work only in the files named here; preserve pre-existing unrelated worktree changes.
- Use existing Button, Table2, repository functions, and design tokens. Do not add dependencies.
- This plan moves records between board groups only. Do not implement row reordering.
- Search remains temporary local state; only filters and sorts are saved through updateView.
- Prefix every shell command with rtk.
- Do not use browser verification.

---

## File structure

- Modify src/components/databases/DatabaseBoard.tsx: add droppable group columns and resolve card/column drops to a group.
- Create src/components/databases/DatabaseBoard.test.tsx: verify the pure group-resolution rule.
- Modify src/components/databases/DatabaseViewToolbar.tsx and its test: persist an initial sort change.
- Modify src/components/databases/DatabaseWorkspace.tsx and its test: show no-results recovery.

### Task 1: Make board drops resolve a real group

**Files:**
- Create: src/components/databases/DatabaseBoard.test.tsx
- Modify: src/components/databases/DatabaseBoard.tsx

**Interfaces:**
- Produces resolveBoardDropGroup(groups, overId): string | null.
- Consumes Map<string, { id: number }[]> and the existing DnD over.id.
- Existing onMoveCell(rowId, columnId, value) remains unchanged.

- [ ] **Step 1: Write the failing focused test**

Create src/components/databases/DatabaseBoard.test.tsx:

~~~tsx
import { describe, expect, it } from "vitest";
import { resolveBoardDropGroup } from "./DatabaseBoard";

describe("resolveBoardDropGroup", () => {
  const groups = new Map([
    ["__uncategorized__", [{ id: 1 }]],
    ["reading", [{ id: 2 }]],
    ["done", []],
  ]);

  it("uses a board-column droppable id directly", () => {
    expect(resolveBoardDropGroup(groups, "done")).toBe("done");
  });

  it("maps a card target back to the group containing it", () => {
    expect(resolveBoardDropGroup(groups, 2)).toBe("reading");
  });

  it("returns null for an unrelated drop target", () => {
    expect(resolveBoardDropGroup(groups, "missing")).toBeNull();
  });
});
~~~

- [ ] **Step 2: Verify the test fails**

Run:

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx
~~~

Expected: FAIL because resolveBoardDropGroup is not exported.

- [ ] **Step 3: Implement only group target resolution**

In src/components/databases/DatabaseBoard.tsx:

1. Add useDroppable to the existing @dnd-kit/core import.
2. Directly above BoardCard, add:

~~~tsx
export function resolveBoardDropGroup(
  groups: Map<string, { id: number }[]>,
  overId: string | number,
): string | null {
  const directGroup = String(overId);
  if (groups.has(directGroup)) return directGroup;

  const rowId = Number(overId);
  for (const [groupId, groupRows] of groups) {
    if (groupRows.some((row) => row.id === rowId)) return groupId;
  }
  return null;
}
~~~

3. Add groupId: string to BoardColumn props and, at the start of BoardColumn, add:

~~~tsx
const { isOver, setNodeRef } = useDroppable({ id: groupId });
~~~

4. Change its outer div to this opening element; keep its children unchanged:

~~~tsx
<div
  ref={setNodeRef}
  className={cn(
    "flex h-fit min-h-[200px] min-w-[280px] flex-col rounded-card border border-border bg-surface p-3 transition-colors duration-[var(--motion-duration-base)]",
    isOver && "border-accent-border-hover bg-accent-surface-subtle",
  )}
>
~~~

5. Pass groupId={groupId} at the BoardColumn call site.
6. In handleDragEnd, replace the current targetGroupId/options check with:

~~~tsx
const targetGroupId = resolveBoardDropGroup(groups, over.id);
if (targetGroupId !== null) {
  const newValue =
    targetGroupId === "__uncategorized__" ? null : targetGroupId;
  try {
    await onMoveCell(draggedRowId, activeGroupCol.id, newValue);
    onRefresh();
  } catch {
    // ponytail: retain current UI; next refresh restores persisted state
  }
}
~~~

7. Change the drag handle label text from Reorder to Move. Do not add ordering persistence.

- [ ] **Step 4: Validate and commit**

Run:

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx
rtk tsc
rtk git add src/components/databases/DatabaseBoard.tsx src/components/databases/DatabaseBoard.test.tsx
rtk git commit -m "fix: make database board drops resolve groups"
~~~

Expected: 3 tests PASS, TypeScript exits successfully, and the commit contains only the two named files.

### Task 2: Persist the first Sort change

**Files:**
- Modify: src/components/databases/DatabaseViewToolbar.tsx
- Modify: src/components/databases/DatabaseViewToolbar.test.tsx

**Interfaces:**
- Consumes DatabaseViewConfig with an empty sort array.
- Produces onConfigChange with a one-rule sort after a user changes the initial visible sort controls.

- [ ] **Step 1: Write the failing test**

Append to the existing DatabaseViewToolbar describe block:

~~~tsx
it("creates a sort rule when the displayed default sort is changed", async () => {
  const user = userEvent.setup();
  const onConfigChange = vi.fn().mockResolvedValue(undefined);
  render(
    <DatabaseViewToolbar
      query=""
      onQueryChange={vi.fn()}
      viewType="table"
      columns={columns}
      config={baseConfig}
      onConfigChange={onConfigChange}
      onAddRow={vi.fn()}
      onAddColumn={vi.fn()}
      onClearFilters={vi.fn()}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Sort" }));
  await user.selectOptions(screen.getByLabelText("Sort property"), "1");

  expect(onConfigChange).toHaveBeenCalledWith({
    ...baseConfig,
    sort: [{ columnId: 1, dir: "ASC" }],
  });
});
~~~

- [ ] **Step 2: Verify it fails**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx
~~~

Expected: the new assertion FAILS because the current implementation maps over the empty config.sort array.

- [ ] **Step 3: Implement the one consistent editable-sort value**

In src/components/databases/DatabaseViewToolbar.tsx, replace the current sortRows declaration with:

~~~tsx
const editableSort =
  config.sort.length > 0 ? config.sort : [TITLE_SORT];
~~~

Then:
- Replace sortRows.map with editableSort.map.
- In both the Sort property and Sort direction select handlers, replace config.sort.map with editableSort.map.
- Keep the Add sort handler unchanged. Opening the popover must not persist a sort; only a changed select or Add sort does.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseViewToolbar.test.tsx
rtk tsc
rtk git add src/components/databases/DatabaseViewToolbar.tsx src/components/databases/DatabaseViewToolbar.test.tsx
rtk git commit -m "fix: persist initial database sort changes"
~~~

Expected: all toolbar tests PASS and TypeScript exits successfully.

### Task 3: Make empty filter/search results recoverable

**Files:**
- Modify: src/components/databases/DatabaseWorkspace.tsx
- Modify: src/components/databases/DatabaseWorkspace.test.tsx

**Interfaces:**
- Consumes rows, visibleRows, local query, config.filters, and handleUpdateViewConfig already owned by DatabaseWorkspace.
- Produces a no-results state with Clear filters and/or Clear search.

- [ ] **Step 1: Write failing tests**

In DatabaseWorkspace.test.tsx, add DatabaseViewConfig to the db/types type import. Append these tests:

~~~tsx
it("shows a no-results state and clears saved filters", async () => {
  const filteredView = {
    ...views[0],
    config: JSON.stringify({
      visibleColumnIds: [1],
      sort: [],
      filters: [{ columnId: "title", operator: "is", value: "Beta" }],
      groupByColumnId: null,
    } satisfies DatabaseViewConfig),
  };
  getViews.mockResolvedValue([filteredView]);
  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

  expect(await screen.findByText("No records match this view")).toBeVisible();
  await userEvent.setup().click(
    screen.getByRole("button", { name: "Clear filters" }),
  );
  expect(updateView).toHaveBeenCalledWith(1, {
    config: JSON.stringify({
      visibleColumnIds: [1],
      sort: [],
      filters: [],
      groupByColumnId: null,
    }),
  });
});

it("clears a temporary search that has no matches", async () => {
  const user = userEvent.setup();
  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
  await user.type(
    await screen.findByLabelText("Search this database"),
    "Beta",
  );

  expect(screen.getByText("No records match this view")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Clear search" }));
  expect(
    screen.queryByText("No records match this view"),
  ).not.toBeInTheDocument();
});
~~~

- [ ] **Step 2: Verify tests fail**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx
~~~

Expected: FAIL because an empty filtered canvas has no status or clear action.

- [ ] **Step 3: Render the no-results branch in the workspace**

In DatabaseWorkspace.tsx, before the main return, add:

~~~tsx
const hasActiveFilters = config.filters.length > 0;
const hasSearch = query.trim().length > 0;
const hasNoVisibleRows = rows.length > 0 && visibleRows.length === 0;
~~~

In the canvas ternary, insert this branch after the existing rows.length === 0 EmptyState branch and before the DatabaseCanvas branch:

~~~tsx
) : activeView && hasNoVisibleRows ? (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <Table2
      size={22}
      strokeWidth={1.5}
      className="mb-4 text-accent"
      aria-hidden="true"
    />
    <h3 className="text-base font-semibold text-text">
      No records match this view
    </h3>
    <p className="mt-1 max-w-xs text-sm text-text-tertiary">
      Adjust the active filters or search to see records again.
    </p>
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {hasActiveFilters && (
        <Button
          variant="secondary"
          onClick={() => void handleUpdateViewConfig({ ...config, filters: [] })}
        >
          Clear filters
        </Button>
      )}
      {hasSearch && (
        <Button variant="secondary" onClick={() => setQuery("")}>
          Clear search
        </Button>
      )}
    </div>
  </div>
~~~

Keep the existing DatabaseCanvas branch immediately after it. A database with no rows must still use the existing No rows yet state.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk npm run check:ui-patterns
rtk git add src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk git commit -m "fix: recover from empty database view results"
~~~

Expected: all focused tests PASS, TypeScript and UI-pattern checks succeed, and only the two named files are committed.

## Final validation

- [ ] Run:

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk git diff --check
rtk git status
~~~

Expected: all tests and TypeScript PASS, no whitespace errors, and no unrelated files are staged or modified by this plan.

## Self-review

- Covers the two audited functional defects and the no-visible-rows recovery requirement.
- Intentionally excludes visual hierarchy, tabs, menus, and record-panel refinement; those belong to Plan 2.
- No repository/schema/dependency work is needed.
