# Database Residual Usability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Complete the remaining Database audit fixes: make all database-level overflow menus accessible, reduce table scan noise, signal horizontal continuation, and give Board's prerequisite state a direct action.

**Architecture:** This plan extends Plans 1 and 2 without new infrastructure. It uses the existing per-component outside-click menu pattern, existing EmptyState action support, the existing AddColumnForm, and one optional CellRenderer display prop. No repository or schema work is required.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, Lucide React, Vitest, React Testing Library.

## Global Constraints

- Execute Plans 1 and 2 first; this plan assumes their component signatures and tests are present.
- Preserve all database data, repository APIs, migrations, and existing Table/Board behavior.
- Add no dependency, generic menu component, route, schema field, or view type.
- Apply menu behavior only to the two database-level menus not already covered by Plan 2: library database actions and workspace database actions.
- Use an always-present, non-interactive table edge fade rather than ResizeObserver or scroll-state JavaScript.
- Prefix every shell command with rtk. Do not use browser verification.

---

## File structure

- Modify src/views/DatabasesView.tsx and .test.tsx: accessible library database-action menu.
- Modify src/components/databases/DatabaseWorkspace.tsx and .test.tsx: accessible workspace database-action menu and select-column preselection.
- Modify src/components/databases/DatabaseBoard.tsx and .test.tsx: direct empty-board action.
- Modify src/components/databases/DatabaseTableCanvas.tsx and .test.tsx: edge continuation cue and no empty-cell dashes in table cells.
- Modify src/components/databases/CellRenderer.tsx and create CellRenderer.test.tsx: optional empty-value rendering.

### Task 1: Complete database-level menu semantics

**Files:**
- Modify: src/views/DatabasesView.tsx
- Modify: src/views/DatabasesView.test.tsx
- Modify: src/components/databases/DatabaseWorkspace.tsx
- Modify: src/components/databases/DatabaseWorkspace.test.tsx

**Interfaces:**
- Existing menu state remains menuOpenId in DatabasesView and dbMenuOpen in DatabaseWorkspace.
- Produces menu triggers with aria-expanded and aria-haspopup="menu", popovers with role="menu", and Escape-to-close behavior.
- No callback or repository signature changes.

- [ ] **Step 1: Write failing library-menu and workspace-menu tests**

Append to DatabasesView.test.tsx:

~~~tsx
it("reports and closes the database action menu", async () => {
  const user = userEvent.setup();
  render(<DatabasesView />);
  const trigger = await screen.findByRole("button", {
    name: "Actions for Books",
  });

  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await user.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("menu")).toBeVisible();

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});
~~~

Append to DatabaseWorkspace.test.tsx:

~~~tsx
it("reports and closes the workspace database action menu", async () => {
  const user = userEvent.setup();
  render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
  const trigger = await screen.findByRole("button", {
    name: "Database actions",
  });

  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await user.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("menu")).toBeVisible();

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
});
~~~

- [ ] **Step 2: Verify the tests fail**

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
~~~

Expected: aria-expanded and menu-role expectations fail.

- [ ] **Step 3: Implement the same minimal menu contract in both components**

In DatabasesView.tsx:

1. Add aria-expanded={menuOpenId === db.id} and aria-haspopup="menu" to the existing IconButton labelled Actions for the database.
2. Add role="menu" to the data-menu popover.
3. In the existing effect that adds a mousedown listener while menuOpenId is not null, add:

~~~tsx
function handleKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") setMenuOpenId(null);
}
document.addEventListener("keydown", handleKeyDown);
~~~

and add the matching removeEventListener in cleanup.

In DatabaseWorkspace.tsx:

1. Add aria-expanded={dbMenuOpen} and aria-haspopup="menu" to the IconButton labelled Database actions.
2. Add role="menu" to the data-db-menu popover.
3. In the existing dbMenuOpen outside-click effect, add the same Escape handler and matching cleanup.

Do not alter menu item callbacks, delete confirmation behavior, or click-outside behavior.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk git add src/views/DatabasesView.tsx src/views/DatabasesView.test.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk git commit -m "feat: complete database action menu semantics"
~~~

Expected: tests pass, TypeScript is clean, and only the four named files are committed.

### Task 2: Reduce empty-table noise and show horizontal continuation

**Files:**
- Modify: src/components/databases/CellRenderer.tsx
- Create: src/components/databases/CellRenderer.test.tsx
- Modify: src/components/databases/DatabaseTableCanvas.tsx
- Modify: src/components/databases/DatabaseTableCanvas.test.tsx

**Interfaces:**
- CellRenderer receives optional showEmpty?: boolean, defaulting to true to preserve panel and board output.
- DatabaseTableCanvas passes showEmpty={false} only for normal table cells.
- The table wrapper includes an always-present pointer-events-none visual cue; it does not change scroll behavior.

- [ ] **Step 1: Write failing CellRenderer tests**

Create src/components/databases/CellRenderer.test.tsx:

~~~tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CellRenderer } from "./CellRenderer";

describe("CellRenderer empty values", () => {
  it("shows the existing dash by default", () => {
    render(<CellRenderer columnType="text" config="{}" value={null} />);
    expect(screen.getByText("—")).toBeVisible();
  });

  it("renders no visual placeholder when showEmpty is false", () => {
    const { container } = render(
      <CellRenderer
        columnType="text"
        config="{}"
        value={null}
        showEmpty={false}
      />,
    );
    expect(container.firstChild).toBeEmptyDOMElement();
  });
});
~~~

Append to DatabaseTableCanvas.test.tsx:

~~~tsx
it("renders a continuation cue and does not show dashes for empty table cells", () => {
  const { container } = render(<DatabaseTableCanvas {...props} />);
  expect(container.querySelector("[data-table-overflow-cue]")).not.toBeNull();
  expect(screen.queryByText("—")).not.toBeInTheDocument();
});
~~~

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/components/databases/CellRenderer.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx
~~~

Expected: CellRenderer does not accept showEmpty, and the table still renders a dash with no continuation cue.

- [ ] **Step 3: Add the smallest display-only option**

In CellRenderer.tsx:

1. Add showEmpty?: boolean to CellRendererProps.
2. Add showEmpty = true to CellRenderer parameters.
3. Replace the first null/empty return with:

~~~tsx
if (value === null || value === "") {
  return showEmpty ? (
    <span className="text-xs text-text-tertiary">—</span>
  ) : null;
}
~~~

Do not change rendering for nonempty values.

In DatabaseTableCanvas.tsx:

1. Change the outer table wrapper from one overflow div to:

~~~tsx
<div className="relative">
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
~~~

Move the existing closing table and overflow div so they close in that order, then add after the scrolling div:

~~~tsx
  <div
    aria-hidden="true"
    data-table-overflow-cue
    className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent"
  />
</div>
~~~

2. In the normal CellRenderer call inside FragmentRow, add showEmpty={false}. Do not add it to the record panel or board renderer.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/CellRenderer.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk tsc
rtk npm run check:ui-patterns
rtk git add src/components/databases/CellRenderer.tsx src/components/databases/CellRenderer.test.tsx src/components/databases/DatabaseTableCanvas.tsx src/components/databases/DatabaseTableCanvas.test.tsx
rtk git commit -m "refactor: improve database table scanability"
~~~

Expected: tests pass, TypeScript and UI-pattern checks succeed, and the commit is limited to four files.

### Task 3: Make Board's prerequisite state actionable

**Files:**
- Modify: src/components/databases/DatabaseBoard.tsx
- Modify: src/components/databases/DatabaseBoard.test.tsx
- Modify: src/components/databases/DatabaseWorkspace.tsx

**Interfaces:**
- DatabaseBoardProps adds onAddColumn: () => void.
- DatabaseWorkspace opens existing AddColumnForm with initialType set to select for Board's empty state and text for the regular toolbar action.
- AddColumnForm gains initialType: DatabaseColumn["column_type"]; it remains private to DatabaseWorkspace.tsx.

- [ ] **Step 1: Write the failing empty-board action test**

Append to DatabaseBoard.test.tsx:

~~~tsx
it("offers to add a select property when board grouping is unavailable", async () => {
  const user = userEvent.setup();
  const onAddColumn = vi.fn();
  render(
    <DatabaseBoard
      databaseId={1}
      columns={[{ id: 1, database_id: 1, name: "Amount", column_type: "number", config: "{}", sort_order: 0, created_at: "" }]}
      rows={[]}
      cellsMap={new Map()}
      groupColumnId={null}
      onRefresh={vi.fn()}
      onAddColumn={onAddColumn}
      onOpenRow={vi.fn()}
      onMoveCell={vi.fn()}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Add select property" }));
  expect(onAddColumn).toHaveBeenCalledTimes(1);
});
~~~

Ensure DatabaseBoard.test.tsx imports userEvent if it does not already.

- [ ] **Step 2: Verify failure**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx
~~~

Expected: the empty state has no Add select property button and DatabaseBoardProps lacks onAddColumn.

- [ ] **Step 3: Wire direct select-property creation**

In DatabaseBoard.tsx:

1. Add onAddColumn: () => void to DatabaseBoardProps and the component argument list.
2. In the existing no-activeGroupCol return, add these EmptyState props:

~~~tsx
actionLabel="Add select property"
onAction={onAddColumn}
~~~

In DatabaseWorkspace.tsx:

1. Add state next to showAddColumn:

~~~tsx
const [addColumnType, setAddColumnType] =
  useState<DatabaseColumn["column_type"]>("text");
~~~

2. Add this helper before the column mutation section:

~~~tsx
function openAddColumn(type: DatabaseColumn["column_type"]) {
  setAddColumnType(type);
  setShowAddColumn(true);
}
~~~

3. Change toolbar onAddColumn to onAddColumn={() => openAddColumn("text")}.
4. Add onAddColumn={() => openAddColumn("select")} to boardProps.
5. Pass initialType={addColumnType} to AddColumnForm.
6. Add initialType: DatabaseColumn["column_type"] to AddColumnForm props, accept it in its parameter list, and replace useState("text") with useState(initialType). The form unmounts when closed, so no synchronization effect is needed.

- [ ] **Step 4: Validate and commit**

~~~powershell
rtk npm run test:run -- src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk git add src/components/databases/DatabaseBoard.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseWorkspace.tsx
rtk git commit -m "feat: make empty database boards actionable"
~~~

Expected: focused tests pass and TypeScript reports no errors.

## Final validation

- [ ] Run the complete Database test suite named by Plans 1-3:

~~~powershell
rtk npm run test:run -- src/views/DatabasesView.test.tsx src/components/databases/CellRenderer.test.tsx src/components/databases/DatabaseBoard.test.tsx src/components/databases/DatabaseViewToolbar.test.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseRecordPanel.test.tsx src/components/databases/DatabaseTableCanvas.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
rtk tsc
rtk npm run check:ui-patterns
rtk npm run check:motion
rtk git diff --check
rtk git status
~~~

Expected: all direct tests and checks pass, no whitespace errors occur, and all changes are scoped to the plans.

## Self-review

- Completes the remaining reported audit findings: database-level menus, table continuation affordance, empty-cell noise, and an actionable board prerequisite state.
- Does not add a general menu system, scroll observer, new data model, or unrelated visual redesign.
- All new interfaces are named and limited to existing Database components.
