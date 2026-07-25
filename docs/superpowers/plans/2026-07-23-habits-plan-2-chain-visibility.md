# Plan 2: Habit Tab Row Polish

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Edit/Delete text buttons with `IconButton` for parity with the rest of Aria. Surface `atRisk` so users know their streak is one miss away from breaking. Improve the "Streak broken" legend swatch contrast.

**Architecture:** `IconButton` with `Pencil`/`Trash2` from lucide-react for row actions. The `atRisk` flag (already returned by `computeChains`) is rendered as a small `text-warning` text label in the Total cell. Legend "Streak broken" gets a warning-tinted background to distinguish from "Missed". **Streak count and longest streak are NOT surfaced** — the design review flagged this as a soft leaderboard on one's own life. The Total cell shows only the per-month done count and the at-risk warning, which are both non-gamification signals.

**Tech Stack:** React 18, TypeScript, Vitest + Testing Library, Tailwind CSS v4 design tokens.

## Global Constraints

- Follow `DESIGN.md`: semantic token classes only. **No arbitrary text size utilities** (`text-[11px]` etc.). Use `text-xs` or `text-sm` — the design system has no third tier.
- **No opacity modifiers on token classes** (`text-text-tertiary/60`). If a third tone is needed, define a new token. For this plan, a single `text-text-tertiary` is enough.
- **No `tracking-tight`/`leading-tight`** as layout compensation. If the cell is too tight, the fix is layout-level, not type-level.
- `IconButton` with `Pencil`/`Trash2` from lucide-react for row actions. `IconButton` size `sm` is `h-8 w-8` (verified — `src/components/ui/IconButton.tsx:38`), well above the 24px touch minimum.
- `atRisk` uses `text-warning` for the label text only — not as a background fill, not as a chip. It is a status, not a gamification badge.
- Legend "Streak broken" swatch: `rounded-micro bg-warning/20 border border-warning` to distinguish from "Missed" (`border border-text-tertiary`, no fill). Note: `bg-warning/20` IS an opacity modifier on a token — this is the single allowed exception because the legend *requires* a visual differentiation between two adjacent warning states.
- Local date keys via `formatLocalDateKey`. Never use `toISOString()` on a locally constructed date.
- Run `rtk npm run check:design` and `rtk npm run check` once at the end.

---

## File structure

- `src/components/habits/HabitGrid.tsx` — row rendering, IconButton adoption, at-risk label, legend swatch
- `src/components/habits/HabitGrid.test.tsx` — tests for new row content, at-risk, legend contrast

### Task 1: Replace Edit/Delete text buttons with IconButton + add description preview

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx`

- [ ] **Step 1: Add imports**

In `src/components/habits/HabitGrid.tsx`, add to the existing lucide-react import line:

```ts
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
```

Add a new import for `IconButton`:

```ts
import { IconButton } from "../ui/IconButton";
```

- [ ] **Step 2: Replace the row Edit/Delete buttons with IconButtons**

Find the row action group:

```tsx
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
```

Replace with:

```tsx
<div className="flex shrink-0 gap-0.5">
  <IconButton
    label={`Edit ${habit.title}`}
    icon={<Pencil aria-hidden="true" size={14} strokeWidth={1.75} />}
    size="sm"
    onClick={() => onEdit(habit)}
  />
  <IconButton
    label={`Delete ${habit.title}`}
    icon={<Trash2 aria-hidden="true" size={14} strokeWidth={1.75} />}
    size="sm"
    variant="danger"
    onClick={() => onDelete(habit)}
  />
</div>
```

The `IconButton` `size="sm"` is `h-8 w-8` (32×32) — comfortable for touch and well above the 24px minimum.

- [ ] **Step 3: Add description preview below the habit title**

Find:

```tsx
<span
  className="line-clamp-2 min-w-0 text-sm font-medium"
  title={habit.title}
>
  {habit.title}
</span>
```

Replace with:

```tsx
<div className="min-w-0">
  <span
    className="line-clamp-1 text-sm font-medium"
    title={habit.title}
  >
    {habit.title}
  </span>
  {habit.description && (
    <p
      className="mt-0.5 line-clamp-1 text-xs text-text-tertiary"
      title={habit.description}
    >
      {habit.description}
    </p>
  )}
</div>
```

This wraps the title and description in a `<div>` so the row action buttons (`IconButton`) sit beside the wrapped content.

### Task 2: Add `at-risk` label in the Total cell, no streak counter

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx`

- [ ] **Step 1: Replace the Total cell**

Find the Total cell:

```tsx
<td className="px-3 py-2 text-center text-xs tabular-nums text-text-tertiary">
  {total}
</td>
```

Replace with:

```tsx
<td className="px-3 py-2 text-center align-top">
  <div className="text-xs tabular-nums text-text-tertiary">{total}</div>
  {chain.atRisk && !chain.broken && (
    <div className="mt-1 text-xs font-medium text-warning">At risk</div>
  )}
</td>
```

Design rationale (do not deviate):
- `align-top` matches the row header `<th>`. The previous version had default vertical alignment, which made the Total column look pushed-down. Setting `align-top` here is consistent with the rest of the row.
- **No streak count.** Showing `currentChain: 12` is gamification — a leaderboard on your own life. The user explicitly asked for "anti-gamification" in the design brief, and the design review flagged this. The total done count is fine (factual summary); the streak count is not.
- `atRisk` is a status warning, not a streak. It appears only when the streak will break on the next miss.
- `text-warning` is the only color. No chip, no border, no badge.

### Task 3: Improve "Streak broken" legend swatch contrast

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx`

- [ ] **Step 1: Update the "Streak broken" swatch**

Find:

```tsx
<span className="inline-flex items-center gap-1.5">
  <span className="h-2.5 w-2.5 rounded-micro border border-warning" aria-hidden="true" />
  Streak broken
</span>
```

Replace with:

```tsx
<span className="inline-flex items-center gap-1.5">
  <span className="h-2.5 w-2.5 rounded-micro bg-warning/20 border border-warning" aria-hidden="true" />
  Streak broken
</span>
```

`bg-warning/20` is the single allowed opacity-on-token in this plan — required to visually differentiate the two warning-adjacent legend states ("Missed" is `border border-text-tertiary` with no fill; "Streak broken" is `border border-warning` with a faint warning fill).

### Task 4: Update tests

**Files:**
- Modify: `src/components/habits/HabitGrid.test.tsx`

- [ ] **Step 1: Update the existing "highlights today" test class assertion**

(Already updated in Plan 1. If this test is reached after Plan 1, skip this step.)

- [ ] **Step 2: Add a test for description display**

Add to the existing `describe("HabitGrid", ...)` block:

```ts
it("shows the habit description as a secondary line when present", () => {
  const habit = makeHabit({ description: "Read every morning" });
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
      onToday={noop}
    />,
  );
  expect(screen.getByText("Read every morning")).toBeInTheDocument();
});

it("does not render a description line when the description is null", () => {
  const habit = makeHabit({ description: null });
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
      onToday={noop}
    />,
  );
  expect(screen.queryByText(/morning/i)).not.toBeInTheDocument();
});
```

- [ ] **Step 3: Add a positive and negative test for the at-risk label**

Add to the same describe block:

```ts
it("shows 'At risk' when the last scheduled bead is exactly one consecutive miss and no break", () => {
  // schedule: Mon-Fri. range: Wed-Fri. Wed + Thu done, Fri missed.
  // Last scheduled = Fri missed. consecutiveScheduledMisses = 1. breakOpen = false.
  // atRisk should be true.
  const habit = makeHabit({
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  });
  const doneByHabit = new Map([
    [1, new Set(["2026-07-01", "2026-07-02"])], // Wed + Thu done
  ]);
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  render(
    <HabitGrid
      habits={[habit]}
      doneByHabit={doneByHabit}
      range={range}
      today="2026-07-03"
      monthLabel="July 2026"
      onToggle={noop}
      onEdit={noop}
      onDelete={noop}
      onPrevMonth={noop}
      onNextMonth={noop}
      onToday={noop}
    />,
  );
  expect(screen.getByText("At risk")).toBeInTheDocument();
});

it("does NOT show 'At risk' when two consecutive misses have already broken the streak", () => {
  // schedule: Mon-Fri. range: Wed-Fri. Wed done, Thu + Fri missed.
  // consecutiveScheduledMisses = 2. breakOpen = true.
  // atRisk should be false (the streak is already broken).
  const habit = makeHabit({
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  });
  const doneByHabit = new Map([[1, new Set(["2026-07-01"])]]); // Wed done
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  render(
    <HabitGrid
      habits={[habit]}
      doneByHabit={doneByHabit}
      range={range}
      today="2026-07-03"
      monthLabel="July 2026"
      onToggle={noop}
      onEdit={noop}
      onDelete={noop}
      onPrevMonth={noop}
      onNextMonth={noop}
      onToday={noop}
    />,
  );
  expect(screen.queryByText("At risk")).not.toBeInTheDocument();
});
```

- [ ] **Step 4: Add a test confirming streak counts are NOT rendered**

Add:

```ts
it("does not surface current or longest streak counts in the row (anti-gamification)", () => {
  const habit = makeHabit();
  const doneByHabit = new Map([
    [1, new Set(["2026-07-01", "2026-07-02", "2026-07-03", "2026-07-04"])],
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
      onToday={noop}
    />,
  );
  const row = screen.getByText("Read").closest("tr");
  expect(row).not.toBeNull();
  // The Total cell should contain only the month total (4) and possibly
  // an at-risk label (it won't here because there are no misses).
  // It must NOT contain a "/4" longest indicator.
  expect(row!.textContent).not.toContain("/4");
});
```

- [ ] **Step 5: Add a test for the legend swatch**

Add:

```ts
it("renders the Streak broken legend swatch with a warning-tinted fill", () => {
  render(
    <HabitGrid
      habits={[makeHabit()]}
      doneByHabit={new Map()}
      range={julyRange()}
      today="2026-07-15"
      monthLabel="July 2026"
      onToggle={noop}
      onEdit={noop}
      onDelete={noop}
      onPrevMonth={noop}
      onNextMonth={noop}
      onToday={noop}
    />,
  );
  const legendItems = screen.getAllByText(/streak broken|missed|done|not scheduled/i);
  expect(legendItems.find((el) => el.textContent === "Streak broken")).toBeInTheDocument();
  // Verify the swatch is distinct: find the swatch dot in the legend row
  const streakBrokenLabel = screen.getByText("Streak broken");
  const swatch = streakBrokenLabel.previousElementSibling as HTMLElement | null;
  expect(swatch?.className).toContain("bg-warning/20");
  expect(swatch?.className).toContain("border-warning");
});
```

- [ ] **Step 6: Run the tests**

Run: `rtk npm run test:run -- src/components/habits/ src/views/HabitsView.test.tsx`

Expected: All tests pass.

- [ ] **Step 7: Run design and full checks**

Run: `rtk npm run check:design`

Expected: No violations.

Run: `rtk npm run check`

Expected: Build succeeds, all checks pass, all tests pass.

- [ ] **Step 8: Commit**

```bash
rtk git add src/components/habits/HabitGrid.tsx src/components/habits/HabitGrid.test.tsx
rtk git commit -m "feat(habits): row polish — IconButton, description, at-risk, legend"
```