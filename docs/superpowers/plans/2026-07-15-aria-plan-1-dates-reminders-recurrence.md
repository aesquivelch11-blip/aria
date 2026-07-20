# Plan 1 — Aria Dates, Reminders, Recurrence, and Task Behavior Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria use local calendar dates and UTC instants consistently, deliver reminders reliably, make recurrence idempotent, and correct task filtering and repeat deep links.

**Architecture:** Add a focused `dateTime` module that owns all conversion between local date keys and UTC timestamps. Keep date-only database fields as `YYYY-MM-DD` local-calendar values and keep reminder timestamps as UTC ISO strings. Add one database column that records which task generated a recurring occurrence, allowing SQLite to reject duplicates.

**Tech Stack:** React 18, TypeScript, Vitest, Tauri 2, SQLite migrations, `@tauri-apps/plugin-notification`.

---

## Execution order and safety

- This is **Plan 1 of 6**. Execute it before Plans 2–6.
- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Read `GUARDRAILS.md` before editing.
- Prefix every terminal command with `rtk`. If `rtk` is unavailable, stop and report that the repository guardrail cannot be satisfied.
- The worktree may already contain user changes. Never discard, reset, overwrite, stage, or commit unrelated files.
- If actual code differs from the snippets below, stop and report the mismatch. Do not improvise a different design.

### Task 1: Establish the local-date/UTC-instant boundary

**Files:**
- Create: `src/lib/dateTime.ts`
- Create: `src/lib/dateTime.test.ts`

- [ ] **Step 1: Confirm the starting worktree**

Run:

```powershell
rtk git status --short
```

Expected: a compact list of existing changes. Record it. Do not alter those files unless this plan names them.

- [ ] **Step 2: Write the failing date-time tests**

Create `src/lib/dateTime.test.ts` with:

```ts
import { describe, expect, it } from "vitest";
import {
  addLocalDays,
  formatLocalDateKey,
  localDateTimeToUtcIso,
  utcIsoToLocalFields,
} from "./dateTime";

describe("dateTime", () => {
  it("formats the local calendar day instead of the UTC day", () => {
    expect(formatLocalDateKey(new Date(2026, 6, 15, 23, 30))).toBe("2026-07-15");
  });

  it("adds local calendar days across month boundaries", () => {
    expect(formatLocalDateKey(addLocalDays(new Date(2026, 0, 31, 12), 1))).toBe("2026-02-01");
  });

  it("converts a local date and time to a UTC ISO instant", () => {
    const result = localDateTimeToUtcIso("2026-07-15", "09:30");
    expect(new Date(result).getFullYear()).toBe(2026);
    expect(new Date(result).getMonth()).toBe(6);
    expect(new Date(result).getDate()).toBe(15);
    expect(new Date(result).getHours()).toBe(9);
    expect(new Date(result).getMinutes()).toBe(30);
  });

  it("round-trips a UTC instant into local form fields", () => {
    const iso = localDateTimeToUtcIso("2026-07-15", "09:30");
    expect(utcIsoToLocalFields(iso)).toEqual({ date: "2026-07-15", time: "09:30" });
  });

  it("rejects invalid local date and time strings", () => {
    expect(() => localDateTimeToUtcIso("2026-02-31", "09:00")).toThrow("Invalid local date");
    expect(() => localDateTimeToUtcIso("2026-02-28", "25:00")).toThrow("Invalid local time");
  });
});
```

- [ ] **Step 3: Run the tests and verify the missing-module failure**

Run:

```powershell
rtk npm run test:run -- src/lib/dateTime.test.ts
```

Expected: FAIL because `./dateTime` does not exist. If the failure has another cause, stop.

- [ ] **Step 4: Implement the exact date-time API**

Create `src/lib/dateTime.ts` with:

```ts
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_KEY = /^(\d{2}):(\d{2})$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addLocalDays(date: Date, amount: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function localDateTimeToUtcIso(dateKey: string, timeKey = "09:00"): string {
  const dateMatch = DATE_KEY.exec(dateKey);
  const timeMatch = TIME_KEY.exec(timeKey);
  if (!dateMatch) throw new Error("Invalid local date");
  if (!timeMatch) throw new Error("Invalid local time");

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText] = timeMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour > 23 || minute > 59) throw new Error("Invalid local time");

  const value = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    value.getFullYear() !== year ||
    value.getMonth() !== month - 1 ||
    value.getDate() !== day
  ) {
    throw new Error("Invalid local date");
  }
  return value.toISOString();
}

export function utcIsoToLocalFields(iso: string): { date: string; time: string } {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) throw new Error("Invalid UTC instant");
  return {
    date: formatLocalDateKey(value),
    time: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
  };
}
```

- [ ] **Step 5: Run the focused tests**

Run:

```powershell
rtk npm run test:run -- src/lib/dateTime.test.ts
```

Expected: PASS, 5 tests.

- [ ] **Step 6: Commit the date-time boundary**

```powershell
rtk git add src/lib/dateTime.ts src/lib/dateTime.test.ts
rtk git commit -m "feat: add local date and UTC time helpers"
```

Expected: one commit containing only the two new files.

### Task 2: Replace UTC-derived local calendar dates

**Files:**
- Modify: `src/capture/CaptureApp.tsx:45-54`
- Modify: `src/lib/rituals.ts:25`
- Modify: `src/db/repositories/tasks.ts:24-48`
- Modify: `src/db/repositories/daily_systems.ts:53`
- Modify: `src/components/home/QuickTaskInput.tsx:24`
- Modify: `src/components/home/IntentionLine.tsx:17-42`
- Modify: `src/components/goals/DailyCheckInCard.tsx:16-29`
- Modify: `src/components/goals/DailySystemList.tsx:49`
- Modify: `src/components/reminders/ReminderIndicator.tsx:34-35`
- Modify: `src/components/tasks/TaskItem.tsx:15-16`
- Modify: `src/views/TasksView.tsx:140-153`
- Modify: `src/views/HomeView.tsx:153`
- Test: update the nearest existing `*.test.ts` or `*.test.tsx` file for each behavior

- [ ] **Step 1: Add regression tests for evening local time**

In `src/db/repositories/tasks.test.ts`, use `vi.setSystemTime(new Date(2026, 6, 15, 23, 30))`, call `getTodaysTasks()`, and assert that the query parameter is `"2026-07-15"`. Restore real timers in `afterEach`.

In `src/components/tasks/TaskItem.test.tsx`, set the same system time, render a task due `2026-07-15`, and assert its due label is `Today`.

Use this exact setup:

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 6, 15, 23, 30));
});

afterEach(() => {
  vi.useRealTimers();
});
```

- [ ] **Step 2: Run the two tests and verify the UTC-date failures**

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts src/components/tasks/TaskItem.test.tsx
```

Expected: at least the new local-day assertions FAIL because production code still uses `toISOString()`.

- [ ] **Step 3: Replace every owned date-only conversion**

Import and call `formatLocalDateKey()` wherever code needs today:

```ts
import { formatLocalDateKey } from "../lib/dateTime";

const today = formatLocalDateKey();
```

Adjust the relative import for each directory. For tomorrow, use:

```ts
import { addLocalDays, formatLocalDateKey } from "../../lib/dateTime";

const now = new Date();
const today = formatLocalDateKey(now);
const tomorrow = formatLocalDateKey(addLocalDays(now, 1));
```

Apply this replacement to every file named in this task. In `HomeView.tsx`, pass `formatLocalDateKey(now)` to `CalendarEventList`. Do not modify `CalendarView.tsx` in this plan; Plan 3 owns Calendar. Do not modify `dataExport.ts`; Plan 2 owns backup filenames.

- [ ] **Step 4: Prove no owned UTC date split remains**

Run:

```powershell
rtk grep 'toISOString\(\)\.split\("T"\)\[0\]' src
```

Expected: matches may remain only in `src/lib/dataExport.ts`, `src/views/CalendarView.tsx`, `src/lib/recurrence.ts`, and tests not yet migrated. Any other production match means this step is incomplete.

- [ ] **Step 5: Run all affected tests**

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts src/components/tasks/TaskItem.test.tsx src/components/home/QuickTaskInput.test.tsx src/components/home/IntentionLine.test.tsx src/db/repositories/daily_systems.test.ts src/views/HomeView.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit the local-date migration**

Stage only the files listed in this task, then commit:

```powershell
rtk git commit -m "fix: use local calendar dates across Aria"
```

Expected: one commit with date-only replacements and their tests.

### Task 3: Store and deliver reminders as UTC instants

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx:59-80`
- Modify: `src/components/tasks/TaskForm.test.tsx`
- Modify: `src/db/repositories/tasks.ts:108-120`
- Modify: `src/db/repositories/tasks.test.ts`
- Modify: `src/lib/notifications.ts:12-16`
- Modify: `src/lib/notifications.test.ts`
- Modify: `src/lib/reminderScheduler.ts:4-9`
- Modify: `src/lib/reminderScheduler.test.ts`
- Modify: `src/App.tsx:30-37`
- Modify: `src/App.test.tsx`

- [ ] **Step 1: Write failing form conversion tests**

Add tests that enter reminder date `2026-07-15` and time `09:30`, submit, and assert:

```ts
expect(onSave).toHaveBeenCalledWith(
  expect.objectContaining({
    reminder_at: expect.stringMatching(/^2026-07-15T/),
  }),
);
expect(new Date(onSave.mock.calls[0][0].reminder_at).getHours()).toBe(9);
expect(new Date(onSave.mock.calls[0][0].reminder_at).getMinutes()).toBe(30);
```

Add an edit test that passes a UTC reminder instant and expects the local date/time inputs to contain the original local values.

- [ ] **Step 2: Write failing delivery-result tests**

Change the expected notification contract to:

```ts
expect(await sendTaskReminder("Write plan")).toBe("permission-denied");
```

when permission is absent, and:

```ts
expect(await sendTaskReminder("Write plan")).toBe("sent");
```

when permission is granted.

In `reminderScheduler.test.ts`, assert `markReminderSent` is not called for `"permission-denied"` or `"failed"`, but is called for `"sent"`. Add two due reminders and assert a failure for the first does not prevent delivery of the second.

- [ ] **Step 3: Run the focused tests and verify failure**

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx src/lib/notifications.test.ts src/lib/reminderScheduler.test.ts
```

Expected: FAIL because reminders are still stored without an offset and `sendTaskReminder` returns `void`.

- [ ] **Step 4: Implement UTC form conversion**

In `TaskForm.tsx`, import:

```ts
import { localDateTimeToUtcIso, utcIsoToLocalFields } from "../../lib/dateTime";
```

Replace reminder initialization with:

```ts
if (initialTask?.reminder_at) {
  const fields = utcIsoToLocalFields(initialTask.reminder_at);
  setReminderDate(fields.date);
  setReminderTime(fields.time);
}
```

Replace reminder save construction with:

```ts
const reminder_at = reminderDate
  ? localDateTimeToUtcIso(reminderDate, reminderTime || "09:00")
  : null;
```

- [ ] **Step 5: Implement explicit delivery results**

In `notifications.ts`, define and use:

```ts
export type ReminderDeliveryResult = "sent" | "permission-denied" | "failed";

export async function sendTaskReminder(title: string): Promise<ReminderDeliveryResult> {
  if (!(await isPermissionGranted())) return "permission-denied";
  try {
    await sendNotification({ title: "Aria Reminder", body: title });
    return "sent";
  } catch {
    return "failed";
  }
}
```

In `reminderScheduler.ts`, replace the loop with:

```ts
for (const task of dueTasks) {
  try {
    const result = await sendTaskReminder(task.title);
    if (result === "sent") await markReminderSent(task.id);
  } catch (error) {
    console.error(`Couldn't deliver reminder ${task.id}`, error);
  }
}
```

- [ ] **Step 6: Normalize legacy offset-free reminder strings before scheduling**

Add to `tasks.ts`:

```ts
export async function normalizeLegacyReminderTimestamps(): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ id: number; reminder_at: string }[]>(
    "SELECT id, reminder_at FROM tasks WHERE reminder_at IS NOT NULL",
  );
  for (const row of rows) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(row.reminder_at)) {
      const normalized = new Date(row.reminder_at).toISOString();
      await db.execute("UPDATE tasks SET reminder_at = $1 WHERE id = $2", [normalized, row.id]);
    }
  }
}
```

Test that offset-free values are updated and `Z`/offset-bearing values are untouched.

In `App.tsx`, replace the onboarding effect body with an async bootstrap that awaits normalization and permission before starting the scheduler:

```ts
useEffect(() => {
  if (!onboarded) return;
  let cleanup: (() => void) | undefined;
  let cancelled = false;
  void (async () => {
    await tasksRepo.normalizeLegacyReminderTimestamps();
    await requestNotificationPermission();
    await applySavedHotkey();
    if (!cancelled) cleanup = startReminderScheduler();
  })().catch((error) => console.error("Aria startup services failed", error));
  return () => {
    cancelled = true;
    cleanup?.();
  };
}, [onboarded]);
```

Add `import * as tasksRepo from "./db/repositories/tasks";`.

- [ ] **Step 7: Run reminder tests**

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx src/db/repositories/tasks.test.ts src/lib/notifications.test.ts src/lib/reminderScheduler.test.ts src/App.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit reminder reliability**

Stage only Task 3 files and commit:

```powershell
rtk git commit -m "fix: store and deliver reminders reliably"
```

### Task 4: Make recurring completion idempotent and month-safe

**Files:**
- Modify: `src-tauri/src/migrations.rs`
- Modify: `src/db/types.ts:1-18,113`
- Modify: `src/db/repositories/tasks.ts`
- Modify: `src/db/repositories/tasks.test.ts`
- Modify: `src/lib/recurrence.ts`
- Modify: `src/lib/recurrence.test.ts`
- Modify: `src/components/tasks/TaskForm.tsx:82-85`
- Modify: `src/views/TasksView.tsx:86-103`
- Modify: `src/views/TasksView.test.tsx`

- [ ] **Step 1: Write failing recurrence validation and month-end tests**

Add to `recurrence.test.ts`:

```ts
it("rejects unsupported recurrence types and non-positive intervals", () => {
  expect(parseRecurrenceRule('{"type":"yearly","interval":1}')).toBeNull();
  expect(parseRecurrenceRule('{"type":"daily","interval":0}')).toBeNull();
  expect(parseRecurrenceRule('{"type":"daily","interval":-1}')).toBeNull();
});

it("clamps monthly recurrence to the last valid day", () => {
  expect(getNextOccurrence({ type: "monthly", interval: 1, anchorDay: 31 }, "2026-01-31"))
    .toBe("2026-02-28");
  expect(getNextOccurrence({ type: "monthly", interval: 1, anchorDay: 31 }, "2026-02-28"))
    .toBe("2026-03-31");
});
```

Add a `TasksView` test that completes, reopens, and recompletes the same recurring task and expects the repository's `createNextOccurrence` function to be called twice safely; the repository test in the next step proves the second insert is ignored by SQLite semantics.

- [ ] **Step 2: Run and verify the failures**

```powershell
rtk npm run test:run -- src/lib/recurrence.test.ts src/views/TasksView.test.tsx
```

Expected: FAIL because `anchorDay` and `createNextOccurrence` do not exist.

- [ ] **Step 3: Add migration version 5**

Append this migration after version 4 in `migrations.rs`:

```rust
Migration {
    version: 5,
    description: "add_recurring_source_identity",
    sql: "
        ALTER TABLE tasks ADD COLUMN recurrence_source_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_recurrence_source
        ON tasks(recurrence_source_task_id)
        WHERE recurrence_source_task_id IS NOT NULL;
    ",
    kind: MigrationKind::Up,
},
```

Do not renumber existing migrations.

- [ ] **Step 4: Update task types without forcing every caller to supply the new field**

Add to `Task`:

```ts
recurrence_source_task_id: number | null;
```

Replace `TaskInput` with:

```ts
export type TaskInput = Omit<
  Task,
  | "id"
  | "completed"
  | "completed_at"
  | "created_at"
  | "reminder_sent"
  | "sort_order"
  | "kanban_status"
  | "recurrence_source_task_id"
> & {
  recurrence_source_task_id?: number | null;
};
```

- [ ] **Step 5: Implement strict rule parsing and anchor-preserving monthly math**

Replace `RecurrenceRule` and both functions in `recurrence.ts` with:

```ts
import { formatLocalDateKey } from "./dateTime";

export interface RecurrenceRule {
  type: "daily" | "weekly" | "monthly";
  interval: number;
  anchorDay?: number;
}

export function parseRecurrenceRule(raw: string | null): RecurrenceRule | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RecurrenceRule>;
    if (
      (parsed.type === "daily" || parsed.type === "weekly" || parsed.type === "monthly") &&
      Number.isInteger(parsed.interval) &&
      Number(parsed.interval) > 0 &&
      (parsed.anchorDay === undefined ||
        (Number.isInteger(parsed.anchorDay) && Number(parsed.anchorDay) >= 1 && Number(parsed.anchorDay) <= 31))
    ) {
      return parsed as RecurrenceRule;
    }
  } catch {
    return null;
  }
  return null;
}

export function getNextOccurrence(rule: RecurrenceRule | null, fromDate: string): string | null {
  if (!rule) return null;
  const [year, month, day] = fromDate.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);

  if (rule.type === "daily") date.setDate(date.getDate() + rule.interval);
  if (rule.type === "weekly") date.setDate(date.getDate() + 7 * rule.interval);
  if (rule.type === "monthly") {
    const anchorDay = rule.anchorDay ?? day;
    const target = new Date(year, month - 1 + rule.interval, 1, 12);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0, 12).getDate();
    target.setDate(Math.min(anchorDay, lastDay));
    return formatLocalDateKey(target);
  }

  return formatLocalDateKey(date);
}
```

When TaskForm creates a monthly rule, include the original due-date day:

```ts
recurrence_rule = JSON.stringify({
  type: recurrenceType,
  interval: parseInt(recurrenceInterval, 10) || 1,
  ...(recurrenceType === "monthly" && dueDate
    ? { anchorDay: Number(dueDate.slice(-2)) }
    : {}),
});
```

- [ ] **Step 6: Add the dedicated idempotent repository insert**

Add to `tasks.ts`:

```ts
export async function createNextOccurrence(source: Task, dueDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT OR IGNORE INTO tasks
      (title, notes, due_date, due_time, project_id, goal_id, reminder_at,
       recurrence_rule, tags, recurrence_source_task_id)
     VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, $9)`,
    [
      source.title,
      source.notes,
      dueDate,
      source.due_time,
      source.project_id,
      source.goal_id,
      source.recurrence_rule,
      source.tags,
      source.id,
    ],
  );
}
```

Change `TasksView.handleToggleComplete` to call `createNextOccurrence(task, nextDate)` instead of `createTask(...)`.

Add a repository test asserting the SQL contains `INSERT OR IGNORE` and the final parameter is the source task ID.

- [ ] **Step 7: Run recurrence and task tests**

```powershell
rtk npm run test:run -- src/lib/recurrence.test.ts src/db/repositories/tasks.test.ts src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit recurrence integrity**

```powershell
rtk git add src-tauri/src/migrations.rs src/db/types.ts src/db/repositories/tasks.ts src/db/repositories/tasks.test.ts src/lib/recurrence.ts src/lib/recurrence.test.ts src/components/tasks/TaskForm.tsx src/views/TasksView.tsx src/views/TasksView.test.tsx
rtk git commit -m "fix: make recurring tasks idempotent"
```

### Task 5: Correct task filters and repeat task deep links

**Files:**
- Modify: `src/views/TasksView.tsx:41-84`
- Modify: `src/views/TasksView.test.tsx`
- Modify: `src/components/tasks/TaskFilter.test.tsx`

- [ ] **Step 1: Write failing filter and repeat-navigation tests**

Add a test that makes `getAllTasks()` return one active and one completed task. Select `All` and assert both titles render; select `Active` and assert only the active title renders.

Add a rerender test:

```ts
const { rerender } = render(
  <TasksView initialTaskId={1} onInitialTaskHandled={onHandled} />,
);
await waitFor(() => expect(tasksRepo.getTaskById).toHaveBeenCalledWith(1));
rerender(<TasksView initialTaskId={2} onInitialTaskHandled={onHandled} />);
await waitFor(() => expect(tasksRepo.getTaskById).toHaveBeenCalledWith(2));
```

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: FAIL because `all` still removes completed tasks and the boolean handled ref blocks ID 2.

- [ ] **Step 3: Implement exact filter behavior**

Replace the task-loading decision with:

```ts
if (filterStatus === "completed") {
  allTasks = await tasksRepo.getCompletedTasks();
} else if (showTodayOnly) {
  const todayTasks = await tasksRepo.getTodaysTasks();
  const overdue = await tasksRepo.getOverdueTasks();
  allTasks = [...overdue, ...todayTasks.filter((task) => !overdue.some((item) => item.id === task.id))];
} else {
  allTasks = await tasksRepo.getAllTasks();
  if (filterStatus === "active") allTasks = allTasks.filter((task) => task.completed === 0);
}
```

Change grouping so `all` uses one `All tasks` group and `completed` uses `Completed`. Keep the existing Overdue/Today/Upcoming/Someday groups only for `active`.

- [ ] **Step 4: Replace the handled boolean with the last handled ID**

Use:

```ts
const handledInitialTaskIdRef = useRef<number | null>(null);

useEffect(() => {
  if (
    loading ||
    initialTaskId == null ||
    handledInitialTaskIdRef.current === initialTaskId
  ) return;
  handledInitialTaskIdRef.current = initialTaskId;
  // Keep the existing async lookup, cancellation guard, and callback.
}, [loading, initialTaskId, onInitialTaskHandled]);
```

Do not remove cancellation handling.

- [ ] **Step 5: Run focused tests**

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit task behavior fixes**

```powershell
rtk git add src/views/TasksView.tsx src/views/TasksView.test.tsx src/components/tasks/TaskFilter.test.tsx
rtk git commit -m "fix: correct task filters and deep links"
```

### Task 6: Verify Plan 1 as a complete unit

**Files:**
- No production changes expected

- [ ] **Step 1: Run the full unit suite**

```powershell
rtk npm run test:run
```

Expected: all test files pass; test count is greater than the pre-plan baseline of 137.

- [ ] **Step 2: Run static and design checks**

```powershell
rtk npm run build
rtk npm run check:contrast
rtk npm run check:ui-patterns
```

Expected: all commands exit 0. Contrast reports 46 or more checked pairs. UI-pattern check reports passed.

- [ ] **Step 3: Inspect the final diff**

```powershell
rtk git status --short
rtk git diff HEAD~5 -- src src-tauri/src/migrations.rs
```

Expected: only Plan 1 files changed across the Plan 1 commits. If unrelated user files appear, leave them untouched and report them.

- [ ] **Step 4: Manual packaged checks**

Run:

```powershell
rtk npm run tauri dev
```

Expected manual results:

1. At local evening time, Home and Tasks still show the current local day.
2. A reminder entered for a local time fires at that local time.
3. Denying notification permission leaves the reminder unsent and retryable.
4. Completing, reopening, and recompleting a recurring task creates only one next occurrence.
5. A January 31 monthly task produces February's last day, then March 31.

Stop the dev app after checks. If any result differs, stop and report the exact mismatch; do not proceed to Plan 2.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute only Plan 1. Do not start Plan 2 until every Plan 1 manual and automated check passes.
