import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/plugin-notification", () => ({
  isPermissionGranted: vi.fn(),
  requestPermission: vi.fn(),
  sendNotification: vi.fn(),
}));

describe("notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requestNotificationPermission returns true if already granted", async () => {
    const notif = await import("@tauri-apps/plugin-notification");
    vi.mocked(notif.isPermissionGranted).mockResolvedValue(true);
    const { requestNotificationPermission } = await import("./notifications");
    const result = await requestNotificationPermission();
    expect(result).toBe(true);
    expect(notif.requestPermission).not.toHaveBeenCalled();
  });

  it("requestNotificationPermission requests and returns true if granted", async () => {
    const notif = await import("@tauri-apps/plugin-notification");
    vi.mocked(notif.isPermissionGranted).mockResolvedValue(false);
    vi.mocked(notif.requestPermission).mockResolvedValue("granted");
    const { requestNotificationPermission } = await import("./notifications");
    const result = await requestNotificationPermission();
    expect(result).toBe(true);
  });

  it("requestNotificationPermission returns false if denied", async () => {
    const notif = await import("@tauri-apps/plugin-notification");
    vi.mocked(notif.isPermissionGranted).mockResolvedValue(false);
    vi.mocked(notif.requestPermission).mockResolvedValue("denied");
    const { requestNotificationPermission } = await import("./notifications");
    const result = await requestNotificationPermission();
    expect(result).toBe(false);
  });

  it("sendTaskReminder returns permission-denied when permission is absent", async () => {
    const notif = await import("@tauri-apps/plugin-notification");
    vi.mocked(notif.isPermissionGranted).mockResolvedValue(false);
    const { sendTaskReminder } = await import("./notifications");
    const result = await sendTaskReminder("Write plan");
    expect(result).toBe("permission-denied");
  });

  it("sendTaskReminder returns sent when permission is granted", async () => {
    const notif = await import("@tauri-apps/plugin-notification");
    vi.mocked(notif.isPermissionGranted).mockResolvedValue(true);
    const { sendTaskReminder } = await import("./notifications");
    const result = await sendTaskReminder("Write plan");
    expect(result).toBe("sent");
  });
});
