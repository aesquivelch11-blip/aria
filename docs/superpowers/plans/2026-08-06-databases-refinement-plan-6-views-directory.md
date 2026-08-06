# Databases Refinement — Plan 6: Views & Directory (badge, delete confirm, type switch, view memory, search reset, drag-reorder, terminology)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the saved-views and directory interactions: a badge on the default view, a confirmation before deleting a view, table↔board type switching that carries the view config, per-database last-active view memory, per-view ephemeral search, drag-reorder of database cards, and the "rows · columns" vocabulary on the directory cards.

**Architecture:** Two layers. `DatabaseViewTabs` stays purely presentational — it owns the badge, the delete ConfirmDialog, and the "Change to board/table" menu item, and reports intent through props. `DatabaseWorkspace` owns view state and persistence: it resolves the active view (remembered → default → first) on load, writes `setLastActiveViewId` on every view switch, patches `view_type` on type switch, and resets the search query whenever the active view changes. `DatabasesView` owns the directory grid, which becomes a dnd-kit sortable mirroring `TaskList`; a drag persists the new order through `reorderDatabases` and reloads. All behavior is tested through React Testing Library at the repo/`vi.fn()` seam.

**Tech Stack:** TypeScript, React 18, Vitest 2, React Testing Library + `@testing-library/user-event`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.

## Global Constraints

- Node 22; TypeScript strict; React 18; Vitest 2; Biome format/lint.
- Run one test file: `npx vitest run <path>`; one test: add `-t "<name>"`. Typecheck: `npm run build`.
- Component tests use React Testing Library + `@testing-library/user-event`. The SQL layer is mocked; repository modules are mocked per-test with `vi.mock`. Do NOT run project-wide lint/format; commit only the task's files.
- Terminology (locked): user-facing UI says **Row**/**Column** (not record/property). Where the current UI shows "records"/"properties", change to "rows"/"columns".
- Consumed contracts from earlier plans (already implemented — consume, do NOT reimplement):
  - `reorderDatabases(orderedIds: number[]): Promise<void>` (Plan 2, Task 1 — writes `sort_order = arrayIndex` per id in one transaction).
  - `getLastActiveViewId(databaseId: number): Promise<number | null>` and `setLastActiveViewId(databaseId: number, viewId: number): Promise<void>` (Plan 2, Task 3 — `_meta` key `db:<id>:lastView`).
  - `updateView(id, patch)` accepts `{ view_type }` and `{ config }` in the same patch (Plan 2).
  - `parseDatabaseViewConfig` (Plan 3) always returns `columnWidths` (empty object when the raw config lacks widths) and conditionally `cardPropertyIds` (omitted from `JSON.stringify` when `undefined`). Test expectations below always include `columnWidths: {}` and never include `cardPropertyIds` unless the fixture config carries it.
  - `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` are already installed.
- dnd-kit reorder precedent to MIRROR: `src/components/tasks/TaskList.tsx` (DndContext + SortableContext + useSortable + `arrayMove` in `onDragEnd`).
- System views (`is_system === 1`) stay non-deletable — keep the existing guard; the delete confirmation only applies to user views.

---

## File Structure

- `src/components/databases/DatabaseViewTabs.tsx` — MODIFY: default-view badge, delete ConfirmDialog, "Change to board/table" menu item.
- `src/components/databases/DatabaseViewTabs.test.tsx` — MODIFY: badge, delete-confirm, and type-switch tests; existing delete test rewritten around the dialog.
- `src/components/databases/DatabaseWorkspace.tsx` — MODIFY: last-active view resolution in `loadData`, `handleSelectView` memory writer, memory writes on create/duplicate, `handleChangeViewType`, search-reset effect.
- `src/components/databases/DatabaseWorkspace.test.tsx` — MODIFY: mock surface gains `getLastActiveViewId`/`setLastActiveViewId`; new tests.
- `src/views/DatabasesView.tsx` — MODIFY: dnd-kit drag-reorder of the card grid, "rows · columns" subtitle.
- `src/views/DatabasesView.test.tsx` — MODIFY: mock surface gains `reorderDatabases`; drag test; terminology updates.

---

### Task 1: Default-view badge

**Files:**
- Modify: `src/components/databases/DatabaseViewTabs.tsx:103-111` (per-view wrapper div — insert the badge as its first child, before the tab button)
- Test: `src/components/databases/DatabaseViewTabs.test.tsx` (add test after the "renders every view as a tab" test, i.e. after line 14's `});`)

**Interfaces:**
- Consumes: `DatabaseView.is_default` (existing type field; `1` = default).
- Produces: no new props. A visible, screen-reader-announced indicator (`role="img"` + `aria-label="Default view"`) rendered as a sibling of the tab button — the tab's accessible name ("All items") is unchanged, so all existing `getByRole("tab", { name: ... })` queries keep working.

- [x] **Step 1: Write the failing test**

In `src/components/databases/DatabaseViewTabs.test.tsx`, add this test right after the "renders every view as a tab" test (line 14's closing `});`):

```tsx
  it("marks the default view's tab with a badge", () => {
    render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} />);
    const badge = screen.getByLabelText("Default view");
    expect(badge).toBeVisible();
    expect(screen.getAllByLabelText("Default view")).toHaveLength(1);
    // The badge sits in the same tab wrapper as the default ("All items") tab.
    expect(badge.parentElement).toContainElement(
      screen.getByRole("tab", { name: "All items" }),
    );
  });
```

- [x] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx -t "marks the default view"`
Expected: FAIL — "Unable to find a label with the text of: Default view" (no badge is rendered yet).

- [x] **Step 3: Implement the badge**

In `src/components/databases/DatabaseViewTabs.tsx`, replace the current tab-wrapper opening (lines 103-111):

```tsx
            return (
              <div
                key={view.id}
                data-view-menu
                className="relative flex shrink-0 items-center"
              >
                <button
                  type="button"
                  role="tab"
```

with:

```tsx
            return (
              <div
                key={view.id}
                data-view-menu
                className="relative flex shrink-0 items-center"
              >
                {view.is_default === 1 && (
                  <span
                    role="img"
                    aria-label="Default view"
                    title="Default view"
                    className="absolute -top-0.5 right-0 h-1.5 w-1.5 rounded-full bg-accent"
                  />
                )}
                <button
                  type="button"
                  role="tab"
```

- [x] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx`
Expected: PASS (all 9 tests — the badge is a sibling of the tab button, so tab names are unchanged).

- [x] **Step 5: Commit**

```bash
git add src/components/databases/DatabaseViewTabs.tsx src/components/databases/DatabaseViewTabs.test.tsx
git commit -m "feat(db): badge the default view tab"
```

---

### Task 2: Delete-view confirmation

**Files:**
- Modify: `src/components/databases/DatabaseViewTabs.tsx:8-11` (imports), `:39` (state), `:209-212` (Delete menu item `onClick`), `:280-282` (dialog, after the create form's `)}` at line 281, before the root `</div>` at line 282)
- Modify: `src/components/databases/DatabaseViewTabs.test.tsx:35-45` (rewrite "user view menu exposes Delete" around the dialog)
- Test: `src/components/databases/DatabaseWorkspace.test.tsx` (add one test; mock surface already has `deleteView` at line 15)

**Interfaces:**
- Consumes: `ConfirmDialog` from `../ui/ConfirmDialog` (props: `open`, `title`, `message`, `confirmLabel`, `onConfirm`, `onCancel`); existing `onDelete` prop.
- Produces: no new props. `onDelete` is now invoked only after the user confirms inside the dialog; system views never reach the dialog (existing `is_system !== 1` guard stays).

- [x] **Step 1: Write the failing tests**

Replace the "user view menu exposes Delete" test (lines 35-45) in `src/components/databases/DatabaseViewTabs.test.tsx`:

```tsx
  it("user view menu exposes Delete", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} />);
    // User view should have delete option in its menu
    // ponytail: the menu trigger is per-tab; test the presence of delete via role
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    const deleteItem = screen.getByRole("menuitem", { name: /delete/i });
    await user.click(deleteItem);
    expect(onDelete).toHaveBeenCalledWith(userView);
  });
```

with:

```tsx
  it("confirms before deleting a user view", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    // The dialog appears first; onDelete stays uncalled.
    expect(await screen.findByRole("heading", { name: "Delete view" })).toBeVisible();
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(userView);
  });

  it("cancels view deletion without calling onDelete", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: "Delete view" }),
    ).not.toBeInTheDocument();
  });
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx`
Expected: FAIL — "Unable to find an accessible element with the role heading and name Delete view" (the menu still deletes immediately, so `onDelete` was already called before the dialog could appear).

- [x] **Step 3: Implement the confirmation dialog**

In `src/components/databases/DatabaseViewTabs.tsx`:

Add the import after the `Button` import (line 8):

```ts
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
```

Add state after `const [menuOpenId, setMenuOpenId] = useState<number | null>(null);` (line 39):

```ts
  const [deleteTarget, setDeleteTarget] = useState<DatabaseView | null>(null);
```

Replace the Delete menu item's `onClick` (lines 209-212):

```tsx
                          onClick={() => {
                            setMenuOpenId(null);
                            void onDelete(view);
                          }}
```

with:

```tsx
                          onClick={() => {
                            setMenuOpenId(null);
                            setDeleteTarget(view);
                          }}
```

Add the dialog before the root `</div>` (the `{showCreate && (...)}` block ends at line 281; insert the dialog right after it, before line 282's `</div>`):

```tsx
      {deleteTarget && (
        <ConfirmDialog
          open={true}
          title="Delete view"
          message={`Delete "${deleteTarget.name}"? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={() => {
            void onDelete(deleteTarget);
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
```

- [x] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx`
Expected: PASS (all 10 tests; the system-view test still sees no Delete menuitem because the guard at line 202 is untouched).

- [x] **Step 5: Add the workspace-level test that the repo call is gated**

In `src/components/databases/DatabaseWorkspace.test.tsx`, add this test after the "creates and selects a new view" test (after line 82's `});`):

```tsx
  it("deletes a view only after explicit confirmation", async () => {
    const user = userEvent.setup();
    const { deleteView } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    getViews.mockResolvedValue([
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    expect(
      await screen.findByRole("heading", { name: "Delete view" }),
    ).toBeVisible();
    expect(deleteView).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteView).toHaveBeenCalledWith(2));
  });
```

- [x] **Step 6: Run the workspace tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS — the dialog added in Step 3 gates `onDelete`, so the workspace's `handleDeleteView` → `repo.deleteView` only fires after the user confirms.

- [x] **Step 7: Commit**

```bash
git add src/components/databases/DatabaseViewTabs.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): confirm before deleting a view"
```

---

### Task 3: View type switch (table ↔ board)

**Files:**
- Modify: `src/components/databases/DatabaseViewTabs.tsx:13-22` (props interface), `:24-33` (destructure), `:191-201` (menu, after "Set as default")
- Modify: `src/components/databases/DatabaseViewTabs.test.tsx:11,19,27,38,49,57,66,75` (add `onChangeType={vi.fn()}` to every existing render), plus two new tests
- Modify: `src/components/databases/DatabaseWorkspace.tsx:302-307` (new `handleChangeViewType` after `handleSetDefaultView`), `:688-697` (tabs wiring)
- Test: `src/components/databases/DatabaseWorkspace.test.tsx` (two tests)

**Interfaces:**
- Consumes: `DatabaseView.view_type`, `parseDatabaseViewConfig` (Plan 3), `repo.updateView(id, { view_type, config })` (Plan 2).
- Produces: `DatabaseViewTabs` prop `onChangeType: (view: DatabaseView) => Promise<void>` — the menu item label is "Change to board" for table views and "Change to table" for board views. The workspace handler `handleChangeViewType(view: DatabaseView)` switches to the opposite type, keeping filters/sort/visibility (they live in the same config) and clearing `groupByColumnId` only when switching to board and it does not point at a single-select column (ADR-0002: board groups by exactly one single-select column; a board without a select column shows its existing empty state).

- [x] **Step 1: Update the tabs test renders and write the failing test**

In `src/components/databases/DatabaseViewTabs.test.tsx`, every existing render call ends with the substring `onSetDefault={vi.fn()} />`. Replace **all 8 occurrences** (lines 11, 19, 27, 38, 49, 57, 66, 75 — the render calls in "renders every view as a tab", "calls onSelect when clicking a tab", "system view menu does not expose Delete", "user view menu exposes Delete", "shows create form when New view is clicked", "keeps New view outside the tablist", "selects the next view with ArrowRight", "reports whether a view menu is expanded") with `onSetDefault={vi.fn()} onChangeType={vi.fn()} />` so the new required prop is present everywhere:

```tsx
onSetDefault={vi.fn()} onChangeType={vi.fn()} />
```

Then add this test after the "cancels view deletion without calling onDelete" test:

```tsx
  it("offers switching a table view to board from the menu", async () => {
    const user = userEvent.setup();
    const onChangeType = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={onChangeType} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    expect(onChangeType).toHaveBeenCalledWith(userView);
  });
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx`
Expected: FAIL — "Unable to find an accessible element with the role menuitem and name Change to board" (the menu has no such item yet). (Vitest transpiles without type-checking, so the extra prop does not fail at this point.)

- [x] **Step 3: Implement the menu item and prop in DatabaseViewTabs**

In `src/components/databases/DatabaseViewTabs.tsx`, add the prop after `onSetDefault` in the interface (line 21):

```ts
  onSetDefault: (viewId: number) => Promise<void>;
  onChangeType: (view: DatabaseView) => Promise<void>;
}
```

Add it to the destructure after `onSetDefault,` (line 32):

```ts
  onSetDefault,
  onChangeType,
```

Add the menu item after the "Set as default" button's closing `</button>` (line 201), before the `{view.is_system !== 1 && (` guard (line 202):

```tsx
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                      onClick={() => {
                        setMenuOpenId(null);
                        void onChangeType(view);
                      }}
                    >
                      {view.view_type === "board" ? "Change to table" : "Change to board"}
                    </button>
```

- [x] **Step 4: Run the tabs tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseViewTabs.test.tsx`
Expected: PASS (all 11 tests).

- [x] **Step 5: Write the failing workspace tests**

In `src/components/databases/DatabaseWorkspace.test.tsx`, add these two tests after the "deletes a view only after explicit confirmation" test:

```tsx
  it("switches a view to board and clears a non-select group-by", async () => {
    const user = userEvent.setup();
    getColumns.mockResolvedValue([
      ...columns,
      { id: 2, database_id: 1, name: "Tags", column_type: "multi_select" as const, config: "{}", sort_order: 1, created_at: "2026-07-30T00:00:00Z" },
    ]);
    getViews.mockResolvedValue([
      {
        ...views[0],
        config: JSON.stringify({
          visibleColumnIds: [1, 2],
          sort: [{ columnId: 1, dir: "ASC" }],
          filters: [{ columnId: "title", operator: "is", value: "Alpha" }],
          groupByColumnId: 2,
        }),
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "View menu: All items" }));
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    await waitFor(() =>
      expect(updateView).toHaveBeenCalledWith(1, {
        view_type: "board",
        config: JSON.stringify({
          visibleColumnIds: [1, 2],
          sort: [{ columnId: 1, dir: "ASC" }],
          filters: [{ columnId: "title", operator: "is", value: "Alpha" }],
          groupByColumnId: null,
          columnWidths: {},
        }),
      }),
    );
  });

  it("keeps a single-select group-by when switching to board", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      {
        ...views[0],
        config: JSON.stringify({
          visibleColumnIds: [1],
          sort: [],
          filters: [],
          groupByColumnId: 1,
        }),
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "View menu: All items" }));
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    await waitFor(() =>
      expect(updateView).toHaveBeenCalledWith(1, {
        view_type: "board",
        config: JSON.stringify({
          visibleColumnIds: [1],
          sort: [],
          filters: [],
          groupByColumnId: 1,
          columnWidths: {},
        }),
      }),
    );
  });
```

- [x] **Step 6: Run the workspace tests to verify they fail**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: FAIL — "Unable to find an accessible element with the role menuitem and name Change to board" (`onChangeType` is not wired in the workspace yet).

- [x] **Step 7: Implement the workspace handler and wiring**

In `src/components/databases/DatabaseWorkspace.tsx`, add after `handleSetDefaultView` (after line 307's closing `}`), before `handleRenameViewCommit` (line 309):

```ts
  async function handleChangeViewType(view: DatabaseView) {
    const nextType = view.view_type === "board" ? "table" : "board";
    await wrapMutation(async () => {
      const parsed = parseDatabaseViewConfig(view.config, columns);
      let nextConfig = parsed;
      // ADR-0002: the board groups by exactly one single-select column.
      // Switching to board drops a group-by that points at anything else;
      // a board without a select column shows its existing empty state.
      if (nextType === "board" && parsed.groupByColumnId != null) {
        const groupColumn = columns.find(
          (c) => c.id === parsed.groupByColumnId,
        );
        if (groupColumn?.column_type !== "select") {
          nextConfig = { ...parsed, groupByColumnId: null };
        }
      }
      await repo.updateView(view.id, {
        view_type: nextType,
        config: JSON.stringify(nextConfig),
      });
      setViews(await repo.getViews(databaseId));
    });
  }
```

In the `DatabaseViewTabs` wiring (lines 688-697), add the prop after `onSetDefault={handleSetDefaultView}`:

```tsx
            onSetDefault={handleSetDefaultView}
            onChangeType={handleChangeViewType}
          />
```

- [x] **Step 8: Run the workspace tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all tests — filters/sort/visibility carry because only `groupByColumnId` is touched; `columnWidths: {}` is what `parseDatabaseViewConfig` returns when the raw config has no widths).

- [x] **Step 9: Typecheck and commit**

Run: `npm run build`
Expected: PASS.

```bash
git add src/components/databases/DatabaseViewTabs.tsx src/components/databases/DatabaseViewTabs.test.tsx src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): switch view type between table and board"
```

---

### Task 4: Last-active view memory

**Files:**
- Modify: `src/components/databases/DatabaseWorkspace.tsx:165-166` (loadData: resolve the active view), `:292-300` (new `handleSelectView` after `handleDeleteView`), `:279-280` (create view: write memory), `:287-288` (duplicate view: write memory), `:691` (`onSelect` wiring)
- Modify: `src/components/databases/DatabaseWorkspace.test.tsx:7-27` (mock surface), `:33-41` (destructure), `:52-60` (beforeEach defaults), `:69-82` (existing create test gains a memory assertion), plus four new tests

**Interfaces:**
- Consumes: `getLastActiveViewId(databaseId: number): Promise<number | null>` and `setLastActiveViewId(databaseId: number, viewId: number): Promise<void>` (Plan 2, Task 3).
- Produces: no new props. Resolution order on load: remembered view (if it still exists) → `is_default === 1` → first view. The deep-link (`initialRowId`) effect at lines 432-471 is untouched and runs independently, so a deep link still opens its row's record panel no matter which view memory selects. Switching views (tab click or arrow-key navigation, both of which call `onSelect`) writes memory via the new `handleSelectView`; creating and duplicating a view also write memory because they select the new view.

- [x] **Step 1: Extend the test mock surface and write the failing tests**

In `src/components/databases/DatabaseWorkspace.test.tsx`:

Add to the `vi.mock` surface after `setDefaultView: vi.fn(),` (line 17):

```ts
  getLastActiveViewId: vi.fn(),
  setLastActiveViewId: vi.fn(),
```

Add to the destructure after `updateView,` (line 40):

```ts
  getLastActiveViewId,
  setLastActiveViewId,
```

Add to `beforeEach` after `updateView.mockResolvedValue(undefined);` (line 59):

```ts
  getLastActiveViewId.mockResolvedValue(null);
  setLastActiveViewId.mockResolvedValue(undefined);
```

Extend the existing "creates and selects a new view" test — replace its last assertion (lines 80-82):

```tsx
    expect(createView).toHaveBeenCalledWith(expect.objectContaining({ database_id: 1, name: "Reading" }));
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
  });
```

with:

```tsx
    expect(createView).toHaveBeenCalledWith(expect.objectContaining({ database_id: 1, name: "Reading" }));
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(setLastActiveViewId).toHaveBeenCalledWith(1, 2),
    );
  });
```

Add these four tests after the "deletes a view only after explicit confirmation" test:

```tsx
  it("restores the remembered view on load", async () => {
    getViews.mockResolvedValue([
      views[0],
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    getLastActiveViewId.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("falls back to the default view when the remembered view is gone", async () => {
    getLastActiveViewId.mockResolvedValue(99);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(await screen.findByRole("tab", { name: "All items" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("remembers the active view when the user switches", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      views[0],
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("tab", { name: "Reading" }));
    await waitFor(() => expect(setLastActiveViewId).toHaveBeenCalledWith(1, 2));
  });

  it("opens a deep-linked row while the remembered view stays active", async () => {
    getViews.mockResolvedValue([
      views[0],
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    getLastActiveViewId.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} initialRowId={1} />);
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // The deep link overrides view memory: the row's record panel opens.
    expect(await screen.findByLabelText("Record title")).toHaveValue("Alpha");
  });
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: FAIL. "restores the remembered view on load" and "opens a deep-linked row while the remembered view stays active" — "All items" is selected (memory is never read), not "Reading"; "remembers the active view when the user switches" and the create-test assertion — `setLastActiveViewId` is never called. ("falls back to the default view when the remembered view is gone" passes both before and after this task — the existing `activeView` memo already implements default→first; it guards the fallback chain against regressions.)

- [x] **Step 3: Resolve the active view in `loadData`**

In `src/components/databases/DatabaseWorkspace.tsx`, replace the end of `loadData` (lines 164-166):

```ts
        setRelationTitles(await resolveRelationTitles(cols, cells));
        setViews(viewList);
      } catch (err) {
```

with:

```ts
        setRelationTitles(await resolveRelationTitles(cols, cells));
        setViews(viewList);
        // View memory: remembered → default → first. A remembered id that no
        // longer exists (view deleted elsewhere) falls back to default.
        const rememberedId = await repo.getLastActiveViewId(databaseId);
        const rememberedView =
          viewList.find((v) => v.id === rememberedId) ?? null;
        const fallbackView =
          viewList.find((v) => v.is_default === 1) ?? viewList[0] ?? null;
        setActiveViewId(rememberedView?.id ?? fallbackView?.id ?? null);
      } catch (err) {
```

- [x] **Step 4: Add the memory writer and wire `onSelect`**

In `src/components/databases/DatabaseWorkspace.tsx`, add after `handleDeleteView` (after line 300's closing `}`), before `handleSetDefaultView` (line 302):

```ts
  async function handleSelectView(viewId: number) {
    setActiveViewId(viewId);
    await wrapMutation(async () => {
      await repo.setLastActiveViewId(databaseId, viewId);
    });
  }
```

Replace the tabs wiring `onSelect` (line 691):

```tsx
            onSelect={setActiveViewId}
```

with:

```tsx
            onSelect={handleSelectView}
```

- [x] **Step 5: Write memory when create/duplicate selects a new view**

Replace the tail of `handleCreateView` (lines 279-281):

```ts
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(id);
    });
  }
```

with:

```ts
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(id);
      await repo.setLastActiveViewId(databaseId, id);
    });
  }
```

Replace the tail of `handleDuplicateView` (lines 287-289):

```ts
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(newId);
    });
  }
```

with:

```ts
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(newId);
      await repo.setLastActiveViewId(databaseId, newId);
    });
  }
```

- [x] **Step 6: Run the workspace tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all tests). Silent reloads (row mutations) call `loadData` again, but `setActiveViewId` receives the same value, so nothing re-triggers and the existing "keeps the search query after a row mutation reloads the data" test stays green.

- [x] **Step 7: Commit**

```bash
git add src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "feat(db): remember the last active view per database"
```

---

### Task 5: Ephemeral search clears on view switch

**Files:**
- Modify: `src/components/databases/DatabaseWorkspace.tsx:190-194` (new effect after the config effect)
- Test: `src/components/databases/DatabaseWorkspace.test.tsx` (one test)

**Interfaces:**
- Consumes: `activeViewId` state (set by `handleSelectView`/create/duplicate/loadData).
- Produces: the `query` state resets to `""` whenever `activeViewId` changes. Because `loadData` re-sets the same id on silent reloads, row mutations still keep the query (existing test "keeps the search query after a row mutation reloads the data" stays green).

- [x] **Step 1: Write the failing test**

In `src/components/databases/DatabaseWorkspace.test.tsx`, add after the "remembers the active view when the user switches" test:

```tsx
  it("clears the ephemeral search query when switching views", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      views[0],
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    const search = await screen.findByLabelText("Search this database");
    await user.type(search, "Beta");
    expect(search).toHaveValue("Beta");
    await user.click(screen.getByRole("tab", { name: "Reading" }));
    expect(screen.getByLabelText("Search this database")).toHaveValue("");
  });
```

- [x] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx -t "clears the ephemeral search query"`
Expected: FAIL — the input still holds `"Beta"` after switching (query persists across views today).

- [x] **Step 3: Implement the reset effect**

In `src/components/databases/DatabaseWorkspace.tsx`, after the config effect (lines 190-194):

```ts
  useEffect(() => {
    if (activeView) {
      setConfig(parseDatabaseViewConfig(activeView.config, columns));
    }
  }, [activeView, columns]);
```

add:

```ts
  // The search query is per-view state: switching views must not leak it.
  useEffect(() => {
    setQuery("");
  }, [activeViewId]);
```

- [x] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/databases/DatabaseWorkspace.test.tsx`
Expected: PASS (all tests, including "keeps the search query after a row mutation reloads the data" — the silent reload re-sets the same `activeViewId`, so the effect does not fire).

- [x] **Step 5: Commit**

```bash
git add src/components/databases/DatabaseWorkspace.tsx src/components/databases/DatabaseWorkspace.test.tsx
git commit -m "fix(db): clear the ephemeral search query on view switch"
```

---

### Task 6: Directory drag-reorder

**Files:**
- Modify: `src/views/DatabasesView.tsx:1-22` (imports), `:73` (sensors after the `busy` state), `:159-167` (handlers after `handleDuplicate`), `:275-367` (grid → DndContext + SortableContext + `SortableDatabaseCard`)
- Modify: `src/views/DatabasesView.test.tsx:7-14` (mock surface), `:46-49` (beforeEach), `:35-44` (fixtures), imports (line 2), plus one drag test

**Interfaces:**
- Consumes: `reorderDatabases(orderedIds: number[]): Promise<void>` (Plan 2, Task 1); `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`; dnd pattern mirrored from `src/components/tasks/TaskList.tsx`.
- Produces: `SortableDatabaseCard` (module-level component wrapping one card + its kebab menu, dragging the whole card), `handleDragEnd(event: DragEndEvent)` which computes the new id order with `arrayMove` and calls `handleReorderDatabases(orderedIds)` → `reorderDatabases` then `loadDatabases()` (reload). The kebab menu (Edit/Duplicate/Delete) keeps working; menus close when a drag starts. `rectSortingStrategy` is used instead of TaskList's `verticalListSortingStrategy` because the directory grid is two columns on wide screens — vertical-only sorting is ambiguous for grid rows.

- [x] **Step 1: Update the test mock surface and write the failing drag test**

In `src/views/DatabasesView.test.tsx`:

Add `fireEvent` to the RTL import (line 2):

```ts
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
```

Add `reorderDatabases: vi.fn(),` to the repo mock after `duplicateDatabase: vi.fn(),` (line 12):

```ts
  duplicateDatabase: vi.fn(),
  reorderDatabases: vi.fn(),
  getDatabaseIdForRow: vi.fn(),
```

Add the default mock to `beforeEach` (after line 48's `vi.mocked(repo.getAllDatabases).mockResolvedValue([db]);`):

```ts
  vi.mocked(repo.reorderDatabases).mockResolvedValue(undefined);
```

Add a second fixture after the `db` fixture (after line 44's closing `};`):

```ts
const db2 = {
  id: 2,
  name: "Journal",
  icon: "Book",
  sort_order: 1,
  created_at: "2026-07-30T00:00:00Z",
  updated_at: "2026-07-30T00:00:00Z",
  row_count: 2,
  column_count: 2,
};
```

Add this test after the "reports and closes the database action menu" test (at the end of the `describe` block):

```tsx
  it("reorders database cards by dragging and persists the new order", async () => {
    vi.mocked(repo.getAllDatabases).mockResolvedValue([db, db2]);
    render(<DatabasesView />);

    const books = await screen.findByRole("button", { name: /^Books 1 record/ });

    // dnd-kit measures sortable nodes with getBoundingClientRect, which is
    // all zeros in jsdom; give the two cards stacked rects so collision
    // detection can tell them apart (Books on top, Journal below).
    const originalRect = Element.prototype.getBoundingClientRect;
    const rectFor = (el: Element): DOMRect => {
      const testId = el.getAttribute("data-testid") ?? "";
      const match = /^sortable-database-(\d+)$/.exec(testId);
      if (match) {
        const index = Number(match[1]) === db.id ? 0 : 1;
        const top = index * 160;
        return {
          x: 0, y: top, top, left: 0, right: 600,
          bottom: top + 140, width: 600, height: 140,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return originalRect.call(el);
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return rectFor(this);
      },
    );

    // Drag "Books" (top card, center y≈70) down onto "Journal" (center y≈230).
    fireEvent.pointerDown(books, { clientX: 300, clientY: 80, button: 0, buttons: 1 });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 220 });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 240 });
    fireEvent.pointerUp(document, { clientX: 300, clientY: 240 });

    await waitFor(() =>
      expect(repo.reorderDatabases).toHaveBeenCalledWith([2, 1]),
    );
    // The list reloads after persisting the new order.
    await waitFor(() => expect(repo.getAllDatabases).toHaveBeenCalledTimes(2));
  });
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/views/DatabasesView.test.tsx`
Expected: FAIL — `reorderDatabases` was never called (`toHaveBeenCalledWith` fails; cards are not sortable yet).

- [x] **Step 3: Add the imports**

In `src/views/DatabasesView.tsx`, replace the repo import (lines 3-8):

```ts
import {
  createDatabase,
  deleteDatabase,
  duplicateDatabase,
  getAllDatabases,
  getDatabaseIdForRow,
  updateDatabase,
} from "../db/repositories/databases";
```

with:

```ts
import {
  createDatabase,
  deleteDatabase,
  duplicateDatabase,
  getAllDatabases,
  getDatabaseIdForRow,
  reorderDatabases,
  updateDatabase,
} from "../db/repositories/databases";
```

Add the dnd-kit imports after the `react` import (line 2):

```ts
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
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
```

Add the `cn` import after the `LoadErrorNotice` import (line 22):

```ts
import { cn } from "../lib/utils";
```

- [x] **Step 4: Add the sensors and reorder handlers**

In `src/views/DatabasesView.tsx`, add the sensors after `const [busy, setBusy] = useState(false);` (line 73):

```ts
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
```

Add the handlers after `handleDuplicate` (after line 167's closing `}`), before the outside-click effect (line 170):

```ts
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = databases.findIndex((db) => db.id === active.id);
    const newIndex = databases.findIndex((db) => db.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const orderedIds = arrayMove(databases, oldIndex, newIndex).map(
      (db) => db.id,
    );
    void handleReorderDatabases(orderedIds);
  }

  async function handleReorderDatabases(orderedIds: number[]) {
    try {
      await reorderDatabases(orderedIds);
      await loadDatabases();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reorder databases",
      );
    }
  }
```

- [x] **Step 5: Extract the card into `SortableDatabaseCard`**

In `src/views/DatabasesView.tsx`, add this module-level component after `relativeTime` (after line 49's closing `}`), before `interface DatabasesViewProps` (line 51):

```tsx
function SortableDatabaseCard({
  db,
  menuOpen,
  onToggleMenu,
  onOpen,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  db: DatabaseListItem;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: db.id });
  const Icon = getIconComponent(db.icon);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      data-testid={`sortable-database-${db.id}`}
      className={cn("relative", isDragging && "z-10 opacity-80")}
      {...attributes}
      {...listeners}
    >
      <InteractiveCard
        className="flex min-h-28 w-full items-center gap-4 rounded-card border-border px-5 py-4"
        onClick={onOpen}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-accent-surface-selected">
          <Icon
            size={20}
            strokeWidth={1.5}
            className="text-accent"
            aria-hidden="true"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-text">
            {db.name}
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            {db.row_count}{" "}
            {db.row_count === 1 ? "record" : "records"} ·{" "}
            {db.column_count}{" "}
            {db.column_count === 1 ? "property" : "properties"}
          </p>
        </div>
        <time
          className="shrink-0 text-xs text-text-tertiary"
          dateTime={db.updated_at}
        >
          Updated {relativeTime(db.updated_at)}
        </time>
      </InteractiveCard>
      <div className="absolute right-2 top-2">
        <IconButton
          label={`Actions for ${db.name}`}
          icon={
            <MoreHorizontal
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          }
          size="sm"
          variant="ghost"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
        />
        {menuOpen && (
          <div role="menu" data-menu className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={onEdit}
            >
              Edit
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={onDuplicate}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
              onClick={onDelete}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [x] **Step 6: Replace the grid with the sortable context**

In `src/views/DatabasesView.tsx`, replace the card grid (lines 275-367 — from `) : (` before `<div className="grid grid-cols-1 gap-3 desk:grid-cols-2">` through that grid's closing `</div>` and `)}`):

```tsx
      ) : (
        <div className="grid grid-cols-1 gap-3 desk:grid-cols-2">
          {databases.map((db) => {
            const Icon = getIconComponent(db.icon);
            return (
              <div key={db.id} className="relative">
                <InteractiveCard
                  className="flex min-h-28 w-full items-center gap-4 rounded-card border-border px-5 py-4"
                  onClick={() => setSelectedDatabaseId(db.id)}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-accent-surface-selected">
                    <Icon
                      size={20}
                      strokeWidth={1.5}
                      className="text-accent"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-semibold text-text">
                      {db.name}
                    </h3>
                    <p className="mt-1 text-sm text-text-secondary">
                      {db.row_count}{" "}
                      {db.row_count === 1 ? "record" : "records"} ·{" "}
                      {db.column_count}{" "}
                      {db.column_count === 1 ? "property" : "properties"}
                    </p>
                  </div>
                  <time
                    className="shrink-0 text-xs text-text-tertiary"
                    dateTime={db.updated_at}
                  >
                    Updated {relativeTime(db.updated_at)}
                  </time>
                </InteractiveCard>

                <div className="absolute right-2 top-2">
                  <IconButton
                    label={`Actions for ${db.name}`}
                    icon={
                      <MoreHorizontal
                        size={16}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    }
                    size="sm"
                    variant="ghost"
                    aria-expanded={menuOpenId === db.id}
                    aria-haspopup="menu"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpenId(menuOpenId === db.id ? null : db.id);
                    }}
                  />
                  {menuOpenId === db.id && (
                    <div role="menu" data-menu className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                        onClick={() => {
                          setMenuOpenId(null);
                          setEditingDb(db);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                        onClick={() => handleDuplicate(db.id)}
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                        onClick={() => {
                          setMenuOpenId(null);
                          setDeletingDb(db);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
```

with:

```tsx
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={() => setMenuOpenId(null)}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={databases.map((db) => db.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 gap-3 desk:grid-cols-2">
              {databases.map((db) => (
                <SortableDatabaseCard
                  key={db.id}
                  db={db}
                  menuOpen={menuOpenId === db.id}
                  onToggleMenu={() =>
                    setMenuOpenId(menuOpenId === db.id ? null : db.id)
                  }
                  onOpen={() => setSelectedDatabaseId(db.id)}
                  onEdit={() => {
                    setMenuOpenId(null);
                    setEditingDb(db);
                  }}
                  onDuplicate={() => void handleDuplicate(db.id)}
                  onDelete={() => {
                    setMenuOpenId(null);
                    setDeletingDb(db);
                  }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
```

- [x] **Step 7: Run the tests to verify they pass**

Run: `npx vitest run src/views/DatabasesView.test.tsx`
Expected: PASS (all tests). The drag test asserts `reorderDatabases` is called with `[2, 1]` (Books moved below Journal) and that the list reloads. The kebab tests still pass: clicking the kebab opens the menu (the `distance: 6` activation constraint means a click without movement never starts a drag), and the outside-click/Escape behavior is unchanged because the menu keeps its `data-menu` attribute.

- [x] **Step 8: Typecheck and commit**

Run: `npm run build`
Expected: PASS.

```bash
git add src/views/DatabasesView.tsx src/views/DatabasesView.test.tsx
git commit -m "feat(db): drag-reorder database cards in the directory"
```

---

### Task 7: Terminology — "rows · columns" on database cards

**Files:**
- Modify: `src/views/DatabasesView.tsx:297-302` (card subtitle)
- Modify: `src/views/DatabasesView.test.tsx` (card-name regexes at lines 53, 83, 120, plus the query in the Task 6 drag test; add one terminology test)

**Interfaces:**
- Consumes: no new APIs. The `DatabaseListItem` counts (`row_count`, `column_count`) are unchanged; only the label words change.
- Produces: the card subtitle reads `1 row · 1 column` / `3 rows · 4 columns` instead of `records · properties`. Card accessible names change from "Books 1 record …" to "Books 1 row …" — every test that queries cards by `name: /^Books 1 record/` is updated in this task.

- [x] **Step 1: Update the existing card-name queries and write the failing test**

In `src/views/DatabasesView.test.tsx`, replace every occurrence of the card-name regex. There are four:

1. The `openCard` helper (line 53):
```tsx
    const card = await screen.findByRole("button", { name: /^Books 1 record/ });
```
→
```tsx
    const card = await screen.findByRole("button", { name: /^Books 1 row/ });
```

2. "returns to the database list when the workspace goes back" (line 83):
```tsx
    expect(screen.getByRole("button", { name: /^Books 1 record/ })).toBeVisible();
```
→
```tsx
    expect(screen.getByRole("button", { name: /^Books 1 row/ })).toBeVisible();
```

3. "renders one create action rather than a duplicate create card" (line 120):
```tsx
      await screen.findByRole("button", { name: /^Books 1 record/ }),
```
→
```tsx
      await screen.findByRole("button", { name: /^Books 1 row/ }),
```

4. The Task 6 drag test — replace its card query:
```tsx
    const books = await screen.findByRole("button", { name: /^Books 1 record/ });
```
→
```tsx
    const books = await screen.findByRole("button", { name: /^Books 1 row/ });
```

Add this test after the "reorders database cards by dragging and persists the new order" test:

```tsx
  it("uses rows · columns terminology with correct plurals", async () => {
    vi.mocked(repo.getAllDatabases).mockResolvedValue([
      db,
      { ...db, id: 2, name: "Journal", row_count: 3, column_count: 4 },
    ]);
    render(<DatabasesView />);
    expect(await screen.findByRole("button", { name: /^Books 1 row/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Journal 3 rows/ })).toBeVisible();
    expect(screen.getByText(/1 row · 1 column/)).toBeVisible();
    expect(screen.getByText(/3 rows · 4 columns/)).toBeVisible();
  });
```

- [x] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/views/DatabasesView.test.tsx`
Expected: FAIL — "Unable to find an accessible element with the role button and name /^Books 1 row/" (the subtitle still says "records · properties").

- [x] **Step 3: Change the subtitle**

In `src/views/DatabasesView.tsx`, replace the card subtitle (lines 297-302):

```tsx
                    <p className="mt-1 text-sm text-text-secondary">
                      {db.row_count}{" "}
                      {db.row_count === 1 ? "record" : "records"} ·{" "}
                      {db.column_count}{" "}
                      {db.column_count === 1 ? "property" : "properties"}
                    </p>
```

with:

```tsx
                    <p className="mt-1 text-sm text-text-secondary">
                      {db.row_count}{" "}
                      {db.row_count === 1 ? "row" : "rows"} ·{" "}
                      {db.column_count}{" "}
                      {db.column_count === 1 ? "column" : "columns"}
                    </p>
```

- [x] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/views/DatabasesView.test.tsx`
Expected: PASS (all tests, including the drag test with the updated card names).

- [x] **Step 5: Commit**

```bash
git add src/views/DatabasesView.tsx src/views/DatabasesView.test.tsx
git commit -m "feat(db): use rows and columns terminology on database cards"
```

---

## Self-Review

- **Spec coverage:** default-view badge → story 37; delete confirmation → story 38; type switch with config carry and group-by clearing → stories 33-34 (ADR-0002: board groups by exactly one single-select column; a board without a select column shows its existing empty state, which Plan 5 renders); last-active view memory with remembered → default → first fallback and deleted-remembered fallback → stories 35-36; deep link still opens its row → "search deep-links override memory"; search clears on view switch → story 39; drag-reorder of database cards → story 43 (keeps the kebab menu working per story 44-45's flat directory and the Edit/Duplicate/Delete actions); "rows · columns" subtitle → story 47 + Implementation Decisions (terms on cards change from "records · properties" to "rows · columns"). Known residual, deliberately out of scope: the DatabaseWorkspace empty-state copy "No records match this view" (lines ~742-755) is not changed by this plan — the assignment scopes Task 7 to the DatabasesView card subtitle, and two existing workspace tests assert that exact string.
- **Placeholder scan:** none — every step carries verbatim code with the exact current snippet + replacement, and every modify step cites real line numbers read from the current files.
- **Type consistency:** `onChangeType: (view: DatabaseView) => Promise<void>` is defined in DatabaseViewTabs (Task 3, Step 3) and consumed by the workspace wiring with `handleChangeViewType` — identical signatures. `handleSelectView` (Task 4, Step 4) matches the `onSelect: (viewId: number) => void` prop (async function, assignable). `reorderDatabases`, `getLastActiveViewId`, `setLastActiveViewId` names and signatures match Plan 2's tasks verbatim. Config-shape expectations (`columnWidths: {}` always present, `cardPropertyIds` absent when undefined) match Plan 3's `parseDatabaseViewConfig` at execution time.
- **Dependency note:** Depends on Plan 2 (repo helpers `reorderDatabases`, `getLastActiveViewId`/`setLastActiveViewId`, and `updateView`'s `view_type` patch support) and on Plan 3 (`parseDatabaseViewConfig` returning `columnWidths`). Best executed after Plan 5: both plans edit `DatabaseWorkspace.tsx`, but in disjoint regions — Plan 5 owns cell-save, change-type, and column/row mutation handlers plus canvas props; Plan 6 owns active-view resolution, view CRUD handlers, and the search-query reset. Each plan runs in its own session, so the ordering avoids same-file merge churn.
