import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../db/repositories/tasks", () => ({
  getDueReminders: vi.fn(),
  markReminderSent: vi.fn(),
}));

vi.mock("./notifications", () => ({
  sendTaskReminder: vi.fn(),
}));

describe("reminderScheduler", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("marks sent only for sent deliveries, not permission-denied or failed", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "No permission", reminder_at: "2026-07-13T10:00:00" } as any,
    ]);
    vi.mocked(notif.sendTaskReminder).mockResolvedValue("permission-denied");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).toHaveBeenCalledWith("No permission");
    expect(tasksRepo.markReminderSent).not.toHaveBeenCalled();
  });

  it("marks sent for successful deliveries", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "Call mom", reminder_at: "2026-07-13T10:00:00" } as any,
    ]);
    vi.mocked(notif.sendTaskReminder).mockResolvedValue("sent");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(tasksRepo.markReminderSent).toHaveBeenCalledWith(1);
  });

  it("a failed first reminder does not prevent delivery of the second", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "Fails", reminder_at: "2026-07-13T10:00:00" } as any,
      { id: 2, title: "Succeeds", reminder_at: "2026-07-13T11:00:00" } as any,
    ]);
    vi.mocked(notif.sendTaskReminder)
      .mockResolvedValueOnce("failed")
      .mockResolvedValueOnce("sent");

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).toHaveBeenCalledTimes(2);
    expect(tasksRepo.markReminderSent).toHaveBeenCalledTimes(1);
    expect(tasksRepo.markReminderSent).toHaveBeenCalledWith(2);
  });

  it("checkAndSendReminders does nothing when no due reminders", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([]);

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).not.toHaveBeenCalled();
    expect(tasksRepo.markReminderSent).not.toHaveBeenCalled();
  });
});
