import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { TaskTable } from "./TaskTable";

const baseTask: Task = {
  id: 7,
  title: "Write accessibility plan",
  notes: "Draft the plan and review it with the team.",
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

function renderTable(tasks: Task[] = [baseTask], groups?: { label: string; tasks: Task[] }[]) {
  const onToggleComplete = vi.fn();
  const onClick = vi.fn();
  const onReorder = vi.fn();
  render(
    <TaskTable
      groups={
        groups ?? [
          { label: "Today", tasks },
        ]
      }
      projects={[{ id: 1, name: "Work" }]}
      goals={[{ id: 2, title: "Ship v2" }]}
      onToggleComplete={onToggleComplete}
      onClick={onClick}
      onReorder={onReorder}
    />,
  );
  return { onToggleComplete, onClick, onReorder };
}

describe("TaskTable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 17, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders column headers and group headings with a useful count", () => {
    renderTable(
      [baseTask, { ...baseTask, id: 8, title: "Second task" }],
      [
        { label: "Overdue", tasks: [baseTask] },
        {
          label: "Someday",
          tasks: [
            { ...baseTask, id: 8, title: "Second task" },
            { ...baseTask, id: 9, title: "Third task" },
          ],
        },
      ],
    );

    for (const header of ["Task", "Due", "Project", "Tags"]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
    }
    const overdue = screen.getByRole("heading", { name: /Overdue/ });
    expect(overdue).toHaveClass("text-sm", "font-semibold", "text-text");
    expect(overdue).not.toHaveClass("uppercase", "tracking-wide");
    expect(screen.getByText("1 task")).toBeInTheDocument();
    expect(screen.getByText("2 tasks")).toBeInTheDocument();
  });

  it("renders a dedicated drag handle per row with the motion contract", () => {
    renderTable();

    const handle = screen.getByRole("button", {
      name: "Reorder task: Write accessibility plan",
    });
    expect(handle).toBeInTheDocument();
    expect(handle).toHaveClass("cursor-grab", "pressable", "transition-colors");
    expect(handle.closest(".motion-sortable-item")).toBeInTheDocument();
    expect(handle.closest(".motion-sortable-item")).not.toHaveAttribute(
      "style",
      expect.stringContaining("transition"),
    );
  });

  it("shows due, project and tags per row", () => {
    renderTable([
      {
        ...baseTask,
        due_date: "2026-07-17",
        project_id: 1,
        goal_id: 2,
        recurrence_rule: '{"type":"weekly","interval":2}',
        tags: '["focus","deep"]',
      },
    ]);

    const row = screen.getByTestId("task-row-7");
    expect(within(row).getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Work")).toBeInTheDocument();
    expect(screen.getByText("focus")).toBeInTheDocument();
    expect(screen.getByText("deep")).toBeInTheDocument();
  });

  it("opens the task on title click and toggles on checkbox click", () => {
    const { onToggleComplete, onClick } = renderTable();

    fireEvent.click(
      screen.getByRole("button", { name: "Open task: Write accessibility plan" }),
    );
    expect(onClick).toHaveBeenCalledWith(baseTask);

    fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
    expect(onToggleComplete).toHaveBeenCalledWith(7);
  });

  it("ripples only when a task transitions to completed", () => {
    const { rerender } = render(
      <TaskTable
        groups={[{ label: "Today", tasks: [baseTask] }]}
        projects={[]}
        goals={[]}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        onReorder={vi.fn()}
      />,
    );

    const pending = screen.getByRole("button", { name: "Mark as done" });
    expect(pending.querySelector("span")).not.toHaveClass(
      "motion-task-check-ripple",
    );

    rerender(
      <TaskTable
        groups={[{ label: "Today", tasks: [{ ...baseTask, completed: 1 }] }]}
        projects={[]}
        goals={[]}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        onReorder={vi.fn()}
      />,
    );

    const done = screen.getByRole("button", { name: "Mark as not done" });
    expect(done.querySelector("span")).toHaveClass("motion-task-check-ripple");
  });

  it("shows a preview after hovering a row and closes it on leave", () => {
    renderTable();

    const row = screen.getByTestId("task-row-7");
    fireEvent.pointerOver(row);
    expect(screen.queryByTestId("task-row-preview")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    const preview = screen.getByTestId("task-row-preview");
    expect(preview).toHaveTextContent("Write accessibility plan");
    expect(preview).toHaveTextContent("Draft the plan and review it with the team.");
    expect(preview).toHaveAttribute("aria-hidden", "true");

    fireEvent.pointerLeave(row);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.queryByTestId("task-row-preview")).not.toBeInTheDocument();
  });

  it("does not open a preview when hovering a button inside the row", () => {
    renderTable();

    fireEvent.pointerOver(
      screen.getByRole("button", { name: "Mark as done" }),
    );
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("task-row-preview")).not.toBeInTheDocument();
  });

  it("keeps a single preview that follows the hovered row", () => {
    renderTable(
      [baseTask, { ...baseTask, id: 8, title: "Second task", notes: "Second notes" }],
    );

    fireEvent.pointerOver(screen.getByTestId("task-row-7"));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerOver(screen.getByTestId("task-row-8"));
    act(() => {
      vi.advanceTimersByTime(200);
    });

    const preview = screen.getByTestId("task-row-preview");
    expect(preview).toHaveTextContent("Second task");
    expect(preview).toHaveTextContent("Second notes");
    expect(preview).not.toHaveTextContent("Write accessibility plan");
  });

  it("dismisses the preview on scroll instead of floating over stale coordinates", () => {
    renderTable();

    fireEvent.pointerOver(screen.getByTestId("task-row-7"));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByTestId("task-row-preview")).toBeInTheDocument();

    fireEvent.scroll(window);
    expect(screen.queryByTestId("task-row-preview")).not.toBeInTheDocument();
  });

  it("renders preview metadata for project, goal, recurrence and tags", () => {
    renderTable([
      {
        ...baseTask,
        project_id: 1,
        goal_id: 2,
        recurrence_rule: '{"type":"weekly","interval":2}',
        tags: '["focus"]',
      },
    ]);

    fireEvent.pointerOver(screen.getByTestId("task-row-7"));
    act(() => {
      vi.advanceTimersByTime(200);
    });

    const preview = screen.getByTestId("task-row-preview");
    expect(preview).toHaveTextContent("Work");
    expect(preview).toHaveTextContent("Ship v2");
    expect(preview).toHaveTextContent("Every 2 weeks");
    expect(preview).toHaveTextContent("focus");
  });
});
