import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../../db/repositories/tasks";
import { formatLocalDateKey } from "../../lib/dateTime";
import { QuickTaskInput } from "./QuickTaskInput";

vi.mock("../../db/repositories/tasks", () => ({
  createTask: vi.fn(),
}));

describe("QuickTaskInput", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a minimal due-today TaskInput and reloads Home", async () => {
    vi.mocked(tasksRepo.createTask).mockResolvedValue(41);
    const onCreated = vi.fn().mockResolvedValue(undefined);
    const today = formatLocalDateKey();

    render(<QuickTaskInput onCreated={onCreated} />);

    const input = screen.getByLabelText("Quick task title");
    fireEvent.change(input, { target: { value: "  Call the dentist  " } });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    await waitFor(() => {
      expect(tasksRepo.createTask).toHaveBeenCalledWith({
        title: "Call the dentist",
        notes: "",
        due_date: today,
        due_time: null,
        project_id: null,
        goal_id: null,
        reminder_at: null,
        recurrence_rule: null,
        tags: "[]",
      });
    });
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue("");
  });

  it("keeps the title and announces a repository failure", async () => {
    vi.mocked(tasksRepo.createTask).mockRejectedValue(
      new Error("database unavailable"),
    );

    render(<QuickTaskInput onCreated={vi.fn()} />);

    const input = screen.getByLabelText("Quick task title");
    fireEvent.change(input, { target: { value: "Call the dentist" } });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't add task. Try again.",
    );
    expect(input).toHaveValue("Call the dentist");
    expect(screen.getByRole("button", { name: "Add task" })).toBeEnabled();
  });

  it("does not submit an empty title", () => {
    render(<QuickTaskInput onCreated={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Add task" })).toBeDisabled();
    expect(tasksRepo.createTask).not.toHaveBeenCalled();
  });

  it("uses custom placeholder and custom due date when provided", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue({ lastInsertId: 99 });
    vi.mocked(tasksRepo.createTask).mockImplementation(async (input) => {
      await mockExecute(
        "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [
          input.title,
          input.notes,
          input.due_date,
          input.due_time,
          input.project_id,
          input.goal_id,
          input.reminder_at,
          input.recurrence_rule,
          input.tags,
        ],
      );
      return 99;
    });
    const onCreated = vi.fn();

    render(
      <QuickTaskInput
        onCreated={onCreated}
        dueDate="2026-07-21"
        placeholder="Add a task due tomorrow"
      />,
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
});
