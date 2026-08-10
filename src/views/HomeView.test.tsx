import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";
import { formatLocalDateKey } from "../lib/dateTime";
import { formatDate } from "../lib/utils";
import { HomeView } from "./HomeView";

vi.mock("../db/repositories/tasks", () => ({
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  getTomorrowsTasks: vi.fn(),
  completeTask: vi.fn(),
}));

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: vi.fn().mockResolvedValue([]),
  getActiveHabitLogs: vi.fn().mockResolvedValue([]),
  getSkipDatesForHabits: vi.fn().mockResolvedValue(new Map()),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
}));

vi.mock("../components/home/IntentionLine", () => ({
  IntentionLine: () => <div>Focus field</div>,
}));
vi.mock("../components/home/GoalPulse", () => ({
  GoalPulse: ({
    onOpenGoal,
    onOpenGoals,
  }: {
    onOpenGoal?: (id: number) => void;
    onOpenGoals: () => void;
  }) => (
    <>
      <button type="button" onClick={() => onOpenGoal?.(4)}>
        Open mocked goal
      </button>
      <button type="button" onClick={onOpenGoals}>
        Open Goals
      </button>
    </>
  ),
}));
vi.mock("../components/home/RecentNotesCard", () => ({
  RecentNotesCard: ({
    onOpenNote,
    onOpenNotes,
  }: {
    onOpenNote: (id: number) => void;
    onOpenNotes: () => void;
  }) => (
    <>
      <button type="button" onClick={() => onOpenNote(9)}>
        Open mocked note
      </button>
      <button type="button" onClick={onOpenNotes}>
        Open Notes
      </button>
    </>
  ),
}));
vi.mock("../components/goals/DailyCheckInCard", () => ({
  DailyCheckInCard: () => <div>Daily check-in</div>,
}));
vi.mock("../components/reminders/ReminderIndicator", () => ({
  ReminderIndicator: ({
    onOpenTask,
  }: { onOpenTask?: (id: number) => void }) => (
    <button type="button" onClick={() => onOpenTask?.(12)}>
      Open mocked reminder
    </button>
  ),
}));
vi.mock("../components/calendar/CalendarEventList", () => ({
  CalendarEventList: ({
    date,
    heading,
    variant,
    onOpenEvent,
  }: {
    date: string;
    heading?: string;
    variant?: string;
    onOpenEvent?: (context: { date: string; event: unknown }) => void;
  }) => (
    <div>
      <span>Calendar</span>
      <span>{heading}</span>
      <span>{variant}</span>
      <span data-testid="home-schedule-date">{date}</span>
      <button
        type="button"
        onClick={() =>
          onOpenEvent?.({ date, event: { id: "e-home", title: "Home event" } })
        }
      >
        Open Home event
      </button>
    </div>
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
  QuickTaskInput: ({
    onCreated,
    dueDate,
    placeholder,
  }: {
    onCreated: () => void | Promise<void>;
    dueDate?: string;
    placeholder?: string;
  }) => (
    <div>
      <span>Quick task input</span>
      <span data-testid="quick-task-due-date">{dueDate ?? "today"}</span>
      <span>{placeholder}</span>
      <button type="button" onClick={() => void onCreated()}>
        Simulate quick task
      </button>
    </div>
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

function renderHome(
  overrides: Partial<{
    onOpenNote: (id: number) => void;
    onOpenTask: (id: number) => void;
    onOpenTasks: () => void;
    onOpenGoal: (id: number) => void;
    onOpenGoals: () => void;
    onOpenNotes: () => void;
    onOpenCalendarEvent: (context: { date: string; event: unknown }) => void;
  }> = {},
) {
  return render(
    <HomeView
      onOpenNote={overrides.onOpenNote ?? vi.fn()}
      onOpenTask={overrides.onOpenTask ?? vi.fn()}
      onOpenTasks={overrides.onOpenTasks ?? vi.fn()}
      onOpenGoal={overrides.onOpenGoal ?? vi.fn()}
      onOpenGoals={overrides.onOpenGoals ?? vi.fn()}
      onOpenNotes={overrides.onOpenNotes ?? vi.fn()}
      onOpenCalendarEvent={overrides.onOpenCalendarEvent ?? vi.fn()}
    />,
  );
}

describe("HomeView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([todayTask]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getTomorrowsTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.completeTask).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps independent modules mounted during initial task loading", () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockReturnValue(new Promise(() => {}));
    renderHome();

    expect(
      screen.getByRole("status", { name: "Loading Home tasks" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Daily check-in")).toBeInTheDocument();
    expect(
      screen.getByTestId("home-schedule-date"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open mocked goal" }),
    ).toBeInTheDocument();
  });

  it("contains task failure and retries without hiding independent modules", async () => {
    vi.mocked(tasksRepo.getTodaysTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([todayTask]);
    renderHome();

    await screen.findByRole("button", { name: "Retry tasks" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load today's tasks.",
    );
    expect(screen.getByText("Daily check-in")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry tasks" }));
    expect(
      await screen.findByText("Write implementation plan"),
    ).toBeInTheDocument();
  });

  it("keeps task capture and timeline controls available after an initial task read failure", async () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockRejectedValue(new Error("read failed"));
    vi.mocked(tasksRepo.getOverdueTasks).mockRejectedValue(new Error("read failed"));
    vi.mocked(tasksRepo.getTomorrowsTasks).mockRejectedValue(new Error("read failed"));

    renderHome();

    await screen.findByRole("button", { name: "Retry tasks" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load today's tasks.",
    );
    expect(screen.getByRole("tab", { name: "Today" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Tomorrow" })).toBeInTheDocument();
    expect(screen.getByText("Quick task input")).toBeInTheDocument();
    expect(screen.queryByText("A clear day")).not.toBeInTheDocument();
  });

  it("makes overdue work the lead action and keeps its due context", async () => {
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([overdueTask]);
    renderHome();

    const lead = await screen.findByTestId("home-task-lead");
    expect(lead).toHaveTextContent("Pay electricity bill");
    expect(lead).toHaveTextContent("due-visible");
    expect(screen.getByText("Overdue. Start here.")).toHaveClass(
      "text-warning",
    );
  });

  it("uses plain overdue copy without an em dash", async () => {
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([overdueTask]);
    renderHome();
    expect(await screen.findByText("Overdue. Start here.")).toBeInTheDocument();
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

    expect(
      screen.queryByRole("status", { name: "Loading Home tasks" }),
    ).not.toBeInTheDocument();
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
    vi.mocked(tasksRepo.completeTask).mockRejectedValue(
      new Error("write failed"),
    );
    renderHome();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Complete Write implementation plan",
      }),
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

    fireEvent.click(
      screen.getByRole("button", { name: "Simulate quick task" }),
    );
    expect(
      screen.queryByRole("status", { name: "Loading Home tasks" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Write implementation plan")).toBeInTheDocument();

    resolveRefresh?.([
      { ...todayTask, id: 8, title: "New quick task" },
      todayTask,
    ]);
    expect(await screen.findByText("New quick task")).toBeInTheDocument();
  });

  it("emits exact task, reminder, goal, and note ids", async () => {
    const onOpenTask = vi.fn();
    const onOpenGoal = vi.fn();
    const onOpenNote = vi.fn();
    renderHome({ onOpenTask, onOpenGoal, onOpenNote });

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open Write implementation plan",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Open mocked reminder" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Open mocked goal" }));
    fireEvent.click(screen.getByRole("button", { name: "Open mocked note" }));

    expect(onOpenTask).toHaveBeenNthCalledWith(1, 7);
    expect(onOpenTask).toHaveBeenNthCalledWith(2, 12);
    expect(onOpenGoal).toHaveBeenCalledWith(4);
    expect(onOpenNote).toHaveBeenCalledWith(9);
  });

  it("opens support workspaces from Home", async () => {
    const onOpenGoals = vi.fn();
    const onOpenNotes = vi.fn();
    renderHome({ onOpenGoals, onOpenNotes });

    await screen.findByRole("button", { name: "Open Goals" });
    fireEvent.click(screen.getByRole("button", { name: "Open Goals" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Notes" }));

    expect(onOpenGoals).toHaveBeenCalledOnce();
    expect(onOpenNotes).toHaveBeenCalledOnce();
  });

  it("uses the shared wide container and stable responsive composition", async () => {
    renderHome();
    const grid = await screen.findByTestId("home-grid");
    expect(grid).toHaveClass(
      "grid-cols-1",
      "gap-8",
      "desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]",
    );
    expect(screen.getByTestId("home-primary")).toHaveTextContent(
      "Daily check-in",
    );
    expect(screen.getByTestId("home-primary")).toHaveTextContent(
      "Open mocked reminder",
    );
    const surface = screen.getByTestId("home-task-surface");
    expect(surface).toHaveTextContent("Calendar");
    expect(surface).toHaveTextContent("Schedule");
    expect(surface).toHaveTextContent("plain");
    expect(surface).toHaveTextContent("Open mocked reminder");
    expect(surface).not.toHaveTextContent("Daily check-in");
    expect(surface).not.toHaveTextContent("Focus field");
    expect(screen.getByTestId("home-secondary")).toHaveTextContent(
      "Open mocked goalOpen GoalsOpen mocked noteOpen Notes",
    );
    expect(grid.closest(".max-w-7xl")).not.toBeNull();
    expect(grid.className).not.toMatch(/motion-.*-enter|motion-fade-in/);
  });

  it("labels the count with what's actually rendered when tasks exceed the 6-item cap", async () => {
    const manyTasks = Array.from({ length: 8 }, (_, i) => ({
      ...todayTask,
      id: 100 + i,
      title: `Task ${i}`,
    }));
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue(manyTasks);
    renderHome();

    await screen.findByText("Task 0");
    expect(screen.getByText("6 tasks in view")).toBeInTheDocument();
  });

  it("refreshes the greeting/date when the clock rolls to a new minute", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T23:59:00"));
    renderHome();
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      screen.getByText(formatDate(new Date("2026-07-17T23:59:00"))),
    ).toBeInTheDocument();

    vi.setSystemTime(new Date("2026-07-18T00:01:00"));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    expect(
      screen.getByText(formatDate(new Date("2026-07-18T00:01:00"))),
    ).toBeInTheDocument();
  });

  it("uses the greeting as Home's page heading", async () => {
    renderHome();
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      /Good (morning|afternoon|evening|night)/,
    );
  });

  it("renders Today/Tomorrow segmented toggle and switches view when clicked", async () => {
    const mockToday = [
      { id: 1, title: "Today task", completed: 0 },
    ] as unknown as Task[];
    const mockTomorrow = [
      { id: 2, title: "Tomorrow task", completed: 0 },
    ] as unknown as Task[];
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue(mockToday);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getTomorrowsTasks).mockResolvedValue(mockTomorrow);

    render(
      <HomeView
        onOpenNote={vi.fn()}
        onOpenTask={vi.fn()}
        onOpenTasks={vi.fn()}
        onOpenGoal={vi.fn()}
        onOpenGoals={vi.fn()}
        onOpenNotes={vi.fn()}
        onOpenCalendarEvent={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Today task")).toBeInTheDocument();
    });

    const tomorrowTab = screen.getByRole("tab", { name: "Tomorrow" });
    expect(tomorrowTab).toBeInTheDocument();
    expect(tomorrowTab).toHaveAttribute("aria-selected", "false");

    fireEvent.click(tomorrowTab);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Tomorrow" }),
      ).toBeInTheDocument();
      expect(screen.getByText("Tomorrow task")).toBeInTheDocument();
      expect(tomorrowTab).toHaveAttribute("aria-selected", "true");
    });
  });

  it("connects Today and Tomorrow tabs to a labelled task panel and supports arrow keys", async () => {
    renderHome();
    const today = await screen.findByRole("tab", { name: "Today" });
    const tomorrow = screen.getByRole("tab", { name: "Tomorrow" });
    const panel = screen.getByRole("tabpanel");

    expect(today).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", today.id);
    expect(today).toHaveAttribute("tabindex", "0");
    expect(tomorrow).toHaveAttribute("tabindex", "-1");

    fireEvent.keyDown(today, { key: "ArrowRight" });
    await waitFor(() => expect(tomorrow).toHaveAttribute("aria-selected", "true"));
    expect(tomorrow).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      tomorrow.id,
    );

    fireEvent.keyDown(tomorrow, { key: "ArrowLeft" });
    await waitFor(() => expect(today).toHaveAttribute("aria-selected", "true"));
  });

  it("passes the selected tab's exact local date into Schedule", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T12:00:00"));
    renderHome();

    expect(screen.getByTestId("home-schedule-date")).toHaveTextContent(
      "2026-07-17",
    );

    fireEvent.click(screen.getByRole("tab", { name: "Tomorrow" }));
    expect(screen.getByTestId("home-schedule-date")).toHaveTextContent(
      "2026-07-18",
    );
  });

  it("binds Quick Task's due date to the selected tab's day", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T12:00:00"));
    renderHome();

    expect(screen.getByTestId("quick-task-due-date")).toHaveTextContent(
      "today",
    );

    fireEvent.click(screen.getByRole("tab", { name: "Tomorrow" }));
    expect(screen.getByTestId("quick-task-due-date")).toHaveTextContent(
      "2026-07-18",
    );
  });

  it("hands the exact date and event context to the calendar handoff", async () => {
    const onOpenCalendarEvent = vi.fn();
    renderHome({ onOpenCalendarEvent });

    fireEvent.click(
      await screen.findByRole("button", { name: "Open Home event" }),
    );
    expect(onOpenCalendarEvent).toHaveBeenCalledWith({
      date: formatLocalDateKey(),
      event: { id: "e-home", title: "Home event" },
    });
  });

  it("keeps TodayHabits and DailyCheckIn outside the Day overview", async () => {
    renderHome();
    await screen.findByText("Write implementation plan");

    const surface = screen.getByTestId("home-task-surface");
    expect(surface).not.toHaveTextContent("Daily check-in");
    expect(surface).not.toHaveTextContent("Focus field");
    expect(screen.getByText("Daily check-in")).toBeInTheDocument();
    expect(screen.getByText("Focus field")).toBeInTheDocument();
  });

  it("keeps ambient Home text bare — no card around the greeting or supporting rail", async () => {
    renderHome();

    const heading = await screen.findByRole("heading", { level: 1 });
    const header = heading.closest("header");
    expect(header).not.toHaveClass("home-ambient-quiet");
    expect(header).toHaveClass("pt-2");

    const aside = screen.getByLabelText("Home supporting information");
    expect(aside).not.toHaveClass("home-ambient-quiet");
    expect(aside).toHaveClass("min-w-0", "space-y-8");

    expect(screen.getByTestId("home-task-surface")).toHaveClass("shadow-lift");
  });
});

describe("HomeView with TodayHabits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getTomorrowsTasks).mockResolvedValue([]);
  });

  it("renders without crashing when no habits are scheduled", async () => {
    render(
      <HomeView
        onOpenNote={vi.fn()}
        onOpenTask={vi.fn()}
        onOpenTasks={vi.fn()}
        onOpenGoal={vi.fn()}
        onOpenGoals={vi.fn()}
        onOpenNotes={vi.fn()}
        onOpenCalendarEvent={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(document.body.textContent).not.toContain("Today's habits");
    });
  });
});
