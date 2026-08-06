import type { Task } from "../db/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../db/repositories/tasks", () => ({
  getDueReminders: vi.fn(),
  markReminderSent: vi.fn(),
  claimDueReminder: vi.fn(),
  resetReminderClaim: vi.fn(),
}));

vi.mock("./notifications", () => ({
  sendTaskReminder: vi.fn(),
}));

describe("reminderScheduler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks sent only for sent deliveries, not permission-denied or failed", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      {
        id: 1,
        title: "No permission",
        reminder_at: "2026-07-13T10:00:00",
      } as unknown as Task,
    ]);
    vi.mocked(tasksRepo.claimDueReminder).mockResolvedValue(true);
    vi.mocked(notif.sendTaskReminder).mockResolvedValue("permission-denied");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).toHaveBeenCalledWith("No permission");
    expect(tasksRepo.resetReminderClaim).not.toHaveBeenCalled();
  });

  it("claims then sends for successful deliveries", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      {
        id: 1,
        title: "Call mom",
        reminder_at: "2026-07-13T10:00:00",
      } as unknown as Task,
    ]);
    vi.mocked(tasksRepo.claimDueReminder).mockResolvedValue(true);
    vi.mocked(notif.sendTaskReminder).mockResolvedValue("sent");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(tasksRepo.claimDueReminder).toHaveBeenCalledWith(
      1,
      expect.any(String),
    );
    expect(notif.sendTaskReminder).toHaveBeenCalledWith("Call mom");
    expect(tasksRepo.resetReminderClaim).not.toHaveBeenCalled();
  });

  it("a failed first reminder does not prevent delivery of the second", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "Fails", reminder_at: "2026-07-13T10:00:00" } as unknown as Task,
      { id: 2, title: "Succeeds", reminder_at: "2026-07-13T11:00:00" } as unknown as Task,
    ]);
    vi.mocked(tasksRepo.claimDueReminder).mockResolvedValue(true);
    vi.mocked(notif.sendTaskReminder)
      .mockResolvedValueOnce("failed")
      .mockResolvedValueOnce("sent");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).toHaveBeenCalledTimes(2);
    expect(tasksRepo.resetReminderClaim).not.toHaveBeenCalled();
  });

  it("checkAndSendReminders does nothing when no due reminders", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([]);

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).not.toHaveBeenCalled();
    expect(tasksRepo.claimDueReminder).not.toHaveBeenCalled();
  });

  it("does not send twice when two ticks overlap", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "Reminder", reminder_at: "2026-07-13T10:00:00" } as unknown as Task,
    ]);
    vi.mocked(tasksRepo.claimDueReminder)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await Promise.all([checkAndSendReminders(), checkAndSendReminders()]);

    expect(notif.sendTaskReminder).toHaveBeenCalledTimes(1);
  });
});
