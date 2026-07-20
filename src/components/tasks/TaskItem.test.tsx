import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { TaskItem } from "./TaskItem";

const task: Task = {
  id: 7,
  title: "Write accessibility plan",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-14T09:00:00",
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

describe("TaskItem", () => {
  it("renders sibling named buttons without nesting them", () => {
    const onToggleComplete = vi.fn();
    const onClick = vi.fn();
    const { container } = render(
      <TaskItem
        task={task}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const completionButton = screen.getByRole("button", {
      name: "Mark as done",
    });
    const detailsButton = screen.getByRole("button", {
      name: "Open task: Write accessibility plan",
    });

    expect(container.firstElementChild?.tagName).toBe("DIV");
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(completionButton).toHaveAttribute("aria-pressed", "false");
    expect(completionButton.querySelector("button")).toBeNull();
    expect(detailsButton.querySelector("button")).toBeNull();

    fireEvent.click(detailsButton);
    expect(onClick).toHaveBeenCalledWith(task);
    expect(onToggleComplete).not.toHaveBeenCalled();

    fireEvent.click(completionButton);
    expect(onToggleComplete).toHaveBeenCalledWith(7);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("announces the completed state", () => {
    render(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Mark as not done" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("animates only the entering check and preserves toggle isolation", () => {
    const onToggleComplete = vi.fn();
    const onClick = vi.fn();
    render(
      <TaskItem
        task={{ ...task, completed: 1, completed_at: "2026-07-14T12:00:00" }}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const toggle = screen.getByRole("button", { name: "Mark as not done" });
    expect(toggle.querySelector("svg")).toHaveClass("motion-task-check-enter");

    fireEvent.click(toggle);
    expect(onToggleComplete).toHaveBeenCalledWith(7);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("ripples only when a task transitions to completed", () => {
    const onToggleComplete = vi.fn();
    const onClick = vi.fn();
    const { rerender } = render(
      <TaskItem
        task={task}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const pending = screen.getByRole("button", { name: "Mark as done" });
    expect(pending.querySelector("span")).not.toHaveClass(
      "motion-task-check-ripple",
    );

    rerender(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const done = screen.getByRole("button", { name: "Mark as not done" });
    expect(done.querySelector("span")).toHaveClass("motion-task-check-ripple");
  });

  it("does not ripple for tasks that mount already completed", () => {
    render(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
      />,
    );

    const done = screen.getByRole("button", { name: "Mark as not done" });
    expect(done.querySelector("span")).not.toHaveClass(
      "motion-task-check-ripple",
    );
  });

  it("renders a drag handle as a sibling of completion and detail actions", () => {
    render(
      <TaskItem
        task={task}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
        dragHandle={
          <button
            type="button"
            aria-label="Reorder task: Write accessibility plan"
          >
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
      screen.getByRole("button", {
        name: "Open task: Write accessibility plan",
      }),
    ).toBeDisabled();
  });

  describe("local date handling", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 6, 15, 23, 30));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows Today for a due date matching local calendar day at evening local time", () => {
      render(
        <TaskItem
          task={{ ...task, due_date: "2026-07-15" }}
          onToggleComplete={vi.fn()}
          onClick={vi.fn()}
        />,
      );

      expect(screen.getByText("Today")).toBeTruthy();
    });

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
  });
});
