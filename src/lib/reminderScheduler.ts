import { getDueReminders, markReminderSent } from "../db/repositories/tasks";
import { sendTaskReminder } from "./notifications";

export async function checkAndSendReminders(): Promise<void> {
  const dueTasks = await getDueReminders();
  for (const task of dueTasks) {
    try {
      const result = await sendTaskReminder(task.title);
      if (result === "sent") await markReminderSent(task.id);
    } catch (error) {
      console.error(`Couldn't deliver reminder ${task.id}`, error);
    }
  }
}

let intervalId: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(): () => void {
  checkAndSendReminders();
  intervalId = setInterval(() => {
    checkAndSendReminders();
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
