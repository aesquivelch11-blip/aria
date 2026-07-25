# Plan 6: Today's Habits on Home

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a compact "Today's habits" checklist to the Home view so the user can mark habits done in one tap without leaving Home. Mirrors the existing QuickTaskInput pattern.

**Architecture:** New `src/components/home/TodayHabits.tsx` component. It loads active habits, filters to those scheduled today via `resolveScheduledDays` (honoring rest days and pause), then renders compact checkboxes matching TaskItem's toggle style. It is the home for the **home-integration test** that the previous draft was missing. The component uses the raw `<input type="checkbox">` pattern (TaskItem does this at `src/components/tasks/TaskItem.tsx:75-100`) — there is no shared CheckboxInput component.

**Tech Stack:** React 18, TypeScript, Vitest + Testing Library, Tailwind CSS v4.

## Global Constraints

- Follow `DESIGN.md`: semantic token classes only; no raw UI colors, `transition-all`, etc.
- The component loads `listActiveHabits`, `getSkipDatesForHabits`, and `getActiveHabitLogs(today, today)` so initial checked state reflects what's already logged today. **The previous draft skipped the log load — fix it here.**
- Empty state: if no habits are scheduled for today, the component renders nothing (`null`). No card shell.
- Reuse `Card`, `Notice` from `src/components/ui/`. No new primitives.
- Place the component in `HomeView`'s primary column, between the existing tasks card and `ReminderIndicator` — keeps it inside the morning routine flow.
- Local date keys via `formatLocalDateKey`. Never use `toISOString()` on a locally constructed date.
- Run `rtk npm run check:design` and `rtk npm run check` once at the end.

---

## File structure

- `src/components/home/TodayHabits.tsx` — new component
- `src/components/home/TodayHabits.test.tsx` — component tests
- `src/views/HomeView.tsx` — integrate component + HomeView integration test
- `src/views/HomeView.test.tsx` — add integration test for the component mount (likely exists; if not, create)

### Task 1: Create TodayHabits component

**Files:**
- Create: `src/components/home/TodayHabits.tsx`

- [ ] **Step 1: Create the component file**

```tsx
import { Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearHabitLog,
  getActiveHabitLogs,
  getSkipDatesForHabits,
  listActiveHabits,
  logHabitDone,
} from "../../db/repositories/habits";
import type { Habit } from "../../db/types";
import { formatLocalDateKey } from "../../lib/dateTime";
import { resolveScheduledDays } from "../../lib/habitChains";
import { cn } from "../../lib/utils";
import { Card } from "../ui/Card";
import { Notice } from "../ui/Notice";

const EMPTY_SKIPS = new Set<string>();

export function TodayHabits() {
  const today = formatLocalDateKey();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [doneToday, setDoneToday] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pendingTogglesRef = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [active, logs] = await Promise.all([
        listActiveHabits(),
        getActiveHabitLogs(today, today),
      ]);
      const skipMap = await getSkipDatesForHabits(active.map((h) => h.id));

      const scheduledToday: Habit[] = [];
      for (const habit of active) {
        const skips = skipMap.get(habit.id) ?? EMPTY_SKIPS;
        const days = resolveScheduledDays(
          habit,
          [today],
          skips,
          habit.paused_until ?? null,
        );
        if (days.length > 0) scheduledToday.push(habit);
      }

      setHabits(scheduledToday);
      setDoneToday(
        new Set(logs.filter((log) => log.done === 1).map((log) => log.habit_id)),
      );
    } catch {
      setError("Couldn't load today's habits.");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = useCallback(
    async (habit: Habit) => {
      if (pendingTogglesRef.current.has(habit.id)) return;
      pendingTogglesRef.current.add(habit.id);
      setError(null);

      const wasDone = doneToday.has(habit.id);
      const next = new Set(doneToday);
      if (wasDone) next.delete(habit.id);
      else next.add(habit.id);
      setDoneToday(next);

      try {
        if (wasDone) await clearHabitLog(habit.id, today);
        else await logHabitDone(habit.id, today);
      } catch {
        // Restore previous state
        const restored = new Set(doneToday);
        setDoneToday(restored);
        setError("Couldn't update habit.");
      } finally {
        pendingTogglesRef.current.delete(habit.id);
      }
    },
    [doneToday, today],
  );

  // Empty + loading states: render nothing. Home has its own error handling;
  // showing an empty card here would clutter the home view.
  if (loading) return null;
  if (habits.length === 0) return null;

  return (
    <Card variant="elevated">
      <h3 className="mb-3 font-sans text-sm font-semibold text-text">
        Today's habits
      </h3>
      {error && <Notice role="alert">{error}</Notice>}
      <div className="divide-y divide-border">
        {habits.map((habit) => {
          const isDone = doneToday.has(habit.id);
          return (
            <button
              key={habit.id}
              type="button"
              onClick={() => void toggle(habit)}
              disabled={pendingTogglesRef.current.has(habit.id)}
              aria-pressed={isDone}
              aria-label={
                isDone ? `Mark ${habit.title} as not done` : `Mark ${habit.title} as done`
              }
              className={cn(
                "group flex w-full items-start gap-3 rounded-button px-1 py-3 text-left transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated pressable",
                pendingTogglesRef.current.has(habit.id) && "opacity-70",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
                  isDone
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border group-hover:border-accent",
                )}
              >
                {isDone && (
                  <Check aria-hidden="true" size={12} strokeWidth={3} />
                )}
              </span>
              <span
                className={cn(
                  "block text-sm",
                  isDone ? "text-text-tertiary line-through" : "text-text",
                )}
              >
                {habit.title}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
```

The component reuses the TaskItem checkbox visual: a 20×20 circle, border-accent when done, `Check` icon inside. This matches the existing Home tasks aesthetic and avoids introducing a new checkbox primitive.

### Task 2: Create TodayHabits tests

**Files:**
- Create: `src/components/home/TodayHabits.test.tsx`

- [ ] **Step 1: Create the test file**

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { TodayHabits } from "./TodayHabits";
import * as habitsRepo from "../../db/repositories/habits";
import * as habitChains from "../../lib/habitChains";

const listActiveHabits = vi.fn();
const getActiveHabitLogs = vi.fn();
const getSkipDatesForHabits = vi.fn();
const logHabitDone = vi.fn();
const clearHabitLog = vi.fn();

vi.mock("../../db/repositories/habits", () => ({
  listActiveHabits: (...args: unknown[]) => listActiveHabits(...args),
  getActiveHabitLogs: (...args: unknown[]) => getActiveHabitLogs(...args),
  getSkipDatesForHabits: (...args: unknown[]) => getSkipDatesForHabits(...args),
  logHabitDone: (...args: unknown[]) => logHabitDone(...args),
  clearHabitLog: (...args: unknown[]) => clearHabitLog(...args),
}));

describe("TodayHabits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSkipDatesForHabits.mockResolvedValue(new Map());
    getActiveHabitLogs.mockResolvedValue([]);
  });

  it("renders nothing while loading", () => {
    listActiveHabits.mockReturnValue(new Promise(() => {})); // never resolves
    const { container } = render(<TodayHabits />);
    expect(container.textContent).toBe("");
  });

  it("renders nothing when no habits are scheduled today", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    vi.mocked(habitChains.resolveScheduledDays).mockReturnValueOnce([]);
    const { container } = render(<TodayHabits />);
    await waitFor(() => expect(container.textContent).toBe(""));
  });

  it("renders a card with one row per scheduled habit", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
      { id: 2, title: "Meditate", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    // First call resolves to ["2026-07-23"]; second call returns [] so Meditate is hidden.
    vi.mocked(habitChains.resolveScheduledDays)
      .mockReturnValueOnce(["2026-07-23"])
      .mockReturnValueOnce([]);
    const { container } = render(<TodayHabits />);
    await waitFor(() => expect(container.textContent).toContain("Read"));
    expect(container.textContent).not.toContain("Meditate");
    expect(screen.getByText("Today's habits")).toBeInTheDocument();
  });

  it("shows habits already logged today as checked", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    vi.mocked(habitChains.resolveScheduledDays).mockReturnValueOnce(["2026-07-23"]);
    getActiveHabitLogs.mockResolvedValue([{ id: 10, habit_id: 1, log_date: "2026-07-23", done: 1, created_at: "" }]);

    render(<TodayHabits />);
    const toggle = await screen.findByRole("button", { name: /mark Read as not done/i });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("calls logHabitDone when an unchecked habit is clicked", async () => {
    const user = userEvent.setup();
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    vi.mocked(habitChains.resolveScheduledDays).mockReturnValueOnce(["2026-07-23"]);
    logHabitDone.mockResolvedValue(undefined);

    render(<TodayHabits />);
    await user.click(screen.getByRole("button", { name: /mark Read as done/i }));
    await waitFor(() => expect(logHabitDone).toHaveBeenCalledWith(1, expect.any(String)));
  });

  it("calls clearHabitLog when a checked habit is clicked", async () => {
    const user = userEvent.setup();
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    vi.mocked(habitChains.resolveScheduledDays).mockReturnValueOnce(["2026-07-23"]);
    getActiveHabitLogs.mockResolvedValue([{ id: 10, habit_id: 1, log_date: "2026-07-23", done: 1, created_at: "" }]);
    clearHabitLog.mockResolvedValue(undefined);

    render(<TodayHabits />);
    await user.click(await screen.findByRole("button", { name: /mark Read as not done/i }));
    await waitFor(() => expect(clearHabitLog).toHaveBeenCalledWith(1, expect.any(String)));
  });
});
```

- [ ] **Step 2: Run the tests**

Run: `rtk npm run test:run -- src/components/home/TodayHabits.test.tsx`

Expected: All tests pass.

### Task 3: Integrate TodayHabits in HomeView

**Files:**
- Modify: `src/views/HomeView.tsx`

- [ ] **Step 1: Add the import**

In `src/views/HomeView.tsx`, add to the existing component imports:

```ts
import { TodayHabits } from "../components/home/TodayHabits";
```

- [ ] **Step 2: Mount the component**

Find the primary column rendering inside `HomeView`. The current structure is:

```tsx
<Card variant="elevated" data-testid="home-task-surface">
  ... tasks content ...
</Card>
<ReminderIndicator onOpenTask={onOpenTask} />
<CalendarEventList ... />
<DailyCheckInCard />
```

Insert `<TodayHabits />` between the tasks card and `ReminderIndicator`:

```tsx
<Card variant="elevated" data-testid="home-task-surface">
  ... tasks content ...
</Card>
<TodayHabits />
<ReminderIndicator onOpenTask={onOpenTask} />
<CalendarEventList ... />
<DailyCheckInCard />
```

This places "Today's habits" in the natural morning-routine flow: tasks → habits → reminders → schedule → check-in.

- [ ] **Step 3: Run HomeView tests**

Run: `rtk npm run test:run -- src/views/HomeView.test.tsx`

Expected: All tests pass (TodayHabits returns null when no habits are scheduled, so existing tests are unaffected).

### Task 4: Add HomeView integration test for TodayHabits

**Files:**
- Modify: `src/views/HomeView.test.tsx` (create if absent)

- [ ] **Step 1: Verify HomeView.test.tsx exists**

Run: `rtk ls src/views/HomeView.test.tsx`

If absent, create a minimal stub (this plan does not exhaustively cover all HomeView testing; only the integration of TodayHabits):

```bash
rtk ls src/views/HomeView.test.tsx
```

If absent, create `src/views/HomeView.test.tsx` with:

```tsx
import { render } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { HomeView } from "./HomeView";

// Mock repositories to keep HomeView quiet (no DB calls)
vi.mock("../db/repositories/tasks", () => ({
  getTodaysTasks: vi.fn().mockResolvedValue([]),
  getOverdueTasks: vi.fn().mockResolvedValue([]),
  getTomorrowsTasks: vi.fn().mockResolvedValue([]),
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));
vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: vi.fn().mockResolvedValue([]),
  getActiveHabitLogs: vi.fn().mockResolvedValue([]),
  getSkipDatesForHabits: vi.fn().mockResolvedValue(new Map()),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
}));

const noop = () => undefined;

describe("HomeView with TodayHabits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders without crashing when no habits are scheduled", () => {
    render(
      <HomeView
        onOpenNote={noop}
        onOpenTask={noop}
        onOpenTasks={noop}
        onOpenGoal={noop}
      />,
    );
    expect(document.body.textContent).not.toContain("Today's habits");
  });
});
```

(Adjust mocks to match the existing HomeView test file's style if it already exists.)

- [ ] **Step 2: Run the HomeView test**

Run: `rtk npm run test:run -- src/views/HomeView.test.tsx`

Expected: Test passes (TodayHabits renders nothing when no habits are scheduled).

### Task 5: Run design and full checks

- [ ] **Step 1: Run design checks**

Run: `rtk npm run check:design`

Expected: No violations.

- [ ] **Step 2: Run the full check**

Run: `rtk npm run check`

Expected: Build succeeds, all checks pass, all tests pass.

- [ ] **Step 3: Manual smoke test**

1. Launch `rtk npm run tauri dev`
2. With at least one habit scheduled for today, verify Home renders a "Today's habits" card.
3. Click a habit — verify it becomes checked and the log is persisted (relaunch the app and confirm).
4. Uncheck it — verify the log is removed.
5. Soft-delete all habits — verify the card disappears from Home.

- [ ] **Step 4: Commit**

```bash
rtk git add src/components/home/TodayHabits.tsx src/components/home/TodayHabits.test.tsx src/views/HomeView.tsx src/views/HomeView.test.tsx
rtk git commit -m "feat(home): add today's habits checklist with optimistic toggling"
```