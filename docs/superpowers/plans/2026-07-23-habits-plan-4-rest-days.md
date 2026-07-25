# Plan 4: Habit Rest Days (Skip Dates)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow a habit to skip an individual scheduled date (e.g., "skip Wednesday this week because of travel"). Skipped dates are treated as not-scheduled by `resolveScheduledDays`, so they neither contribute to streak continuity nor show up as missed in the grid.

**Architecture:** New SQLite table `habit_skips(habit_id, skip_date, created_at)` with composite PK `(habit_id, skip_date)`. `resolveScheduledDays` accepts an optional `skipDates: ReadonlySet<string>` parameter and removes any matched date from its result. Skip management UI lives inside the HabitForm's existing "Schedule" fieldset, behind a collapsed "Manage rest days" disclosure. The HabitGrid reads skip dates for the visible month and passes them to `resolveScheduledDays`. **No new visual state in the grid for skipped dates** — they render as the same `bg-surface` non-scheduled cell. The list of skipped dates is the only visible change.

**Tech Stack:** Rust (Tauri migrations), TypeScript, React 18, Vitest + Testing Library, Tailwind CSS v4.

## Global Constraints

- Follow `DESIGN.md`: semantic token classes only; no raw UI colors, `transition-all`, generic shadows, bare radius utilities, or extra focus rings.
- Reuse `Button`, `IconButton`, `Card`, `InputField`, `DialogSurface`, `Notice`, `EmptyState`.
- The new migration runs **AFTER** Plan 3 (search). Latest migration version is now **15**. Migration order matters — Tauri applies them in version order.
- Skipped dates are NOT visible in the grid as a distinct state. They show as the same non-scheduled cell. This is intentional — rest days should not change the grid's visual rhythm.
- Local date keys via `formatLocalDateKey`. Never use `toISOString()` on a locally constructed date.
- Run `rtk npm run check:design` and `rtk npm run check` once at the end. Migration has a manual smoke test.

---

## File structure

- `src-tauri/src/migrations.rs` — migration version 15 (habit_skips table)
- `src/db/types.ts` — add `HabitSkip` interface
- `src/db/repositories/habits.ts` — skip CRUD (`addSkipDate`, `removeSkipDate`, `getSkipDates`, `getSkipDatesForHabits`)
- `src/db/repositories/habits.test.ts` — tests for skip CRUD
- `src/lib/habitChains.ts` — `resolveScheduledDays` accepts `skipDates?: ReadonlySet<string>`
- `src/lib/habitChains.test.ts` — test skip filtering
- `src/components/habits/HabitForm.tsx` — collapsed "Manage rest days" section with current skips list and add/remove controls
- `src/components/habits/HabitForm.test.tsx` — test skip UI behavior
- `src/components/habits/HabitGrid.tsx` — fetch skip dates for visible month, pass to `resolveScheduledDays`
- `src/components/habits/HabitGrid.test.tsx` — test that skipped dates render as not scheduled
- `src/views/HabitsView.tsx` — load skip dates alongside habit logs

### Task 1: Add the `habit_skips` table migration

**Files:**
- Modify: `src-tauri/src/migrations.rs`

- [ ] **Step 1: Verify the latest migration version is 14**

Run: `rtk grep 'version: 14' src-tauri/src/migrations.rs`

Expected: At least one match (added by Plan 3). If absent, Plan 3 has not been run yet — **stop and report**.

- [ ] **Step 2: Add migration version 15**

Insert this block immediately BEFORE the closing `]` of the `vec!` in `get_migrations()`:

```rust
    Migration {
        version: 15,
        description: "add_habit_skips_table",
        kind: MigrationKind::Up,
        sql: r#"
            CREATE TABLE IF NOT EXISTS habit_skips (
                habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
                skip_date TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                PRIMARY KEY (habit_id, skip_date)
            );

            CREATE INDEX IF NOT EXISTS idx_habit_skips_habit_date
                ON habit_skips(habit_id, skip_date);
        "#,
    },
```

- [ ] **Step 3: Verify Rust compiles**

Run: `rtk cargo check --manifest-path src-tauri/Cargo.toml`

Expected: Compilation succeeds.

### Task 2: Add HabitSkip type and skip CRUD

**Files:**
- Modify: `src/db/types.ts`
- Modify: `src/db/repositories/habits.ts`
- Modify: `src/db/repositories/habits.test.ts`

- [ ] **Step 1: Add HabitSkip type**

In `src/db/types.ts`, add after `HabitLog`:

```ts
export interface HabitSkip {
  habit_id: number;
  skip_date: string;
  created_at: string;
}
```

- [ ] **Step 2: Add skip CRUD to habits.ts**

Append at the end of `src/db/repositories/habits.ts`:

```ts
export async function addSkipDate(habitId: number, skipDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT OR IGNORE INTO habit_skips (habit_id, skip_date) VALUES ($1, $2)",
    [habitId, skipDate],
  );
}

export async function removeSkipDate(habitId: number, skipDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "DELETE FROM habit_skips WHERE habit_id = $1 AND skip_date = $2",
    [habitId, skipDate],
  );
}

export async function getSkipDates(habitId: number): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ skip_date: string }[]>(
    "SELECT skip_date FROM habit_skips WHERE habit_id = $1 ORDER BY skip_date",
    [habitId],
  );
  return rows.map((r) => r.skip_date);
}

export async function getSkipDatesForHabits(
  habitIds: number[],
): Promise<Map<number, Set<string>>> {
  if (habitIds.length === 0) return new Map();
  const db = await getDb();
  const placeholders = habitIds.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await db.select<{ habit_id: number; skip_date: string }[]>(
    `SELECT habit_id, skip_date FROM habit_skips WHERE habit_id IN (${placeholders}) ORDER BY habit_id, skip_date`,
    habitIds,
  );
  const result = new Map<number, Set<string>>();
  for (const row of rows) {
    const dates = result.get(row.habit_id) ?? new Set<string>();
    dates.add(row.skip_date);
    result.set(row.habit_id, dates);
  }
  return result;
}
```

- [ ] **Step 3: Write tests for skip CRUD**

In `src/db/repositories/habits.test.ts`, add:

```ts
import { addSkipDate, getSkipDates, getSkipDatesForHabits, removeSkipDate } from "./habits";

describe("habit skips", () => {
  it("adds and retrieves a skip date", async () => {
    const { createHabit } = await import("./habits");

    const id = await createHabit({
      title: "Skip test 1",
      description: null,
      schedule_type: "fixed",
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
      active: 1,
    });

    await addSkipDate(id, "2026-07-15");
    const skips = await getSkipDates(id);
    expect(skips).toEqual(["2026-07-15"]);
  });

  it("removes a skip date", async () => {
    const { createHabit } = await import("./habits");

    const id = await createHabit({
      title: "Skip test 2",
      description: null,
      schedule_type: "fixed",
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
      active: 1,
    });

    await addSkipDate(id, "2026-07-15");
    await removeSkipDate(id, "2026-07-15");
    expect(await getSkipDates(id)).toEqual([]);
  });

  it("batches skip dates for multiple habits", async () => {
    const { createHabit } = await import("./habits");

    const id1 = await createHabit({
      title: "Skip test 3a",
      description: null,
      schedule_type: "fixed",
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
      active: 1,
    });
    const id2 = await createHabit({
      title: "Skip test 3b",
      description: null,
      schedule_type: "fixed",
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
      active: 1,
    });

    await addSkipDate(id1, "2026-07-15");
    await addSkipDate(id2, "2026-07-16");

    const map = await getSkipDatesForHabits([id1, id2]);
    expect(map.get(id1)).toEqual(new Set(["2026-07-15"]));
    expect(map.get(id2)).toEqual(new Set(["2026-07-16"]));
  });
});
```

- [ ] **Step 4: Run the habit repo tests**

Run: `rtk npm run test:run -- src/db/repositories/habits.test.ts`

Expected: All tests pass.

### Task 3: Add skip filtering to `resolveScheduledDays`

**Files:**
- Modify: `src/lib/habitChains.ts`
- Modify: `src/lib/habitChains.test.ts`

- [ ] **Step 1: Update the function signature**

In `src/lib/habitChains.ts`, find the `resolveScheduledDays` signature:

```ts
export function resolveScheduledDays(
  habit: HabitLike,
  range: string[],
): string[] {
```

Replace with:

```ts
export function resolveScheduledDays(
  habit: HabitLike,
  range: string[],
  skipDates?: ReadonlySet<string>,
): string[] {
```

- [ ] **Step 2: Filter skipped dates from the result**

Find the line `return [...scheduled].sort();` at the end of the function. Insert immediately before it:

```ts
  if (skipDates && skipDates.size > 0) {
    // Iterate over a snapshot so deletion during iteration is safe.
    for (const d of [...scheduled]) {
      if (skipDates.has(d)) scheduled.delete(d);
    }
  }

  return [...scheduled].sort();
```

The snapshot `[...scheduled]` is required because mutating a Set during iteration over itself can skip elements.

- [ ] **Step 3: Write tests for skip filtering**

In `src/lib/habitChains.test.ts`, add:

```ts
it("removes skip dates from resolved schedule", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
  };
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  const skips = new Set(["2026-07-02"]);
  expect(resolveScheduledDays(habit, range, skips)).toEqual([
    "2026-07-01",
    "2026-07-03",
  ]);
});

it("treats empty/undefined skipDates as no skips", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  };
  const range = ["2026-07-01", "2026-07-02"];
  expect(resolveScheduledDays(habit, range, undefined)).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
  expect(resolveScheduledDays(habit, range, new Set())).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
});
```

- [ ] **Step 4: Run the habitChains tests**

Run: `rtk npm run test:run -- src/lib/habitChains.test.ts`

Expected: All tests pass (existing + new).

### Task 4: Wire skip dates through HabitGrid

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx`
- Modify: `src/components/habits/HabitGrid.test.tsx`
- Modify: `src/views/HabitsView.tsx`

- [ ] **Step 1: Add `skipByHabit` prop to HabitGridProps**

In `src/components/habits/HabitGrid.tsx`, add to `HabitGridProps`:

```ts
  skipByHabit: Map<number, ReadonlySet<string>>;
```

- [ ] **Step 2: Pass skips into `computeChains`**

In `HabitGrid`'s row-mapping code, find:

```ts
const chain = computeChains(habit, doneDates, range);
```

Replace with:

```ts
const skipDates = skipByHabit.get(habit.id) ?? EMPTY_DATES;
// Filter range to scheduled (non-skipped) days before passing to computeChains.
// resolveScheduledDays returns scheduled dates; passing filtered range
// would break bead ordering. Pass the full range and let computeChains
// use resolveScheduledDays internally — the only difference is that
// computeChains needs to receive the skip set too.
const chain = computeChains(habit, doneDates, range, skipDates);
```

Find the existing `EMPTY_DATES` constant near the top of `HabitGrid.tsx`:

```ts
const EMPTY_DATES = new Set<string>();
```

Leave it as-is — it's reused. (`ReadonlySet<string>` accepts `Set<string>`.)

- [ ] **Step 3: Update `computeChains` to accept and forward skipDates**

In `src/lib/habitChains.ts`, update `computeChains`:

```ts
export function computeChains(
  habit: HabitLike,
  doneDates: Set<string>,
  range: string[],
  skipDates?: ReadonlySet<string>,
): ChainResult {
  const scheduled = resolveScheduledDays(habit, range, skipDates);
```

The function already calls `resolveScheduledDays` at the top — pass `skipDates` through.

- [ ] **Step 4: Update HabitGrid tests to pass `skipByHabit={new Map()}`**

In `src/components/habits/HabitGrid.test.tsx`, find every `render(<HabitGrid ...>` and add `skipByHabit={new Map()}` after the `doneByHabit={...}` line. (Same pattern as `onToday={noop}` from Plan 1.)

- [ ] **Step 5: Add a skipped-date test**

Add:

```ts
it("renders a skipped date as not-scheduled (no button, no Missed label)", () => {
  const habit = makeHabit({
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
  });
  const skipByHabit = new Map<number, ReadonlySet<string>>([[1, new Set(["2026-07-02"])]]);
  render(
    <HabitGrid
      habits={[habit]}
      doneByHabit={new Map()}
      skipByHabit={skipByHabit}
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
  // 2026-07-02 is Thursday — was scheduled but is now skipped.
  // Should render as "not scheduled", not as a button.
  const cell = screen.getByLabelText("Read, 2026-07-02, not scheduled");
  expect(cell.tagName).toBe("TD");
  // No button inside this cell.
  expect(cell.querySelector("button")).toBeNull();
});
```

- [ ] **Step 6: Wire skip loading in HabitsView**

In `src/views/HabitsView.tsx`, add the import and a load step. Add to the existing repository import:

```ts
import {
  createHabit,
  deleteHabit,
  getActiveHabitLogs,
  getSkipDatesForHabits,
  listActiveHabits,
  logHabitDone,
  clearHabitLog,
  updateHabit,
} from "../db/repositories/habits";
```

Add state for skips:

```ts
const [skipByHabit, setSkipByHabit] = useState<Map<number, ReadonlySet<string>>>(new Map());
```

In `loadData`, fetch skips after habits load:

```ts
const loadData = useCallback(async () => {
  setLoadError(null);
  try {
    const [h, logs] = await Promise.all([
      listActiveHabits(),
      getActiveHabitLogs(monthRange[0], monthRange[monthRange.length - 1]),
    ]);
    const skips = await getSkipDatesForHabits(h.map((habit) => habit.id));
    setHabits(h);
    setDoneByHabit(logSets(logs));
    setSkipByHabit(skips);
    setLoaded(true);
  } catch {
    setLoadError("Couldn't load habits.");
    setLoaded(true);
  }
}, [monthRange]);
```

Pass `skipByHabit` to `<HabitGrid>`:

```tsx
<HabitGrid
  ...
  skipByHabit={skipByHabit}
/>
```

- [ ] **Step 7: Run all habit tests**

Run: `rtk npm run test:run -- src/components/habits/ src/views/HabitsView.test.tsx src/lib/habitChains.test.ts src/db/repositories/habits.test.ts`

Expected: All tests pass.

### Task 5: Add skip-management UI to HabitForm (collapsed disclosure)

**Files:**
- Modify: `src/components/habits/HabitForm.tsx`
- Modify: `src/components/habits/HabitForm.test.tsx`

- [ ] **Step 1: Add a useState for the disclosure**

In `src/components/habits/HabitForm.tsx`, add a state and load the existing skips:

```ts
const [skipDates, setSkipDates] = useState<string[]>([]);
const [skipsExpanded, setSkipsExpanded] = useState(false);
```

Load existing skips when the form opens (in an effect that runs once on mount):

```ts
useEffect(() => {
  if (initial?.id != null) {
    void getSkipDates(initial.id).then(setSkipDates);
  }
}, [initial?.id]);
```

Add the import:

```ts
import { addSkipDate, getSkipDates, removeSkipDate } from "../../db/repositories/habits";
```

- [ ] **Step 2: Add the disclosure UI inside the existing schedule fieldset**

Find the `<fieldset disabled={saving} className="space-y-3">` block (around the schedule mode selector). At the bottom of that fieldset, before the closing `</fieldset>`, add:

```tsx
<details
  className="rounded-button border border-border bg-surface-elevated"
  onToggle={(e) => setSkipsExpanded((e.currentTarget as HTMLDetailsElement).open)}
>
  <summary className="pressable cursor-pointer px-3 py-2 text-sm font-medium text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:text-text">
    Manage rest days ({skipDates.length})
  </summary>
  {skipsExpanded && (
    <div className="space-y-2 border-t border-border px-3 py-3">
      {skipDates.length === 0 ? (
        <p className="text-xs text-text-tertiary">No rest days set.</p>
      ) : (
        <ul className="space-y-1">
          {skipDates.map((date) => (
            <li key={date} className="flex items-center justify-between text-sm">
              <span className="tabular-nums text-text">{date}</span>
              <button
                type="button"
                aria-label={`Remove skip on ${date}`}
                disabled={saving}
                onClick={async () => {
                  if (initial?.id == null) return;
                  await removeSkipDate(initial.id, date);
                  setSkipDates((prev) => prev.filter((d) => d !== date));
                }}
                className="pressable text-xs text-text-tertiary hover:text-danger"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 border-t border-border pt-2">
        <input
          type="date"
          aria-label="Add a rest day"
          disabled={saving || initial?.id == null}
          onChange={async (e) => {
            const value = e.target.value;
            if (!value || initial?.id == null) return;
            if (skipDates.includes(value)) {
              e.target.value = "";
              return;
            }
            await addSkipDate(initial.id, value);
            setSkipDates((prev) => [...prev, value].sort());
            e.target.value = "";
          }}
          className="flex-1 rounded-input border border-border bg-surface px-2 py-1 text-sm text-text"
        />
      </div>
      {initial?.id == null && (
        <p className="text-xs text-text-tertiary">
          Save the habit first to manage rest days.
        </p>
      )}
    </div>
  )}
</details>
```

The disclosure is collapsed by default — no visible change to the form for users who don't need rest days.

- [ ] **Step 3: Add a test for the disclosure**

In `src/components/habits/HabitForm.test.tsx`, add a test for skip rendering when editing:

```ts
it("renders the rest-days disclosure with a count when editing a habit with skips", async () => {
  const initial = makeHabit({ id: 99, title: "Read" });
  vi.mocked(getSkipDates).mockResolvedValueOnce(["2026-07-15", "2026-07-22"]);

  render(<HabitForm initial={initial} onSave={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />);

  await waitFor(() =>
    expect(screen.getByText(/Manage rest days \(2\)/)).toBeInTheDocument(),
  );
});
```

Add to the top of the file:

```ts
import { addSkipDate, getSkipDates, removeSkipDate } from "../../db/repositories/habits";
```

And add `vi.mock("../../db/repositories/habits", ...)` if not already present:

```ts
vi.mock("../../db/repositories/habits", () => ({
  addSkipDate: vi.fn(),
  removeSkipDate: vi.fn(),
  getSkipDates: vi.fn().mockResolvedValue([]),
}));
```

- [ ] **Step 4: Run form tests**

Run: `rtk npm run test:run -- src/components/habits/HabitForm.test.tsx`

Expected: All tests pass.

### Task 6: Run design and full checks + manual smoke test

- [ ] **Step 1: Run design checks**

Run: `rtk npm run check:design`

Expected: No violations.

- [ ] **Step 2: Run the full check**

Run: `rtk npm run check`

Expected: Build succeeds, all checks pass, all tests pass.

- [ ] **Step 3: Manual smoke test for the migration**

1. Launch `rtk npm run tauri dev`
2. Open an existing habit, expand "Manage rest days", add a date in the visible month.
3. Verify the date appears in the disclosure list.
4. Verify the corresponding grid cell renders as "not scheduled" (no button).
5. Remove the skip — verify the cell reverts to scheduled.
6. Create a new habit, save it, then open it for editing. Verify the disclosure shows "Save the habit first to manage rest days."

- [ ] **Step 4: Commit**

```bash
rtk git add src-tauri/src/migrations.rs src/db/types.ts src/db/repositories/habits.ts src/db/repositories/habits.test.ts src/lib/habitChains.ts src/lib/habitChains.test.ts src/components/habits/HabitGrid.tsx src/components/habits/HabitGrid.test.tsx src/components/habits/HabitForm.tsx src/components/habits/HabitForm.test.tsx src/views/HabitsView.tsx
rtk git commit -m "feat(habits): add rest days with collapsed form disclosure"
```