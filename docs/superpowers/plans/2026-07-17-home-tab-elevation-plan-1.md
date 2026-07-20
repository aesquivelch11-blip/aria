# Plan 1: Home Tab Hierarchy, Stability, and Beauty Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Aria's Home tab into a calm, urgency-led daily workspace with one dominant next action, stable local feedback, truthful failure states, direct continuation into tasks/goals/notes, lighter visual composition, and responsive ordering that remains useful at the Tauri minimum window.

**Architecture:** Preserve the greeting and daily-focus ritual. Make the task surface the single elevated anchor, keep task mutations local, and let Calendar, Daily Check-in, Goals, Reminders, and Recent Notes own their loading/error states. Existing App pending-target contracts provide deep links; supporting widgets become open, divided lists instead of nested bordered cards.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Lucide React, Vitest 2, Testing Library, Tauri 2. Repository root: `C:\Users\aesqu\projects\Life-tracker`. Shell: PowerShell.

## Global Constraints

- Run every command from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every shell command with `rtk`, including every segment of a chained command.
- The worktree is already dirty. Never stage, revert, or rewrite unrelated changes. Before every commit, inspect `rtk git diff --cached --check` and `rtk git diff --cached -- <task-files>`.
- Preserve the existing graphite/sage palette and all semantic color tokens in `src/index.css`. Do not add raw hex values, gradients, glass, decorative shadows, or new color roles.
- Preserve Bricolage Grotesque as product UI voice and Crimson Pro only for the Home greeting/focus emotional beat.
- Preserve the `desk:` breakpoint at `68rem`, the 1200x800 default Tauri window, and the 800x600 minimum.
- Do not add dependencies, database migrations, new repositories, calendar features, task filters, bulk actions, or new settings.
- Do not add whole-view entrance motion, animation delays, `transition-all`, or new motion durations/easings.
- Every new animation must use the existing motion vocabulary and remain covered by the existing reduced-motion block.
- Every interactive element must have a visible hover state, the global focus-visible outline, and `pressable` feedback unless disabled.
- Keep Quick Task constrained to tasks due today. Do not add due-date/project/goal controls to Home.
- Use TDD: add a failing test, verify the intended failure, implement the minimum behavior, rerun the focused test, then commit.
- Focused test command: `rtk npx vitest run <test-files>`.
- Final gate: `rtk npm run check`. Expected: build, contrast, UI-pattern, motion-contract, and complete Vitest suite all exit `0`.

## File Map

- `src/components/tasks/TaskItem.tsx`: exposes pending state and overdue metadata in compact Home rows.
- `src/components/home/RecentNotesCard.tsx`: owns Recent Notes visibility, loading, retry, preview context, and note navigation.
- `src/components/home/GoalPulse.tsx`: owns Goals loading/retry and goal-level continuation.
- `src/components/reminders/ReminderIndicator.tsx`: owns visibility, loading/retry, and task-level continuation.
- `src/components/goals/DailyCheckInCard.tsx`: owns stable optimistic A/B/C logging, errors, status, and progressive disclosure.
- `src/components/calendar/CalendarEventList.tsx`: supports a Home-specific heading/surface and divided event rows without changing Calendar tab defaults.
- `src/views/HomeView.tsx`: composes the final hierarchy, task-local mutation state, responsive columns, and existing widget contracts.
- `src/App.tsx`: routes exact Home task/goal selections through existing `pendingTaskId` and `pendingGoalTarget` state.
- `DESIGN.md`: records the shipped Home contract after implementation passes.

## Required Task Order

Execute by task number, never by physical section position:

1. Task 1 — TaskItem urgency/pending contract.
2. Task 2 — isolated Recent Notes state.
3. Task 3 — actionable Goals and Reminders.
4. Task 4 — stable Daily check-in.
5. Task 5 — lighter Schedule presentation.
6. Task 6 — integrated Home/App composition and routing.
7. Task 7 — documentation and release verification.

Each task must end with its focused tests passing before the next task begins.

---

### Task 1: Make compact Home task rows truthful and mutation-safe

**Files:**
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/tasks/TaskItem.test.tsx`

**Interfaces:**
- Consumes: existing `Task`, `onToggleComplete(id)`, `onClick(task)`, `compact`, and `dragHandle` contracts.
- Produces: optional `pending?: boolean` and `showDueMetadata?: boolean` props.
- `pending` disables both row actions and sets `aria-busy="true"` on the row.
- `showDueMetadata` exposes due metadata even when `compact` is true.

- [ ] **Step 1: Add failing compact-overdue and pending tests**

Append these tests inside the existing top-level `describe("TaskItem", ...)` in `src/components/tasks/TaskItem.test.tsx`, before `describe("local date handling", ...)`:

```tsx
  it("shows overdue metadata in compact mode when explicitly requested", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 17, 9, 0));

    render(
      <TaskItem
        task={{ ...task, due_date: "2026-07-15" }}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        compact
        showDueMetadata
      />,
    );

    expect(screen.getByText("Jul 15")).toHaveClass("text-warning");
    vi.useRealTimers();
  });

  it("disables both row actions while the task write is pending", () => {
    render(
      <TaskItem
        task={task}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        pending
      />,
    );

    const row = screen.getByTestId("task-item-7");
    expect(row).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Mark as done" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Open task: Write accessibility plan" }),
    ).toBeDisabled();
  });
```

- [ ] **Step 2: Run the focused test and verify failure**

Run:

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx
```

Expected: FAIL because `TaskItemProps` has neither `showDueMetadata` nor `pending`, and the row has no `data-testid`/`aria-busy` contract.

- [ ] **Step 3: Extend the task-row interface**

In `src/components/tasks/TaskItem.tsx`, replace the `TaskItemProps` interface and function signature with:

```tsx
interface TaskItemProps {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  compact?: boolean;
  showDueMetadata?: boolean;
  pending?: boolean;
  dragHandle?: ReactNode;
}

export function TaskItem({
  task,
  onToggleComplete,
  onClick,
  compact = false,
  showDueMetadata = false,
  pending = false,
  dragHandle,
}: TaskItemProps) {
```

Replace the opening row `<div>` with:

```tsx
    <div
      data-testid={`task-item-${task.id}`}
      aria-busy={pending || undefined}
      className={cn(
        "group flex items-start gap-3 rounded-button px-3 py-3 transition-colors duration-200 hover:bg-surface-elevated",
        compact && "py-2",
        pending && "opacity-70",
      )}
    >
```

Add `disabled={pending}` to both buttons. Add `disabled:cursor-wait` to the completion button's class string and `disabled:cursor-wait` to the detail button's class string. Replace the metadata condition:

```tsx
        {!compact && (
```

with:

```tsx
        {(!compact || showDueMetadata) && (
```

- [ ] **Step 4: Run the task-row tests**

Run:

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx
```

Expected: all `TaskItem` tests PASS, including the two new tests.

- [ ] **Step 5: Commit only TaskItem changes**

```powershell
rtk git add src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx
rtk git commit -m "feat(home): expose task urgency and pending state"
```

---

### Task 2: Isolate Recent Notes loading, recovery, and preview context

**Files:**
- Create: `src/components/home/RecentNotesCard.tsx`
- Create: `src/components/home/RecentNotesCard.test.tsx`

**Interfaces:**
- Consumes: `metaRepo.getMeta("home-show-recent-notes")`, `notesRepo.getRecentNotes(3)`, and `onOpenNote(noteId)`.
- Produces: `RecentNotesCard({ onOpenNote })`.
- Hidden preference or a successful empty result renders nothing.
- Loading reserves approximate geometry; failure renders Retry; loaded rows expose exact note navigation and updated-date context.

- [ ] **Step 1: Create the failing component tests**

Create `src/components/home/RecentNotesCard.test.tsx` with exactly:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "../../db/types";
import * as metaRepo from "../../db/repositories/meta";
import * as notesRepo from "../../db/repositories/notes";
import { RecentNotesCard } from "./RecentNotesCard";

vi.mock("../../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../../db/repositories/notes", () => ({ getRecentNotes: vi.fn() }));

const note: Note = {
  id: 9,
  title: "Project ideas",
  content_markdown: "A useful note about the next release and its constraints.",
  project_id: null,
  created_at: "2026-07-14T09:00:00Z",
  updated_at: "2026-07-16T10:00:00Z",
};

describe("RecentNotesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([note]);
  });

  it("reserves a status region while notes load", () => {
    vi.mocked(metaRepo.getMeta).mockReturnValue(new Promise(() => {}));
    render(<RecentNotesCard onOpenNote={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveAccessibleName("Loading recent notes");
  });

  it("honors the hidden preference without loading notes", async () => {
    vi.mocked(metaRepo.getMeta).mockResolvedValue("false");
    const { container } = render(<RecentNotesCard onOpenNote={vi.fn()} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(notesRepo.getRecentNotes).not.toHaveBeenCalled();
  });

  it("opens the exact note and shows updated-date context", async () => {
    const onOpenNote = vi.fn();
    render(<RecentNotesCard onOpenNote={onOpenNote} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Open note Project ideas" }),
    );
    expect(onOpenNote).toHaveBeenCalledWith(9);
    expect(screen.getByText("Updated Jul 16")).toBeInTheDocument();
  });

  it("shows a recoverable error and retries", async () => {
    vi.mocked(notesRepo.getRecentNotes)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([note]);

    render(<RecentNotesCard onOpenNote={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load recent notes.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Project ideas")).toBeInTheDocument();
    expect(notesRepo.getRecentNotes).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
rtk npx vitest run src/components/home/RecentNotesCard.test.tsx
```

Expected: FAIL because `RecentNotesCard.tsx` does not exist.

- [ ] **Step 3: Create the isolated Recent Notes component**

Create `src/components/home/RecentNotesCard.tsx` with exactly:

```tsx
import { useCallback, useEffect, useState } from "react";
import type { Note } from "../../db/types";
import * as metaRepo from "../../db/repositories/meta";
import * as notesRepo from "../../db/repositories/notes";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
}

function preview(markdown: string): string {
  return markdown.replace(/[#*`>\-]/g, "").replace(/\s+/g, " ").trim().slice(0, 90);
}

function updatedLabel(value: string): string {
  return `Updated ${new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

export function RecentNotesCard({ onOpenNote }: RecentNotesCardProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const preference = await metaRepo.getMeta("home-show-recent-notes");
      const nextVisible = preference !== "false";
      setVisible(nextVisible);
      setNotes(nextVisible ? await notesRepo.getRecentNotes(3) : []);
    } catch {
      setError("Couldn't load recent notes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <section
        role="status"
        aria-label="Loading recent notes"
        className="space-y-3 py-2"
      >
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (!visible) return null;

  if (error) {
    return (
      <Card variant="plain">
        <CardTitle>Recent Notes</CardTitle>
        <LoadErrorNotice message={error} onRetry={() => void load()} />
      </Card>
    );
  }

  if (notes.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>Recent Notes</CardTitle>
      <div className="divide-y divide-border">
        {notes.map((note) => {
          const title = note.title.trim() || "Untitled";
          return (
            <button
              key={note.id}
              type="button"
              aria-label={`Open note ${title}`}
              onClick={() => onOpenNote(note.id)}
              className="w-full py-3 text-left transition-colors duration-200 pressable hover:text-accent"
            >
              <span className="block text-sm text-text">{title}</span>
              <span className="mt-0.5 block truncate text-xs text-text-tertiary">
                {preview(note.content_markdown) || "No preview"}
              </span>
              <span className="mt-1 block text-xs text-text-tertiary">
                {updatedLabel(note.updated_at)}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
```

- [ ] **Step 4: Run Recent Notes tests**

Run:

```powershell
rtk npx vitest run src/components/home/RecentNotesCard.test.tsx
```

Expected: 4 tests PASS.

- [ ] **Step 5: Commit the isolated component**

```powershell
rtk git add src/components/home/RecentNotesCard.tsx src/components/home/RecentNotesCard.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/components/home/RecentNotesCard.tsx src/components/home/RecentNotesCard.test.tsx
rtk git commit -m "feat(home): isolate recent notes state"
```

---

### Task 3: Make Goals and Reminders recoverable, direct continuations

**Files:**
- Replace: `src/components/home/GoalPulse.tsx`
- Create: `src/components/home/GoalPulse.test.tsx`
- Replace: `src/components/reminders/ReminderIndicator.tsx`
- Create: `src/components/reminders/ReminderIndicator.test.tsx`

**Interfaces:**
- Produces: `GoalPulse({ onOpenGoal? })`; clicking a goal calls `onOpenGoal(goal.id)`.
- Produces: `ReminderIndicator({ onOpenTask? })`; clicking a reminder calls `onOpenTask(task.id)`.
- Both components own loading and recoverable error states. Neither silently converts a repository failure into an empty state.
- Reminder visibility moves inside `ReminderIndicator` through `home-show-reminders`.
- Both use open, divided lists—no bordered row nested inside a card.

- [ ] **Step 1: Create failing GoalPulse tests**

Create `src/components/home/GoalPulse.test.tsx` with exactly:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import { GoalPulse } from "./GoalPulse";

vi.mock("../../db/repositories/big_goals", () => ({ getAllBigGoals: vi.fn() }));
vi.mock("../../db/repositories/checkpoint_goals", () => ({
  getNextIncompleteCheckpoint: vi.fn(),
}));

const goal = {
  id: 4,
  mission_id: 2,
  title: "Build durable strength",
  description: "",
  who_does_this_serve: "Future me",
  created_at: "2026-07-01T00:00:00Z",
};

describe("GoalPulse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(bigGoalsRepo.getAllBigGoals).mockResolvedValue([goal]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue({
      id: 8,
      big_goal_id: 4,
      title: "Train three times",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-07-01T00:00:00Z",
    });
  });

  it("reserves a named status region while goals load", () => {
    vi.mocked(bigGoalsRepo.getAllBigGoals).mockReturnValue(new Promise(() => {}));
    render(<GoalPulse />);
    expect(screen.getByRole("status")).toHaveAccessibleName("Loading goals");
  });

  it("opens the exact goal and uses clear copy", async () => {
    const onOpenGoal = vi.fn();
    render(<GoalPulse onOpenGoal={onOpenGoal} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Open goal Build durable strength" }),
    );
    expect(onOpenGoal).toHaveBeenCalledWith(4);
    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument();
    expect(screen.getByText("Next: Train three times")).toBeInTheDocument();
  });

  it("shows a retry instead of disappearing on failure", async () => {
    vi.mocked(bigGoalsRepo.getAllBigGoals)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([goal]);
    render(<GoalPulse />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load goals.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Build durable strength")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Create failing ReminderIndicator tests**

Create `src/components/reminders/ReminderIndicator.test.tsx` with exactly:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import * as metaRepo from "../../db/repositories/meta";
import * as tasksRepo from "../../db/repositories/tasks";
import { ReminderIndicator } from "./ReminderIndicator";

vi.mock("../../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../../db/repositories/tasks", () => ({ getAllTasks: vi.fn() }));

const reminder: Task = {
  id: 12,
  title: "Leave for appointment",
  notes: "",
  due_date: "2026-07-18",
  due_time: "09:00",
  completed: 0,
  completed_at: null,
  created_at: "2026-07-17T08:00:00Z",
  project_id: null,
  goal_id: null,
  reminder_at: "2026-07-18T12:30:00.000Z",
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
  recurrence_source_task_id: null,
};

describe("ReminderIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([reminder]);
  });

  it("honors the visibility setting without reading tasks", async () => {
    vi.mocked(metaRepo.getMeta).mockResolvedValue("false");
    const { container } = render(<ReminderIndicator />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(tasksRepo.getAllTasks).not.toHaveBeenCalled();
  });

  it("opens the exact reminder task", async () => {
    const onOpenTask = vi.fn();
    render(<ReminderIndicator onOpenTask={onOpenTask} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Open reminder Leave for appointment" }),
    );
    expect(onOpenTask).toHaveBeenCalledWith(12);
  });

  it("shows a recoverable error instead of disappearing", async () => {
    vi.mocked(tasksRepo.getAllTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([reminder]);
    render(<ReminderIndicator />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load upcoming reminders.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Leave for appointment")).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run both new suites and verify failure**

```powershell
rtk npx vitest run src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.test.tsx
```

Expected: FAIL because the current components have no loading/error/retry or exact-navigation contracts.

- [ ] **Step 4: Replace GoalPulse with the recoverable open-list implementation**

Replace `src/components/home/GoalPulse.tsx` entirely with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Compass, Target } from "lucide-react";
import type { BigGoal, CheckpointGoal } from "../../db/types";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface GoalWithNext extends BigGoal {
  nextCheckpoint: CheckpointGoal | null;
}

interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
}

export function GoalPulse({ onOpenGoal }: GoalPulseProps) {
  const [goals, setGoals] = useState<GoalWithNext[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allGoals = await bigGoalsRepo.getAllBigGoals();
      const enriched = await Promise.all(
        allGoals.slice(0, 3).map(async (goal) => ({
          ...goal,
          nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(goal.id),
        })),
      );
      setGoals(enriched);
    } catch {
      setError("Couldn't load goals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <section role="status" aria-label="Loading goals" className="space-y-3 py-2">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (error) {
    return (
      <Card variant="plain">
        <CardTitle>Goals</CardTitle>
        <LoadErrorNotice message={error} onRetry={() => void load()} />
      </Card>
    );
  }

  if (goals.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>
        <span className="flex items-center gap-2">
          <Target aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
          Goals
        </span>
      </CardTitle>
      <div className="divide-y divide-border">
        {goals.map((goal) => (
          <button
            key={goal.id}
            type="button"
            disabled={!onOpenGoal}
            aria-label={`Open goal ${goal.title}`}
            onClick={() => onOpenGoal?.(goal.id)}
            className="w-full py-3 text-left transition-colors duration-200 pressable hover:text-accent disabled:cursor-default disabled:opacity-100"
          >
            <span className="block text-sm text-text">{goal.title}</span>
            {goal.nextCheckpoint ? (
              <span className="mt-1 flex items-center gap-1 text-xs text-accent">
                <Compass aria-hidden="true" size={10} strokeWidth={1.5} />
                Next: {goal.nextCheckpoint.title}
              </span>
            ) : (
              <span className="mt-1 block text-xs text-text-tertiary">
                All checkpoints complete
              </span>
            )}
          </button>
        ))}
      </div>
    </Card>
  );
}
```

- [ ] **Step 5: Replace ReminderIndicator with internal visibility and recovery**

Replace `src/components/reminders/ReminderIndicator.tsx` entirely with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import type { Task } from "../../db/types";
import * as metaRepo from "../../db/repositories/meta";
import * as tasksRepo from "../../db/repositories/tasks";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface ReminderIndicatorProps {
  onOpenTask?: (taskId: number) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (formatLocalDateKey(date) === formatLocalDateKey()) {
    return `Today ${date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ReminderIndicator({ onOpenTask }: ReminderIndicatorProps) {
  const [reminders, setReminders] = useState<Task[]>([]);
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showSkeleton = false) => {
    if (showSkeleton) setLoading(true);
    setError(null);
    try {
      const preference = await metaRepo.getMeta("home-show-reminders");
      const nextVisible = preference !== "false";
      setVisible(nextVisible);
      if (!nextVisible) {
        setReminders([]);
        return;
      }
      const now = new Date().toISOString();
      const allTasks = await tasksRepo.getAllTasks();
      setReminders(
        allTasks
          .filter(
            (task) =>
              task.completed === 0 &&
              task.reminder_at !== null &&
              task.reminder_at > now,
          )
          .sort((a, b) => a.reminder_at!.localeCompare(b.reminder_at!))
          .slice(0, 3),
      );
    } catch {
      setError("Couldn't load upcoming reminders.");
    } finally {
      if (showSkeleton) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const intervalId = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(intervalId);
  }, [load]);

  if (loading) {
    return (
      <section role="status" aria-label="Loading reminders" className="space-y-3 py-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (!visible) return null;

  if (error) {
    return (
      <Card variant="plain">
        <CardTitle>Upcoming reminders</CardTitle>
        <LoadErrorNotice message={error} onRetry={() => void load(true)} />
      </Card>
    );
  }

  if (reminders.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>
        <span className="flex items-center gap-2">
          <Bell aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
          Upcoming reminders
        </span>
      </CardTitle>
      <div className="divide-y divide-border">
        {reminders.map((task) => (
          <button
            key={task.id}
            type="button"
            disabled={!onOpenTask}
            aria-label={`Open reminder ${task.title}`}
            onClick={() => onOpenTask?.(task.id)}
            className="flex w-full flex-col gap-1 py-3 text-left transition-colors duration-200 pressable hover:text-accent disabled:cursor-default disabled:opacity-100 sm:flex-row sm:items-baseline sm:justify-between"
          >
            <span className="min-w-0 text-sm text-text">{task.title}</span>
            <span className="shrink-0 text-xs text-text-tertiary">
              {formatTime(task.reminder_at!)}
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
```

- [ ] **Step 6: Run both suites**

```powershell
rtk npx vitest run src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.test.tsx
```

Expected: 6 tests PASS. No unhandled promise rejection appears.

- [ ] **Step 7: Commit only the supporting-widget work**

```powershell
rtk git add src/components/home/GoalPulse.tsx src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.tsx src/components/reminders/ReminderIndicator.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/components/home/GoalPulse.tsx src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.tsx src/components/reminders/ReminderIndicator.test.tsx
rtk git commit -m "feat(home): make supporting widgets actionable"
```

---

### Task 4: Turn Daily Systems into a stable, understandable check-in

**Files:**
- Replace: `src/components/goals/DailyCheckInCard.tsx`
- Replace: `src/components/goals/DailyCheckInCard.test.tsx`

**Interfaces:**
- Keeps the exported `DailyCheckInCard()` signature unchanged.
- Initial load has explicit loading and retry states.
- Each system is a native `<details>` disclosure whose summary shows title and current result.
- A/B/C writes update only that system, disable its controls while pending, announce success, and restore prior state on failure.
- No post-write full reload and no new motion utility.

- [ ] **Step 1: Replace the test file with complete state-contract tests**

Replace `src/components/goals/DailyCheckInCard.test.tsx` entirely with:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailyCheckInCard } from "./DailyCheckInCard";

vi.mock("../../db/repositories/daily_systems", () => ({
  getActiveDailySystems: vi.fn(),
  getTodayLog: vi.fn(),
  getEngagedCountForDate: vi.fn(),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
}));

const system = {
  id: 1,
  checkpoint_goal_id: 9,
  title: "Write",
  level_a: "2 hours",
  level_b: "1 hour",
  level_c: "15 min",
  active: 1 as const,
  created_at: "2026-01-01T00:00:00Z",
};

describe("DailyCheckInCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dailySystemsRepo.getActiveDailySystems).mockResolvedValue([system]);
    vi.mocked(dailySystemsRepo.getTodayLog).mockResolvedValue(null);
    vi.mocked(dailySystemsRepo.getEngagedCountForDate).mockResolvedValue(0);
    vi.mocked(dailySystemsRepo.logDailyLevel).mockResolvedValue(undefined);
    vi.mocked(dailySystemsRepo.clearDailyLevel).mockResolvedValue(undefined);
  });

  it("orients the ritual and progressively discloses each system", async () => {
    render(<DailyCheckInCard />);

    expect(await screen.findByRole("heading", { name: "Daily check-in" })).toBeInTheDocument();
    expect(
      screen.getByText("Choose the effort level you completed today."),
    ).toBeInTheDocument();
    const summary = screen.getByText("Write").closest("summary");
    expect(summary).not.toBeNull();
    expect(summary).toHaveTextContent("Not logged");
    expect(screen.getByRole("group", { name: "Write level" })).toBeInTheDocument();
  });

  it("disables one system while saving and announces success", async () => {
    let resolveWrite: (() => void) | undefined;
    vi.mocked(dailySystemsRepo.logDailyLevel).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      }),
    );
    render(<DailyCheckInCard />);

    const levelB = await screen.findByRole("button", { name: /B.*1 hour/ });
    fireEvent.click(levelB);
    expect(levelB).toBeDisabled();
    expect(levelB).toHaveAttribute("aria-busy", "true");
    expect(levelB).toHaveAttribute("aria-pressed", "true");

    resolveWrite?.();
    expect(await screen.findByText("Logged B for Write.")).toBeInTheDocument();
    expect(levelB).toBeEnabled();
  });

  it("restores the prior choice and shows an actionable error on failure", async () => {
    vi.mocked(dailySystemsRepo.logDailyLevel).mockRejectedValue(
      new Error("write failed"),
    );
    render(<DailyCheckInCard />);

    const levelA = await screen.findByRole("button", { name: /A.*2 hours/ });
    fireEvent.click(levelA);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save Write. Try again.",
    );
    expect(levelA).toHaveAttribute("aria-pressed", "false");
    expect(levelA).toBeEnabled();
  });

  it("retries an initial load failure", async () => {
    vi.mocked(dailySystemsRepo.getActiveDailySystems)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([system]);
    render(<DailyCheckInCard />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load daily check-in.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Daily check-in" })).toBeInTheDocument();
    });
  });
});
```

- [ ] **Step 2: Run the suite and verify failure**

```powershell
rtk npx vitest run src/components/goals/DailyCheckInCard.test.tsx
```

Expected: FAIL because current implementation has no loading/error/pending/status/disclosure contracts and reloads after each write.

- [ ] **Step 3: Replace DailyCheckInCard with local optimistic state**

Replace `src/components/goals/DailyCheckInCard.tsx` entirely with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Zap } from "lucide-react";
import type { DailySystem } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { formatLocalDateKey } from "../../lib/dateTime";
import { cn } from "../../lib/utils";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { SkeletonCard } from "../ui/Skeleton";

type Level = "A" | "B" | "C";

export function DailyCheckInCard() {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [logs, setLogs] = useState<Record<number, Level | null>>({});
  const [engagedCount, setEngagedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingSystemIds, setPendingSystemIds] = useState<Set<number>>(
    () => new Set(),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const nextSystems = await dailySystemsRepo.getActiveDailySystems();
      const [nextLogs, nextEngagedCount] = await Promise.all([
        Promise.all(
          nextSystems.map(async (system) => ({
            systemId: system.id,
            level: (await dailySystemsRepo.getTodayLog(system.id))?.level_hit ?? null,
          })),
        ),
        dailySystemsRepo.getEngagedCountForDate(formatLocalDateKey()),
      ]);
      setSystems(nextSystems);
      setLogs(
        Object.fromEntries(
          nextLogs.map(({ systemId, level }) => [systemId, level]),
        ),
      );
      setEngagedCount(nextEngagedCount);
    } catch {
      setLoadError("Couldn't load daily check-in.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLog = async (system: DailySystem, level: Level) => {
    if (pendingSystemIds.has(system.id)) return;
    const previousLevel = logs[system.id] ?? null;
    const nextLevel = previousLevel === level ? null : level;
    const engagementDelta =
      previousLevel === null && nextLevel !== null
        ? 1
        : previousLevel !== null && nextLevel === null
          ? -1
          : 0;

    setActionError(null);
    setStatusMessage("");
    setLogs((current) => ({ ...current, [system.id]: nextLevel }));
    setEngagedCount((current) => current + engagementDelta);
    setPendingSystemIds((current) => new Set(current).add(system.id));

    try {
      if (nextLevel === null) {
        await dailySystemsRepo.clearDailyLevel(system.id, formatLocalDateKey());
        setStatusMessage(`Cleared ${system.title}.`);
      } else {
        await dailySystemsRepo.logDailyLevel(
          system.id,
          formatLocalDateKey(),
          nextLevel,
        );
        setStatusMessage(`Logged ${nextLevel} for ${system.title}.`);
      }
    } catch {
      setLogs((current) => ({ ...current, [system.id]: previousLevel }));
      setEngagedCount((current) => current - engagementDelta);
      setActionError(`Couldn't save ${system.title}. Try again.`);
    } finally {
      setPendingSystemIds((current) => {
        const next = new Set(current);
        next.delete(system.id);
        return next;
      });
    }
  };

  if (loading) return <SkeletonCard />;

  if (loadError) {
    return (
      <Card>
        <LoadErrorNotice message={loadError} onRetry={() => void load()} />
      </Card>
    );
  }

  if (systems.length === 0) return null;

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="mb-1">
            <span className="flex items-center gap-2">
              <Zap aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
              Daily check-in
            </span>
          </CardTitle>
          <p className="text-sm text-text-secondary">
            Choose the effort level you completed today.
          </p>
        </div>
        <span
          className={cn(
            "text-xs",
            engagedCount === systems.length ? "text-accent" : "text-text-tertiary",
          )}
        >
          {engagedCount}/{systems.length} engaged
        </span>
      </div>

      {actionError && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {actionError}
        </p>
      )}
      <p aria-live="polite" className="mb-2 min-h-4 text-xs text-text-tertiary">
        {statusMessage}
      </p>

      <div className="divide-y divide-border">
        {systems.map((system) => {
          const selectedLevel = logs[system.id] ?? null;
          const pending = pendingSystemIds.has(system.id);
          return (
            <details key={system.id} className="group py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-button text-sm text-text pressable">
                <span>{system.title}</span>
                <span className={selectedLevel ? "text-accent" : "text-text-tertiary"}>
                  {selectedLevel ? `Level ${selectedLevel}` : "Not logged"}
                </span>
              </summary>
              <div
                className="mt-3 flex gap-2"
                role="group"
                aria-label={`${system.title} level`}
              >
                {(["A", "B", "C"] as const).map((level) => {
                  const description =
                    level === "A"
                      ? system.level_a
                      : level === "B"
                        ? system.level_b
                        : system.level_c;
                  const selected = selectedLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={pending}
                      aria-busy={pending || undefined}
                      aria-pressed={selected}
                      aria-label={`${level} — ${description}`}
                      onClick={() => void handleLog(system, level)}
                      className={cn(
                        "flex-1 rounded-button border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-200 pressable disabled:cursor-wait",
                        selected
                          ? "motion-glow-pulse border-accent bg-accent text-accent-foreground"
                          : "border-border bg-surface text-text-secondary hover:border-accent/50",
                      )}
                    >
                      <span className="block text-xs font-bold">{level}</span>
                      <span className="block text-xs">{description}</span>
                    </button>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </Card>
  );
}
```

- [ ] **Step 4: Run the Daily Check-in tests**

```powershell
rtk npx vitest run src/components/goals/DailyCheckInCard.test.tsx
```

Expected: 4 tests PASS. No `act(...)` warning or unhandled rejection appears.

- [ ] **Step 5: Commit the Daily Check-in contract**

```powershell
rtk git add src/components/goals/DailyCheckInCard.tsx src/components/goals/DailyCheckInCard.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/components/goals/DailyCheckInCard.tsx src/components/goals/DailyCheckInCard.test.tsx
rtk git commit -m "feat(home): stabilize daily check-in feedback"
```

---

### Task 5: Give Calendar a lighter Home presentation without changing Calendar tab defaults

**Files:**
- Modify: `src/components/calendar/CalendarEventList.tsx`
- Modify: `src/components/calendar/CalendarEventList.test.tsx`

**Interfaces:**
- Produces: `CalendarEventList({ date, heading?, variant?, className? })`.
- Defaults remain unchanged: generated full-date heading and `panel` card.
- Home may pass `heading="Schedule"` and `variant="plain"` to avoid repeating the page date.
- Event rows use divided rhythm instead of nested bordered mini-cards.

- [ ] **Step 1: Add a failing Home-presentation test**

Append inside `describe("CalendarEventList", ...)` in `src/components/calendar/CalendarEventList.test.tsx`:

```tsx
  it("supports a lighter Home heading and divided event rows", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [
        {
          id: "standup",
          title: "Team stand-up",
          startTime: "2026-07-16T09:00:00Z",
          endTime: "2026-07-16T09:30:00Z",
          allDay: false,
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    render(
      <CalendarEventList
        date="2026-07-16"
        heading="Schedule"
        variant="plain"
        className="home-schedule"
      />,
    );

    expect(await screen.findByRole("heading", { name: "Schedule" })).toBeInTheDocument();
    const card = screen.getByRole("heading", { name: "Schedule" }).closest(".rounded-card");
    expect(card).toHaveClass("bg-transparent", "home-schedule");
    expect(screen.getByTestId("calendar-event-standup")).not.toHaveClass(
      "border",
      "rounded-button",
    );
  });
```

- [ ] **Step 2: Run the calendar test and verify failure**

```powershell
rtk npx vitest run src/components/calendar/CalendarEventList.test.tsx
```

Expected: FAIL because the component accepts only `date`, always generates a full date, and event rows are bordered rounded containers.

- [ ] **Step 3: Add the presentation interface**

In `src/components/calendar/CalendarEventList.tsx`, change the Card import to:

```tsx
import { Card, CardTitle, type CardVariant } from "../ui/Card";
```

Replace the function signature with:

```tsx
interface CalendarEventListProps {
  date: string;
  heading?: string;
  variant?: CardVariant;
  className?: string;
}

export function CalendarEventList({
  date,
  heading,
  variant = "panel",
  className,
}: CalendarEventListProps) {
```

Replace the opening `<Card>` with:

```tsx
    <Card variant={variant} className={className}>
```

Replace the current generated-date expression inside `CardTitle` with:

```tsx
            {heading ?? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
```

Replace the event-list block with:

```tsx
        <div className="divide-y divide-border">
          {events.map((event) => (
            <div
              key={event.id}
              data-testid={`calendar-event-${event.id}`}
              className="flex items-center gap-3 py-2"
            >
              <span className="w-20 flex-shrink-0 text-xs text-text-tertiary">
                {event.allDay
                  ? "All day"
                  : new Date(event.startTime).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
              </span>
              <span className="min-w-0 flex-1 text-sm text-text">{event.title}</span>
            </div>
          ))}
        </div>
```

- [ ] **Step 4: Run Calendar tests**

```powershell
rtk npx vitest run src/components/calendar/CalendarEventList.test.tsx
```

Expected: all 5 tests PASS. Existing Calendar tab behavior remains covered by tests that omit the new optional props.

- [ ] **Step 5: Commit only Calendar presentation work**

```powershell
rtk git add src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx
rtk git commit -m "refactor(home): lighten schedule presentation"
```

---

### Task 6: Compose the final urgency-led Home and exact entity navigation

**Files:**
- Replace: `src/views/HomeView.tsx`
- Replace: `src/views/HomeView.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- `HomeViewProps` becomes `{ onOpenNote(noteId), onOpenTask(taskId), onOpenTasks(), onOpenGoal(goalId) }`.
- App maps exact task ids into existing `pendingTaskId` and exact goal ids into existing `pendingGoalTarget`.
- Initial task loading/error affects only the elevated task surface; Calendar, Daily Check-in, Goals, Reminders, and Recent Notes remain mounted.
- Completion updates the clicked row optimistically, preserves it for the existing 220ms completion motion, then removes it. Failure restores it.
- Quick-add refreshes tasks without replacing Home with skeletons.
- Responsive composition: task/reminders/schedule/check-in in the primary column; goals/notes in an 18rem supporting column at `desk:`; one column below `desk:`.

- [ ] **Step 1: Replace HomeView tests with the complete final contract**

Replace `src/views/HomeView.test.tsx` entirely with:

```tsx
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../db/types";
import * as tasksRepo from "../db/repositories/tasks";
import { HomeView } from "./HomeView";

vi.mock("../db/repositories/tasks", () => ({
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  completeTask: vi.fn(),
}));

vi.mock("../components/home/IntentionLine", () => ({
  IntentionLine: () => <div>Focus field</div>,
}));
vi.mock("../components/home/GoalPulse", () => ({
  GoalPulse: ({ onOpenGoal }: { onOpenGoal?: (id: number) => void }) => (
    <button type="button" onClick={() => onOpenGoal?.(4)}>Open mocked goal</button>
  ),
}));
vi.mock("../components/home/RecentNotesCard", () => ({
  RecentNotesCard: ({ onOpenNote }: { onOpenNote: (id: number) => void }) => (
    <button type="button" onClick={() => onOpenNote(9)}>Open mocked note</button>
  ),
}));
vi.mock("../components/goals/DailyCheckInCard", () => ({
  DailyCheckInCard: () => <div>Daily check-in</div>,
}));
vi.mock("../components/reminders/ReminderIndicator", () => ({
  ReminderIndicator: ({ onOpenTask }: { onOpenTask?: (id: number) => void }) => (
    <button type="button" onClick={() => onOpenTask?.(12)}>Open mocked reminder</button>
  ),
}));
vi.mock("../components/calendar/CalendarEventList", () => ({
  CalendarEventList: ({ heading, variant }: { heading?: string; variant?: string }) => (
    <div>Calendar {heading} {variant}</div>
  ),
}));
vi.mock("../components/tasks/TaskItem", () => ({
  TaskItem: ({
    task,
    pending,
    showDueMetadata,
    onToggleComplete,
    onClick,
  }: {
    task: Task;
    pending?: boolean;
    showDueMetadata?: boolean;
    onToggleComplete: (id: number) => void;
    onClick: (task: Task) => void;
  }) => (
    <div data-testid={`mock-task-${task.id}`}>
      <span>{task.title}</span>
      <span>{task.completed === 1 ? "completed" : "active"}</span>
      <span>{showDueMetadata ? "due-visible" : "due-hidden"}</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => onToggleComplete(task.id)}
      >
        Complete {task.title}
      </button>
      <button type="button" disabled={pending} onClick={() => onClick(task)}>
        Open {task.title}
      </button>
    </div>
  ),
}));
vi.mock("../components/home/QuickTaskInput", () => ({
  QuickTaskInput: ({ onCreated }: { onCreated: () => void | Promise<void> }) => (
    <button type="button" onClick={() => void onCreated()}>Simulate quick task</button>
  ),
}));

const todayTask: Task = {
  id: 7,
  title: "Write implementation plan",
  notes: "",
  due_date: "2026-07-17",
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-17T09:00:00Z",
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

const overdueTask: Task = {
  ...todayTask,
  id: 6,
  title: "Pay electricity bill",
  due_date: "2026-07-15",
};

function renderHome(overrides: Partial<{
  onOpenNote: (id: number) => void;
  onOpenTask: (id: number) => void;
  onOpenTasks: () => void;
  onOpenGoal: (id: number) => void;
}> = {}) {
  return render(
    <HomeView
      onOpenNote={overrides.onOpenNote ?? vi.fn()}
      onOpenTask={overrides.onOpenTask ?? vi.fn()}
      onOpenTasks={overrides.onOpenTasks ?? vi.fn()}
      onOpenGoal={overrides.onOpenGoal ?? vi.fn()}
    />,
  );
}

describe("HomeView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([todayTask]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.completeTask).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps independent modules mounted during initial task loading", () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockReturnValue(new Promise(() => {}));
    renderHome();

    expect(screen.getByRole("status", { name: "Loading Home tasks" })).toBeInTheDocument();
    expect(screen.getByText("Daily check-in")).toBeInTheDocument();
    expect(screen.getByText("Calendar Schedule plain")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open mocked goal" })).toBeInTheDocument();
  });

  it("contains task failure and retries without hiding independent modules", async () => {
    vi.mocked(tasksRepo.getTodaysTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([todayTask]);
    renderHome();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load today's tasks.",
    );
    expect(screen.getByText("Daily check-in")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Write implementation plan")).toBeInTheDocument();
  });

  it("makes overdue work the lead action and keeps its due context", async () => {
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([overdueTask]);
    renderHome();

    const lead = await screen.findByTestId("home-task-lead");
    expect(lead).toHaveTextContent("Pay electricity bill");
    expect(lead).toHaveTextContent("due-visible");
    expect(screen.getByText("Overdue — start here")).toHaveClass("text-warning");
  });

  it("completes locally without replacing the dashboard with skeletons", async () => {
    let resolveComplete: (() => void) | undefined;
    vi.mocked(tasksRepo.completeTask).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveComplete = resolve;
      }),
    );
    renderHome();

    const complete = await screen.findByRole("button", {
      name: "Complete Write implementation plan",
    });
    vi.useFakeTimers();
    fireEvent.click(complete);

    expect(screen.queryByRole("status", { name: "Loading Home tasks" })).not.toBeInTheDocument();
    expect(screen.getByTestId("mock-task-7")).toHaveTextContent("completed");
    expect(complete).toBeDisabled();

    resolveComplete?.();
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByTestId("mock-task-7")).not.toBeInTheDocument();
  });

  it("restores a task and reports a failed completion", async () => {
    vi.mocked(tasksRepo.completeTask).mockRejectedValue(new Error("write failed"));
    renderHome();

    fireEvent.click(
      await screen.findByRole("button", { name: "Complete Write implementation plan" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update Write implementation plan. Try again.",
    );
    expect(screen.getByTestId("mock-task-7")).toHaveTextContent("active");
  });

  it("refreshes after quick-add without showing the initial skeleton", async () => {
    let resolveRefresh: ((value: Task[]) => void) | undefined;
    vi.mocked(tasksRepo.getTodaysTasks)
      .mockResolvedValueOnce([todayTask])
      .mockReturnValueOnce(
        new Promise<Task[]>((resolve) => {
          resolveRefresh = resolve;
        }),
      );
    renderHome();
    await screen.findByText("Write implementation plan");

    fireEvent.click(screen.getByRole("button", { name: "Simulate quick task" }));
    expect(screen.queryByRole("status", { name: "Loading Home tasks" })).not.toBeInTheDocument();
    expect(screen.getByText("Write implementation plan")).toBeInTheDocument();

    resolveRefresh?.([{ ...todayTask, id: 8, title: "New quick task" }, todayTask]);
    expect(await screen.findByText("New quick task")).toBeInTheDocument();
  });

  it("emits exact task, reminder, goal, and note ids", async () => {
    const onOpenTask = vi.fn();
    const onOpenGoal = vi.fn();
    const onOpenNote = vi.fn();
    renderHome({ onOpenTask, onOpenGoal, onOpenNote });

    fireEvent.click(await screen.findByRole("button", { name: "Open Write implementation plan" }));
    fireEvent.click(screen.getByRole("button", { name: "Open mocked reminder" }));
    fireEvent.click(screen.getByRole("button", { name: "Open mocked goal" }));
    fireEvent.click(screen.getByRole("button", { name: "Open mocked note" }));

    expect(onOpenTask).toHaveBeenNthCalledWith(1, 7);
    expect(onOpenTask).toHaveBeenNthCalledWith(2, 12);
    expect(onOpenGoal).toHaveBeenCalledWith(4);
    expect(onOpenNote).toHaveBeenCalledWith(9);
  });

  it("uses the shared wide container and stable responsive composition", async () => {
    renderHome();
    const grid = await screen.findByTestId("home-grid");
    expect(grid).toHaveClass(
      "grid-cols-1",
      "gap-8",
      "desk:grid-cols-[minmax(0,1fr)_18rem]",
    );
    expect(screen.getByTestId("home-primary")).toHaveTextContent(
      "Open mocked reminderCalendar Schedule plainDaily check-in",
    );
    expect(screen.getByTestId("home-secondary")).toHaveTextContent(
      "Open mocked goalOpen mocked note",
    );
    expect(grid.closest(".max-w-7xl")).not.toBeNull();
    expect(grid.className).not.toMatch(/motion-.*-enter|animate-fade-in/);
  });
});
```

- [ ] **Step 2: Run HomeView tests and verify expected failures**

```powershell
rtk npx vitest run src/views/HomeView.test.tsx
```

Expected: FAIL because Home still has a monolithic loading/error ternary, no exact task/goal callbacks, no local optimistic completion, no shared `PageContainer`, and the old 7/3 composition.

- [ ] **Step 3: Replace HomeView with the final implementation**

Replace `src/views/HomeView.tsx` entirely with:

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckSquare } from "lucide-react";
import type { Task } from "../db/types";
import * as tasksRepo from "../db/repositories/tasks";
import { formatLocalDateKey } from "../lib/dateTime";
import { formatDate, getGreeting } from "../lib/utils";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { DailyCheckInCard } from "../components/goals/DailyCheckInCard";
import { GoalPulse } from "../components/home/GoalPulse";
import { IntentionLine } from "../components/home/IntentionLine";
import { QuickTaskInput } from "../components/home/QuickTaskInput";
import { RecentNotesCard } from "../components/home/RecentNotesCard";
import { PageContainer } from "../components/layout/PageContainer";
import { ReminderIndicator } from "../components/reminders/ReminderIndicator";
import { TaskItem } from "../components/tasks/TaskItem";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { SkeletonCard } from "../components/ui/Skeleton";

export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
  onOpenTask: (taskId: number) => void;
  onOpenTasks: () => void;
  onOpenGoal: (goalId: number) => void;
}

export function HomeView({
  onOpenNote,
  onOpenTask,
  onOpenTasks,
  onOpenGoal,
}: HomeViewProps) {
  const [todaysTasks, setTodaysTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [taskActionError, setTaskActionError] = useState<string | null>(null);
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<number>>(
    () => new Set(),
  );
  const completionTimersRef = useRef<Map<number, number>>(new Map());
  const now = new Date();

  const loadTasks = useCallback(async (showInitialSkeleton = false) => {
    if (showInitialSkeleton) setTasksLoading(true);
    setTasksError(null);
    try {
      const [today, overdue] = await Promise.all([
        tasksRepo.getTodaysTasks(),
        tasksRepo.getOverdueTasks(),
      ]);
      setTodaysTasks(today);
      setOverdueTasks(overdue);
    } catch {
      setTasksError("Couldn't load today's tasks.");
    } finally {
      if (showInitialSkeleton) setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks(true);
  }, [loadTasks]);

  useEffect(() => {
    const timers = completionTimersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const markTaskCompleted = (id: number, completed: 0 | 1) => {
    const completedAt = completed === 1 ? new Date().toISOString() : null;
    setTodaysTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, completed, completed_at: completedAt } : task,
      ),
    );
    setOverdueTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, completed, completed_at: completedAt } : task,
      ),
    );
  };

  const handleToggleComplete = async (id: number) => {
    const task = [...overdueTasks, ...todaysTasks].find(
      (candidate) => candidate.id === id,
    );
    if (!task || task.completed === 1 || pendingTaskIds.has(id)) return;

    setTaskActionError(null);
    setPendingTaskIds((current) => new Set(current).add(id));
    markTaskCompleted(id, 1);

    try {
      await tasksRepo.completeTask(id);
      const timer = window.setTimeout(() => {
        setTodaysTasks((current) => current.filter((item) => item.id !== id));
        setOverdueTasks((current) => current.filter((item) => item.id !== id));
        setPendingTaskIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        completionTimersRef.current.delete(id);
      }, 220);
      completionTimersRef.current.set(id, timer);
    } catch {
      markTaskCompleted(id, 0);
      setPendingTaskIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setTaskActionError(`Couldn't update ${task.title}. Try again.`);
    }
  };

  const visibleOverdue = overdueTasks.slice(0, 6);
  const visibleToday = todaysTasks.slice(0, Math.max(0, 6 - visibleOverdue.length));
  const leadTask = visibleOverdue[0] ?? visibleToday[0] ?? null;
  const remainingOverdue = visibleOverdue.filter((task) => task.id !== leadTask?.id);
  const remainingToday = visibleToday.filter((task) => task.id !== leadTask?.id);
  const totalTaskCount = overdueTasks.length + todaysTasks.length;

  const renderTask = (task: Task, showDueMetadata: boolean) => (
    <TaskItem
      key={task.id}
      task={task}
      compact
      showDueMetadata={showDueMetadata}
      pending={pendingTaskIds.has(task.id)}
      onToggleComplete={(taskId) => void handleToggleComplete(taskId)}
      onClick={(selectedTask) => onOpenTask(selectedTask.id)}
    />
  );

  return (
    <PageContainer width="wide">
      <header className="pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">
          {formatDate(now)}
        </p>
        <h2 className="mt-1 font-serif text-4xl text-text">{getGreeting(now)}</h2>
      </header>

      <IntentionLine />

      <div
        data-testid="home-grid"
        className="grid grid-cols-1 gap-8 desk:grid-cols-[minmax(0,1fr)_18rem]"
      >
        <div data-testid="home-primary" className="min-w-0 space-y-8">
          {tasksLoading ? (
            <section role="status" aria-label="Loading Home tasks">
              <SkeletonCard />
            </section>
          ) : tasksError && totalTaskCount === 0 ? (
            <Card variant="elevated">
              <LoadErrorNotice
                message={tasksError}
                onRetry={() => void loadTasks(true)}
              />
            </Card>
          ) : (
            <Card variant="elevated" data-testid="home-task-surface">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-text-secondary">Next up</p>
                  <h3 className="text-xl font-semibold tracking-tight text-text">
                    Today's tasks
                  </h3>
                  <p className="mt-1 text-xs text-text-tertiary">
                    {totalTaskCount} {totalTaskCount === 1 ? "task" : "tasks"} in view
                  </p>
                </div>
                {leadTask ? (
                  <Button type="button" variant="ghost" onClick={onOpenTasks}>
                    Open Tasks
                  </Button>
                ) : null}
              </div>

              {tasksError && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2" role="alert">
                  <p className="text-sm text-danger">{tasksError}</p>
                  <Button type="button" variant="secondary" onClick={() => void loadTasks()}>
                    Retry
                  </Button>
                </div>
              )}
              {taskActionError && (
                <p role="alert" className="mb-3 text-sm text-danger">
                  {taskActionError}
                </p>
              )}

              {leadTask ? (
                <>
                  <section data-testid="home-task-lead" className="border-y border-border py-2">
                    <p
                      className={
                        leadTask.due_date && leadTask.due_date < formatLocalDateKey(now)
                          ? "px-3 pt-1 text-sm font-medium text-warning"
                          : "px-3 pt-1 text-sm font-medium text-text-secondary"
                      }
                    >
                      {leadTask.due_date && leadTask.due_date < formatLocalDateKey(now)
                        ? "Overdue — start here"
                        : "Start here"}
                    </p>
                    {renderTask(leadTask, true)}
                  </section>

                  {remainingOverdue.length > 0 && (
                    <section className="mt-4">
                      <h4 className="mb-1 px-3 text-sm font-medium text-warning">Also overdue</h4>
                      <div className="divide-y divide-border">
                        {remainingOverdue.map((task) => renderTask(task, true))}
                      </div>
                    </section>
                  )}

                  {remainingToday.length > 0 && (
                    <section className="mt-4">
                      <h4 className="mb-1 px-3 text-sm font-medium text-text-secondary">
                        Later today
                      </h4>
                      <div className="divide-y divide-border">
                        {remainingToday.map((task) => renderTask(task, false))}
                      </div>
                    </section>
                  )}

                  {totalTaskCount > 6 && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-3"
                      onClick={onOpenTasks}
                    >
                      View all {totalTaskCount} tasks
                    </Button>
                  )}
                </>
              ) : (
                <EmptyState
                  icon={CheckSquare}
                  title="A clear day"
                  description="No tasks scheduled for today. Add one below or leave the space open."
                />
              )}

              <div className="mt-4 border-t border-border pt-4">
                <QuickTaskInput onCreated={() => loadTasks()} />
              </div>
            </Card>
          )}

          <ReminderIndicator onOpenTask={onOpenTask} />
          <CalendarEventList
            date={formatLocalDateKey(now)}
            heading="Schedule"
            variant="plain"
          />
          <DailyCheckInCard />
        </div>

        <aside
          data-testid="home-secondary"
          className="min-w-0 space-y-8"
          aria-label="Home supporting information"
        >
          <GoalPulse onOpenGoal={onOpenGoal} />
          <RecentNotesCard onOpenNote={onOpenNote} />
        </aside>
      </div>
    </PageContainer>
  );
}
```

- [ ] **Step 4: Run HomeView tests**

```powershell
rtk npx vitest run src/views/HomeView.test.tsx
```

Expected: 8 tests PASS. No whole-Home loading state appears during completion or quick-add refresh.

- [ ] **Step 5: Add exact Home navigation handlers in App**

In `src/App.tsx`, immediately after `onOpenNote`, insert:

```tsx
  const onOpenTask = useCallback((taskId: number) => {
    setPendingTaskId(taskId);
    setActiveView("tasks");
  }, []);

  const onOpenGoal = useCallback((goalId: number) => {
    setPendingGoalTarget({ type: "goal", id: goalId });
    setActiveView("goals");
  }, []);
```

Replace the `home` entry in the `views` record with:

```tsx
    home: (
      <HomeView
        onOpenNote={onOpenNote}
        onOpenTask={onOpenTask}
        onOpenTasks={() => setActiveView("tasks")}
        onOpenGoal={onOpenGoal}
      />
    ),
```

- [ ] **Step 6: Extend the App mock and navigation test**

In `src/App.test.tsx`, replace the `vi.mock("./views/HomeView", ...)` block with:

```tsx
vi.mock("./views/HomeView", () => ({
  HomeView: ({
    onOpenNote,
    onOpenTask,
    onOpenGoal,
  }: {
    onOpenNote: (noteId: number) => void;
    onOpenTask: (taskId: number) => void;
    onOpenGoal: (goalId: number) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onOpenNote(42)}>Open recent note</button>
      <button type="button" onClick={() => onOpenTask(7)}>Open Home task</button>
      <button type="button" onClick={() => onOpenGoal(19)}>Open Home goal</button>
    </div>
  ),
}));
```

Append this test inside the existing App `describe` block:

```tsx
  it("routes exact Home task and goal ids into their owning views", () => {
    const taskRun = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home task" }));
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();
    taskRun.unmount();

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home goal" }));
    expect(screen.getByText("Goals (target: goal-19)")).toBeInTheDocument();
  });
```

- [ ] **Step 7: Run integrated Home/App tests**

```powershell
rtk npx vitest run src/views/HomeView.test.tsx src/App.test.tsx
```

Expected: both files PASS. Exact Home task id `7` reaches Tasks; exact Home goal id `19` reaches Goals.

- [ ] **Step 8: Run every component suite touched by this plan**

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx src/components/home/RecentNotesCard.test.tsx src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/HomeView.test.tsx src/App.test.tsx
```

Expected: 8 test files PASS with no unhandled rejection and no React `act(...)` warning.

- [ ] **Step 9: Commit the integrated Home composition**

```powershell
rtk git add src/views/HomeView.tsx src/views/HomeView.test.tsx src/App.tsx src/App.test.tsx
rtk git diff --cached --check
rtk git diff --cached -- src/views/HomeView.tsx src/views/HomeView.test.tsx src/App.tsx src/App.test.tsx
rtk git commit -m "feat(home): center the next meaningful action"
```

Expected: commit contains only Home composition/state and exact App navigation wiring. No repository, schema, token, package, or Tauri file is staged.

---

### Task 7: Record the Home contract and run the release gate

**Files:**
- Modify: `DESIGN.md`
- Verify: every file listed in Tasks 1-6
- Verify unchanged: `src/index.css`, `src/db/types.ts`, every file under `src/db/repositories/`, `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`

**Interfaces:**
- Produces: documentation matching the shipped Home hierarchy/state contract.
- Produces: automated and viewport evidence for dark/light themes at 800x600, 1088x800, and 1200x800.
- No new code behavior is introduced in this task.

- [ ] **Step 1: Add the exact Home contract to DESIGN.md**

Insert this section immediately before `## Guardrails (npm run check)` in `DESIGN.md`:

```markdown
## Home tab contract

- Greeting and daily focus remain the open emotional entry; no card surrounds them.
- The elevated Today's Tasks surface is Home's single visual anchor. The first overdue task leads; otherwise the first task due today leads.
- Overdue tasks always retain their due-date metadata and warning semantics, including compact rows.
- Task completion is local and stable: the row confirms completion, remains for the 220ms completion motion, then leaves. Home never swaps to a full-page skeleton for a task mutation.
- Initial task loading or failure is contained to the task surface. Calendar, Daily check-in, Goals, Reminders, and Recent Notes own independent loading/error states and remain available.
- Quick Task remains due-today capture. A successful add refreshes only task data without hiding the rest of Home.
- Home summaries preserve entity identity: task/reminder rows open the exact task, goal rows open the exact goal, and note rows open the exact note.
- Schedule uses a concise Home heading; Calendar's full-date default remains unchanged outside Home.
- Goals, Reminders, Schedule, and Recent Notes use divided open lists instead of nested bordered mini-cards.
- Below `desk:`, Home is one column in this order: task anchor, reminders, schedule, Daily check-in, goals, recent notes. At `desk:` and wider, the supporting column is 18rem and contains goals/recent notes.
- Daily check-in uses native disclosure per system, disables only the system being written, restores failed writes, and announces successful logging.
```

- [ ] **Step 2: Run static design guardrails before the full gate**

```powershell
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected:

- Contrast exits `0` with `Contrast check passed.`
- UI patterns exits `0` with `UI pattern check passed.`
- Motion exits `0` with `Motion contract check passed.`

- [ ] **Step 3: Run the deterministic Impeccable detector**

```powershell
rtk node C:\Users\aesqu\.agents\skills\impeccable\scripts\detect.mjs --json src/views/HomeView.tsx src/components/home src/components/reminders/ReminderIndicator.tsx src/components/goals/DailyCheckInCard.tsx src/components/calendar/CalendarEventList.tsx
```

Expected: exit `0` and JSON `[]`. If exit is `2`, read every returned file/rule/location, correct plan-owned violations, and rerun until clean. Do not suppress or ignore detector findings.

- [ ] **Step 4: Run all targeted tests together**

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx src/components/home/RecentNotesCard.test.tsx src/components/home/GoalPulse.test.tsx src/components/reminders/ReminderIndicator.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/HomeView.test.tsx src/App.test.tsx
```

Expected: 8 test files PASS; zero failed tests, unhandled rejections, or React `act(...)` warnings.

- [ ] **Step 5: Run the complete repository gate**

```powershell
rtk npm run check
```

Expected: TypeScript and Vite build succeed; contrast, UI-pattern, and motion checks pass; the complete Vitest suite exits `0`.

- [ ] **Step 6: Prove forbidden project areas did not drift**

```powershell
rtk git diff -- src/index.css src/db/types.ts src/db/repositories package.json package-lock.json src-tauri/tauri.conf.json
```

Expected: no diff introduced by this plan. If output exists from before execution, compare against the executor's initial status snapshot; do not stage, edit, or revert it.

- [ ] **Step 7: Launch the Tauri app for viewport inspection**

Run in a dedicated terminal:

```powershell
rtk npm run tauri dev
```

Expected: Aria opens in a native window. Keep this process running only for Steps 8-11, then stop it with `Ctrl+C`. If GUI launch is unavailable in the execution environment, record `manual viewport verification blocked: no GUI` and do not claim these checks passed.

- [ ] **Step 8: Verify exactly 800x600 in dark and light themes**

Resize the native window to exactly 800x600. In each theme verify:

1. Greeting and focus remain fully visible with 16px main padding.
2. Home is one column with no page-level horizontal scrollbar.
3. DOM/visual order is task anchor, reminders when present, Schedule, Daily check-in, Goals, Recent Notes.
4. Overdue lead displays warning copy and its date without clipping.
5. Daily check-in summaries fit; opening one A/B/C group does not overflow.
6. Goal/reminder/note rows remain at least 44px tall and keyboard reachable.
7. Loading/error content does not shift the greeting or focus field.

Expected: all seven checks pass in both themes.

- [ ] **Step 9: Verify exactly 1088x800 with the expanded sidebar**

Resize to 1088x800 and verify:

1. `desk:` activates the two-column Home grid.
2. Supporting column is exactly 18rem; primary column absorbs remaining width.
3. No title, reminder time, A/B/C label, or Recent Notes preview clips or creates horizontal overflow.
4. Task lead remains visually dominant over every supporting section.
5. Empty/hidden Goals, Reminders, or Notes do not leave artificial blank card placeholders.

Expected: all five checks pass.

- [ ] **Step 10: Verify exactly 1200x800, the default Tauri window**

Resize to 1200x800 and verify:

1. Greeting/focus remain the calm entry; task anchor is the first strong surface.
2. Primary/supporting columns feel intentional rather than equal-weight card stacks.
3. Schedule does not repeat the full page date.
4. Goals, Reminders, Schedule, and Notes read as divided lists, not nested cards.
5. Rain ambience remains visible but never lowers text contrast.
6. No whole-view entrance animation runs.

Expected: all six checks pass in dark and light themes.

- [ ] **Step 11: Exercise mutation, failure, and navigation behavior manually**

Using real data in the running app, verify this decision table:

| Action/state | Required result |
|---|---|
| Complete lead task | Only row changes; check/ripple appears; row leaves after about 220ms; no Home skeleton |
| Completion repository failure | Row returns active; inline `Couldn't update <title>. Try again.` appears |
| Add quick task | Input shows Adding; task list refreshes in place; other modules never disappear |
| Task initial load failure | Only task surface shows Retry; Schedule/Daily/Goals/Notes remain usable |
| Daily level write | Only selected system disables; success announced; chosen level remains visible |
| Daily level failure | Prior choice restored; `Couldn't save <system>. Try again.` announced |
| Click task/reminder | Exact task opens in Tasks edit surface |
| Click goal | Exact goal opens/expands in Goals |
| Click recent note | Exact note opens in Notes |

Expected: every row matches. Do not accept a broad destination view when an exact entity was clicked.

- [ ] **Step 12: Stop the app and inspect final repository state**

Stop `tauri dev` with `Ctrl+C`, then run:

```powershell
rtk git diff --check
rtk git status
rtk git log --oneline -6
```

Expected:

- `git diff --check` prints nothing.
- Status may contain the user's pre-existing dirty files, but none are newly staged.
- Log shows the six focused implementation commits from Tasks 1-6.

- [ ] **Step 13: Commit the DESIGN.md contract only when it can be isolated safely**

First run:

```powershell
rtk git status --short DESIGN.md
rtk git diff -- DESIGN.md
```

Decision logic:

- If `DESIGN.md` was tracked and clean before execution, stage and commit it:

```powershell
rtk git add DESIGN.md
rtk git diff --cached --check
rtk git diff --cached -- DESIGN.md
rtk git commit -m "docs(home): record daily workspace contract"
```

- If `DESIGN.md` already contained unrelated user edits or was untracked before execution, do not stage it. Leave the new section in the working tree and report its exact path plus the reason it was not committed.

Expected: no unrelated DESIGN content enters a commit.

---

## Execution Order and Stop Conditions

Execute Tasks 1 through 7 strictly in order. Later tasks consume interfaces created earlier.

Stop immediately and report the exact failure if any condition occurs:

1. A focused test still fails after the specified implementation and one direct correction attempt.
2. `rtk npm run check` reports a failure outside files changed by this plan.
3. A target file contains pre-existing unstaged edits that overlap the exact lines this plan replaces.
4. A commit would include unrelated staged work.
5. Manual inspection shows page-level horizontal scrolling at 800x600, 1088x800, or 1200x800.

Do not solve a stop condition by resetting, stashing, deleting, or overwriting user work.
