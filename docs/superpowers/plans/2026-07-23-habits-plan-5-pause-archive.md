# Plan 5: Habit Pause / Archive

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow pausing a habit until a future date without losing its history. A paused habit stays `active = 1` (visible in the list) but `resolveScheduledDays` returns no dates after `paused_until`. Soft-delete (`active = 0`) remains the permanent archive path.

**Architecture:** Add a `paused_until TEXT` column to `habits`. `resolveScheduledDays` accepts an optional `pausedUntil?: string | null` parameter and excludes dates strictly greater than the boundary. Pause semantics are **inclusive** — `paused_until = "2026-07-15"` means the habit runs through July 15, then pauses starting July 16. Pause control lives in the HabitForm, behind the existing "Manage rest days" disclosure, in a "Pause until" section. No new repository function — `updateHabit(id, { paused_until })` is sufficient (no convenience wrapper).

**Tech Stack:** Rust (Tauri migrations), TypeScript, React 18, Vitest + Testing Library.

## Global Constraints

- Follow `DESIGN.md`: semantic token classes only; no raw UI colors, `transition-all`, etc.
- The new migration runs **AFTER** Plan 4. Latest version becomes **16**.
- Pause boundary is **inclusive**: dates `<= pausedUntil` are scheduled, dates `> pausedUntil` are not. Documented in the type field and form helper text.
- Pause UI lives inside the same disclosure as rest days (Plan 4 added a `<details>` block). Add a "Pause until" subsection.
- **No `pauseHabit` convenience wrapper.** Use the existing `updateHabit(id, { paused_until })`.
- Local date keys via `formatLocalDateKey`. Never use `toISOString()` on a locally constructed date.
- Run `rtk npm run check:design` and `rtk npm run check` once at the end.

---

## File structure

- `src-tauri/src/migrations.rs` — migration version 16 (paused_until column)
- `src/db/types.ts` — add `paused_until: string | null` to `Habit`, `HabitPatch`, `HabitInput`
- `src/lib/habitChains.ts` — `resolveScheduledDays` accepts `pausedUntil?: string | null`
- `src/lib/habitChains.test.ts` — test pause filtering
- `src/components/habits/HabitForm.tsx` — add "Pause until" section in disclosure
- `src/components/habits/HabitForm.test.tsx` — test pause control
- `src/views/HabitsView.tsx` — pass `paused_until` to `resolveScheduledDays`

### Task 1: Add the `paused_until` column migration

**Files:**
- Modify: `src-tauri/src/migrations.rs`

- [ ] **Step 1: Verify the latest migration version is 15**

Run: `rtk grep 'version: 15' src-tauri/src/migrations.rs`

Expected: At least one match (added by Plan 4). If absent, **stop and report**.

- [ ] **Step 2: Add migration version 16**

Insert before the closing `]` of the `vec!`:

```rust
    Migration {
        version: 16,
        description: "add_habit_paused_until",
        kind: MigrationKind::Up,
        sql: r#"
            ALTER TABLE habits ADD COLUMN paused_until TEXT;
        "#,
    },
```

`ALTER TABLE ADD COLUMN` is idempotent at the migration-version level — Tauri only runs each migration once.

- [ ] **Step 3: Verify Rust compiles**

Run: `rtk cargo check --manifest-path src-tauri/Cargo.toml`

Expected: Compilation succeeds.

### Task 2: Add `paused_until` to TypeScript types

**Files:**
- Modify: `src/db/types.ts`

- [ ] **Step 1: Update the `Habit` interface**

Find the `Habit` interface (line ~92). It currently looks like:

```ts
export interface Habit {
  id: number;
  title: string;
  description: string | null;
  schedule_type: HabitScheduleType;
  schedule_config: string;
  created_at: string;
  active: 0 | 1;
}
```

Add `paused_until` after `active`:

```ts
  active: 0 | 1;
  /**
   * Inclusive boundary date (YYYY-MM-DD). Dates strictly after this are not
   * scheduled. NULL = not paused.
   */
  paused_until: string | null;
```

- [ ] **Step 2: Update `HabitPatch`**

Find `HabitPatch` (line ~240):

```ts
export type HabitPatch = Partial<
  Pick<Habit, "title" | "description" | "schedule_type" | "schedule_config" | "active">
>;
```

Replace with:

```ts
export type HabitPatch = Partial<
  Pick<Habit, "title" | "description" | "schedule_type" | "schedule_config" | "active" | "paused_until">
>;
```

`HabitInput` is `Omit<Habit, "id" | "created_at" | "active"> & { active?: 0 | 1 }`. Since `paused_until` is now part of `Habit`, it is automatically inherited. No change needed.

- [ ] **Step 3: Update `updateHabit` to handle `paused_until`**

Open `src/db/repositories/habits.ts`. Find the `updateHabit` function. It uses an `add(col, val)` helper that builds dynamic SET clauses. Find the `if (patch.paused_until !== undefined) add("paused_until", patch.paused_until);` insertion point — add it after the existing `add("active", ...)` check:

```ts
  if (patch.paused_until !== undefined) add("paused_until", patch.paused_until);
```

If `updateHabit` doesn't currently handle this, follow the existing pattern.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `rtk npx tsc --noEmit`

Expected: No errors. If existing tests fail because `Habit` now requires `paused_until`, update their fixture data to include `paused_until: null`.

### Task 3: Add pause filtering to `resolveScheduledDays`

**Files:**
- Modify: `src/lib/habitChains.ts`
- Modify: `src/lib/habitChains.test.ts`

- [ ] **Step 1: Update the function signature**

Find the `resolveScheduledDays` signature. After Plan 4 it looks like:

```ts
export function resolveScheduledDays(
  habit: HabitLike,
  range: string[],
  skipDates?: ReadonlySet<string>,
): string[] {
```

Replace with:

```ts
export function resolveScheduledDays(
  habit: HabitLike,
  range: string[],
  skipDates?: ReadonlySet<string>,
  pausedUntil?: string | null,
): string[] {
```

- [ ] **Step 2: Filter dates after the pause boundary**

Inside the function, find the skip-filter block added in Plan 4:

```ts
  if (skipDates && skipDates.size > 0) {
    // Iterate over a snapshot so deletion during iteration is safe.
    for (const d of [...scheduled]) {
      if (skipDates.has(d)) scheduled.delete(d);
    }
  }
```

Insert immediately AFTER it (before `return [...scheduled].sort();`):

```ts
  if (pausedUntil != null) {
    // Pause boundary is INCLUSIVE: dates <= pausedUntil remain scheduled.
    // Snapshot before iterating to avoid Set mutation during iteration.
    for (const d of [...scheduled]) {
      if (d > pausedUntil) scheduled.delete(d);
    }
  }
```

- [ ] **Step 3: Add tests for pause filtering**

In `src/lib/habitChains.test.ts`, add:

```ts
it("removes dates strictly after pausedUntil (pause is inclusive)", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
  };
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-02")).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-01")).toEqual([
    "2026-07-01",
  ]);
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-03")).toEqual([
    "2026-07-01",
    "2026-07-02",
    "2026-07-03",
  ]);
});

it("treats null pausedUntil as not paused", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  };
  const range = ["2026-07-01", "2026-07-02"];
  expect(resolveScheduledDays(habit, range, undefined, null)).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
});
```

- [ ] **Step 4: Run the tests**

Run: `rtk npm run test:run -- src/lib/habitChains.test.ts`

Expected: All tests pass.

### Task 4: Pass `paused_until` from HabitsView through to the grid

**Files:**
- Modify: `src/views/HabitsView.tsx`

- [ ] **Step 1: Pass `paused_until` to `computeChains` via `resolveScheduledDays`**

The `computeChains` function already calls `resolveScheduledDays(habit, range, skipDates)` (Plan 4). Update it to also forward `paused_until`:

In `src/lib/habitChains.ts`, find `computeChains`:

```ts
const scheduled = resolveScheduledDays(habit, range, skipDates);
```

Replace with:

```ts
const scheduled = resolveScheduledDays(
  habit,
  range,
  skipDates,
  habit.paused_until ?? null,
);
```

This works because the existing `HabitLike` interface does NOT include `paused_until` (the parameter is separate). `computeChains` does take a `HabitLike` — the `paused_until` field is read defensively with `?? null`.

If the executor finds that `habit.paused_until` is not on `HabitLike`, the executor should add `paused_until?: string | null` to `HabitLike` in `src/lib/habitChains.ts`. (Habit is structurally compatible — the field exists on `Habit` even if not declared on `HabitLike`.)

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk npx tsc --noEmit`

Expected: No errors.

- [ ] **Step 3: Add a HabitGrid test for paused behavior**

In `src/components/habits/HabitGrid.test.tsx`, add:

```ts
it("does not schedule dates strictly after a habit's paused_until", () => {
  const habit = makeHabit({
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
    paused_until: "2026-07-02",
  });
  render(
    <HabitGrid
      habits={[habit]}
      doneByHabit={new Map()}
      skipByHabit={new Map()}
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
  // 2026-07-03 is Friday — strictly after pausedUntil=2026-07-02.
  // It must render as "not scheduled".
  const cell = screen.getByLabelText("Read, 2026-07-03, not scheduled");
  expect(cell.tagName).toBe("TD");
  expect(cell.querySelector("button")).toBeNull();
});
```

This requires `paused_until` to be in the `makeHabit` partial type — if it's not, the executor should add it. The test verifies that pause works end-to-end through the grid.

- [ ] **Step 4: Run all habit tests**

Run: `rtk npm run test:run -- src/components/habits/ src/views/HabitsView.test.tsx src/lib/habitChains.test.ts`

Expected: All tests pass.

### Task 5: Add "Pause until" UI to HabitForm

**Files:**
- Modify: `src/components/habits/HabitForm.tsx`
- Modify: `src/components/habits/HabitForm.test.tsx`

- [ ] **Step 1: Add state for pause date**

In `src/components/habits/HabitForm.tsx`, add:

```ts
const [pausedUntil, setPausedUntil] = useState<string | null>(initial?.paused_until ?? null);
```

Update the `useEffect` that loads existing data so `pausedUntil` resets when `initial` changes:

```ts
useEffect(() => {
  setPausedUntil(initial?.paused_until ?? null);
}, [initial?.paused_until]);
```

- [ ] **Step 2: Persist `paused_until` on save**

Find the `submit` function (which builds the `onSave` payload). Add `paused_until` to the draft object:

```ts
await onSave({
  title: title.trim(),
  description: description.trim(),
  schedule_type: scheduleType,
  schedule_config,
  paused_until: pausedUntil,
});
```

(If `paused_until` isn't in `HabitDraft`, add it there.)

- [ ] **Step 3: Add the "Pause until" section inside the disclosure**

Find the `<details>` block added in Plan 4. After the existing `rest-days` content (the `<ul>` and date `<input>`), add a divider and the pause control:

```tsx
      <div className="space-y-2 border-t border-border pt-2">
        <label className="block text-xs font-medium text-text-secondary">
          Pause until (inclusive)
        </label>
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Pause until date"
            disabled={saving}
            value={pausedUntil ?? ""}
            onChange={(e) => setPausedUntil(e.target.value || null)}
            className="flex-1 rounded-input border border-border bg-surface px-2 py-1 text-sm text-text"
          />
          {pausedUntil && (
            <button
              type="button"
              disabled={saving}
              onClick={() => setPausedUntil(null)}
              className="pressable text-xs text-text-tertiary hover:text-text"
            >
              Clear
            </button>
          )}
        </div>
        <p className="text-xs text-text-tertiary">
          The habit runs through this date, then pauses. Leave empty to keep it active.
        </p>
      </div>
```

- [ ] **Step 4: Add a test for the pause control**

In `src/components/habits/HabitForm.test.tsx`, add:

```ts
it("renders the Pause until input pre-populated from initial.paused_until", () => {
  const initial = makeHabit({ id: 7, paused_until: "2026-08-15" });
  render(
    <HabitForm initial={initial} onSave={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />,
  );
  expect(screen.getByLabelText("Pause until date")).toHaveValue("2026-08-15");
});

it("submits paused_until in the save payload", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<HabitForm onSave={onSave} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Read" } });
  fireEvent.change(screen.getByLabelText("Pause until date"), {
    target: { value: "2026-08-15" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ paused_until: "2026-08-15" }),
  );
});
```

(Add the `paused_until` field to the `makeHabit` test fixture — Plan 4's `HabitLike` doesn't include it but `Habit` does. If `makeHabit` is exported from a fixture file, add it there.)

- [ ] **Step 5: Run form tests**

Run: `rtk npm run test:run -- src/components/habits/HabitForm.test.tsx`

Expected: All tests pass.

### Task 6: Run design and full checks + manual smoke test

- [ ] **Step 1: Run design checks**

Run: `rtk npm run check:design`

Expected: No violations.

- [ ] **Step 2: Run the full check**

Run: `rtk npm run check`

Expected: Build succeeds, all checks pass, all tests pass.

- [ ] **Step 3: Manual smoke test**

1. Launch `rtk npm run tauri dev`
2. Open a habit, expand "Manage rest days", scroll to "Pause until", set a date in the current month.
3. Save. Verify the grid stops scheduling dates strictly after the pause date (cells become "not scheduled").
4. Edit the habit again, expand the disclosure, click "Clear" — verify the habit resumes scheduling.
5. Create a new habit with no pause date — verify it schedules normally.

- [ ] **Step 4: Commit**

```bash
rtk git add src-tauri/src/migrations.rs src/db/types.ts src/db/repositories/habits.ts src/lib/habitChains.ts src/lib/habitChains.test.ts src/components/habits/HabitGrid.tsx src/components/habits/HabitGrid.test.tsx src/components/habits/HabitForm.tsx src/components/habits/HabitForm.test.tsx
rtk git commit -m "feat(habits): add pause-until with inclusive boundary"
```