# Aria Reminders & System Notifications — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the reminder system — Windows toast notifications for task reminders + gentle in-app indicator component for the Home dashboard.

**Architecture:** Notification permission requested on startup. A scheduler polls the DB every 60 seconds for due, unsent reminders. Sends toast notifications via tauri-plugin-notification. The ReminderIndicator component shows upcoming reminders (used in Plan 16's Home Dashboard).

**Tech Stack:** tauri-plugin-notification, React 18, lucide-react, Vitest

---

## Prerequisites
- Plans 1-3 complete (foundation with notification plugin, tasks table with reminder_at + reminder_sent columns, tasks repository with getDueReminders + markReminderSent)

---

## File Structure
```
src/lib/notifications.ts, notifications.test.ts
src/lib/reminderScheduler.ts, reminderScheduler.test.ts
src/components/reminders/ReminderIndicator.tsx
src/App.tsx (modify — wire scheduler)
```

---

### Task 1: Create notification helper (TDD)

**Files:** Create `src/lib/notifications.ts`, `src/lib/notifications.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/notifications.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/plugin-notification", () => ({
  isPermissionGranted: vi.fn(),
  requestPermission: vi.fn(),
  sendNotification: vi.fn(),
}));

describe("notifications", () => {
  beforeEach(() => { vi.clearAllMocks(); });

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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/notifications.test.ts`
Expected: FAIL — module `./notifications` not found.

- [ ] **Step 3: Create src/lib/notifications.ts**

```ts
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";

export async function requestNotificationPermission(): Promise<boolean> {
  let granted = await isPermissionGranted();
  if (!granted) {
    const permission = await requestPermission();
    granted = permission === "granted";
  }
  return granted;
}

export async function sendTaskReminder(title: string): Promise<void> {
  const granted = await isPermissionGranted();
  if (granted) {
    sendNotification({ title: "Aria Reminder", body: title });
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/notifications.test.ts`
Expected: PASS — all 3 tests pass.

---

### Task 2: Create reminder scheduler (TDD)

**Files:** Create `src/lib/reminderScheduler.ts`, `src/lib/reminderScheduler.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/reminderScheduler.test.ts`:

```ts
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

  it("checkAndSendReminders sends notification for each due reminder and marks sent", async () => {
    const tasksRepo = await import("../db/repositories/tasks");
    const notif = await import("./notifications");
    vi.mocked(tasksRepo.getDueReminders).mockResolvedValue([
      { id: 1, title: "Call mom", reminder_at: "2026-07-13T10:00:00" } as any,
      { id: 2, title: "Buy groceries", reminder_at: "2026-07-13T11:00:00" } as any,
    ]);
    vi.mocked(notif.sendTaskReminder).mockResolvedValue(undefined);
    vi.mocked(tasksRepo.markReminderSent).mockResolvedValue(undefined);

    const { checkAndSendReminders } = await import("./reminderScheduler");
    await checkAndSendReminders();

    expect(notif.sendTaskReminder).toHaveBeenCalledTimes(2);
    expect(notif.sendTaskReminder).toHaveBeenCalledWith("Call mom");
    expect(notif.sendTaskReminder).toHaveBeenCalledWith("Buy groceries");
    expect(tasksRepo.markReminderSent).toHaveBeenCalledTimes(2);
    expect(tasksRepo.markReminderSent).toHaveBeenCalledWith(1);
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/reminderScheduler.test.ts`
Expected: FAIL — module `./reminderScheduler` not found.

- [ ] **Step 3: Create src/lib/reminderScheduler.ts**

```ts
import { getDueReminders, markReminderSent } from "../db/repositories/tasks";
import { sendTaskReminder } from "./notifications";

export async function checkAndSendReminders(): Promise<void> {
  const dueTasks = await getDueReminders();
  for (const task of dueTasks) {
    await sendTaskReminder(task.title);
    await markReminderSent(task.id);
  }
}

let intervalId: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(): () => void {
  // Check immediately on start
  checkAndSendReminders();
  // Then check every 60 seconds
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/reminderScheduler.test.ts`
Expected: PASS — both tests pass.

---

### Task 3: Create ReminderIndicator component

**Files:** Create `src/components/reminders/ReminderIndicator.tsx`

- [ ] **Step 1: Create src/components/reminders/ReminderIndicator.tsx**

```tsx
import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { Card, CardTitle } from "../ui/Card";
import type { Task } from "../../db/types";
import * as tasksRepo from "../../db/repositories/tasks";

export function ReminderIndicator() {
  const [reminders, setReminders] = useState<Task[]>([]);

  useEffect(() => {
    const load = async () => {
      const allTasks = await tasksRepo.getAllTasks();
      const now = new Date();
      const upcoming = allTasks
        .filter(t => t.completed === 0 && t.reminder_at && t.reminder_at > now.toISOString())
        .sort((a, b) => (a.reminder_at! < b.reminder_at! ? -1 : 1))
        .slice(0, 3);
      setReminders(upcoming);
    };
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  if (reminders.length === 0) return null;

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const today = new Date().toISOString().split("T")[0];
    const dDate = d.toISOString().split("T")[0];
    if (dDate === today) return `Today ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  };

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center gap-2">
          <Bell size={18} strokeWidth={1.5} className="text-accent" />
          Upcoming Reminders
        </div>
      </CardTitle>
      <div className="space-y-2">
        {reminders.map((t) => (
          <div key={t.id} className="flex items-center justify-between">
            <span className="text-sm text-text">{t.title}</span>
            <span className="text-xs text-text-tertiary">{formatTime(t.reminder_at!)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
```

---

### Task 4: Wire reminder scheduler into App

**Files:** Modify `src/App.tsx`

- [ ] **Step 1: Add scheduler to App**

In `src/App.tsx`, add these imports at the top (after existing imports):

```tsx
import { useEffect } from "react";
import { requestNotificationPermission } from "./lib/notifications";
import { startReminderScheduler } from "./lib/reminderScheduler";
```

Then inside the `App()` function body, BEFORE the `if (!onboarded)` check, add:

```tsx
  useEffect(() => {
    if (onboarded) {
      requestNotificationPermission();
      const cleanup = startReminderScheduler();
      return cleanup;
    }
  }, [onboarded]);
```

This goes right after the `const [onboarded, setOnboarded] = useState(...)` line.

- [ ] **Step 2: Verify it compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Run tauri dev and test**

Run: `npm run tauri dev`
Expected: On launch (after onboarding), the app requests notification permission. Create a task with a reminder date/time set to 1 minute from now. Wait 1 minute → a Windows toast notification appears. The reminder is marked as sent (won't repeat).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "feat: reminders — toast notifications, scheduler, in-app indicator"
```

---

## Self-Review

**Spec coverage:**
- ✅ Notification permission requested on startup (after onboarding)
- ✅ Scheduler polls every 60 seconds for due, unsent reminders
- ✅ Sends Windows toast notification with task title
- ✅ Marks reminder as sent to prevent duplicates
- ✅ ReminderIndicator component for Home dashboard (upcoming reminders, gentle styling)
- ✅ No red badges, no alarm sounds — soft notification with task title
- ✅ Reminders fire when app is minimized to tray (app is still running)
- ✅ Tests for notification permission logic
- ✅ Tests for scheduler send + mark-sent behavior
