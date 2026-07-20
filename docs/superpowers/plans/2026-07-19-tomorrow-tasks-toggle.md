# Tomorrow's Tasks Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a segmented toggle (**Today** | **Tomorrow**) to the main tasks card in `HomeView.tsx`, enabling users to view and add tasks scheduled for tomorrow.

**Architecture:** Add `getTomorrowsTasks()` to the tasks repository, enhance `QuickTaskInput` to support customizable `dueDate` and `placeholder` props, and add an `activeTab` state with a segmented toggle pill control in `HomeView.tsx`.

**Tech Stack:** React 18, TypeScript 5, Vitest, Testing Library, Tailwind CSS (via theme CSS variables).

---

### Task 1: Repository Support for Tomorrow's Tasks

**Files:**
- Modify: `src/db/repositories/tasks.ts`
- Modify: `src/db/repositories/tasks.test.ts`

- [ ] **Step 1: Write the failing test for `getTomorrowsTasks`**

In `src/db/repositories/tasks.test.ts`, add the test:

```typescript
it("getTomorrowsTasks returns incomplete tasks with due_date = tomorrow", async () => {
  const { mockSelect } = await import("../../test/mocks/tauri-sql");
  mockSelect.mockResolvedValue([{ id: 10, title: "Tomorrow Task", completed: 0 }]);
  const result = await getTomorrowsTasks();
  expect(result).toHaveLength(1);
  expect(mockSelect).toHaveBeenCalledWith(
    expect.stringContaining("WHERE due_date = $1 AND completed = 0"),
    expect.any(Array),
  );
});
```

Don't forget to add `getTomorrowsTasks` to the imports at top of `src/db/repositories/tasks.test.ts`.

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk vitest run src/db/repositories/tasks.test.ts`
Expected: FAIL ("getTomorrowsTasks is not defined" or import error).

- [ ] **Step 3: Implement `getTomorrowsTasks`**

In `src/db/repositories/tasks.ts`, import `addLocalDays` from `../../lib/dateTime` and add:

```typescript
export async function getTomorrowsTasks(): Promise<Task[]> {
  const db = await getDb();
  const tomorrow = formatLocalDateKey(addLocalDays(new Date(), 1));
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date = $1 AND completed = 0 ORDER BY sort_order",
    [tomorrow],
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk vitest run src/db/repositories/tasks.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit checkpoint**

```bash
rtk git add src/db/repositories/tasks.ts src/db/repositories/tasks.test.ts
rtk git commit -m "feat(tasks): add getTomorrowsTasks repository query"
```

---

### Task 2: Enhance `QuickTaskInput` for Custom Due Dates & Placeholders

**Files:**
- Modify: `src/components/home/QuickTaskInput.tsx`
- Modify: `src/components/home/QuickTaskInput.test.tsx`

- [ ] **Step 1: Write failing tests for `dueDate` and `placeholder` props in `QuickTaskInput.test.tsx`**

In `src/components/home/QuickTaskInput.test.tsx`, add a test case:

```typescript
it("uses custom placeholder and custom due date when provided", async () => {
  const { mockExecute } = await import("../../test/mocks/tauri-sql");
  mockExecute.mockResolvedValue({ lastInsertId: 99 });
  const onCreated = vi.fn();

  render(
    <QuickTaskInput
      onCreated={onCreated}
      dueDate="2026-07-21"
      placeholder="Add a task due tomorrow"
    />
  );

  const input = screen.getByPlaceholderText("Add a task due tomorrow");
  expect(input).toBeInTheDocument();

  fireEvent.change(input, { target: { value: "Prepare report" } });
  fireEvent.click(screen.getByRole("button", { name: /add task/i }));

  await waitFor(() => {
    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO tasks"),
      expect.arrayContaining(["Prepare report", "", "2026-07-21"]),
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk vitest run src/components/home/QuickTaskInput.test.tsx`
Expected: FAIL (Cannot find placeholder "Add a task due tomorrow").

- [ ] **Step 3: Update `QuickTaskInput.tsx` implementation**

In `src/components/home/QuickTaskInput.tsx`:

```typescript
export interface QuickTaskInputProps {
  onCreated: () => void | Promise<void>;
  dueDate?: string;
  placeholder?: string;
}

export function QuickTaskInput({
  onCreated,
  dueDate,
  placeholder = "Add a task due today",
}: QuickTaskInputProps) {
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;

    const input: TaskInput = {
      title: trimmedTitle,
      notes: "",
      due_date: dueDate ?? formatLocalDateKey(),
      due_time: null,
      project_id: null,
      goal_id: null,
      reminder_at: null,
      recurrence_rule: null,
      tags: "[]",
    };

    setSubmitting(true);
    setError(null);
    try {
      await tasksRepo.createTask(input);
      setTitle("");
      await onCreated();
    } catch {
      setError("Couldn't add task. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="mb-4" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="quick-task-title">
        Quick task title
      </label>
      <div className="flex gap-2">
        <input
          id="quick-task-title"
          type="text"
          value={title}
          disabled={submitting}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-input border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-tertiary"
        />
        <Button type="submit" disabled={!title.trim() || submitting}>
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {submitting ? "Adding\u2026" : "Add task"}
        </Button>
      </div>
      <p
        aria-live="polite"
        role={error ? "alert" : undefined}
        className="mt-2 min-h-4 text-xs text-danger"
      >
        {error ?? ""}
      </p>
    </form>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk vitest run src/components/home/QuickTaskInput.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit checkpoint**

```bash
rtk git add src/components/home/QuickTaskInput.tsx src/components/home/QuickTaskInput.test.tsx
rtk git commit -m "feat(home): support custom dueDate and placeholder in QuickTaskInput"
```

---

### Task 3: Implement Segmented Toggle & Tomorrow Tab in `HomeView`

**Files:**
- Modify: `src/views/HomeView.tsx`
- Modify: `src/views/HomeView.test.tsx`

- [ ] **Step 1: Write failing tests for Tomorrow tab toggle in `HomeView.test.tsx`**

In `src/views/HomeView.test.tsx`, add test cases for:
1. Rendering the segmented toggle (`Today` and `Tomorrow` tabs).
2. Clicking `Tomorrow` tab switches card title to `"Tomorrow's tasks"` and shows tomorrow's tasks.
3. Passing tomorrow's due date to `QuickTaskInput`.

```typescript
it("renders Today/Tomorrow segmented toggle and switches view when clicked", async () => {
  const mockToday = [{ id: 1, title: "Today task", completed: 0 }];
  const mockTomorrow = [{ id: 2, title: "Tomorrow task", completed: 0 }];
  vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue(mockToday as any);
  vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
  vi.mocked(tasksRepo.getTomorrowsTasks).mockResolvedValue(mockTomorrow as any);

  render(
    <HomeView
      onOpenNote={vi.fn()}
      onOpenTask={vi.fn()}
      onOpenTasks={vi.fn()}
      onOpenGoal={vi.fn()}
    />
  );

  await waitFor(() => {
    expect(screen.getByText("Today task")).toBeInTheDocument();
  });

  const tomorrowTab = screen.getByRole("tab", { name: "Tomorrow" });
  expect(tomorrowTab).toBeInTheDocument();
  expect(tomorrowTab).toHaveAttribute("aria-selected", "false");

  fireEvent.click(tomorrowTab);

  await waitFor(() => {
    expect(screen.getByRole("heading", { name: "Tomorrow's tasks" })).toBeInTheDocument();
    expect(screen.getByText("Tomorrow task")).toBeInTheDocument();
    expect(tomorrowTab).toHaveAttribute("aria-selected", "true");
  });
});
```

Ensure `getTomorrowsTasks` is included in `vi.mock("../db/repositories/tasks")` in `src/views/HomeView.test.tsx`.

- [ ] **Step 2: Run test to verify it fails**

Run: `rtk vitest run src/views/HomeView.test.tsx`
Expected: FAIL (Cannot find role "tab" with name "Tomorrow").

- [ ] **Step 3: Implement Segmented Toggle & Tomorrow Tasks in `HomeView.tsx`**

In `src/views/HomeView.tsx`:
1. Import `addLocalDays` from `../lib/dateTime`.
2. Add `const [tomorrowsTasks, setTomorrowsTasks] = useState<Task[]>([]);`
3. Add `const [activeTab, setActiveTab] = useState<"today" | "tomorrow">("today");`
4. Update `loadTasks()`:
   ```typescript
   const [today, overdue, tomorrow] = await Promise.all([
     tasksRepo.getTodaysTasks(),
     tasksRepo.getOverdueTasks(),
     tasksRepo.getTomorrowsTasks(),
   ]);
   setTodaysTasks(today);
   setOverdueTasks(overdue);
   setTomorrowsTasks(tomorrow);
   ```
5. In the CardHeader of the Tasks card:
   - Render title: `activeTab === "today" ? "Today's tasks" : "Tomorrow's tasks"`
   - Add segmented control:
     ```tsx
     <div
       role="tablist"
       aria-label="Task timeline view"
       className="inline-flex rounded-button border border-border bg-bg p-0.5"
     >
       <button
         type="button"
         role="tab"
         aria-selected={activeTab === "today"}
         onClick={() => setActiveTab("today")}
         className={`rounded-button px-2.5 py-1 text-xs font-medium transition-colors duration-200 pressable ${
           activeTab === "today"
             ? "bg-accent text-accent-foreground shadow-lift font-semibold"
             : "text-text-secondary hover:text-text"
         }`}
       >
         Today
       </button>
       <button
         type="button"
         role="tab"
         aria-selected={activeTab === "tomorrow"}
         onClick={() => setActiveTab("tomorrow")}
         className={`rounded-button px-2.5 py-1 text-xs font-medium transition-colors duration-200 pressable ${
           activeTab === "tomorrow"
             ? "bg-accent text-accent-foreground shadow-lift font-semibold"
             : "text-text-secondary hover:text-text"
         }`}
       >
         Tomorrow
       </button>
     </div>
     ```
6. In task list rendering:
   - If `activeTab === "today"`, render overdue tasks + today's tasks.
   - If `activeTab === "tomorrow"`, render tomorrow's tasks.
7. Update `QuickTaskInput` props:
   ```tsx
   <QuickTaskInput
     onCreated={() => loadTasks(false)}
     dueDate={
       activeTab === "tomorrow"
         ? formatLocalDateKey(addLocalDays(new Date(), 1))
         : undefined
     }
     placeholder={
       activeTab === "today"
         ? "Add a task due today"
         : "Add a task due tomorrow"
     }
   />
   ```
8. Update empty state copy when `activeTab === "tomorrow"`:
   - Header: `"Looking ahead"`
   - Description: `"No tasks scheduled for tomorrow. Add one below or leave the space open."`

- [ ] **Step 4: Run test to verify it passes**

Run: `rtk vitest run src/views/HomeView.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit checkpoint**

```bash
rtk git add src/views/HomeView.tsx src/views/HomeView.test.tsx
rtk git commit -m "feat(home): add Tomorrow's tasks segmented toggle and view switch"
```

---

### Task 4: Full Verification Suite

- [ ] **Step 1: Run complete check suite**

Run: `rtk npm run check`
Expected: Everything passes clean (0 TypeScript errors, 0 test failures, 100% token/contrast/motion/identity check pass).
