import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { TaskForm } from "./TaskForm";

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

function renderTaskForm(onSave = vi.fn(), onCancel = vi.fn()) {
  render(
    <TaskForm
      projects={[{ id: 2, name: "Accessibility" }]}
      goals={[{ id: 4, title: "Ship Aria" }]}
      tagSuggestions={["focus"]}
      onSave={onSave}
      onCancel={onCancel}
    />,
  );

  return { onSave, onCancel };
}

function openTaskDetails() {
  fireEvent.click(screen.getByRole("button", { name: "More details" }));
}

describe("TaskForm", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("associates every visible form control with a label", () => {
    renderTaskForm();

    expect(
      screen.getByRole("form", { name: "Create task" }),
    ).toBeInTheDocument();
    openTaskDetails();
    for (const label of [
      "Task title",
      "Notes",
      "Due date",
      "Due time",
      "Project",
      "Goal",
      "Tags",
      "Reminder date",
      "Reminder time",
      "Repeat",
    ]) {
      const control = screen.getByLabelText(label);
      expect(control).toHaveAttribute("id");
    }

    fireEvent.change(screen.getByLabelText("Repeat"), {
      target: { value: "daily" },
    });
    expect(screen.getByLabelText("Repeat interval")).toHaveAttribute("id");
  });

  it("submits labeled values and names the remove-tag icon button", () => {
    const { onSave } = renderTaskForm();

    fireEvent.change(screen.getByLabelText("Task title"), {
      target: { value: "  Audit controls  " },
    });
    fireEvent.change(screen.getByLabelText("Notes"), {
      target: { value: "Keyboard and screen reader pass" },
    });
    openTaskDetails();
    fireEvent.change(screen.getByLabelText("Project"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("Tags"), {
      target: { value: "focus" },
    });
    fireEvent.keyDown(screen.getByLabelText("Tags"), { key: "Enter" });

    expect(
      screen.getByRole("button", { name: "Remove tag focus" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Task" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Audit controls",
      notes: "Keyboard and screen reader pass",
      due_date: null,
      due_time: null,
      project_id: 2,
      goal_id: null,
      reminder_at: null,
      recurrence_rule: null,
      tags: ["focus"],
    });
  });

  it("converts reminder date and time to a UTC ISO instant on save", () => {
    const onSave = vi.fn();
    renderTaskForm(onSave, vi.fn());

    fireEvent.change(screen.getByLabelText("Task title"), {
      target: { value: "Remind me" },
    });
    openTaskDetails();
    fireEvent.change(screen.getByLabelText("Reminder date"), {
      target: { value: "2026-07-15" },
    });
    fireEvent.change(screen.getByLabelText("Reminder time"), {
      target: { value: "09:30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Task" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        reminder_at: expect.stringMatching(/^2026-07-15T/),
      }),
    );
    expect(new Date(onSave.mock.calls[0][0].reminder_at).getHours()).toBe(9);
    expect(new Date(onSave.mock.calls[0][0].reminder_at).getMinutes()).toBe(30);
  });

  it("restores local date and time fields from a UTC reminder instant on edit", () => {
    const utcTimestamp = "2026-07-15T09:30:00.000Z";
    const initialTask = makeTask({ reminder_at: utcTimestamp });
    render(
      <TaskForm
        projects={[]}
        goals={[]}
        tagSuggestions={[]}
        initialTask={initialTask}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const d = new Date(utcTimestamp);
    expect(
      (screen.getByLabelText("Reminder date") as HTMLInputElement).value,
    ).toBe(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
    expect(
      (screen.getByLabelText("Reminder time") as HTMLInputElement).value,
    ).toBe(
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    );
  });

  it("closes an unchanged form via Escape by calling onCancel once", () => {
    const onCancel = vi.fn();
    renderTaskForm(vi.fn(), onCancel);

    fireEvent.keyDown(screen.getByLabelText("Task title"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows Discard changes? after editing and Keep editing does not cancel, Discard changes does", async () => {
    const onCancel = vi.fn();
    renderTaskForm(vi.fn(), onCancel);

    fireEvent.change(screen.getByLabelText("Task title"), {
      target: { value: "Edited title" },
    });

    fireEvent.keyDown(screen.getByLabelText("Task title"), { key: "Escape" });
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByLabelText("Task title"), { key: "Escape" });
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("shows delete only for an existing task", () => {
    const onDelete = vi.fn();
    const existingTask = makeTask();
    const { rerender } = render(
      <TaskForm
        initialTask={existingTask}
        projects={[]}
        goals={[]}
        tagSuggestions={[]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    rerender(
      <TaskForm
        projects={[]}
        goals={[]}
        tagSuggestions={[]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onDelete={onDelete}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Delete task" }),
    ).not.toBeInTheDocument();
  });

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
    expect(
      screen.getByRole("button", { name: "Remove tag focus" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Repeat")).toHaveValue("weekly");
    expect(screen.getByLabelText("Repeat interval")).toHaveValue(2);

    rerender(<TaskForm {...props} initialTask={second} />);

    expect(screen.getByLabelText("Task title")).toHaveValue("Second task");
    expect(screen.getByLabelText("Notes")).toHaveValue("Second notes");
    expect(screen.getByLabelText("Due date")).toHaveValue("");
    expect(screen.getByLabelText("Due time")).toHaveValue("");
    expect(
      screen.getByRole("button", { name: "More details" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
    openTaskDetails();
    expect(screen.getByLabelText("Project")).toHaveValue("");
    expect(screen.getByLabelText("Goal")).toHaveValue("");
    expect(
      screen.queryByRole("button", { name: "Remove tag focus" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Reminder date")).toHaveValue("");
    expect(screen.getByLabelText("Reminder time")).toHaveValue("");
    expect(screen.getByLabelText("Repeat")).toHaveValue("none");
    expect(screen.queryByLabelText("Repeat interval")).not.toBeInTheDocument();

    rerender(<TaskForm {...props} />);
    expect(
      screen.getByRole("form", { name: "Create task" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Task title")).toHaveValue("");
    expect(screen.getByLabelText("Notes")).toHaveValue("");
    expect(
      screen.getByRole("button", { name: "More details" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
  });

  it("protects reminder-only edits from accidental discard", () => {
    renderTaskForm();
    openTaskDetails();
    fireEvent.change(screen.getByLabelText("Reminder date"), {
      target: { value: "2026-07-20" },
    });
    fireEvent.keyDown(screen.getByLabelText("Reminder date"), {
      key: "Escape",
    });
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();
  });

  it("protects recurrence-only edits from accidental discard", () => {
    renderTaskForm();
    openTaskDetails();
    fireEvent.change(screen.getByLabelText("Repeat"), {
      target: { value: "weekly" },
    });
    fireEvent.keyDown(screen.getByLabelText("Repeat"), { key: "Escape" });
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();
  });

  it("collapses secondary fields for a new task and preserves values across toggles", () => {
    const onSave = vi.fn();
    renderTaskForm(onSave, vi.fn());

    expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Tags")).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "More details" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(screen.getByLabelText("Project")).toBeInTheDocument();
    expect(screen.getByLabelText("Tags")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Project"), {
      target: { value: "2" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Hide details" }));
    expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "More details" }));
    expect(screen.getByLabelText("Project")).toHaveValue("2");
  });

  it("uses intrinsic pair grids and wrapping actions", () => {
    renderTaskForm();

    const dueDate = screen.getByLabelText("Due date");
    const dueGrid = dueDate.parentElement?.parentElement;
    expect(dueGrid).toHaveClass(
      "grid",
      "gap-3",
      "[grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]",
    );

    const saveButton = screen.getByRole("button", { name: "Save Task" });
    const footer = saveButton.parentElement?.parentElement;
    expect(footer).toHaveClass("flex-wrap", "justify-between");
    expect(saveButton.parentElement).toHaveClass("ml-auto", "flex-wrap");

    openTaskDetails();
    const project = screen.getByLabelText("Project");
    expect(project.parentElement?.parentElement).toHaveClass(
      "[grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]",
    );
  });

  it("opens secondary fields when an edited task already uses them", () => {
    render(
      <TaskForm
        initialTask={makeTask({ project_id: 2, tags: '["focus"]' })}
        projects={[{ id: 2, name: "Accessibility" }]}
        goals={[]}
        tagSuggestions={["focus"]}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Hide details" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Project")).toHaveValue("2");
    expect(
      screen.getByRole("button", { name: "Remove tag focus" }),
    ).toBeInTheDocument();
  });
});
