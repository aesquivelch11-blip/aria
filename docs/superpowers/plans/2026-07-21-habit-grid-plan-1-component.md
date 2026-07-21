# Habit Grid — Plan 1: Build the HabitGrid Component

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a new, standalone, fully-tested `HabitGrid` React component that renders a bullet-journal-style habit tracker: habits as rows, days-of-month as columns, one togglable cell per scheduled day. This plan does NOT wire it into the app yet — that is Plan 2. This plan's component must work and pass its own tests in isolation.

**Architecture:** One new file, `src/components/habits/HabitGrid.tsx`, a pure presentational component driven entirely by props (no internal data fetching, no internal date math beyond formatting). It reuses the existing `computeChains` function from `src/lib/habitChains.ts` to turn a habit + a set of "done" dates + a date range into per-day completion state. Layout is an HTML `<table>` with a sticky first column (habit name) so the table can scroll horizontally on narrow viewports while the habit name column stays pinned.

**Tech Stack:** React 18 + TypeScript, Tailwind v4 utility classes, Vitest + @testing-library/react for tests. No new dependencies.

## Global Constraints

- Do NOT add any new npm dependency. Everything needed already exists in `package.json`.
- Use ONLY these existing CSS design tokens (defined in `src/index.css`, verified to exist): `bg-accent`, `text-accent`, `border-warning`, `border-danger`, `border-border`, `text-text-tertiary`, `bg-surface-elevated`, `text-text`, `text-text-secondary`, `rounded-micro` (4px radius), `rounded-sm`. Do NOT invent new color values or hex codes.
- Match the codebase's existing TypeScript style: double quotes, semicolons, no default exports for components (use named exports), 2-space indentation.
- File paths in this plan are relative to the repo root: `C:\Users\aesqu\projects\Life-tracker`.
- Run every test command with `npx vitest run <path>` (not `npm test`, which runs in watch mode).
- Before the final commit in this plan, run `npx tsc --noEmit` from the repo root and confirm it prints `TypeScript: No errors found` or exits with code 0 and no error lines. If it reports errors, fix them before committing.

---

### Task 1: Create and implement the `HabitGrid` component with its test suite

**Files:**
- Create: `src/components/habits/HabitGrid.test.tsx`
- Create: `src/components/habits/HabitGrid.tsx`

**Interfaces:**
- Consumes: `computeChains(habit: HabitLike, doneDates: Set<string>, range: string[]): ChainResult` from `src/lib/habitChains.ts`, where `ChainResult` is `{ beads: Bead[]; currentChain: number; longestChain: number; broken: boolean; atRisk: boolean }` and `Bead` is `{ date: string; scheduled: boolean; done: boolean; isBreak: boolean }`. Also consumes the `cn(...)` class-name helper from `src/lib/utils.ts` (signature: `cn(...classes: (string | undefined | false | null)[]): string`), and the `Habit` type from `src/db/types.ts` which has this shape:
  ```ts
  interface Habit {
    id: number;
    title: string;
    description: string | null;
    schedule_type: "fixed" | "frequency";
    schedule_config: string;
    created_at: string;
    active: 0 | 1;
  }
  ```
- Produces: a named export `HabitGrid` — a React component. Its prop type (export this type too, name it `HabitGridProps`) is:
  ```ts
  interface HabitGridProps {
    habits: Habit[];
    doneByHabit: Map<number, Set<string>>;
    range: string[]; // ascending YYYY-MM-DD date strings for the displayed month, e.g. ["2026-07-01", "2026-07-02", ..., "2026-07-31"]
    today: string; // YYYY-MM-DD
    monthLabel: string; // e.g. "July 2026" — display text only, this component does not compute it
    onToggle: (habit: Habit, date: string) => void;
    onEdit: (habit: Habit) => void;
    onDelete: (habit: Habit) => void;
    onPrevMonth: () => void;
    onNextMonth: () => void;
  }
  ```
  Plan 2 will import `HabitGrid` and `HabitGridProps` from `src/components/habits/HabitGrid.tsx`.

**Behavior contract (what the component must do — read this fully before writing code):**

1. Render a `<table>`. First column header cell says "Habit". One header cell per date in `range`, showing just the day number (e.g. "1", "2", ..., "31") — NOT the weekday letter, NOT the full date. Last header cell says "Total".
2. Render `monthLabel` as visible text somewhere near the top of the component (e.g. in an `<h2>`).
3. Render a "Previous month" button (`aria-label="Previous month"`) and a "Next month" button (`aria-label="Next month"`). Clicking them calls `onPrevMonth` / `onNextMonth` with no arguments.
4. Render one table row per entry in `habits`, in the order given (do not sort).
5. In each row's first cell: show `habit.title` as text (truncated with CSS `truncate` if long, with a `title` attribute for the native tooltip), an "Edit" button (`aria-label={"Edit " + habit.title}`) that calls `onEdit(habit)`, and a "Delete" button (`aria-label={"Delete " + habit.title}`) that calls `onDelete(habit)`.
6. For each habit, compute `computeChains(habit, doneByHabit.get(habit.id) ?? new Set(), range)` to get that habit's `beads` for the displayed range. Build a `Map<string, Bead>` keyed by `bead.date` from `chain.beads` for fast lookup per date column.
7. For each date in `range`, render one table cell:
   - If the bead for that date has `scheduled === true`: render a `<button type="button">` containing a small `<span>` (the "dot"). The button has:
     - `aria-label` = `` `${habit.title}, ${date}, ${status}` `` where `status` is `"done"` if `bead.done`, else `"missed, streak broken"` if `bead.isBreak`, else `"missed"`.
     - `aria-pressed={bead.done}`
     - `onClick={() => onToggle(habit, date)}`
   - If the bead is NOT scheduled (or there is no bead for that date, meaning `scheduled` is `false`): render a plain `<div>` (NOT a button — this must not be focusable) containing the same dot `<span>`, with the same `aria-label` format (status will be `"not scheduled"`), but NO `onClick`, NO `aria-pressed`.
   - The dot `<span>` styling (compute via a helper function, e.g. `cellClasses(scheduled, done, isBreak, isToday)`):
     - Base classes: `"h-5 w-5 rounded-micro transition-colors duration-180"`
     - If `done`: add `"bg-accent"`.
     - Else if `isBreak` (only meaningful when scheduled and not done): add `"border border-warning"`.
     - Else if `scheduled` (scheduled, not done, not break): add `"border border-text-tertiary"`.
     - Else (not scheduled): add `"border border-border"`.
     - If this date equals `today` (i.e. `date === today`): additionally add `"ring-1 ring-accent ring-offset-1"`.
8. After the day columns, render a "Total" cell showing the count of `chain.beads.filter((b) => b.done).length` as plain text (tabular-nums styling).
9. Below the table, render a small legend with four entries, each a colored dot + label, in this exact order: "Done" (filled accent dot), "Missed" (border-text-tertiary dot), "Streak broken" (border-warning dot), "Not scheduled" (border-border dot). Each legend dot has `aria-hidden="true"` (decorative only, the per-cell aria-labels already carry the meaning for screen readers).
10. The whole day-columns portion of the table must be horizontally scrollable on narrow viewports, with the habit-name column staying visible (sticky) during that scroll. Do this by wrapping the `<table>` in a `<div className="overflow-x-auto">`, and giving the first column's `<th>`/`<td>` cells the classes `"sticky left-0 z-10 bg-surface-elevated"` (the background color is required so scrolled-under content doesn't show through the sticky column).

- [ ] **Step 1: Write the failing test file**

Create `src/components/habits/HabitGrid.test.tsx` with this exact content:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HabitGrid } from "./HabitGrid";
import type { Habit } from "../../db/types";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 1,
    title: "Read",
    description: null,
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [0, 1, 2, 3, 4, 5, 6] }),
    created_at: "2026-07-01 00:00:00",
    active: 1,
    ...overrides,
  };
}

function julyRange(): string[] {
  const out: string[] = [];
  for (let d = 1; d <= 31; d++) out.push(`2026-07-${String(d).padStart(2, "0")}`);
  return out;
}

const noop = () => {};

describe("HabitGrid", () => {
  it("renders one row per habit and a day-number column per date in range", () => {
    const habit = makeHabit();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    expect(screen.getByText("Read")).toBeInTheDocument();
    expect(screen.getByText("July 2026")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "15" })).toBeInTheDocument();
  });

  it("marks a done day with an accessible label and aria-pressed true", () => {
    const habit = makeHabit();
    const doneByHabit = new Map([[1, new Set(["2026-07-10"])]]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const cell = screen.getByLabelText("Read, 2026-07-10, done");
    expect(cell).toHaveAttribute("aria-pressed", "true");
  });

  it("calls onToggle with the habit and date when a scheduled cell is clicked", () => {
    const habit = makeHabit();
    const onToggle = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={onToggle}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    fireEvent.click(screen.getByLabelText("Read, 2026-07-10, missed"));
    expect(onToggle).toHaveBeenCalledWith(habit, "2026-07-10");
  });

  it("does not render a button for a day the habit is not scheduled on", () => {
    const habit = makeHabit({
      schedule_config: JSON.stringify({ days: [1, 3, 5] }), // Mon/Wed/Fri only
    });
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    // 2026-07-12 is a Sunday, so it is not in [1,3,5] (Mon/Wed/Fri) -> not scheduled
    const cell = screen.getByLabelText("Read, 2026-07-12, not scheduled");
    expect(cell.tagName).toBe("DIV");
  });

  it("calls onPrevMonth and onNextMonth when the nav buttons are clicked", () => {
    const habit = makeHabit();
    const onPrevMonth = vi.fn();
    const onNextMonth = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={onPrevMonth}
        onNextMonth={onNextMonth}
      />,
    );
    fireEvent.click(screen.getByLabelText("Previous month"));
    fireEvent.click(screen.getByLabelText("Next month"));
    expect(onPrevMonth).toHaveBeenCalledTimes(1);
    expect(onNextMonth).toHaveBeenCalledTimes(1);
  });

  it("calls onEdit and onDelete with the habit when the row buttons are clicked", () => {
    const habit = makeHabit();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={onEdit}
        onDelete={onDelete}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    fireEvent.click(screen.getByLabelText("Edit Read"));
    fireEvent.click(screen.getByLabelText("Delete Read"));
    expect(onEdit).toHaveBeenCalledWith(habit);
    expect(onDelete).toHaveBeenCalledWith(habit);
  });

  it("shows a total count of done days for each habit", () => {
    const habit = makeHabit();
    const doneByHabit = new Map([
      [1, new Set(["2026-07-01", "2026-07-02", "2026-07-03"])],
    ]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const row = screen.getByText("Read").closest("tr");
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain("3");
  });
});
```

- [ ] **Step 2: Run the test file and verify it fails**

Run: `npx vitest run src/components/habits/HabitGrid.test.tsx`

Expected: FAIL. The error will say something like `Failed to resolve import "./HabitGrid"` or `Cannot find module './HabitGrid'`, because `src/components/habits/HabitGrid.tsx` does not exist yet. This confirms the test file is wired correctly and is actually exercising code that doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/components/habits/HabitGrid.tsx` with this exact content:

```tsx
import { cn } from "../../lib/utils";
import { computeChains } from "../../lib/habitChains";
import type { Habit } from "../../db/types";

export interface HabitGridProps {
  habits: Habit[];
  doneByHabit: Map<number, Set<string>>;
  range: string[];
  today: string;
  monthLabel: string;
  onToggle: (habit: Habit, date: string) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

const EMPTY_DATES = new Set<string>();

function dayNumber(date: string): number {
  return Number(date.slice(8, 10));
}

function cellClasses(
  scheduled: boolean,
  done: boolean,
  isBreak: boolean,
  isToday: boolean,
): string {
  return cn(
    "h-5 w-5 rounded-micro transition-colors duration-180",
    done
      ? "bg-accent"
      : isBreak
        ? "border border-warning"
        : scheduled
          ? "border border-text-tertiary"
          : "border border-border",
    isToday && "ring-1 ring-accent ring-offset-1",
  );
}

export function HabitGrid({
  habits,
  doneByHabit,
  range,
  today,
  monthLabel,
  onToggle,
  onEdit,
  onDelete,
  onPrevMonth,
  onNextMonth,
}: HabitGridProps) {
  return (
    <div className="rounded-md border border-border bg-surface-elevated shadow-lift">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <button
          type="button"
          aria-label="Previous month"
          onClick={onPrevMonth}
          className="pressable rounded-sm px-2 py-1 text-sm text-text-secondary"
        >
          &larr;
        </button>
        <h2 className="text-sm font-medium text-text">{monthLabel}</h2>
        <button
          type="button"
          aria-label="Next month"
          onClick={onNextMonth}
          className="pressable rounded-sm px-2 py-1 text-sm text-text-secondary"
        >
          &rarr;
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 min-w-[160px] border-b border-border bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-text-tertiary"
              >
                Habit
              </th>
              {range.map((date) => {
                const isToday = date === today;
                return (
                  <th
                    key={date}
                    scope="col"
                    className={cn(
                      "border-b border-border px-1 py-2 text-center text-xs font-medium tabular-nums",
                      isToday ? "text-accent font-bold" : "text-text-tertiary",
                    )}
                  >
                    {dayNumber(date)}
                  </th>
                );
              })}
              <th
                scope="col"
                className="border-b border-border px-3 py-2 text-center text-xs font-medium text-text-tertiary"
              >
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {habits.map((habit) => {
              const doneDates = doneByHabit.get(habit.id) ?? EMPTY_DATES;
              const chain = computeChains(habit, doneDates, range);
              const beadByDate = new Map(chain.beads.map((b) => [b.date, b]));
              const total = chain.beads.filter((b) => b.done).length;

              return (
                <tr key={habit.id} className="border-b border-border last:border-b-0">
                  <td className="sticky left-0 z-10 bg-surface-elevated px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="max-w-[110px] truncate text-sm font-medium"
                        title={habit.title}
                      >
                        {habit.title}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${habit.title}`}
                          onClick={() => onEdit(habit)}
                          className="pressable rounded-sm px-1.5 py-0.5 text-xs text-text-secondary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${habit.title}`}
                          onClick={() => onDelete(habit)}
                          className="pressable rounded-sm px-1.5 py-0.5 text-xs text-text-secondary"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </td>
                  {range.map((date) => {
                    const bead = beadByDate.get(date);
                    const isToday = date === today;
                    const scheduled = bead?.scheduled ?? false;
                    const done = bead?.done ?? false;
                    const isBreak = bead?.isBreak ?? false;
                    const status = done
                      ? "done"
                      : scheduled
                        ? isBreak
                          ? "missed, streak broken"
                          : "missed"
                        : "not scheduled";
                    const label = `${habit.title}, ${date}, ${status}`;

                    if (scheduled) {
                      return (
                        <td key={date} className="px-1 py-2 text-center">
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={done}
                            onClick={() => onToggle(habit, date)}
                            className="pressable inline-flex items-center justify-center p-1"
                          >
                            <span className={cellClasses(scheduled, done, isBreak, isToday)} />
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td key={date} className="px-1 py-2 text-center">
                        <div aria-label={label} className="inline-flex items-center justify-center p-1">
                          <span className={cellClasses(scheduled, done, isBreak, isToday)} />
                        </div>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center text-xs tabular-nums text-text-tertiary">
                    {total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-xs text-text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro bg-accent" aria-hidden="true" />
          Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-text-tertiary" aria-hidden="true" />
          Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-warning" aria-hidden="true" />
          Streak broken
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-border" aria-hidden="true" />
          Not scheduled
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the test file and verify it passes**

Run: `npx vitest run src/components/habits/HabitGrid.test.tsx`

Expected: All 7 tests PASS (`7 passed`). If any test fails, read the failure message carefully — it will tell you which assertion did not match. Do not change the test file to make it pass; fix `HabitGrid.tsx` instead, unless you find an actual typo in the test (e.g. a wrong expected string) — in that case fix the test to match the behavior contract described in this task, not the other way around.

- [ ] **Step 5: Type-check and commit**

Run: `npx tsc --noEmit`

Expected: no output, or `TypeScript: No errors found`. Fix any type errors before continuing.

Then commit:

```bash
git add src/components/habits/HabitGrid.tsx src/components/habits/HabitGrid.test.tsx
git commit -m "feat(habits): add standalone HabitGrid component"
```

---

## End of Plan 1

`HabitGrid` now exists, is fully tested, and is NOT yet used anywhere in the app (this is expected — that is Plan 2's job). Do not modify `src/views/HabitsView.tsx`, `src/components/habits/HabitMatrix.tsx`, or `src/components/habits/HabitBeads.tsx` in this plan.
