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
    expect(
      screen.getByRole("button", { name: "Mark as done" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Open task: Write accessibility plan",
      }),
    ).toBeInTheDocument();

    const sortable = handle.closest(".motion-sortable-item");
    expect(sortable).toBeInTheDocument();
    expect(sortable).not.toHaveAttribute(
      "style",
      expect.stringContaining("transition"),
    );
    expect(handle).toHaveClass("cursor-grab", "pressable", "transition-colors");
  });
});
