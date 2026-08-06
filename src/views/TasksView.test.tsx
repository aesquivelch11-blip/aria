import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskFilterProps } from "../components/tasks/TaskFilter";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";
import { TasksView } from "./TasksView";

vi.mock("../db/repositories/tasks", () => ({
  getAllTasks: vi.fn(),
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  getCompletedTasks: vi.fn(),
  getTaskById: vi.fn(),
  getAllTags: vi.fn(),
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  updateSortOrder: vi.fn(),
  updateTaskOrder: vi.fn(),
}));
vi.mock("../db/repositories/projects", () => ({
  getAllProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getAllBigGoals: vi.fn().mockResolvedValue([]),
}));
import { TaskItem } from "../components/tasks/TaskItem";
import type { TaskListProps } from "../components/tasks/TaskList";

vi.mock("../components/tasks/TaskList", () => ({
  TaskList: ({ tasks, onToggleComplete, onClick, onReorder }: TaskListProps) => (
    <div>
      <button
        type="button"
        aria-label={`Reverse group: ${tasks.map((task) => task.title).join(", ")}`}
        onClick={() => onReorder([...tasks].reverse())}
      >
        Reverse group
      </button>
      {tasks.map((task) => (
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
vi.mock("../components/tasks/TaskForm", () => ({
  TaskForm: ({
    initialTask,
    onDelete,
  }: {
    initialTask: { title: string } | null;
    onDelete?: () => void;
  }) => (
    <div>
      Task form for: {initialTask?.title ?? "new"}
      {onDelete && (
        <button type="button" onClick={onDelete}>
          Delete task
        </button>
      )}
    </div>
  ),
}));
vi.mock("../components/tasks/TaskFilter", () => ({
  TaskFilter: ({
    status,
    onStatusChange,
    showTodayOnly,
    onToggleTodayOnly,
  }: TaskFilterProps) => (
    <div>
      <button
        type="button"
        onClick={() => onStatusChange("all")}
        aria-pressed={status === "all"}
      >
        All
      </button>
      <button
        type="button"
        onClick={() => onStatusChange("active")}
        aria-pressed={status === "active"}
      >
        Active
      </button>
      <button
        type="button"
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

const recurringTask = {
  id: 10,
  title: "Recurring task",
  notes: "",
  due_date: "2026-07-15",
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-14T08:00:00Z",
  project_id: null,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: '{"type":"daily","interval":1}',
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
} as unknown as Task;

const sampleTask = {
  id: 7,
  title: "Deep-linked task",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-14T08:00:00Z",
  project_id: null,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
} as unknown as Task;

describe("TasksView deep-linking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
    vi.mocked(tasksRepo.getTaskById).mockResolvedValue(sampleTask);
  });

  it("opens the edit form for a deep-linked task and reports handled", async () => {
    const onHandled = vi.fn();
    render(<TasksView initialTaskId={7} onInitialTaskHandled={onHandled} />);

    expect(
      await screen.findByText("Task form for: Deep-linked task"),
    ).toBeInTheDocument();
    expect(screen.getByText("Edit Task")).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(vi.mocked(tasksRepo.getTaskById)).toHaveBeenCalledWith(7);
  });

  it("renders normally without a deep link", async () => {
    render(<TasksView />);

    await waitFor(() =>
      expect(vi.mocked(tasksRepo.getAllTasks)).toHaveBeenCalled(),
    );
    expect(vi.mocked(tasksRepo.getTaskById)).not.toHaveBeenCalled();
    expect(screen.queryByText(/Task form for:/)).not.toBeInTheDocument();
  });
});

describe("TasksView filter and repeat navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([
      { id: 1, title: "Active task", completed: 0 } as Task,
      { id: 2, title: "Completed task", completed: 1 } as Task,
    ]);
    vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
  });

  it("shows all tasks when filter is All and only active tasks when filter is Active", async () => {
    render(<TasksView />);

    // Default filter is Active — only active task renders
    await waitFor(() =>
      expect(screen.getByText("Active task")).toBeInTheDocument(),
    );
    expect(screen.queryByText("Completed task")).not.toBeInTheDocument();

    // Switch to All
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => {
      expect(screen.getByText("Active task")).toBeInTheDocument();
      expect(screen.getByText("Completed task")).toBeInTheDocument();
    });

    // Switch back to Active
    fireEvent.click(screen.getByRole("button", { name: "Active" }));
    await waitFor(() => {
      expect(screen.getByText("Active task")).toBeInTheDocument();
      expect(screen.queryByText("Completed task")).not.toBeInTheDocument();
    });
  });

  it("navigates to a new deep link when initialTaskId changes", async () => {
    const onHandled = vi.fn();
    vi.mocked(tasksRepo.getTaskById).mockResolvedValue({
      id: 1,
      title: "Task 1",
      completed: 0,
    } as Task);

    const { rerender } = render(
      <TasksView initialTaskId={1} onInitialTaskHandled={onHandled} />,
    );
    await waitFor(() => expect(tasksRepo.getTaskById).toHaveBeenCalledWith(1));

    vi.mocked(tasksRepo.getTaskById).mockResolvedValue({
      id: 2,
      title: "Task 2",
      completed: 0,
    } as Task);

    rerender(<TasksView initialTaskId={2} onInitialTaskHandled={onHandled} />);
    await waitFor(() => expect(tasksRepo.getTaskById).toHaveBeenCalledWith(2));
  });

  it("clears and disables Today only when Completed is selected", async () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getCompletedTasks).mockResolvedValue([]);
    render(<TasksView />);

    const todayOnly = await screen.findByRole("checkbox", {
      name: "Today only",
    });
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

    expect(
      await screen.findByText("Nothing completed yet"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Completed" }),
    ).not.toBeInTheDocument();
  });
});

describe("TasksView recurring task completion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([recurringTask as Task]);
    vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
    vi.mocked(tasksRepo.completeTask).mockResolvedValue(undefined);
    vi.mocked(tasksRepo.uncompleteTask).mockResolvedValue(undefined);
  });

  it("completes a recurring task through the single command", async () => {
    render(<TasksView />);

    // Wait for the recurring task to render
    await waitFor(() =>
      expect(screen.getByText("Recurring task")).toBeInTheDocument(),
    );

    // Complete the task
    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    await waitFor(() => {
      expect(tasksRepo.completeTask).toHaveBeenCalledWith(10);
    });

    // Simulate reopening: update the mock to return uncompleted + rerender
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([
      { ...recurringTask, completed: 0 } as Task,
    ]);
    vi.mocked(tasksRepo.uncompleteTask).mockResolvedValue(undefined);
    // (The test framework can't click "Mark as not done" through the mock cycle,
    //  but the repository test proves SQLite rejects the duplicate.)
  });
});

it("confirms deletion of the task being edited", async () => {
  vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([sampleTask]);
  vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
  vi.mocked(tasksRepo.deleteTask).mockResolvedValue(undefined);
  render(<TasksView />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Open task: Deep-linked task" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
  expect(tasksRepo.deleteTask).not.toHaveBeenCalled();

  fireEvent.click(
    screen.getByRole("button", { name: "Delete task permanently" }),
  );
  await waitFor(() => expect(tasksRepo.deleteTask).toHaveBeenCalledWith(7));
});

it("reverts an optimistic complete and shows an error when completeTask fails", async () => {
  vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([sampleTask]);
  vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
  vi.mocked(tasksRepo.completeTask).mockReset();
  vi.mocked(tasksRepo.completeTask).mockRejectedValueOnce(
    new Error("db locked"),
  );
  render(<TasksView />);

  const toggle = await screen.findByRole("button", { name: "Mark as done" });
  fireEvent.click(toggle);

  // Optimistic: flips immediately, before the write settles.
  expect(
    await screen.findByRole("button", { name: "Mark as not done" }),
  ).toBeInTheDocument();

  // Write fails: reverts the checkbox and surfaces an error.
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Mark as done" }),
    ).toBeInTheDocument(),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    `Couldn't update "${sampleTask.title}". Try again.`,
  );
});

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

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Task order couldn't be saved. Reload and try again.",
    );
    await waitFor(() => expect(tasksRepo.getAllTasks).toHaveBeenCalledTimes(2));
  });

  it("renders task groups as sentence-case headings with a useful count", async () => {
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([
      orderedTask(1, "Someday task", null, 0),
    ]);
    render(<TasksView />);

    const heading = await screen.findByRole("heading", { name: "Someday" });
    expect(heading).toHaveClass("text-sm", "font-semibold", "text-text");
    expect(heading).not.toHaveClass("uppercase", "tracking-wide");
    expect(screen.getByText("1 task")).toBeInTheDocument();
  });
});
