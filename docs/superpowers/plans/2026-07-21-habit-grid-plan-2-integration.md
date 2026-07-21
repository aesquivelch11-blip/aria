# Habit Grid — Plan 2: Wire HabitGrid into HabitsView and Retire the Old Components

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `HabitGrid` (built in Plan 1) the ONLY view on the Habits tab — replacing the old per-habit row list, the click-to-expand detail panel, the month/quarter/year `HabitMatrix` calendar, and the `HabitBeads` strand. Delete the now-dead old components.

**PREREQUISITE: Plan 1 must already be complete.** Before starting, verify `src/components/habits/HabitGrid.tsx` and `src/components/habits/HabitGrid.test.tsx` exist and `npx vitest run src/components/habits/HabitGrid.test.tsx` passes. If they don't exist, STOP and complete Plan 1 first (`docs/superpowers/plans/2026-07-21-habit-grid-plan-1-component.md`).

**Architecture:** `src/views/HabitsView.tsx` is rewritten to hold a "current displayed month" as state (`{ year, month }`), compute the full list of dates in that month, load habit + log data scoped to that month, and render a single `HabitGrid` instead of the old row-list + detail-panel. All existing data flow (optimistic toggle with rollback, delete confirmation, the add/edit form dialog) is preserved unchanged — only the rendering/navigation model changes.

**Tech Stack:** React 18 + TypeScript, Vitest + @testing-library/react. No new dependencies.

## Global Constraints

- Do NOT add any new npm dependency.
- Do NOT change `src/db/repositories/habits.ts`, `src/db/types.ts`, or `src/lib/habitChains.ts` — this plan only touches view-layer files.
- File paths are relative to the repo root: `C:\Users\aesqu\projects\Life-tracker`.
- Run tests with `npx vitest run <path>`.
- Before the final commit of each task, run `npx tsc --noEmit` from the repo root and confirm no errors.
- The system's real clock is used for "today" (no date mocking exists in this test suite) — do not add `vi.setSystemTime` or similar; write tests the same way the existing test file already does (relative date math, not fixed clock mocking).

---

### Task 1: Rewrite `HabitsView.tsx` and `HabitsView.test.tsx` to use `HabitGrid`

**Files:**
- Modify (full-file replace): `src/views/HabitsView.tsx`
- Modify (full-file replace): `src/views/HabitsView.test.tsx`

**Interfaces:**
- Consumes: `HabitGrid` and `HabitGridProps` from `src/components/habits/HabitGrid.tsx` (built in Plan 1). Consumes `formatLocalDateKey(date?: Date): string` from `src/lib/dateTime.ts` (no other exports from that file are needed anymore — `addLocalDays` is no longer used by this file). Consumes the same repository functions as before from `src/db/repositories/habits.ts`: `createHabit`, `deleteHabit`, `getActiveHabitLogs`, `listActiveHabits`, `logHabitDone`, `clearHabitLog`, `updateHabit`. Consumes `ConfirmDialog` from `src/components/ui/ConfirmDialog.tsx` (props: `open: boolean; title: string; message?: string; confirmLabel?: string; cancelLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean`). Consumes `HabitForm`/`HabitDraft` from `src/components/habits/HabitForm.tsx` (unchanged). Consumes `EmptyState`, `Notice`, `PageContainer`, `PageHeader` (unchanged, same as before).
- Produces: `HabitsView` — no change to its own external contract, it is still a zero-prop component used by `src/App.tsx`. Do not modify `src/App.tsx`.

**What changes vs. the current file (context for why, do not skip reading this):**

The current `HabitsView.tsx` has a `HabitRow` component (a clickable habit title that opens a `HabitDetail` panel containing an inline `HabitBeads` strand and a `HabitMatrix` calendar) plus a `visibleRange`/`rangeForView(granularity)` pair of date-range calculations and `granularity`/`selected` state. All of that is deleted. In its place:

- One new piece of state: `monthCursor: { year: number; month: number }` (month is 0-indexed, JavaScript `Date` convention), initialized to the real current month.
- One new date-range function, `daysInMonthRange(year, month): string[]`, replacing `rangeForView`.
- `loadData()` now loads habits + logs scoped to `monthCursor`'s month only (previously it loaded a hybrid "13 days trailing + matrix range").
- The render tree replaces the `<ul>` of `HabitRow` + conditional `HabitDetail` with a single `<HabitGrid />`.
- `toggle()`, `confirmDelete()`, `save()`, the delete `ConfirmDialog`, and the `HabitForm` dialog are UNCHANGED from the current file — copy them exactly as they are.

- [ ] **Step 1: Read the current file first**

Run: `git show HEAD:src/views/HabitsView.tsx`

This shows you the current file so you understand what you are replacing. Do not skip this — the full replacement content below assumes you understand this starting point.

- [ ] **Step 2: Replace `src/views/HabitsView.tsx` with this exact content**

```tsx
import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HabitForm, type HabitDraft } from "../components/habits/HabitForm";
import { HabitGrid } from "../components/habits/HabitGrid";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { Notice } from "../components/ui/Notice";
import {
  createHabit,
  deleteHabit,
  getActiveHabitLogs,
  listActiveHabits,
  logHabitDone,
  clearHabitLog,
  updateHabit,
} from "../db/repositories/habits";
import type { Habit, HabitLog } from "../db/types";
import { formatLocalDateKey } from "../lib/dateTime";

const EMPTY_DATES = new Set<string>();

function withDoneDate(
  source: Map<number, Set<string>>,
  habitId: number,
  date: string,
  done: boolean,
): Map<number, Set<string>> {
  const next = new Map(source);
  const dates = new Set(source.get(habitId) ?? EMPTY_DATES);
  if (done) {
    dates.add(date);
  } else {
    dates.delete(date);
  }
  if (dates.size > 0) {
    next.set(habitId, dates);
  } else {
    next.delete(habitId);
  }
  return next;
}

function logSets(logs: HabitLog[]): Map<number, Set<string>> {
  const result = new Map<number, Set<string>>();
  for (const log of logs) {
    if (log.done !== 1) continue;
    const dates = result.get(log.habit_id) ?? new Set<string>();
    dates.add(log.log_date);
    result.set(log.habit_id, dates);
  }
  return result;
}

function daysInMonthRange(year: number, month: number): string[] {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  const out: string[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push(formatLocalDateKey(new Date(d)));
  }
  return out;
}

/**
 * Design Read: Quiet productivity habit tracker for Aria.
 * Aesthetic posture: Calm graphite-mist, sage-mist accent, anti-gamification.
 * Layout: bullet-journal-style grid — habits as rows, days-of-month as columns.
 */
export function HabitsView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [doneByHabit, setDoneByHabit] = useState<Map<number, Set<string>>>(new Map());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const doneByHabitRef = useRef(doneByHabit);
  doneByHabitRef.current = doneByHabit;
  const pendingToggleKeysRef = useRef<Set<string>>(new Set());
  const today = formatLocalDateKey();

  const monthRange = useMemo(
    () => daysInMonthRange(monthCursor.year, monthCursor.month),
    [monthCursor],
  );
  const monthLabel = useMemo(
    () =>
      new Date(monthCursor.year, monthCursor.month, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [monthCursor],
  );

  const loadData = useCallback(async () => {
    const [h, logs] = await Promise.all([
      listActiveHabits(),
      getActiveHabitLogs(monthRange[0], monthRange[monthRange.length - 1]),
    ]);
    setHabits(h);
    setDoneByHabit(logSets(logs));
    setLoaded(true);
  }, [monthRange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function shiftMonth(delta: number) {
    setMonthCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  async function toggle(habit: Habit, date: string) {
    const key = `${habit.id}:${date}`;
    if (pendingToggleKeysRef.current.has(key)) return;
    pendingToggleKeysRef.current.add(key);
    setToggleError(null);

    const prevMap = doneByHabitRef.current;
    const prevDates = prevMap.get(habit.id) ?? EMPTY_DATES;
    const wasDone = prevDates.has(date);

    // Optimistic update
    const next = withDoneDate(prevMap, habit.id, date, !wasDone);
    doneByHabitRef.current = next;
    setDoneByHabit(next);

    try {
      if (wasDone) {
        await clearHabitLog(habit.id, date);
      } else {
        await logHabitDone(habit.id, date);
      }
    } catch {
      // Restore only this habit/date so other in-flight optimistic updates survive.
      const restored = withDoneDate(doneByHabitRef.current, habit.id, date, wasDone);
      doneByHabitRef.current = restored;
      setDoneByHabit(restored);
      setToggleError("Couldn't update this date.");
    } finally {
      pendingToggleKeysRef.current.delete(key);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHabit(deleteTarget.id);
      await loadData();
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function save(draft: HabitDraft) {
    if (editing) {
      await updateHabit(editing.id, draft);
    } else {
      await createHabit({ ...draft, active: 1 });
    }
    await loadData();
    setFormOpen(false);
    setEditing(null);
  }

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Habits"
        action={
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="pressable rounded-sm bg-accent px-3 py-1.5 text-sm text-accent-foreground"
          >
            New habit
          </button>
        }
      />

      {!loaded ? null : habits.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No habits yet"
          description="Build and maintain your daily habits."
          actionLabel="Add your first habit"
          onAction={() => setFormOpen(true)}
        />
      ) : (
        <>
          {toggleError && <Notice role="alert">{toggleError}</Notice>}
          <HabitGrid
            habits={habits}
            doneByHabit={doneByHabit}
            range={monthRange}
            today={today}
            monthLabel={monthLabel}
            onToggle={toggle}
            onEdit={(habit) => {
              setEditing(habit);
              setFormOpen(true);
            }}
            onDelete={(habit) => setDeleteTarget(habit)}
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
          />
        </>
      )}

      {formOpen && (
        <HabitForm
          initial={editing}
          onSave={save}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title="Delete habit?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" and its history will be removed.`
            : undefined
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
```

- [ ] **Step 3: Replace `src/views/HabitsView.test.tsx` with this exact content**

```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: vi.fn(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
  getLogs: vi.fn(),
  getActiveHabitLogs: vi.fn(),
}));

import * as repo from "../db/repositories/habits";
import { HabitsView } from "./HabitsView";

const habit = {
  id: 1,
  title: "Meditate",
  description: null,
  schedule_type: "fixed" as const,
  schedule_config: JSON.stringify({ days: [1, 3, 5] }),
  created_at: "2026-07-01T00:00:00",
  active: 1 as const,
};

const secondHabit = {
  ...habit,
  id: 2,
  title: "Read",
};

const doneLog = {
  id: 1,
  habit_id: 1,
  log_date: "2026-07-20",
  done: 1 as const,
  created_at: "2026-07-20T00:00:00",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.listActiveHabits).mockResolvedValue([habit]);
  vi.mocked(repo.getLogs).mockResolvedValue([]);
  vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([]);
});

describe("HabitsView", () => {
  it("renders an empty state when there are no habits", async () => {
    vi.mocked(repo.listActiveHabits).mockResolvedValue([]);
    render(<HabitsView />);
    expect(await screen.findByText("No habits yet")).toBeInTheDocument();
  });

  it("lists habits with a New habit action", async () => {
    render(<HabitsView />);
    expect(await screen.findByText("Meditate")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New habit" })).toBeInTheDocument();
  });

  it("opens the add form dialog on New habit click", async () => {
    vi.mocked(repo.createHabit).mockResolvedValue(2);
    render(<HabitsView />);
    await screen.findByText("Meditate");
    screen.getByRole("button", { name: "New habit" }).click();
    expect(await screen.findByText("New habit")).toBeInTheDocument();
    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });

  it("shows a completed grid cell from the shared log cache", async () => {
    vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: /2026-07-20, done/ });
    expect(cell).toHaveAttribute("aria-pressed", "true");
    expect(cell).toHaveAccessibleName(/Meditate/);
  });

  it("toggles a known completion with one write and updates the grid immediately", async () => {
    vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: "Meditate, 2026-07-20, done" });
    fireEvent.click(cell);
    await waitFor(() => expect(repo.clearHabitLog).toHaveBeenCalledWith(1, "2026-07-20"));
    expect(repo.getLogs).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "Meditate, 2026-07-20, missed" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("allows the same date to be toggled for two different habits", async () => {
    vi.mocked(repo.listActiveHabits).mockResolvedValue([habit, secondHabit]);
    let releaseFirst!: () => void;
    let releaseSecond!: () => void;
    vi.mocked(repo.logHabitDone)
      .mockImplementationOnce(() => new Promise<void>((resolve) => { releaseFirst = resolve; }))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { releaseSecond = resolve; }));

    render(<HabitsView />);
    await screen.findByText("Read");
    const meditateCell = screen.getByRole("button", { name: "Meditate, 2026-07-20, missed" });
    const readCell = screen.getByRole("button", { name: "Read, 2026-07-20, missed" });
    fireEvent.click(meditateCell);
    fireEvent.click(readCell);

    await waitFor(() => expect(repo.logHabitDone).toHaveBeenCalledTimes(2));
    expect(repo.logHabitDone).toHaveBeenNthCalledWith(1, 1, "2026-07-20");
    expect(repo.logHabitDone).toHaveBeenNthCalledWith(2, 2, "2026-07-20");
    releaseFirst();
    releaseSecond();
  });

  it("rolls back an optimistic toggle and announces persistence failures", async () => {
    vi.mocked(repo.logHabitDone).mockRejectedValueOnce(new Error("offline"));
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: /2026-07-20, missed/ });

    fireEvent.click(cell);

    expect(cell).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't update this date.");
    expect(cell).toHaveAttribute("aria-pressed", "false");
  });

  it("shows a confirmation dialog before deleting a habit and calls deleteHabit on confirm", async () => {
    render(<HabitsView />);
    await screen.findByText("Meditate");
    fireEvent.click(screen.getByRole("button", { name: "Delete Meditate" }));
    expect(await screen.findByText("Delete habit?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(repo.deleteHabit).toHaveBeenCalledWith(1));
  });

  it("reloads habit logs for a different month when Previous month is clicked", async () => {
    render(<HabitsView />);
    await screen.findByText("Meditate");
    const callsBefore = vi.mocked(repo.getActiveHabitLogs).mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() =>
      expect(vi.mocked(repo.getActiveHabitLogs).mock.calls.length).toBeGreaterThan(callsBefore),
    );
    const lastArgs = vi.mocked(repo.getActiveHabitLogs).mock.calls.at(-1);
    const firstArgs = vi.mocked(repo.getActiveHabitLogs).mock.calls[0];
    expect(lastArgs).not.toEqual(firstArgs);
  });
});
```

Note on why the fixture dates (`"2026-07-20"`) still work: `HabitsView` initializes `monthCursor` from the real system clock, and `monthRange` covers the ENTIRE month that contains "today" — not just a 13-day trailing window like the old code. As long as the machine running these tests has its clock set within July 2026 (verify with `date` in your shell before running — if it is NOT July 2026, STOP and ask a human, do not change the fixture dates yourself, since the whole test suite's fixture dates share this same assumption and changing one breaks the pattern for the next task).

- [ ] **Step 4: Run both test files and verify they pass**

Run: `npx vitest run src/views/HabitsView.test.tsx src/components/habits/HabitGrid.test.tsx`

Expected: all tests in both files PASS. If `HabitsView.test.tsx` fails, read the error message fully — check first whether the failure is because the system clock is not in July 2026 (see the note in Step 3) before assuming the component code is wrong.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`

Expected: no errors. Note: at this point, `src/components/habits/HabitMatrix.tsx` and `src/components/habits/HabitBeads.tsx` still exist on disk but are no longer imported by `HabitsView.tsx`. This is expected and not a type error — they are removed in Task 2 below.

- [ ] **Step 6: Commit**

```bash
git add src/views/HabitsView.tsx src/views/HabitsView.test.tsx
git commit -m "feat(habits): replace habit list/detail view with HabitGrid"
```

---

### Task 2: Delete the now-dead `HabitMatrix` and `HabitBeads` components

**Files:**
- Delete: `src/components/habits/HabitMatrix.tsx`
- Delete: `src/components/habits/HabitMatrix.test.tsx`
- Delete: `src/components/habits/HabitBeads.tsx`

**Interfaces:** None — this task only removes files. It must run AFTER Task 1, because Task 1 is what removes the last references to these files from `HabitsView.tsx`.

- [ ] **Step 1: Confirm nothing still imports these files**

Run: `git grep -n "HabitMatrix\|HabitBeads" -- '*.tsx' '*.ts'`

Expected output: only these three files themselves should appear (each file naturally "contains" its own name in things like `export function HabitMatrix`). If any OTHER file appears in the output (for example, still importing `HabitBeads` from `HabitsView.tsx`), STOP — do not delete anything yet. Go back and check Task 1 was actually completed and committed.

- [ ] **Step 2: Delete the files**

```bash
git rm src/components/habits/HabitMatrix.tsx
git rm src/components/habits/HabitMatrix.test.tsx
git rm src/components/habits/HabitBeads.tsx
```

- [ ] **Step 3: Run the full test suite**

Run: `npx vitest run`

Expected: no test failures caused by missing files (e.g. no "Cannot find module" errors). Note: this project may have a small number of pre-existing, unrelated failing tests (for example, a renderer performance-profile test or an ambience/rain-canvas test) — these are not related to this change. If you see failures, check that the failing test file's path has nothing to do with `habits` before concluding it's pre-existing; if a failure IS in a `habits`-related file, that is a real regression and must be fixed before continuing.

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git commit -m "chore(habits): remove HabitMatrix and HabitBeads, superseded by HabitGrid"
```

---

## End of Plan 2

The Habits tab now shows a single grid: habits as rows, days of the current month as columns, with Previous/Next month navigation, a Total column, a legend, and delete confirmation — matching the bullet-journal-style tracker layout approved by the user. Manually verify in the running app (`npm run tauri dev`) by opening the Habits tab: you should see the grid immediately, with no click-to-expand step required.
