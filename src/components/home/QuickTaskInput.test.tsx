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
});
