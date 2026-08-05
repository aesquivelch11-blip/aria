import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as metaRepo from "../../db/repositories/meta";
import * as tasksRepo from "../../db/repositories/tasks";
import type { Task } from "../../db/types";
import { ReminderIndicator } from "./ReminderIndicator";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const reminderIndicatorSource = readFileSync(
  resolve(process.cwd(), "src/components/reminders/ReminderIndicator.tsx"),
  "utf8",
);

vi.mock("../../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../../db/repositories/tasks", () => ({
  getAllTasks: vi.fn(),
  getDueReminderPreview: vi.fn(),
  getDueReminderCount: vi.fn(),
}));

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

const reminderPreview = {
  id: 12,
  title: "Leave for appointment",
  reminder_at: "2026-07-18T12:30:00.000Z",
};

describe("ReminderIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
    vi.mocked(tasksRepo.getDueReminderPreview).mockResolvedValue([
      reminderPreview,
    ]);
    vi.mocked(tasksRepo.getDueReminderCount).mockResolvedValue(1);
  });

  it("honors the visibility setting without reading tasks", async () => {
    vi.mocked(metaRepo.getMeta).mockResolvedValue("false");
    const { container } = render(<ReminderIndicator />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(tasksRepo.getDueReminderPreview).not.toHaveBeenCalled();
  });

  it("opens the exact reminder task", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-17T08:00:00Z"));
    const onOpenTask = vi.fn();
    render(<ReminderIndicator onOpenTask={onOpenTask} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open reminder Leave for appointment",
      }),
    );
    expect(onOpenTask).toHaveBeenCalledWith(12);
    vi.useRealTimers();
  });

  it("shows a recoverable error instead of disappearing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-17T08:00:00Z"));
    vi.mocked(tasksRepo.getDueReminderPreview)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([reminderPreview]);
    render(<ReminderIndicator />);

    await screen.findByRole("button", { name: "Retry reminders" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load upcoming reminders.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry reminders" }));
    expect(
      await screen.findByText("Leave for appointment"),
    ).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("calls getDueReminderPreview(5) and renders at most 5 rows", async () => {
    vi.mocked(tasksRepo.getDueReminderPreview).mockResolvedValue(
      Array.from({ length: 3 }, (_, i) => ({
        id: i + 1,
        title: `Preview ${i + 1}`,
        reminder_at: "2026-07-18T12:30:00.000Z",
      })),
    );
    vi.mocked(tasksRepo.getDueReminderCount).mockResolvedValue(3);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-17T08:00:00Z"));
    render(<ReminderIndicator />);

    expect(await screen.findByText("Preview 1")).toBeInTheDocument();
    expect(screen.getByText("Preview 3")).toBeInTheDocument();

    // Exactly 3 reminder rows rendered
    const buttons = screen.getAllByRole("button", { name: /Open reminder/ });
    expect(buttons).toHaveLength(3);

    expect(tasksRepo.getDueReminderPreview).toHaveBeenCalledWith(5);
    vi.useRealTimers();
  });

  it("formats reminder times and dates with the runtime locale", () => {
    expect(reminderIndicatorSource).toContain("toLocaleTimeString(undefined");
    expect(reminderIndicatorSource).toContain("toLocaleDateString(undefined");
    expect(reminderIndicatorSource).not.toContain('"en-US"');
  });
});
