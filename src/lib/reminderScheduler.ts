import {
  claimDueReminder,
  getDueReminders,
  resetReminderClaim,
} from "../db/repositories/tasks";
import { sendTaskReminder } from "./notifications";

let inFlight: Promise<void> | null = null;

async function checkOnce(): Promise<void> {
  const dueTasks = await getDueReminders(50);
  const now = new Date().toISOString();
  for (const task of dueTasks) {
    const claimed = await claimDueReminder(task.id, now);
    if (!claimed) continue;
    try {
      await sendTaskReminder(task.title);
    } catch (error) {
      console.error(`Couldn't deliver reminder ${task.id}`, error);
      await resetReminderClaim(task.id);
    }
  }
}

export function checkAndSendReminders(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = checkOnce().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

let intervalId: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(): () => void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
  void checkAndSendReminders();
  intervalId = setInterval(() => {
    void checkAndSendReminders();
  }, 60_000);

  return () => {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };
}

export function stopReminderScheduler(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
