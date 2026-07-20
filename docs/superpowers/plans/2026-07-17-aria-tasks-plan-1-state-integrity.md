# Plan 1 — Tasks State Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Tasks surface tell the truth at every state: forms always match the selected task, empty results contain no dead groups, Today filtering cannot claim an unsupported combination, and completed work no longer looks overdue.

**Architecture:** Keep state ownership in `TasksView` and `TaskForm`; do not introduce a store or new dependency. Centralize conversion from `Task` to form-local fields in one pure helper, reset all local fields whenever `initialTask` changes, and make filter semantics explicit at the parent boundary. This plan must land before Plans 2–4.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2, Testing Library, Tailwind CSS 4, Tauri 2.

## Global Constraints

- Work only in the Tasks surface files listed by each task.
- Preserve the shipped Aria tokens and typography from `DESIGN.md`; do not hardcode colors.
- Add no package dependency.
- Follow TDD: write the named failing test, observe the expected failure, then implement only enough to pass.
- Prefix every shell command with `rtk`, including every command in a chain.
- Stage only files named by the current task. The worktree contains unrelated user changes; never use `git add .`, `git reset`, `git checkout --`, or `git clean`.
- Keep all existing task creation, editing, reminder, recurrence, deletion, deep-link, and completion behavior working.
- Do not begin Plan 2 until every verification step in this plan passes.

---

## File Structure

- Modify `src/components/tasks/TaskForm.tsx`: own complete task-to-form conversion and prop-change reset.
- Modify `src/components/tasks/TaskForm.test.tsx`: prove every field resets and reminder/recurrence edits participate in discard protection.
- Modify `src/views/TasksView.tsx`: make filter changes truthful and suppress empty task groups.
- Modify `src/views/TasksView.test.tsx`: prove empty and filter combinations.
- Modify `src/components/tasks/TaskFilter.tsx`: disable Today filtering for Completed.
- Modify `src/components/tasks/TaskFilter.test.tsx`: prove the disabled state.
- Modify `src/components/tasks/TaskItem.tsx`: remove overdue warning semantics from completed tasks.
- Modify `src/components/tasks/TaskItem.test.tsx`: prove completed overdue dates are neutral.

### Task 1: Reset every TaskForm field when the selected task changes

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/tasks/TaskForm.test.tsx`

**Interfaces:**
- Consumes: `Task`, `utcIsoToLocalFields`, existing `TaskFormProps`.
- Produces: private `taskFormDefaults(initialTask)` returning all controlled form values; no exported API change.

- [ ] **Step 1: Add one reusable complete Task fixture helper to the test file**

Add this immediately below the imports in `src/components/tasks/TaskForm.test.tsx`:

```ts
function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 1,
    title: "Existing task",
    notes: "",
    due_date: null,
    due_time: null,
    completed: 0,
    completed_at: null,
    created_at: "2026-07-14T00:00:00Z",
    project_id: null,
    goal_id: null,
    reminder_at: null,
    reminder_sent: 0,
    recurrence_rule: null,
    tags: "[]",
    sort_order: 0,
    kanban_status: "todo",
    recurrence_source_task_id: null,
    ...overrides,
  };
}
```

Replace the two hand-written full `Task` objects already in this test file with `makeTask(...)`. Preserve the differing fields (`reminder_at`, IDs, and dates) in each call.

- [ ] **Step 2: Write a failing full-reset test**

Append this test inside `describe("TaskForm", ...)`:

```ts
it("resets every controlled field when initialTask changes and when creation starts", () => {
  const first = makeTask({
    id: 1,
    title: "First task",
    notes: "First notes",
    due_date: "2026-07-20",
    due_time: "13:30",
    project_id: 2,
    goal_id: 4,
    reminder_at: "2026-07-19T13:00:00.000Z",
    recurrence_rule: '{"type":"weekly","interval":2}',
    tags: '["focus"]',
  });
  const second = makeTask({
    id: 2,
    title: "Second task",
    notes: "Second notes",
  });

  const props = {
    projects: [{ id: 2, name: "Accessibility" }],
    goals: [{ id: 4, title: "Ship Aria" }],
    tagSuggestions: ["focus"],
    onSave: vi.fn(),
    onCancel: vi.fn(),
  };
  const { rerender } = render(<TaskForm {...props} initialTask={first} />);

  expect(screen.getByLabelText("Task title")).toHaveValue("First task");
  expect(screen.getByLabelText("Notes")).toHaveValue("First notes");
  expect(screen.getByLabelText("Due date")).toHaveValue("2026-07-20");
  expect(screen.getByLabelText("Due time")).toHaveValue("13:30");
  expect(screen.getByLabelText("Project")).toHaveValue("2");
  expect(screen.getByLabelText("Goal")).toHaveValue("4");
  expect(screen.getByRole("button", { name: "Remove tag focus" })).toBeInTheDocument();
  expect(screen.getByLabelText("Repeat")).toHaveValue("weekly");
  expect(screen.getByLabelText("Repeat interval")).toHaveValue(2);

  rerender(<TaskForm {...props} initialTask={second} />);

  expect(screen.getByLabelText("Task title")).toHaveValue("Second task");
  expect(screen.getByLabelText("Notes")).toHaveValue("Second notes");
  expect(screen.getByLabelText("Due date")).toHaveValue("");
  expect(screen.getByLabelText("Due time")).toHaveValue("");
  expect(screen.getByLabelText("Project")).toHaveValue("");
  expect(screen.getByLabelText("Goal")).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Remove tag focus" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("Reminder date")).toHaveValue("");
  expect(screen.getByLabelText("Reminder time")).toHaveValue("");
  expect(screen.getByLabelText("Repeat")).toHaveValue("none");
  expect(screen.queryByLabelText("Repeat interval")).not.toBeInTheDocument();

  rerender(<TaskForm {...props} />);
  expect(screen.getByRole("form", { name: "Create task" })).toBeInTheDocument();
  expect(screen.getByLabelText("Task title")).toHaveValue("");
  expect(screen.getByLabelText("Notes")).toHaveValue("");
});
```

- [ ] **Step 3: Write failing dirty-state tests for reminder and recurrence fields**

Append these tests:

```ts
it("protects reminder-only edits from accidental discard", () => {
  renderTaskForm();
  fireEvent.change(screen.getByLabelText("Reminder date"), {
    target: { value: "2026-07-20" },
  });
  fireEvent.keyDown(screen.getByLabelText("Reminder date"), { key: "Escape" });
  expect(screen.getByText("Discard changes?")).toBeInTheDocument();
});

it("protects recurrence-only edits from accidental discard", () => {
  renderTaskForm();
  fireEvent.change(screen.getByLabelText("Repeat"), {
    target: { value: "weekly" },
  });
  fireEvent.keyDown(screen.getByLabelText("Repeat"), { key: "Escape" });
  expect(screen.getByText("Discard changes?")).toBeInTheDocument();
});
```

- [ ] **Step 4: Run the focused tests and verify the failures**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: the reset test FAILS because title/notes/date/project/goal/tags remain from the first task; the reminder-only and recurrence-only tests FAIL because those fields are absent from the dirty snapshot.

- [ ] **Step 5: Add one task-to-form conversion helper**

Insert this above `export function TaskForm` in `src/components/tasks/TaskForm.tsx`:

```ts
type RecurrenceType = "none" | "daily" | "weekly" | "monthly";

interface TaskFormDefaults {
  title: string;
  notes: string;
  dueDate: string;
  dueTime: string;
  projectId: string;
  goalId: string;
  reminderDate: string;
  reminderTime: string;
  tags: string[];
  recurrenceType: RecurrenceType;
  recurrenceInterval: string;
}

function parseTaskTags(task: Task | null | undefined): string[] {
  if (!task) return [];
  try {
    const parsed: unknown = JSON.parse(task.tags);
    return Array.isArray(parsed) && parsed.every((tag) => typeof tag === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function parseTaskRecurrence(
  task: Task | null | undefined,
): Pick<TaskFormDefaults, "recurrenceType" | "recurrenceInterval"> {
  if (!task?.recurrence_rule) {
    return { recurrenceType: "none", recurrenceInterval: "1" };
  }
  try {
    const parsed = JSON.parse(task.recurrence_rule) as {
      type?: unknown;
      interval?: unknown;
    };
    const recurrenceType =
      parsed.type === "daily" ||
      parsed.type === "weekly" ||
      parsed.type === "monthly"
        ? parsed.type
        : "none";
    const recurrenceInterval =
      typeof parsed.interval === "number" && parsed.interval >= 1
        ? String(parsed.interval)
        : "1";
    return { recurrenceType, recurrenceInterval };
  } catch {
    return { recurrenceType: "none", recurrenceInterval: "1" };
  }
}

function taskFormDefaults(task: Task | null | undefined): TaskFormDefaults {
  const reminder = task?.reminder_at
    ? utcIsoToLocalFields(task.reminder_at)
    : { date: "", time: "" };
  const recurrence = parseTaskRecurrence(task);
  return {
    title: task?.title ?? "",
    notes: task?.notes ?? "",
    dueDate: task?.due_date ?? "",
    dueTime: task?.due_time ?? "",
    projectId: task?.project_id?.toString() ?? "",
    goalId: task?.goal_id?.toString() ?? "",
    reminderDate: reminder.date,
    reminderTime: reminder.time,
    tags: parseTaskTags(task),
    ...recurrence,
  };
}
```

- [ ] **Step 6: Replace fragmented initialization and the partial effect**

At the start of `TaskForm`, immediately before the first `useState`, add:

```ts
const defaults = taskFormDefaults(initialTask);
```

Replace all form state initializers with:

```ts
const [title, setTitle] = useState(defaults.title);
const [notes, setNotes] = useState(defaults.notes);
const [dueDate, setDueDate] = useState(defaults.dueDate);
const [dueTime, setDueTime] = useState(defaults.dueTime);
const [projectId, setProjectId] = useState(defaults.projectId);
const [goalId, setGoalId] = useState(defaults.goalId);
const [reminderDate, setReminderDate] = useState(defaults.reminderDate);
const [reminderTime, setReminderTime] = useState(defaults.reminderTime);
const [tags, setTags] = useState<string[]>(defaults.tags);
const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
  defaults.recurrenceType,
);
const [recurrenceInterval, setRecurrenceInterval] = useState(
  defaults.recurrenceInterval,
);
```

Replace the existing `initialSnapshot`, `currentSnapshot`, and `useEffect` blocks with:

```ts
const initialSnapshot = taskFormDefaults(initialTask);
const currentSnapshot: TaskFormDefaults = {
  title,
  notes,
  dueDate,
  dueTime,
  projectId,
  goalId,
  reminderDate,
  reminderTime,
  tags,
  recurrenceType,
  recurrenceInterval,
};
const dirty = JSON.stringify(currentSnapshot) !== JSON.stringify(initialSnapshot);
const { requestDiscard, discardDialog } = useDiscardConfirmation({
  dirty,
  onDiscard: onCancel,
});

useEffect(() => {
  const next = taskFormDefaults(initialTask);
  setTitle(next.title);
  setNotes(next.notes);
  setDueDate(next.dueDate);
  setDueTime(next.dueTime);
  setProjectId(next.projectId);
  setGoalId(next.goalId);
  setReminderDate(next.reminderDate);
  setReminderTime(next.reminderTime);
  setTags(next.tags);
  setRecurrenceType(next.recurrenceType);
  setRecurrenceInterval(next.recurrenceInterval);
}, [initialTask]);
```

Delete the old effect that only sets reminder and recurrence when values exist. In the recurrence select change handler, replace the repeated union cast with `event.target.value as RecurrenceType`.

- [ ] **Step 7: Run TaskForm tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: PASS. React must print no controlled/uncontrolled input warning.

- [ ] **Step 8: Commit TaskForm integrity**

Run:

```powershell
rtk git add src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: reset task form state completely"
```

Expected: one commit containing only the two listed files.

### Task 2: Make empty and Today-filter states truthful

**Files:**
- Modify: `src/views/TasksView.tsx`
- Modify: `src/views/TasksView.test.tsx`
- Modify: `src/components/tasks/TaskFilter.tsx`
- Modify: `src/components/tasks/TaskFilter.test.tsx`

**Interfaces:**
- Consumes: existing `FilterStatus` and controlled `showTodayOnly` state.
- Produces: Completed always clears and disables Today-only; zero tasks produce only `EmptyState`, never an empty group card.

- [ ] **Step 1: Make the TasksView test double expose Today-only state**

Replace the `TaskFilter` mock in `src/views/TasksView.test.tsx` with:

```tsx
vi.mock("../components/tasks/TaskFilter", () => ({
  TaskFilter: ({
    status,
    onStatusChange,
    showTodayOnly,
    onToggleTodayOnly,
  }: any) => (
    <div>
      <button onClick={() => onStatusChange("all")} aria-pressed={status === "all"}>
        All
      </button>
      <button onClick={() => onStatusChange("active")} aria-pressed={status === "active"}>
        Active
      </button>
      <button
        onClick={() => onStatusChange("completed")}
        aria-pressed={status === "completed"}
      >
        Completed
      </button>
      <label>
        <input
          type="checkbox"
          checked={showTodayOnly}
          disabled={status === "completed"}
          onChange={(event) => onToggleTodayOnly(event.target.checked)}
        />
        Today only
      </label>
    </div>
  ),
}));
```

- [ ] **Step 2: Add failing TasksView tests**

Append inside `describe("TasksView filter and repeat navigation", ...)`:

```ts
it("clears and disables Today only when Completed is selected", async () => {
  vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([]);
  vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
  vi.mocked(tasksRepo.getCompletedTasks).mockResolvedValue([]);
  render(<TasksView />);

  const todayOnly = await screen.findByRole("checkbox", { name: "Today only" });
  fireEvent.click(todayOnly);
  await waitFor(() => expect(tasksRepo.getTodaysTasks).toHaveBeenCalled());
  expect(todayOnly).toBeChecked();

  fireEvent.click(screen.getByRole("button", { name: "Completed" }));
  await waitFor(() => expect(tasksRepo.getCompletedTasks).toHaveBeenCalled());
  expect(todayOnly).not.toBeChecked();
  expect(todayOnly).toBeDisabled();
});

it("shows only the empty state when a filter has no tasks", async () => {
  vi.mocked(tasksRepo.getCompletedTasks).mockResolvedValue([]);
  render(<TasksView />);

  fireEvent.click(screen.getByRole("button", { name: "Completed" }));

  expect(await screen.findByText("Nothing completed yet")).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Completed" }),
  ).not.toBeInTheDocument();
});
```

- [ ] **Step 3: Add a failing TaskFilter disabled-state test**

Append inside `describe("TaskFilter", ...)` in `src/components/tasks/TaskFilter.test.tsx`:

```ts
it("disables Today only for the Completed status", () => {
  render(
    <TaskFilter
      status="completed"
      onStatusChange={vi.fn()}
      projectId=""
      onProjectChange={vi.fn()}
      projects={[]}
      showTodayOnly={false}
      onToggleTodayOnly={vi.fn()}
    />,
  );

  expect(screen.getByRole("checkbox", { name: "Today only" })).toBeDisabled();
});
```

- [ ] **Step 4: Run the focused tests and verify failures**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: the Today-only test FAILS because the state remains checked; the empty-state test FAILS because an empty Completed heading/card renders; the filter test FAILS because the checkbox is enabled.

- [ ] **Step 5: Implement truthful parent filter behavior**

Add this function immediately before `handleToggleComplete` in `src/views/TasksView.tsx`:

```ts
const handleFilterStatusChange = (nextStatus: FilterStatus) => {
  setFilterStatus(nextStatus);
  if (nextStatus === "completed") {
    setShowTodayOnly(false);
  }
};
```

Change the `TaskFilter` prop from:

```tsx
status={filterStatus} onStatusChange={setFilterStatus}
```

to:

```tsx
status={filterStatus} onStatusChange={handleFilterStatusChange}
```

Replace the final two group branches with:

```ts
} else if (filterStatus === "completed" && tasks.length > 0) {
  groups.push({ label: "Completed", tasks });
} else if (tasks.length > 0) {
  groups.push({ label: "All tasks", tasks });
}
```

- [ ] **Step 6: Disable Today-only inside the real filter**

In `src/components/tasks/TaskFilter.tsx`, add after `statusOptions`:

```ts
const todayOnlyDisabled = status === "completed";
```

Add this prop to the Today checkbox:

```tsx
disabled={todayOnlyDisabled}
```

Do not hide the control. A disabled visible control explains that Today-only exists but is unavailable in Completed.

- [ ] **Step 7: Run view and filter tests**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit truthful filters and empty states**

Run:

```powershell
rtk git add src/views/TasksView.tsx src/views/TasksView.test.tsx src/components/tasks/TaskFilter.tsx src/components/tasks/TaskFilter.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: make task filters and empty states truthful"
```

### Task 3: Neutralize overdue styling after completion

**Files:**
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/tasks/TaskItem.test.tsx`

**Interfaces:**
- Consumes: existing `isCompleted` and `dueInfo.isOverdue`.
- Produces: warning color only when a task is both overdue and incomplete.

- [ ] **Step 1: Add the failing semantic-color test**

Inside the existing `describe("local date handling", ...)` block, append:

```ts
it("renders a completed overdue date as neutral instead of warning", () => {
  render(
    <TaskItem
      task={{
        ...task,
        completed: 1,
        completed_at: "2026-07-15T20:00:00Z",
        due_date: "2026-07-14",
      }}
      onToggleComplete={vi.fn()}
      onClick={vi.fn()}
    />,
  );

  const dueLabel = screen.getByText("Jul 14");
  expect(dueLabel).toHaveClass("text-text-tertiary");
  expect(dueLabel).not.toHaveClass("text-warning");
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskItem.test.tsx
```

Expected: FAIL because the completed date still has `text-warning`.

- [ ] **Step 3: Gate warning styling by completion**

In `src/components/tasks/TaskItem.tsx`, replace:

```tsx
dueInfo.isOverdue ? "text-warning" : "text-text-tertiary"
```

with:

```tsx
dueInfo.isOverdue && !isCompleted ? "text-warning" : "text-text-tertiary"
```

- [ ] **Step 4: Run TaskItem tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskItem.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit completed-state semantics**

Run:

```powershell
rtk git add src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: neutralize completed task due dates"
```

### Task 4: Plan 1 verification

**Files:**
- Verify only.

**Interfaces:**
- Consumes: Tasks state-integrity changes from Tasks 1–3.
- Produces: green correctness baseline required by Plan 2.

- [ ] **Step 1: Run all focused Tasks tests**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/tasks/TaskForm.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TaskItem.test.tsx
```

Expected: all four test files PASS.

- [ ] **Step 2: Run build and UI contracts**

Run each command separately:

```powershell
rtk npm run build
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: all commands exit 0. Fix only failures caused by files modified in this plan.

- [ ] **Step 3: Confirm scope**

Run:

```powershell
rtk git status --short
rtk git log --oneline -3
```

Expected:

- Unrelated pre-existing dirty files remain untouched.
- The latest three commits are, in order: `fix: reset task form state completely`, `fix: make task filters and empty states truthful`, `fix: neutralize completed task due dates`.
- Do not create a verification-only commit.
