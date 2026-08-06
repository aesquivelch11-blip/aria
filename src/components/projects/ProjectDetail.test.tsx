import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../../db/repositories/tasks";
import type { Task } from "../../db/types";
import { ProjectDetail } from "./ProjectDetail";

vi.mock("../../db/repositories/tasks", () => ({
  getTasksByProject: vi.fn().mockResolvedValue([]),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
  deleteTask: vi.fn().mockResolvedValue(undefined),
  updateKanbanStatus: vi.fn(),
  updateSortOrder: vi.fn(),
  updateTaskOrder: vi.fn(),
}));

let taskListOnReorder: ((tasks: Task[]) => void) | null = null;
vi.mock("../tasks/TaskList", () => ({
  TaskList: vi.fn(
    ({
      tasks,
      onToggleComplete,
      onClick,
      onReorder,
    }: {
      tasks: Task[];
      onToggleComplete: (id: number) => void;
      onClick: (task: Task) => void;
      onReorder: (tasks: Task[]) => void;
    }) => {
      taskListOnReorder = onReorder;
      return (
        <div>
          {tasks.map((task) => (
            <button type="button" key={task.id} onClick={() => onClick?.(task)}>
              {task.title}
            </button>
          ))}
        </div>
      );
    },
  ),
}));

const sampleTask: Task = {
  id: 10,
  project_id: 1,
  title: "Existing task",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0 as const,
  completed_at: null,
  created_at: "2026-07-16T00:00:00Z",
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
  recurrence_source_task_id: null,
  reminder_at: null,
  reminder_sent: 0 as const,
  recurrence_rule: null,
  goal_id: null,
};
vi.mock("../../db/repositories/big_goals", () => ({
  getAllBigGoals: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../db/repositories/notes", () => ({
  getNotesByProject: vi.fn().mockResolvedValue([
    {
      id: 44,
      title: "Project brief",
      content_markdown: "Body",
      project_id: 1,
      created_at: "2026-07-16T00:00:00Z",
      updated_at: "2026-07-16T00:00:00Z",
    },
  ]),
}));

const project = {
  id: 1,
  name: "Test",
  description: "",
  goal_id: null,
  created_at: "2026-01-01T00:00:00Z",
};
const baseProps = {
  project,
  goals: [] as { id: number; title: string }[],
  tagSuggestions: [] as string[],
  onBack: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onOpenNote: vi.fn(),
};

async function renderDetail(props = baseProps) {
  const view = render(<ProjectDetail {...props} />);
  // Flush the mount-time getTasksByProject/getAllBigGoals promises.
  await act(async () => {});
  return view;
}

describe("ProjectDetail actions", () => {
  it("invokes onEdit when Edit project is clicked", async () => {
    await renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /Edit project/i }));
    expect(baseProps.onEdit).toHaveBeenCalledTimes(1);
  });

  it("invokes onDelete when Delete project is clicked", async () => {
    await renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /Delete project/i }));
    expect(baseProps.onDelete).toHaveBeenCalledTimes(1);
  });

  it("invokes onBack when Back is clicked", async () => {
    await renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(baseProps.onBack).toHaveBeenCalledTimes(1);
  });
});

describe("ProjectDetail view toggle ARIA", () => {
  it("has accessible names 'List view' and 'Kanban view'", async () => {
    await renderDetail();
    expect(
      screen.getByRole("button", { name: "List view" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kanban view" }),
    ).toBeInTheDocument();
  });

  it("sets aria-pressed true only on the active view mode", async () => {
    await renderDetail();
    const listBtn = screen.getByRole("button", { name: "List view" });
    const kanbanBtn = screen.getByRole("button", { name: "Kanban view" });

    expect(listBtn).toHaveAttribute("aria-pressed", "true");
    expect(kanbanBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(kanbanBtn);

    expect(listBtn).toHaveAttribute("aria-pressed", "false");
    expect(kanbanBtn).toHaveAttribute("aria-pressed", "true");
  });
});

it("renders linked notes and opens the exact note", async () => {
  await renderDetail();

  fireEvent.click(
    await screen.findByRole("button", { name: "Open note Project brief" }),
  );

  expect(baseProps.onOpenNote).toHaveBeenCalledWith(44);
});

it("confirms deletion of the task being edited", async () => {
  vi.mocked(
    (await import("../../db/repositories/tasks")).getTasksByProject,
  ).mockResolvedValueOnce([sampleTask]);
  await renderDetail();

  // Click the task in the list to open the edit form
  fireEvent.click(await screen.findByText("Existing task"));

  // The TaskForm should now show the delete button
  fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
  expect(tasksRepo.deleteTask).not.toHaveBeenCalled();

  fireEvent.click(
    screen.getByRole("button", { name: "Delete task permanently" }),
  );
  await waitFor(() => expect(tasksRepo.deleteTask).toHaveBeenCalledWith(10));
});

it("shows the shared empty state when the project has no tasks", async () => {
  await renderDetail();
  expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  expect(
    screen.getByText("Add the first task to start shaping this project."),
  ).toBeInTheDocument();
});

it("renders the project description in the header", async () => {
  await renderDetail({
    ...baseProps,
    project: { ...project, description: "Ship the MVP" },
  });
  expect(screen.getByText("Ship the MVP")).toBeInTheDocument();
});

it("persists a project reorder with one batch repository call", async () => {
  const task1: Task = { ...sampleTask, id: 1, sort_order: 0 };
  const task2: Task = { ...sampleTask, id: 2, sort_order: 1, title: "Task 2" };
  const task3: Task = { ...sampleTask, id: 3, sort_order: 2, title: "Task 3" };
  vi.mocked(tasksRepo.getTasksByProject).mockResolvedValueOnce([
    task1,
    task2,
    task3,
  ]);

  await renderDetail();
  await act(async () => {
    await taskListOnReorder?.([task3, task1, task2]);
  });

  expect(tasksRepo.updateTaskOrder).toHaveBeenCalledWith([3, 1, 2]);
  expect(tasksRepo.updateSortOrder).not.toHaveBeenCalled();
});

it("restores task order and reports a failed reorder", async () => {
  const task1: Task = { ...sampleTask, id: 1, sort_order: 0 };
  const task2: Task = { ...sampleTask, id: 2, sort_order: 1, title: "Task 2" };
  vi.mocked(tasksRepo.getTasksByProject).mockResolvedValueOnce([
    task1,
    task2,
  ]);
  vi.mocked(tasksRepo.updateTaskOrder).mockRejectedValueOnce(
    new Error("write failed"),
  );

  await renderDetail();
  const callsBeforeReorder = vi.mocked(tasksRepo.getTasksByProject).mock.calls
    .length;
  await act(async () => {
    await taskListOnReorder?.([task2, task1]);
  });

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Task order couldn't be saved. Reload and try again.",
  );
  expect(tasksRepo.getTasksByProject).toHaveBeenCalledTimes(
    callsBeforeReorder + 1,
  );
});
