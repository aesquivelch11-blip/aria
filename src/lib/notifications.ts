import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

export async function requestNotificationPermission(): Promise<boolean> {
  let granted = await isPermissionGranted();
  if (!granted) {
    const permission = await requestPermission();
    granted = permission === "granted";
  }
  return granted;
}

export type ReminderDeliveryResult = "sent" | "permission-denied" | "failed";

export async function sendTaskReminder(
  title: string,
): Promise<ReminderDeliveryResult> {
  if (!(await isPermissionGranted())) return "permission-denied";
  try {
    await sendNotification({ title: "Aria Reminder", body: title });
    return "sent";
  } catch {
    return "failed";
  }
}
