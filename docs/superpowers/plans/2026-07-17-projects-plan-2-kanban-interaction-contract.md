# Projects Plan 2: Kanban Interaction Contract

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The kanban board's drag interaction obeys the app's motion contract (tokenized `motion-sortable-item` class instead of raw inline transitions, so `prefers-reduced-motion` works), guards against accidental drags with a pointer activation distance, supports keyboard dragging, and announces drag state to screen readers with task/column names.

**Architecture:** `src\components\projects\KanbanBoard.tsx` currently applies dnd-kit's raw `transform`/`transition` inline on cards and mounts a bare `DndContext`. The sibling `src\components\tasks\TaskList.tsx` already does all of this correctly (lines 48-56 use `motion-sortable-item` + `data-dragging`; lines 84-87 configure sensors). This plan mirrors that established pattern onto the kanban board and adds a custom `accessibility.announcements` object.

**Tech Stack:** React 18 + TypeScript, @dnd-kit/core ^6.3.1, @dnd-kit/sortable ^10, Tailwind CSS 4, Vitest + @testing-library/react (jsdom). Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Prefix every shell command with `rtk`. If `rtk` is not found, run the command without it.
- Only modify: `src\components\projects\KanbanBoard.tsx` and `src\components\projects\KanbanBoard.test.tsx`.
- The `.motion-sortable-item` CSS class already exists in `src/index.css:259-272` and is already covered by the reduced-motion block (`src/index.css:305-311`). Do NOT edit `src/index.css`.
- `npm run check:motion` (scripts/check-motion-contract.mjs) must keep passing; it requires `.motion-sortable-item` to exist in CSS — this plan only consumes it.
- Never use `transition-all` or `focus-visible:ring` (checked by `npm run check:ui-patterns`).
- Run tests with: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`.

---

### Task 1: Tokenized drag motion on kanban cards

**Files:**
- Modify: `src\components\projects\KanbanBoard.tsx` (the `KanbanCard` function, lines 22-41)
- Modify: `src\components\projects\KanbanBoard.test.tsx`

**Interfaces:**
- Consumes: `.motion-sortable-item` CSS class from `src/index.css` (transitions transform/opacity/background-color/box-shadow on token durations; suppresses transform transition while `data-dragging="true"`).
- Produces: `KanbanCard` markup with `motion-sortable-item` class and `data-dragging` attribute. Tasks 2-3 modify the same file's `KanbanBoard` function; they do not depend on this task's markup.

- [ ] **Step 1: Write the failing test**

In `src\components\projects\KanbanBoard.test.tsx`, add inside the `describe("KanbanBoard", ...)` block:

```tsx
  it("applies the tokenized sortable motion class to cards, with no inline transition", () => {
    render(
      <KanbanBoard tasks={sampleTasks} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );
    const card = screen.getByText("Task A").parentElement;
    expect(card).toHaveClass("motion-sortable-item");
    expect(card?.getAttribute("style") ?? "").not.toContain("transition");
  });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: the new test FAILS (card lacks `motion-sortable-item`); all pre-existing tests PASS.

- [ ] **Step 3: Implement**

In `src\components\projects\KanbanBoard.tsx`, replace the whole `KanbanCard` function (lines 22-41) with:

```tsx
function KanbanCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      {...attributes} {...listeners}
      onClick={onClick}
      className={cn(
        "motion-sortable-item cursor-pointer rounded-button border border-border bg-surface-elevated p-3 hover:border-accent",
        isDragging && "relative z-10 opacity-80 shadow-lift",
      )}
    >
      <p className="text-sm text-text">{task.title}</p>
      {task.due_date && (
        <div className="mt-1 flex items-center gap-1 text-xs text-text-tertiary">
          <Calendar size={10} strokeWidth={1.5} />
          {task.due_date}
        </div>
      )}
    </div>
  );
}
```

What changed and why: `transition` is no longer destructured from `useSortable` and no longer set inline — the `motion-sortable-item` class supplies token-based transitions and is gated by the reduced-motion media block, which inline styles cannot be. `opacity: isDragging ? 0.5 : 1` inline became the `opacity-80` class (matching `TaskList.tsx:55`). `transition-colors duration-200` was removed because the class's `transition:` shorthand would conflict with it.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: ALL PASS.

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/projects/KanbanBoard.tsx src/components/projects/KanbanBoard.test.tsx
rtk git commit -m "fix(projects): kanban drag uses tokenized motion-sortable-item, restoring reduced-motion support"
```

---

### Task 2: Drag sensors — pointer activation distance + keyboard support

**Files:**
- Modify: `src\components\projects\KanbanBoard.tsx` (imports + the `KanbanBoard` function)
- Modify: `src\components\projects\KanbanBoard.test.tsx` (module mocks + new test)

**Interfaces:**
- Consumes: `useSensor`, `useSensors`, `PointerSensor`, `KeyboardSensor` from `@dnd-kit/core`; `sortableKeyboardCoordinates` from `@dnd-kit/sortable` (same configuration as `src\components\tasks\TaskList.tsx:84-87`).
- Produces: `DndContext` receives a `sensors` prop. Task 3 adds an `accessibility` prop to the same `DndContext` element.

- [ ] **Step 1: Update the test-file mocks and write the failing test**

In `src\components\projects\KanbanBoard.test.tsx`, replace the mock setup at the top of the file (lines 7-23: the `let capturedOnDragEnd ...` line and the three `vi.mock(...)` blocks) with:

```tsx
let capturedOnDragEnd: ((event: any) => void) | null = null;
let capturedDndProps: any = null;
vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useDroppable: vi.fn(() => ({ setNodeRef: vi.fn(), isOver: false })),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  DndContext: (props: any) => {
    capturedDndProps = props;
    capturedOnDragEnd = props.onDragEnd;
    return <>{props.children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: null, isDragging: false })),
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn(() => "") } },
}));
```

Change the existing `beforeEach` inside `describe("KanbanBoard", ...)` to also reset the new capture:

```tsx
  beforeEach(() => { capturedOnDragEnd = null; capturedDndProps = null; });
```

Add inside `describe("KanbanBoard", ...)`:

```tsx
  it("guards drags with a 6px pointer activation distance and a keyboard sensor", () => {
    render(
      <KanbanBoard tasks={sampleTasks} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );
    expect(capturedDndProps.sensors).toHaveLength(2);
    expect(capturedDndProps.sensors[0].options).toEqual({ activationConstraint: { distance: 6 } });
  });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: new test FAILS (`capturedDndProps.sensors` is undefined); pre-existing tests PASS.

- [ ] **Step 3: Implement**

In `src\components\projects\KanbanBoard.tsx`, replace the two dnd-kit import lines (lines 1-2) with:

```tsx
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
```

Inside the `KanbanBoard` function, directly before `const handleDragEnd = ...`, add:

```tsx
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
```

Change the `<DndContext ...>` opening tag to:

```tsx
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: ALL PASS.

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/projects/KanbanBoard.tsx src/components/projects/KanbanBoard.test.tsx
rtk git commit -m "fix(projects): kanban drag activation distance and keyboard sensor"
```

---

### Task 3: Screen-reader announcements with task and column names

**Files:**
- Modify: `src\components\projects\KanbanBoard.tsx` (the `KanbanBoard` function)
- Modify: `src\components\projects\KanbanBoard.test.tsx`

**Interfaces:**
- Consumes: `resolveKanbanStatus` (already exported from this file), `COLUMNS` constant, `Announcements` type from `@dnd-kit/core`.
- Produces: `DndContext` receives `accessibility={{ announcements }}` where each callback returns a sentence naming the task title and destination column label.

- [ ] **Step 1: Write the failing test**

Add inside `describe("KanbanBoard", ...)` in `src\components\projects\KanbanBoard.test.tsx`:

```tsx
  it("announces drag state with task and column names", () => {
    render(
      <KanbanBoard tasks={sampleTasks} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );
    const a = capturedDndProps.accessibility.announcements;
    expect(a.onDragStart({ active: { id: 1 } })).toBe("Picked up Task A.");
    expect(a.onDragOver({ active: { id: 1 }, over: { id: "done" } })).toBe("Task A is over Done.");
    expect(a.onDragEnd({ active: { id: 1 }, over: { id: "done" } })).toBe("Task A was dropped in Done.");
    expect(a.onDragEnd({ active: { id: 1 }, over: null })).toBe("Task A was dropped.");
    expect(a.onDragCancel({ active: { id: 1 } })).toBe("Dragging Task A was cancelled.");
  });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: new test FAILS (`capturedDndProps.accessibility` is undefined); rest PASS.

- [ ] **Step 3: Implement**

In `src\components\projects\KanbanBoard.tsx`:

Extend the `@dnd-kit/core` import with the `Announcements` type:

```tsx
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useDroppable, useSensor, useSensors, type Announcements, type DragEndEvent } from "@dnd-kit/core";
```

Inside the `KanbanBoard` function, directly after the `const sensors = ...` block from Task 2, add:

```tsx
  const taskTitle = (id: number | string) =>
    tasks.find((t) => t.id === Number(id))?.title ?? "task";
  const columnLabelFor = (overId: number | string) => {
    const status = resolveKanbanStatus(overId, tasks);
    return COLUMNS.find((c) => c.id === status)?.label ?? null;
  };
  const announcements: Announcements = {
    onDragStart({ active }) {
      return `Picked up ${taskTitle(active.id)}.`;
    },
    onDragOver({ active, over }) {
      const label = over ? columnLabelFor(over.id) : null;
      return label
        ? `${taskTitle(active.id)} is over ${label}.`
        : `${taskTitle(active.id)} is not over a column.`;
    },
    onDragEnd({ active, over }) {
      const label = over ? columnLabelFor(over.id) : null;
      return label
        ? `${taskTitle(active.id)} was dropped in ${label}.`
        : `${taskTitle(active.id)} was dropped.`;
    },
    onDragCancel({ active }) {
      return `Dragging ${taskTitle(active.id)} was cancelled.`;
    },
  };
```

Change the `<DndContext ...>` opening tag to:

```tsx
      <DndContext sensors={sensors} accessibility={{ announcements }} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: ALL PASS.

- [ ] **Step 5: Type-check, full check, commit**

Run: `rtk npx tsc --noEmit`
Expected: no errors. (If `Announcements` is reported as not exported by `@dnd-kit/core`, replace `type Announcements` in the import with a local type: `type Announcements = NonNullable<NonNullable<React.ComponentProps<typeof DndContext>["accessibility"]>["announcements"]>;` — but with @dnd-kit/core ^6.3.1 the named export exists.)

Run: `rtk npm run test:run`
Expected: full suite PASS.

```bash
rtk git add src/components/projects/KanbanBoard.tsx src/components/projects/KanbanBoard.test.tsx
rtk git commit -m "feat(projects): named screen-reader announcements for kanban drag"
```
