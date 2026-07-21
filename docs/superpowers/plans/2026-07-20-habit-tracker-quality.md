# Habit Tracker Quality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Habit creation and tracking reliable, calm, accessible, and efficient while preserving Aria's existing design system.

**Architecture:** Keep the add/edit experience in `HabitForm`, but make it an async-safe, responsive dialog with complete dirty-state and schedule validation. Move active habit completion data into `HabitsView` as one range-scoped cache loaded with the habits list, so every row and the selected detail use the same truth and a toggle requires only one write. Keep cadence and chain calculations pure in `habitChains.ts`, with frequency schedules anchored to `Habit.created_at` as specified.

**Tech Stack:** React 18, TypeScript, Vitest + Testing Library, Tauri SQLite, Tailwind CSS v4 design tokens.

## Global Constraints

- Reuse `DialogBackdrop`, `DialogSurface`, `Button`, `InputField`, `TextInput`, `TextArea`, `Notice`, and existing hooks; add no dependencies.
- Follow `DESIGN.md`: semantic token classes only; no raw UI colors, `transition-all`, generic shadows, bare radius utilities, or extra focus rings.
- Keep the calm, anti-gamification habit contract: no badges, prominent counters, urgency colors, or charts.
- Keep the existing SQLite index `idx_habit_logs_habit_date`; no migration is required.
- Preserve keyboard focus restoration, Tab trapping, Escape/discard behavior, and reduced-motion coverage.
- Use local date keys through `formatLocalDateKey` or explicit UTC date-key helpers. Do not derive a local calendar date with `toISOString()` on a locally constructed date.
- Every task must finish with its listed focused tests, then `npm run check:design`. Run the full `npm run check` at the end.

---

## File structure

- `src/components/habits/HabitForm.tsx` — modal form state, validation, save lifecycle, and schedule-control semantics.
- `src/components/habits/HabitForm.test.tsx` — form-specific accessibility, validation, discard, and async-save tests (new).
- `src/db/repositories/habits.ts` — one range query for active-habit log rows.
- `src/db/repositories/habits.test.ts` — repository contract for the range query.
- `src/lib/habitChains.ts` — safe schedule decoding, created-at anchoring, and linear membership lookup.
- `src/lib/habitChains.test.ts` — malformed-config and stable every-N cadence cases.
- `src/views/HabitsView.tsx` — shared log cache, optimistic one-write toggle, error/loading states, and locally correct date ranges.
- `src/views/HabitsView.test.tsx` — integration tests for cached completion state, one-write toggling, retryable errors, and save failure.
- `src/components/habits/HabitMatrix.tsx` — correct calendar grid and range-specific month markers.
- `src/components/habits/HabitMatrix.test.tsx` — month/quarter/year calendar semantics and marker coverage (new).

### Task 1: Stabilize schedule decoding and cadence logic

**Files:**
- Modify: `src/lib/habitChains.ts`
- Modify: `src/lib/habitChains.test.ts`

**Interfaces:**
- Consumes: `Habit.schedule_type`, `Habit.schedule_config`, and `Habit.created_at`.
- Produces: `parseHabitSchedule(habit: HabitLike): HabitFixedConfig | HabitFrequencyConfig | null` and an unchanged `resolveScheduledDays(habit, range): string[]` public API.

- [ ] **Step 1: Write the failing schedule tests**

Add these helpers and tests to `src/lib/habitChains.test.ts`:

```ts
const everyDays = (every: number, createdAt = "2026-07-01T09:00:00Z"): HabitLike => ({
  schedule_type: "frequency",
  schedule_config: JSON.stringify({ per: "days", count: 1, every }),
  created_at: createdAt,
});

it("anchors every-N-days schedules to the habit creation date", () => {
  const range = daysInRange("2026-07-01", "2026-07-08");
  expect(resolveScheduledDays(everyDays(3), range)).toEqual([
    "2026-07-01", "2026-07-04", "2026-07-07",
  ]);
});

it("keeps an every-N-days cadence stable when a later range is viewed", () => {
  const range = daysInRange("2026-07-10", "2026-07-16");
  expect(resolveScheduledDays(everyDays(3), range)).toEqual([
    "2026-07-10", "2026-07-13", "2026-07-16",
  ]);
});

it("treats malformed schedule JSON as no scheduled days", () => {
  expect(resolveScheduledDays({ schedule_type: "fixed", schedule_config: "{" }, ["2026-07-13"])).toEqual([]);
});
```

- [ ] **Step 2: Run the schedule tests to verify they fail**

Run: `rtk npm run test:run -- src/lib/habitChains.test.ts`

Expected: FAIL because `HabitLike` has no `created_at`, malformed JSON throws, and the later range is incorrectly anchored to its first date.

- [ ] **Step 3: Add a validated schedule parser and created-at anchor**

Replace the unsafe parser and expand the input shape in `src/lib/habitChains.ts` with:

```ts
export interface HabitLike {
  schedule_type: "fixed" | "frequency";
  schedule_config: string;
  created_at?: string;
}

export function parseHabitSchedule(
  habit: HabitLike,
): HabitFixedConfig | HabitFrequencyConfig | null {
  try {
    const value: unknown = JSON.parse(habit.schedule_config);
    if (!value || typeof value !== "object") return null;
    if (habit.schedule_type === "fixed") {
      const days = (value as { days?: unknown }).days;
      return Array.isArray(days) && days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
        ? { days }
        : null;
    }
    const valueRecord = value as { per?: unknown; count?: unknown; every?: unknown };
    if (valueRecord.per !== "week" && valueRecord.per !== "days") return null;
    if (!Number.isInteger(valueRecord.count) || valueRecord.count < 1) return null;
    if (valueRecord.every !== undefined && (!Number.isInteger(valueRecord.every) || valueRecord.every < 1)) return null;
    return { per: valueRecord.per, count: valueRecord.count, ...(valueRecord.every === undefined ? {} : { every: valueRecord.every }) };
  } catch {
    return null;
  }
}
```

At the start of `resolveScheduledDays`, return `[]` when `parseHabitSchedule` returns `null`. In the `per: "days"` branch, replace the range-derived anchor with the calendar date from the stored creation timestamp:

```ts
const anchor = habit.created_at?.slice(0, 10) ?? sorted[0];
const anchorTime = new Date(`${anchor}T00:00:00Z`).getTime();
```

Replace `scheduled.includes(date)` in `computeChains` with `const scheduledSet = new Set(scheduled)` and `scheduledSet.has(date)`.

- [ ] **Step 4: Run tests and design guard**

Run: `rtk npm run test:run -- src/lib/habitChains.test.ts && rtk npm run check:design`

Expected: PASS.

- [ ] **Step 5: Commit the pure logic change**

```bash
rtk git add src/lib/habitChains.ts src/lib/habitChains.test.ts
rtk git commit -m "fix(habits): stabilize schedule cadence and parsing"
```

### Task 2: Make the habit dialog clear, accessible, and save-safe

**Files:**
- Create: `src/components/habits/HabitForm.test.tsx`
- Modify: `src/components/habits/HabitForm.tsx`

**Interfaces:**
- Consumes: `Habit | null`, `onSave(draft: HabitDraft): Promise<void>`, and `onClose(): void`.
- Produces: a dialog that blocks invalid schedules, confirms every unsaved field, keeps input mounted after a rejected save, and exposes `role="alert"` save feedback.

- [ ] **Step 1: Write failing dialog tests**

Create `src/components/habits/HabitForm.test.tsx` with these test cases:

```tsx
it("groups schedule choices under one accessible legend", () => {
  renderForm();
  expect(screen.getByRole("group", { name: "Schedule" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Monday" })).toHaveAttribute("aria-pressed", "true");
});

it("prevents a fixed schedule without any selected day", () => {
  renderForm();
  for (const name of ["Monday", "Wednesday", "Friday"]) fireEvent.click(screen.getByRole("button", { name }));
  expect(screen.getByRole("button", { name: "Save habit" })).toBeDisabled();
  expect(screen.getByText("Choose at least one day.")).toHaveAttribute("role", "alert");
});

it("asks before discarding description or schedule-only changes", () => {
  renderForm();
  fireEvent.change(screen.getByLabelText("Description (optional)"), { target: { value: "Quiet practice" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("dialog", { name: "Discard changes?" })).toBeInTheDocument();
});

it("keeps the dialog and draft after a rejected save", async () => {
  const onSave = vi.fn().mockRejectedValue(new Error("disk unavailable"));
  renderForm({ onSave });
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Meditate" } });
  fireEvent.click(screen.getByRole("button", { name: "Save habit" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save this habit. Your changes are still here.");
  expect(screen.getByDisplayValue("Meditate")).toBeInTheDocument();
});
```

Use `renderForm` with `onSave = vi.fn().mockResolvedValue(undefined)` and `onClose = vi.fn()`.

- [ ] **Step 2: Run the dialog tests to verify they fail**

Run: `rtk npm run test:run -- src/components/habits/HabitForm.test.tsx`

Expected: FAIL because the schedule is a plain `div`, all changes are not considered dirty, and rejected saves are not represented.

- [ ] **Step 3: Implement the form contract**

Update the prop and submit path:

```ts
interface HabitFormProps {
  initial?: Habit | null;
  onSave: (draft: HabitDraft) => Promise<void>;
  onClose: () => void;
}

const dirty =
  title !== (initial?.title ?? "") ||
  description !== (initial?.description ?? "") ||
  scheduleType !== (initial?.schedule_type ?? "fixed") ||
  JSON.stringify(days) !== JSON.stringify(initialDays) ||
  freqEvery !== initialFreqEvery;

const fixedDaysValid = scheduleType !== "fixed" || days.length > 0;
const canSave = title.trim().length > 0 && fixedDaysValid && !saving;
```

Derive `initialDays` and `initialFreqEvery` with `parseHabitSchedule(initial)` (falling back to `[1, 3, 5]` and `2`), then use `dirty` in `useDiscardConfirmation`.

Make `submit` async, set `saving` before awaiting `onSave`, and retain the form on error:

```ts
async function submit(event: React.FormEvent) {
  event.preventDefault();
  if (!canSave) return;
  setSaveError(null);
  setSaving(true);
  try {
    await onSave(toDraft());
  } catch {
    setSaveError("Couldn't save this habit. Your changes are still here.");
  } finally {
    setSaving(false);
  }
}
```

Replace the schedule wrapper with `<fieldset className="space-y-2"><legend className="field-label">Schedule</legend>…</fieldset>`. Give each weekday a full accessible name with `aria-label={d.fullLabel}` while retaining `Sun` through `Sat` as visible text. Use selected classes `border-accent bg-accent-surface-selected text-text` and unselected classes `border-border bg-surface-elevated text-text-secondary hover:border-accent-border-hover`; do not add another focus class. Add `rows={2}` and a purposeful description placeholder. Add `max-h-[calc(100dvh-2rem)] overflow-y-auto` to the dialog surface and `p-4 sm:p-6` for safe small screens. Render the validation and save errors as separate `role="alert"` messages using `text-danger`, `bg-danger-surface`, and `border-danger-border`. Disable every form control and the cancel button while `saving`; the primary button text becomes `Saving…`.

- [ ] **Step 4: Run form tests and design guard**

Run: `rtk npm run test:run -- src/components/habits/HabitForm.test.tsx && rtk npm run check:design`

Expected: PASS.

- [ ] **Step 5: Commit the form quality change**

```bash
rtk git add src/components/habits/HabitForm.tsx src/components/habits/HabitForm.test.tsx
rtk git commit -m "fix(habits): harden add habit dialog"
```

### Task 3: Load completion data once and toggle with one write

**Files:**
- Modify: `src/db/repositories/habits.ts`
- Modify: `src/db/repositories/habits.test.ts`
- Modify: `src/views/HabitsView.tsx`
- Modify: `src/views/HabitsView.test.tsx`

**Interfaces:**
- Produces: `getActiveHabitLogs(from: string, to: string): Promise<HabitLog[]>`.
- Produces: a `HabitsView` cache `Map<number, Set<string>>` containing the current visible range's completed dates.
- Consumes: `HabitForm.onSave(draft): Promise<void>` and only closes the dialog after that promise resolves.

- [ ] **Step 1: Write failing repository and view tests**

Add this repository assertion:

```ts
it("gets logs for active habits in one date-range query", async () => {
  mockSelect.mockResolvedValue([logRow]);
  await getActiveHabitLogs("2026-07-01", "2026-07-31");
  expect(mockSelect).toHaveBeenLastCalledWith(
    expect.stringContaining("INNER JOIN habits"),
    ["2026-07-01", "2026-07-31"],
  );
});
```

Add these `HabitsView` tests:

```tsx
it("shows a completed row bead from the shared log cache", async () => {
  vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
  render(<HabitsView />);
  expect(await screen.findByRole("button", { name: /2026-07-20 done/ })).toHaveAttribute("aria-pressed", "true");
});

it("toggles a known completion with one write and updates the detail immediately", async () => {
  vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
  render(<HabitsView />);
  fireEvent.click(await screen.findByRole("button", { name: "Meditate" }));
  fireEvent.click(screen.getByRole("button", { name: /2026-07-20 done/ }));
  await waitFor(() => expect(repo.clearHabitLog).toHaveBeenCalledWith(1, "2026-07-20"));
  expect(repo.getLogs).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /2026-07-20 missed/ })).toHaveAttribute("aria-pressed", "false");
});
```

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `rtk npm run test:run -- src/db/repositories/habits.test.ts src/views/HabitsView.test.tsx`

Expected: FAIL because `getActiveHabitLogs` does not exist, rows ignore actual logs, and toggling reads a log before writing.

- [ ] **Step 3: Add the range repository query**

Add this exact repository function:

```ts
export async function getActiveHabitLogs(
  from: string,
  to: string,
): Promise<HabitLog[]> {
  return (await getDb()).select<HabitLog[]>(
    `SELECT habit_logs.*
     FROM habit_logs
     INNER JOIN habits ON habits.id = habit_logs.habit_id
     WHERE habits.active = 1
       AND habit_logs.log_date BETWEEN $1 AND $2
     ORDER BY habit_logs.habit_id, habit_logs.log_date`,
    [from, to],
  );
}
```

- [ ] **Step 4: Replace per-row data behavior in `HabitsView`**

Create a `visibleRange` containing the selected matrix range plus the previous 13 local calendar dates. Refresh `listActiveHabits()` and `getActiveHabitLogs(visibleRange[0], visibleRange.at(-1)!)` together with `Promise.all`. Transform the returned rows once:

```ts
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
```

Pass `doneDates={doneByHabit.get(habit.id) ?? EMPTY_DATES}` to both `HabitRow` and `HabitDetail`; remove the row's hard-coded empty set and the detail's independent `getLogs` effect. Replace `toggle` with an optimistic mutation: derive `wasDone` from the map, update a copied `Map`/`Set` immediately, call only `clearHabitLog` or `logHabitDone`, and restore the previous map plus a `Notice` error if the write rejects. Do not call `refresh()` after a successful toggle. Add pending-date state so the bead clicked is disabled until its write settles.

Make `save` async: await create/update, then await refresh, and only then close the dialog. If it rejects, leave all form state mounted so Task 2's error copy is displayed.

Use `formatLocalDateKey` when producing view dates rather than `Date#toISOString()` from local dates.

- [ ] **Step 5: Run focused tests and design guard**

Run: `rtk npm run test:run -- src/db/repositories/habits.test.ts src/views/HabitsView.test.tsx && rtk npm run check:design`

Expected: PASS.

- [ ] **Step 6: Commit the data-flow change**

```bash
rtk git add src/db/repositories/habits.ts src/db/repositories/habits.test.ts src/views/HabitsView.tsx src/views/HabitsView.test.tsx
rtk git commit -m "fix(habits): share log state and optimize toggles"
```

### Task 4: Correct matrix calendar structure and final verification

**Files:**
- Create: `src/components/habits/HabitMatrix.test.tsx`
- Modify: `src/components/habits/HabitMatrix.tsx`
- Modify: `src/components/habits/HabitBeads.tsx`

**Interfaces:**
- Consumes: `Bead[]` in chronological order and `MatrixGranularity`.
- Produces: a month-aware `role="grid"` with correct weekday geometry and labels limited to the displayed range.

- [ ] **Step 1: Write failing matrix and bead tests**

Create `HabitMatrix.test.tsx` with:

```tsx
it("renders a month as seven weekday columns", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  expect(screen.getByRole("grid", { name: "Habit completion calendar" })).toHaveStyle({ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" });
});

it("shows only month labels represented by the supplied beads", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  expect(screen.getByText("Jul")).toBeInTheDocument();
  expect(screen.queryByText("Jan")).not.toBeInTheDocument();
});

it("gives each scheduled calendar cell an accessible completion label", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  expect(screen.getByLabelText("2026-07-13, done")).toBeInTheDocument();
});
```

In `HabitBeads` tests (or the existing habit view test), assert the accessible label includes the habit name supplied as a new `label` prop: `Meditate, 2026-07-13, done`.

- [ ] **Step 2: Run the presentation tests to verify they fail**

Run: `rtk npm run test:run -- src/components/habits/HabitMatrix.test.tsx src/views/HabitsView.test.tsx`

Expected: FAIL because the current grid uses 53 columns for every year-like layout, renders all twelve labels, and has no grid/cell semantics.

- [ ] **Step 3: Implement calendar semantics without new visual chrome**

Build a seven-column month grid using leading empty cells for the weekday of the first date, one `role="gridcell"` button-like element per actual date, and trailing empty cells to complete the final week. For quarter, render three named month grids in a responsive `grid gap-4 desk:grid-cols-3`; for year, render twelve compact named month grids in `grid gap-4 sm:grid-cols-2 desk:grid-cols-3`. Use only the existing bead classes (`bg-accent`, `border-text-tertiary`, `border-border`, `text-text-tertiary`) and one subtle `border-t border-border` on the first week of each month.

Set `aria-label="Habit completion calendar"` on the container and `aria-label={`${cell.date}, ${cell.bead.done ? "done" : cell.bead.scheduled ? "missed" : "not scheduled"}`}` on real date cells. Do not show labels for months absent from `beads`.

Add `label: string` to `HabitBeadsProps`, update bead labels to `${label}, ${bead.date}, ${bead.done ? "done" : "missed"}`, and pass `habit.title` from both row and detail callers.

- [ ] **Step 4: Run the complete verification suite**

Run: `rtk npm run test:run -- src/components/habits/HabitMatrix.test.tsx src/views/HabitsView.test.tsx && rtk npm run check`

Expected: PASS. If Vitest cannot launch under the sandbox because esbuild cannot traverse the parent directory, rerun the same command with the required sandbox escalation and record the result.

- [ ] **Step 5: Commit the presentation and verification change**

```bash
rtk git add src/components/habits/HabitMatrix.tsx src/components/habits/HabitMatrix.test.tsx src/components/habits/HabitBeads.tsx src/views/HabitsView.tsx src/views/HabitsView.test.tsx
rtk git commit -m "fix(habits): make completion calendar accurate and accessible"
```

## Self-review

- **Spec coverage:** Task 1 restores the approved created-at frequency cadence and prevents malformed imported schedules from crashing. Task 2 covers the photographed dialog’s double-outline-adjacent visual weight by using the global focus system only, adds semantic schedule controls, responsive containment, complete discard protection, and error-safe saves. Task 3 fixes inaccurate row/detail completion state, removes the read-before-write path, makes updates immediately visible, and adds load/write failure handling. Task 4 corrects the matrix contract and accessible bead labels.
- **Placeholder scan:** The plan contains no TODO/TBD markers or generic testing/error-handling instructions; every task names files, interfaces, test cases, commands, and expected outcomes.
- **Type consistency:** `HabitForm.onSave` is `Promise<void>` in Tasks 2–3. `getActiveHabitLogs(from, to)` is introduced in Task 3 and only consumed there. `HabitLike.created_at` is optional in Task 1 so existing lightweight tests remain valid, while real `Habit` records always supply it. `HabitBeads.label` is introduced and all callers are updated in Task 4.
