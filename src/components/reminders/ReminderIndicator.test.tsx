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
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-17T08:00:00Z"));
    const onOpenTask = vi.fn();
    render(<ReminderIndicator onOpenTask={onOpenTask} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Open reminder Leave for appointment" }),
    );
    expect(onOpenTask).toHaveBeenCalledWith(12);
    vi.useRealTimers();
  });

  it("shows a recoverable error instead of disappearing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-17T08:00:00Z"));
    vi.mocked(tasksRepo.getAllTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([reminder]);
    render(<ReminderIndicator />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load upcoming reminders.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Leave for appointment")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
