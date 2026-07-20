# Plan 2 — Tasks Reorder Integrity and Drag Interaction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make task reordering preserve every group, persist one unambiguous global order atomically, and expose a dedicated keyboard-accessible drag handle with Aria-compliant motion.

**Architecture:** Keep grouping in `TasksView`, but merge a reordered subgroup back into the complete loaded task sequence before persistence. Persist the complete ID sequence in one SQL statement through a new repository method. Move DnD listeners from the whole row to one explicit handle and add Pointer/Keyboard sensors; document the new sortable-motion vocabulary in the design contract.

**Tech Stack:** React 18, TypeScript 5.5, `@dnd-kit/core` 6, `@dnd-kit/sortable` 10, Vitest 2, Testing Library, Tailwind CSS 4, Tauri SQL.

## Global Constraints

- Plan 1 must be complete and green before this plan starts.
- Add no package dependency; use installed DnD Kit APIs.
- Preserve cross-group membership. Reordering inside Overdue must not remove or reorder Today, Upcoming, or Someday tasks except where their existing positions anchor the reordered subgroup.
- Persist one global sequence with unique zero-based indexes.
- Dragging must start only from the visible handle, never from completion or task-detail buttons.
- Support pointer and keyboard sorting. Pointer activation requires 6px movement to avoid accidental drags.
- Use only Aria motion tokens from `DESIGN.md`; add the sortable vocabulary to CSS, the guardrail, and `DESIGN.md` together.
- Prefix every shell command with `rtk`.
- Stage exact files only. Preserve unrelated user changes.
- Do not begin Plan 3 until all verification in this plan passes.

---

## File Structure

- Create `src/components/tasks/taskOrdering.ts`: pure subgroup-to-global merge.
- Create `src/components/tasks/taskOrdering.test.ts`: ordering invariants.
- Modify `src/db/repositories/tasks.ts`: atomic full-order persistence.
- Modify `src/db/repositories/tasks.test.ts`: exact SQL/parameter contract.
- Modify `src/views/TasksView.tsx`: merge subgroup, optimistic update, save, and recovery.
- Modify `src/views/TasksView.test.tsx`: retain other groups and surface persistence failure.
- Modify `src/components/tasks/TaskList.tsx`: dedicated handle, sensors, and sortable wrapper state.
- Create `src/components/tasks/TaskList.test.tsx`: handle ownership and row-button isolation.
- Modify `src/components/tasks/TaskItem.tsx`: accept one drag-handle slot.
- Modify `src/components/tasks/TaskItem.test.tsx`: preserve sibling-button semantics with a handle.
- Modify `src/index.css`: add `motion-sortable-item` and reduced-motion behavior.
- Modify `scripts/check-motion-contract.mjs`: enforce new vocabulary.
- Modify `DESIGN.md`: document new vocabulary.

### Task 1: Define deterministic subgroup merging

**Files:**
- Create: `src/components/tasks/taskOrdering.ts`
- Create: `src/components/tasks/taskOrdering.test.ts`

**Interfaces:**
- Produces: `mergeReorderedTaskGroup(allTasks: Task[], reorderedGroup: Task[]): Task[]`.
- Contract: replace only positions occupied by IDs in `reorderedGroup`; preserve all other task objects and positions.

- [ ] **Step 1: Write the failing pure tests**

Create `src/components/tasks/taskOrdering.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { Task } from "../../db/types";
import { mergeReorderedTaskGroup } from "./taskOrdering";

function task(id: number, title: string): Task {
  return {
    id,
    title,
    notes: "",
    due_date: null,
    due_time: null,
    completed: 0,
    completed_at: null,
    created_at: "2026-07-17T00:00:00Z",
    project_id: null,
    goal_id: null,
    reminder_at: null,
    reminder_sent: 0,
    recurrence_rule: null,
    tags: "[]",
    sort_order: id - 1,
    kanban_status: "todo",
    recurrence_source_task_id: null,
  };
}

describe("mergeReorderedTaskGroup", () => {
  it("reorders one group without dropping or moving other groups", () => {
    const overdueA = task(1, "Overdue A");
    const someday = task(2, "Someday");
    const overdueB = task(3, "Overdue B");
    const upcoming = task(4, "Upcoming");

    expect(
      mergeReorderedTaskGroup(
        [overdueA, someday, overdueB, upcoming],
        [overdueB, overdueA],
      ),
    ).toEqual([overdueB, someday, overdueA, upcoming]);
  });

  it("returns the original sequence when the reordered group is empty", () => {
    const allTasks = [task(1, "A"), task(2, "B")];
    expect(mergeReorderedTaskGroup(allTasks, [])).toEqual(allTasks);
  });
});
```

- [ ] **Step 2: Run the test and verify the missing-module failure**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/taskOrdering.test.ts
```

Expected: FAIL because `./taskOrdering` does not exist.

- [ ] **Step 3: Implement the pure merge**

Create `src/components/tasks/taskOrdering.ts`:

```ts
import type { Task } from "../../db/types";

export function mergeReorderedTaskGroup(
  allTasks: Task[],
  reorderedGroup: Task[],
): Task[] {
  if (reorderedGroup.length === 0) return allTasks;

  const reorderedIds = new Set(reorderedGroup.map((task) => task.id));
  let reorderedIndex = 0;

  return allTasks.map((task) => {
    if (!reorderedIds.has(task.id)) return task;
    const replacement = reorderedGroup[reorderedIndex];
    reorderedIndex += 1;
    return replacement;
  });
}
```

- [ ] **Step 4: Run the pure tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/taskOrdering.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit the ordering primitive**

Run:

```powershell
rtk git add src/components/tasks/taskOrdering.ts src/components/tasks/taskOrdering.test.ts
rtk git diff --cached --check
rtk git commit -m "test: define grouped task reorder semantics"
```

### Task 2: Persist the complete global task order atomically

**Files:**
- Modify: `src/db/repositories/tasks.ts`
- Modify: `src/db/repositories/tasks.test.ts`
- Modify: `src/views/TasksView.tsx`
- Modify: `src/views/TasksView.test.tsx`

**Interfaces:**
- Consumes: `mergeReorderedTaskGroup` from Task 1.
- Produces: `tasksRepo.updateTaskOrder(taskIds: number[]): Promise<void>`.
- Parent behavior: optimistic merged state; one repository call; restore repository state and show an inline error when persistence fails.

- [ ] **Step 1: Add the failing repository test and import**

Add `updateTaskOrder` to the import list from `./tasks` in `src/db/repositories/tasks.test.ts`.

Append inside `describe("tasks repository", ...)`:

```ts
it("persists a complete task order in one SQL statement", async () => {
  const { mockExecute } = await import("../../test/mocks/tauri-sql");
  mockExecute.mockResolvedValue(undefined);

  await updateTaskOrder([30, 10, 20]);

  expect(mockExecute).toHaveBeenCalledTimes(1);
  expect(mockExecute).toHaveBeenCalledWith(
    "UPDATE tasks SET sort_order = CASE id WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 ELSE sort_order END WHERE id IN ($1, $3, $5)",
    [30, 0, 10, 1, 20, 2],
  );
});

it("does not issue SQL for an empty task order", async () => {
  const { mockExecute } = await import("../../test/mocks/tauri-sql");
  await updateTaskOrder([]);
  expect(mockExecute).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run repository tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts
```

Expected: FAIL because `updateTaskOrder` is not exported.

- [ ] **Step 3: Implement atomic full-order persistence**

Append to `src/db/repositories/tasks.ts`, immediately after `updateSortOrder`:

```ts
export async function updateTaskOrder(taskIds: number[]): Promise<void> {
  if (taskIds.length === 0) return;

  const cases = taskIds
    .map((_, index) => `WHEN $${index * 2 + 1} THEN $${index * 2 + 2}`)
    .join(" ");
  const ids = taskIds
    .map((_, index) => `$${index * 2 + 1}`)
    .join(", ");
  const parameters = taskIds.flatMap((id, index) => [id, index]);
  const db = await getDb();
  await db.execute(
    `UPDATE tasks SET sort_order = CASE id ${cases} ELSE sort_order END WHERE id IN (${ids})`,
    parameters,
  );
}
```

Keep `updateSortOrder`; `ProjectDetail` still consumes it.

- [ ] **Step 4: Run repository tests**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts
```

Expected: PASS.

- [ ] **Step 5: Update the TasksView repository mock**

In `src/views/TasksView.test.tsx`, add this export to the existing tasks repository mock:

```ts
updateTaskOrder: vi.fn(),
```

Keep the existing `updateSortOrder` mock because other tests may still import code that expects it.

Replace the `TaskList` mock with this exact version so integration tests can trigger subgroup reordering:

```tsx
vi.mock("../components/tasks/TaskList", () => ({
  TaskList: ({ tasks, onToggleComplete, onClick, onReorder }: any) => (
    <div>
      <button
        type="button"
        aria-label={`Reverse group: ${tasks.map((task: Task) => task.title).join(", ")}`}
        onClick={() => onReorder([...tasks].reverse())}
      >
        Reverse group
      </button>
      {tasks.map((task: Task) => (
        <TaskItem
          key={task.id}
          task={task}
          onToggleComplete={onToggleComplete}
          onClick={onClick}
        />
      ))}
    </div>
  ),
}));
```

Remove the now-unused test imports `DndContext`, `closestCenter`, `SortableContext`, and `verticalListSortingStrategy`.

- [ ] **Step 6: Add TasksView reorder integration tests**

Add this helper near the existing fixtures:

```ts
function orderedTask(
  id: number,
  title: string,
  dueDate: string | null,
  sortOrder: number,
): Task {
  return {
    ...sampleTask,
    id,
    title,
    due_date: dueDate,
    sort_order: sortOrder,
  };
}
```

Append a new describe block:

```ts
describe("TasksView grouped reordering", () => {
  const overdueA = orderedTask(1, "Overdue A", "2000-01-01", 0);
  const someday = orderedTask(2, "Someday task", null, 1);
  const overdueB = orderedTask(3, "Overdue B", "2000-01-02", 2);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([
      overdueA,
      someday,
      overdueB,
    ]);
    vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
    vi.mocked(tasksRepo.updateTaskOrder).mockResolvedValue(undefined);
  });

  it("reorders one group while retaining every task and one global order", async () => {
    render(<TasksView />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Reverse group: Overdue A, Overdue B",
      }),
    );

    await waitFor(() => {
      expect(tasksRepo.updateTaskOrder).toHaveBeenCalledWith([3, 2, 1]);
    });
    expect(screen.getByText("Overdue A")).toBeInTheDocument();
    expect(screen.getByText("Overdue B")).toBeInTheDocument();
    expect(screen.getByText("Someday task")).toBeInTheDocument();
  });

  it("restores repository state and reports a failed reorder", async () => {
    vi.mocked(tasksRepo.updateTaskOrder).mockRejectedValueOnce(
      new Error("write failed"),
    );
    render(<TasksView />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Reverse group: Overdue A, Overdue B",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Task order couldn't be saved. Reload and try again.");
    await waitFor(() => expect(tasksRepo.getAllTasks).toHaveBeenCalledTimes(2));
  });
});
```

- [ ] **Step 7: Run TasksView tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx
```

Expected: grouped reorder tests FAIL because `TasksView` still drops the other group and calls `updateSortOrder` repeatedly.

- [ ] **Step 8: Replace TasksView reorder handling**

Add this import to `src/views/TasksView.tsx`:

```ts
import { mergeReorderedTaskGroup } from "../components/tasks/taskOrdering";
```

Replace `handleReorder` with:

```ts
const handleReorder = async (reorderedGroup: Task[]) => {
  const reorderedTasks = mergeReorderedTaskGroup(tasks, reorderedGroup);
  setTasks(reorderedTasks);
  setActionError(null);
  try {
    await tasksRepo.updateTaskOrder(reorderedTasks.map((task) => task.id));
  } catch (error) {
    setActionError("Task order couldn't be saved. Reload and try again.");
    console.error("Task reorder failed:", error);
    await loadData();
  }
};
```

- [ ] **Step 9: Run repository and view tests**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts src/components/tasks/taskOrdering.test.ts src/views/TasksView.test.tsx
```

Expected: PASS.

- [ ] **Step 10: Commit atomic ordering**

Run:

```powershell
rtk git add src/db/repositories/tasks.ts src/db/repositories/tasks.test.ts src/views/TasksView.tsx src/views/TasksView.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: persist grouped task order atomically"
```

### Task 3: Move drag ownership to an explicit keyboard-accessible handle

**Files:**
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/tasks/TaskItem.test.tsx`
- Modify: `src/components/tasks/TaskList.tsx`
- Create: `src/components/tasks/TaskList.test.tsx`

**Interfaces:**
- `TaskItem` gains optional `dragHandle?: ReactNode`.
- `TaskList` supplies the DnD Kit attributes/listeners only through that slot.
- Completion and detail buttons retain their existing callbacks and ARIA labels.

- [ ] **Step 1: Add a failing TaskItem composition test**

Change the first import in `src/components/tasks/TaskItem.tsx` only during implementation; do not edit it yet.

Append this test in `src/components/tasks/TaskItem.test.tsx`:

```tsx
it("renders a drag handle as a sibling of completion and detail actions", () => {
  render(
    <TaskItem
      task={task}
      onToggleComplete={vi.fn()}
      onClick={vi.fn()}
      dragHandle={
        <button type="button" aria-label="Reorder task: Write accessibility plan">
          Reorder
        </button>
      }
    />,
  );

  expect(
    screen.getByRole("button", {
      name: "Reorder task: Write accessibility plan",
    }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("button")).toHaveLength(3);
  for (const button of screen.getAllByRole("button")) {
    expect(button.querySelector("button")).toBeNull();
  }
});
```

- [ ] **Step 2: Create a failing TaskList integration test**

Create `src/components/tasks/TaskList.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { TaskList } from "./TaskList";

const task: Task = {
  id: 7,
  title: "Write accessibility plan",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-17T00:00:00Z",
  project_id: null,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
  recurrence_source_task_id: null,
};

describe("TaskList drag ownership", () => {
  it("renders one dedicated handle and keeps row actions separate", () => {
    render(
      <TaskList
        tasks={[task]}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        onReorder={vi.fn()}
      />,
    );

    const handle = screen.getByRole("button", {
      name: "Reorder task: Write accessibility plan",
    });
    expect(handle).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark as done" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Open task: Write accessibility plan",
      }),
    ).toBeInTheDocument();
    expect(handle.closest(".motion-sortable-item")).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run both tests and verify failures**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskList.test.tsx
```

Expected: TypeScript/test collection FAILS because `TaskItem` does not accept `dragHandle`; TaskList has no named reorder button.

- [ ] **Step 4: Add the TaskItem drag-handle slot**

Change the first import in `src/components/tasks/TaskItem.tsx` to:

```ts
import { useEffect, useRef, type ReactNode } from "react";
```

Add to `TaskItemProps`:

```ts
dragHandle?: ReactNode;
```

Add `dragHandle` to the function parameters:

```ts
export function TaskItem({
  task,
  onToggleComplete,
  onClick,
  compact = false,
  dragHandle,
}: TaskItemProps) {
```

Render this as the first child of the row `<div>`, immediately before the completion button:

```tsx
{dragHandle}
```

- [ ] **Step 5: Replace whole-row DnD listeners with sensors and one handle**

Replace all imports and implementation in `src/components/tasks/TaskList.tsx` with:

```tsx
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "../../lib/utils";
import type { Task } from "../../db/types";
import { TaskItem } from "./TaskItem";

interface TaskListProps {
  tasks: Task[];
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
}

function SortableTask({
  task,
  onToggleComplete,
  onClick,
}: {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    isDragging,
  } = useSortable({ id: task.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item rounded-button",
        isDragging &&
          "relative z-10 bg-surface-elevated opacity-80 shadow-lift",
      )}
    >
      <TaskItem
        task={task}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
        dragHandle={
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder task: ${task.title}`}
            className="mt-0.5 flex h-7 w-7 flex-shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary transition-colors duration-200 hover:bg-surface hover:text-text pressable active:cursor-grabbing"
          >
            <GripVertical aria-hidden="true" size={16} strokeWidth={1.5} />
          </button>
        }
      />
    </div>
  );
}

export function TaskList({
  tasks,
  onToggleComplete,
  onClick,
  onReorder,
}: TaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = tasks.findIndex((task) => task.id === active.id);
      const newIndex = tasks.findIndex((task) => task.id === over.id);
      onReorder(arrayMove(tasks, oldIndex, newIndex));
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-1">
          {tasks.map((task) => (
            <SortableTask
              key={task.id}
              task={task}
              onToggleComplete={onToggleComplete}
              onClick={onClick}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
```

- [ ] **Step 6: Run TaskItem and TaskList tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskList.test.tsx
```

Expected: PASS. If JSDOM reports a missing `ResizeObserver`, use the existing project test setup; do not add a production polyfill.

- [ ] **Step 7: Commit drag ownership**

Run:

```powershell
rtk git add src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskList.tsx src/components/tasks/TaskList.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: add accessible task reorder handles"
```

### Task 4: Add and enforce sortable motion vocabulary

**Files:**
- Modify: `scripts/check-motion-contract.mjs`
- Modify: `src/index.css`
- Modify: `DESIGN.md`
- Modify: `src/components/tasks/TaskList.test.tsx`

**Interfaces:**
- Produces: `.motion-sortable-item` using only `--motion-duration-*` and `--motion-ease-*` tokens.
- Reduced-motion contract: sortable transform, opacity, surface, and shadow transitions become instant.

- [ ] **Step 1: Make the motion guard require the new vocabulary**

Add `".motion-sortable-item"` to the `requiredCss` array in `scripts/check-motion-contract.mjs`.

Add `".motion-sortable-item"` to the selector array checked inside the reduced-motion block.

After the existing `requiredCss` loop, add this exact inherited-pressable check:

```js
const pressableBlock = css.match(/\.pressable\s*\{([\s\S]*?)\}/)?.[1] ?? "";
if (!pressableBlock.includes("var(--motion-ease-standard)")) {
  failures.push(".pressable must use --motion-ease-standard");
}
if (pressableBlock.includes("var(--ease-out)")) {
  failures.push(".pressable must not use legacy --ease-out");
}
```

- [ ] **Step 2: Run the guard and verify failure**

Run:

```powershell
rtk npm run check:motion
```

Expected: FAIL with all four messages:

```text
src/index.css is missing: .motion-sortable-item
reduced-motion block is missing: .motion-sortable-item
.pressable must use --motion-ease-standard
.pressable must not use legacy --ease-out
```

- [ ] **Step 3: Add tokenized sortable motion**

Insert this in `src/index.css` immediately before `.pressable`:

```css
.motion-sortable-item {
  transition:
    transform var(--motion-duration-base) var(--motion-ease-standard),
    opacity var(--motion-duration-fast) var(--motion-ease-standard),
    background-color var(--motion-duration-base) var(--motion-ease-standard),
    box-shadow var(--motion-duration-base) var(--motion-ease-standard);
}

.motion-sortable-item[data-dragging="true"] {
  transition:
    opacity var(--motion-duration-fast) var(--motion-ease-standard),
    background-color var(--motion-duration-base) var(--motion-ease-standard),
    box-shadow var(--motion-duration-base) var(--motion-ease-standard);
}
```

Add `.motion-sortable-item` to the reduced-motion selector group that currently contains `.motion-sidebar-width`, `.motion-sidebar-label`, and `.motion-disclosure-icon`:

```css
.motion-sidebar-width,
.motion-sidebar-label,
.motion-disclosure-icon,
.motion-sortable-item {
  transition: none !important;
  transform: none !important;
}
```

Replace the inherited `.pressable` transition with:

```css
.pressable {
  transition:
    transform var(--motion-duration-fast) var(--motion-ease-standard),
    opacity var(--motion-duration-fast) var(--motion-ease-standard);
  will-change: transform;
}
```

This is the only cross-component production change authorized by these plans. Every Tasks control inherits `.pressable`; leaving the legacy `--ease-out` would keep the target out of compliance with `DESIGN.md`.

- [ ] **Step 4: Document the motion contract**

Add this row to the Motion vocabulary table in `DESIGN.md`, immediately after task completion motion:

```markdown
| motion-sortable-item | drag pickup + sortable list reordering |
```

Add this sentence after the duration/easing rule paragraph:

```markdown
Sortable transforms use `motion-sortable-item`; the active item drops transform interpolation so it follows the pointer directly, while peer movement, pickup opacity, surface, and elevation use the named tokens.
```

- [ ] **Step 5: Strengthen the TaskList contract test**

Add these assertions after locating `handle` in `src/components/tasks/TaskList.test.tsx`:

```ts
const sortable = handle.closest(".motion-sortable-item");
expect(sortable).toBeInTheDocument();
expect(sortable).not.toHaveAttribute("style", expect.stringContaining("transition"));
expect(handle).toHaveClass("cursor-grab", "pressable", "transition-colors");
```

Remove the earlier duplicate `handle.closest(".motion-sortable-item")` assertion.

- [ ] **Step 6: Run motion and task tests**

Run:

```powershell
rtk npm run check:motion
rtk npm run test:run -- src/components/tasks/TaskList.test.tsx src/components/tasks/TaskItem.test.tsx
```

Expected: all commands PASS.

- [ ] **Step 7: Commit the motion contract**

Run:

```powershell
rtk git add scripts/check-motion-contract.mjs src/index.css DESIGN.md src/components/tasks/TaskList.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: define task sorting motion contract"
```

### Task 5: Plan 2 verification

**Files:**
- Verify only.

**Interfaces:**
- Consumes: all Plan 2 outputs.
- Produces: stable ordering and drag baseline required by Plan 3.

- [ ] **Step 1: Run every ordering and interaction test**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/taskOrdering.test.ts src/db/repositories/tasks.test.ts src/views/TasksView.test.tsx src/components/tasks/TaskList.test.tsx src/components/tasks/TaskItem.test.tsx
```

Expected: all five files PASS.

- [ ] **Step 2: Run build and design guardrails**

Run separately:

```powershell
rtk npm run build
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: all exit 0.

- [ ] **Step 3: Verify forbidden ownership and scope**

Run:

```powershell
rtk grep '\.\.\.attributes|\.\.\.listeners' src/components/tasks/TaskList.tsx
rtk grep 'updateTaskOrder' src/views/TasksView.tsx src/db/repositories/tasks.ts
rtk git status --short
```

Expected decision logic:

- The spread grep returns exactly two matches, both inside the reorder `<button>`; no spread appears on the sortable wrapper `<div>`.
- `updateTaskOrder` appears once in the repository definition and once in `TasksView`.
- Unrelated dirty files remain untouched.
- Do not create a verification-only commit.
