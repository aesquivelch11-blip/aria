# `buildUpdate` Helper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the partial-UPDATE builder that is copy-pasted across seven repository modules with one tested helper, without changing a single generated SQL string.

**Architecture:** A new `src/db/buildUpdate.ts` exports one function that takes a patch object and an explicit column allowlist and returns `{ sets, values }`. Each `update*` function calls it and keeps its own `UPDATE … WHERE id = $1` statement. The allowlist argument is not ceremony: it is what stops a caller-supplied key from becoming a column name in generated SQL, which is exactly what the current hand-written `if (patch.x !== undefined)` chains do today.

**Tech Stack:** TypeScript, Vitest 2, existing repositories under `src/db/repositories/`.

## Global Constraints

- Prefix every terminal command with `rtk` (per `GUARDRAILS.md`). `rtk` compresses `git diff` output — use `rtk proxy git diff …` when you need a raw diff.
- Do not modify files outside the ones named in each task's **Files** block.
- Stop and report immediately if any step's actual output does not match its **Expected** output.
- **This is a pure refactor. Generated SQL must be byte-identical before and after.** Column order in every `SET` clause is preserved by passing the allowlist in the same order the existing `if` chain used. Repository tests assert SQL strings via `mockExecute`; if any of those tests change, the refactor is wrong — revert, do not update the test.
- **The test suite is already red on this branch.** Baseline is 9 failing test files / 10 failing tests. Completion criterion is "no *new* failures against that baseline", never "the suite is green".
- Never pipe `npm run check` through `tail`, `head`, or `grep` — you get the pipe's exit code, not npm's.

---

## Background

Seven repositories build partial `UPDATE` statements the same way. Two shapes are in use.

Inline shape (`tasks.ts`, `missions.ts`, `projects.ts`, `big_goals.ts`, `daily_systems.ts`) — 27 branches total:

```ts
if (patch.title !== undefined) {
  sets.push(`title = $${values.length + 2}`);
  values.push(patch.title);
}
```

Local-helper shape (`habits.ts`, `databases.ts`) — someone already noticed the duplication and factored it out per-file, four times:

```ts
const add = (column: string, value: unknown) => {
  sets.push(`${column} = $${values.length + 2}`);
  values.push(value);
};
```

The `+ 2` is load-bearing and unexplained: `$1` is always the row id, so bound patch values start at `$2`. It is written out 35 times. Get it wrong in one place and you bind a value to the wrong column — a silent data-corruption bug that no type checks.

---

## File Structure

- **Create** `src/db/buildUpdate.ts` — the helper. One exported function, one exported result type.
- **Create** `src/db/buildUpdate.test.ts` — unit tests for the helper.
- **Modify** seven repositories, one task each, one commit each:
  - `src/db/repositories/tasks.ts` (1 function, 11 columns)
  - `src/db/repositories/daily_systems.ts` (1 function, 6 columns)
  - `src/db/repositories/habits.ts` (1 function, 6 columns)
  - `src/db/repositories/big_goals.ts` (1 function, 4 columns)
  - `src/db/repositories/missions.ts` (1 function, 3 columns)
  - `src/db/repositories/projects.ts` (1 function, 3 columns)
  - `src/db/repositories/databases.ts` (4 functions, 15 columns)

One commit per repository, so a reviewer can reject `databases.ts` — the only one with real per-call quirks — while approving the other six.

---

### Task 1: The helper

**Files:**
- Create: `src/db/buildUpdate.ts`
- Test: `src/db/buildUpdate.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `export interface UpdateAssignments { sets: string[]; values: unknown[] }`
  - `export function buildUpdate<T extends object>(patch: T, columns: readonly (keyof T & string)[]): UpdateAssignments`

  Every later task imports both from `"../buildUpdate"`.

- [ ] **Step 1: Write the failing test**

Create `src/db/buildUpdate.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildUpdate } from "./buildUpdate";

describe("buildUpdate", () => {
  it("numbers placeholders from $2 because $1 is the row id", () => {
    const { sets, values } = buildUpdate({ title: "Ship it" }, ["title"]);
    expect(sets).toEqual(["title = $2"]);
    expect(values).toEqual(["Ship it"]);
  });

  it("numbers each present column consecutively", () => {
    const { sets, values } = buildUpdate(
      { title: "Ship it", notes: "soon", sort_order: 3 },
      ["title", "notes", "sort_order"],
    );
    expect(sets).toEqual([
      "title = $2",
      "notes = $3",
      "sort_order = $4",
    ]);
    expect(values).toEqual(["Ship it", "soon", 3]);
  });

  it("skips absent columns without leaving a gap in the numbering", () => {
    const { sets, values } = buildUpdate({ title: "Ship it", sort_order: 3 }, [
      "title",
      "notes",
      "sort_order",
    ]);
    expect(sets).toEqual(["title = $2", "sort_order = $3"]);
    expect(values).toEqual(["Ship it", 3]);
  });

  it("treats null as a value to write, not an absent column", () => {
    const { sets, values } = buildUpdate({ due_date: null }, ["due_date"]);
    expect(sets).toEqual(["due_date = $2"]);
    expect(values).toEqual([null]);
  });

  it("emits columns in allowlist order, not patch key order", () => {
    const { sets, values } = buildUpdate({ notes: "b", title: "a" }, [
      "title",
      "notes",
    ]);
    expect(sets).toEqual(["title = $2", "notes = $3"]);
    expect(values).toEqual(["a", "b"]);
  });

  it("ignores patch keys that are not in the allowlist", () => {
    const patch = { title: "a", injected: "b" } as { title: string };
    const { sets, values } = buildUpdate(patch, ["title"]);
    expect(sets).toEqual(["title = $2"]);
    expect(values).toEqual(["a"]);
  });

  it("returns empty assignments for an empty patch", () => {
    const { sets, values } = buildUpdate({}, []);
    expect(sets).toEqual([]);
    expect(values).toEqual([]);
  });
});
```

The `emits columns in allowlist order` and `ignores patch keys that are not in the allowlist` cases are the two that matter most. The first is what keeps generated SQL byte-identical across the refactor. The second is the security property: without the allowlist, `Object.keys(patch)` would interpolate caller-controlled strings straight into the SQL text.

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk npx vitest run src/db/buildUpdate.test.ts`

Expected: FAIL — `Failed to resolve import "./buildUpdate"`.

- [ ] **Step 3: Write the implementation**

Create `src/db/buildUpdate.ts`:

```ts
export interface UpdateAssignments {
  /** `column = $n` fragments, ready for `sets.join(", ")`. */
  sets: string[];
  /** Bound values, positionally matching the fragments. */
  values: unknown[];
}

/**
 * Builds the SET assignments for a partial `UPDATE … WHERE id = $1`.
 *
 * Placeholders start at `$2`: every caller binds the row id as `$1`, so the
 * patch values follow it. Callers spread the result as `[id, ...values]`.
 *
 * `columns` is an allowlist, not a convenience. Column names are interpolated
 * into SQL text and cannot be parameterised, so only names listed here ever
 * reach the statement — a patch object carrying an unexpected key contributes
 * nothing. It also fixes emission order, which keeps the generated SQL stable
 * regardless of how the caller built the patch.
 */
export function buildUpdate<T extends object>(
  patch: T,
  columns: readonly (keyof T & string)[],
): UpdateAssignments {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const column of columns) {
    const value = patch[column];
    if (value === undefined) continue;
    sets.push(`${column} = $${values.length + 2}`);
    values.push(value);
  }
  return { sets, values };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `rtk npx vitest run src/db/buildUpdate.test.ts`

Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/buildUpdate.ts src/db/buildUpdate.test.ts
rtk git commit -m "feat(db): add buildUpdate helper for partial UPDATE statements

Centralises the \$-placeholder arithmetic that seven repositories each
reimplement. The explicit column allowlist preserves the guard the
hand-written if-chains provided: only known column names reach SQL text."
```

---

### Task 2: `tasks.ts`

**Files:**
- Modify: `src/db/repositories/tasks.ts:95-147`
- Test: `src/db/repositories/tasks.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature change. `updateTask(id: number, patch: TaskPatch): Promise<void>` keeps its shape.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/tasks.test.ts`

Expected: PASS. Note the count — the same count must hold after the edit. If this file is already failing, stop and report; it is not in the known baseline.

- [ ] **Step 2: Replace the builder**

Add to the imports at the top of `src/db/repositories/tasks.ts`, after the existing `getDb` import:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace the whole of `updateTask` (lines 95–147) with:

```ts
export async function updateTask(id: number, patch: TaskPatch): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "title",
    "notes",
    "due_date",
    "due_time",
    "project_id",
    "goal_id",
    "reminder_at",
    "recurrence_rule",
    "tags",
    "sort_order",
    "kanban_status",
  ]);
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE tasks SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}
```

The eleven column names are in the exact order the deleted `if` chain used, so the generated `SET` clause is unchanged for every patch.

Leave `updateTaskOrder` (line 348) alone. It builds a `CASE id WHEN … THEN …` statement with its own `$${index * 2 + 1}` arithmetic — a different statement shape that `buildUpdate` does not model.

- [ ] **Step 3: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/tasks.test.ts`

Expected: PASS with the same test count as Step 1, and no test file edits. If a test asserting a SQL string now fails, the column order diverged — fix the order, do not touch the test.

- [ ] **Step 4: Commit**

```bash
rtk git add src/db/repositories/tasks.ts
rtk git commit -m "refactor(db): build the tasks UPDATE with buildUpdate"
```

---

### Task 3: `daily_systems.ts`

**Files:**
- Modify: `src/db/repositories/daily_systems.ts:142-177`
- Test: `src/db/repositories/daily_systems.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature change.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/daily_systems.test.ts`

Expected: PASS. Note the count.

- [ ] **Step 2: Replace the builder**

Add the import after the existing `getDb` import:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace the whole of `updateDailySystem` (lines 142–177) with:

```ts
export async function updateDailySystem(
  id: number,
  patch: DailySystemPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "checkpoint_goal_id",
    "title",
    "level_a",
    "level_b",
    "level_c",
    "active",
  ]);
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE daily_systems SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}
```

Leave `retireDailySystem` (line 179) alone — it writes a constant, not a patch.

- [ ] **Step 3: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/daily_systems.test.ts`

Expected: PASS with the same test count as Step 1.

- [ ] **Step 4: Commit**

```bash
rtk git add src/db/repositories/daily_systems.ts
rtk git commit -m "refactor(db): build the daily_systems UPDATE with buildUpdate"
```

---

### Task 4: `habits.ts`

**Files:**
- Modify: `src/db/repositories/habits.ts:40-63`
- Test: `src/db/repositories/habits.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature change.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/habits.test.ts`

Expected: PASS. Note the count.

- [ ] **Step 2: Replace the builder**

Add the import after the existing `getDb` import at line 1:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace the whole of `updateHabit` (lines 40–63) with:

```ts
export async function updateHabit(
  id: number,
  patch: HabitPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "title",
    "description",
    "schedule_type",
    "schedule_config",
    "active",
    "paused_until",
  ]);
  if (sets.length === 0) return;
  await (await getDb()).execute(
    `UPDATE habits SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}
```

This file already had a local `add` helper; the edit deletes it. The early-return style (`if (sets.length === 0) return;`) is this file's existing style — keep it rather than converting to the `if (sets.length)` form used in `tasks.ts`.

- [ ] **Step 3: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/habits.test.ts`

Expected: PASS with the same test count as Step 1.

- [ ] **Step 4: Commit**

```bash
rtk git add src/db/repositories/habits.ts
rtk git commit -m "refactor(db): build the habits UPDATE with buildUpdate"
```

---

### Task 5: `big_goals.ts`

**Files:**
- Modify: `src/db/repositories/big_goals.ts:69-96`
- Test: `src/db/repositories/big_goals.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature change.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/big_goals.test.ts`

Expected: PASS. Note the count.

- [ ] **Step 2: Replace the builder**

Add the import after the existing `getDb` import:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace the whole of `updateBigGoal` (lines 69–96) with:

```ts
export async function updateBigGoal(
  id: number,
  patch: BigGoalPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "mission_id",
    "title",
    "description",
    "who_does_this_serve",
  ]);
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE big_goals SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}
```

- [ ] **Step 3: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/big_goals.test.ts`

Expected: PASS with the same test count as Step 1.

- [ ] **Step 4: Commit**

```bash
rtk git add src/db/repositories/big_goals.ts
rtk git commit -m "refactor(db): build the big_goals UPDATE with buildUpdate"
```

---

### Task 6: `missions.ts` and `projects.ts`

**Files:**
- Modify: `src/db/repositories/missions.ts:20-43`
- Modify: `src/db/repositories/projects.ts:29-52`
- Test: `src/db/repositories/missions.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature changes.

These two are folded into one task: three columns each, identical shape, nothing a reviewer would accept in one and reject in the other.

**There is no `projects.test.ts`.** `updateProject` has no direct test today. Do not write one — that is scope this plan does not own, and the typecheck in Step 4 plus `ProjectsView.test.tsx` cover the call site. Just be aware that `projects.ts` gets no red-green cycle of its own; the column order is the only thing to get right.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/missions.test.ts`

Expected: PASS. Note the count.

- [ ] **Step 2: Replace the `missions.ts` builder**

Add the import after the existing `getDb` import:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace `updateMission` (lines 20–43) with:

```ts
export async function updateMission(
  id: number,
  patch: MissionPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "title",
    "description",
    "category",
  ]);
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE missions SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}
```

Leave `deleteMission` alone — it throws when the mission still has goals, and has nothing to do with patch building.

- [ ] **Step 3: Replace the `projects.ts` builder**

Add the import after the existing `getDb` import:

```ts
import { buildUpdate } from "../buildUpdate";
```

Replace `updateProject` (lines 29–52) with:

```ts
export async function updateProject(
  id: number,
  patch: ProjectPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "name",
    "description",
    "goal_id",
  ]);
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE projects SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/missions.test.ts src/views/ProjectsView.test.tsx`

Expected: PASS. `missions.test.ts` must report the same count as Step 1. `ProjectsView.test.tsx` exercises `updateProject` through the view and is the only coverage `projects.ts` has.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/repositories/missions.ts src/db/repositories/projects.ts
rtk git commit -m "refactor(db): build the missions and projects UPDATEs with buildUpdate"
```

---

### Task 7: `databases.ts`

**Files:**
- Modify: `src/db/repositories/databases.ts` — `updateDatabase` (60–79), `updateColumn` (128–147), `updateRow` (199–216), `updateView` (360–397)
- Test: `src/db/repositories/databases.test.ts`

**Interfaces:**
- Consumes: `buildUpdate` from `../buildUpdate`.
- Produces: no signature changes.

This file is last and separate because three of its four functions append a raw `updated_at` assignment after the patch columns, and `updateView` filters one of its columns conditionally. Both quirks must survive.

- [ ] **Step 1: Record the current behaviour**

Run: `rtk npx vitest run src/db/repositories/databases.test.ts`

Expected: PASS. Note the count.

- [ ] **Step 2: Add the import**

After the existing `getDb` / `withTransaction` imports:

```ts
import { buildUpdate } from "../buildUpdate";
```

- [ ] **Step 3: Replace `updateDatabase`**

Replace lines 60–79 with:

```ts
export async function updateDatabase(
  id: number,
  patch: DatabasePatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, ["name", "icon", "sort_order"]);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  await (await getDb()).execute(
    `UPDATE databases SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}
```

`sets.push("updated_at = datetime('now')")` stays *after* the emptiness check and *after* `buildUpdate` returns. It is a literal SQL fragment with no bound value, so pushing it onto the returned array does not disturb the placeholder numbering — the same as today.

- [ ] **Step 4: Replace `updateColumn`**

Replace lines 128–147 with:

```ts
export async function updateColumn(
  id: number,
  patch: DatabaseColumnPatch,
): Promise<void> {
  const { sets, values } = buildUpdate(patch, [
    "name",
    "column_type",
    "config",
    "sort_order",
  ]);
  if (sets.length === 0) return;
  await (await getDb()).execute(
    `UPDATE database_columns SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}
```

This is the one function in the file with no `updated_at` bump — `database_columns` has no such column. Do not add one.

- [ ] **Step 5: Replace `updateRow`**

Replace lines 199–216 with:

```ts
export async function updateRow(id: number, patch: DatabaseRowPatch): Promise<void> {
  const { sets, values } = buildUpdate(patch, ["title", "body", "sort_order"]);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  const db = await getDb();
  await db.execute(
    `UPDATE database_rows SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}
```

- [ ] **Step 6: Replace the builder inside `updateView`**

`updateView` starts at line 360 with a `withTransaction` block that handles the `is_default === 1` swap. **Leave lines 360–379 exactly as they are.** Replace only lines 380–397 — the builder and the statement — with:

```ts
  const { sets, values } = buildUpdate(patch, [
    "name",
    "view_type",
    "config",
    "sort_order",
    ...(patch.is_default !== 1 ? (["is_default"] as const) : []),
  ]);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  await db.execute(
    `UPDATE database_views SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}
```

The conditional spread reproduces the deleted line

```ts
if (patch.is_default !== undefined && patch.is_default !== 1) add("is_default", patch.is_default);
```

exactly. `buildUpdate` already skips `undefined`, so the `!== undefined` half is redundant; only the `!== 1` half needs expressing, because promoting a view to default is handled by the transaction above and must not also be written here.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `rtk npx vitest run src/db/repositories/databases.test.ts`

Expected: PASS with the same test count as Step 1.

- [ ] **Step 8: Typecheck**

Run: `rtk npx tsc --noEmit`

Expected: exit code 0, no output.

If `updateView`'s conditional spread produces a type error on the `columns` parameter, the cause is the `as const` widening — the array literal must stay assignable to `readonly (keyof DatabaseViewPatch & string)[]`. Report the exact error rather than loosening the helper's generic.

- [ ] **Step 9: Commit**

```bash
rtk git add src/db/repositories/databases.ts
rtk git commit -m "refactor(db): build the databases UPDATEs with buildUpdate

updateView keeps its conditional is_default filter: promoting a view to
default is handled by the preceding transaction and must not be written
a second time by the patch statement."
```

---

### Task 8: Verify the refactor changed nothing

**Files:**
- No changes. This task only runs checks.

**Interfaces:**
- Consumes: everything from Tasks 1–7.
- Produces: nothing.

- [ ] **Step 1: Confirm no builder survives**

```bash
rtk proxy git grep -n "values.length + 2" -- src/
```

Expected: exactly one hit, in `src/db/buildUpdate.ts`. Any hit under `src/db/repositories/` means a function was missed.

- [ ] **Step 2: Confirm no repository test was edited**

```bash
rtk proxy git diff --stat 525f8b6..HEAD -- "src/db/repositories/*.test.ts"
```

Expected: empty output. The refactor is only correct if every existing repository test passed untouched. If a test file appears here, the generated SQL changed — go back to the task that touched its repository and fix the column order.

- [ ] **Step 3: Lint and format**

Run: `rtk npx biome check src/db/`

Expected: no errors. If Biome reports formatting differences, run `rtk npx biome format --write src/db/` and amend the affected commit.

- [ ] **Step 4: Run the full gate**

Run: `rtk npm run check`

Do **not** pipe it. Expected: the command fails overall, because the suite is red on this branch already. Confirm the summary reports **9 failed test files / 10 failed tests**, and that the failing files are exactly:

`AppShell.test.tsx`, `SearchPalette.test.tsx`, `TaskForm.test.tsx`, `useDiscardConfirmation.test.tsx`, `CalendarView.test.tsx`, three `scripts/*.test.mjs` collection errors, and `src/perf/notesInteraction.profile.test.tsx`.

Any other file is a regression from this plan — stop and report which file and which assertion.

`src/perf/notesInteraction.profile.test.tsx` is a p95 timing budget that trips under full-suite parallel load. If it is the only surprise, re-run it alone three times; passing in isolation confirms the known flake. Do not "fix" it.

---

## Out of scope

- **`updateTaskOrder`** (`src/db/repositories/tasks.ts:348`) keeps its own `$${index * 2 + 1}` arithmetic. It builds a `CASE id WHEN … THEN …` bulk statement, not a partial patch, and forcing it through `buildUpdate` would need a second, unrelated code path in the helper.
- **INSERT statements.** They have their own placeholder pattern (`$1 … $n` with no id offset) and no `undefined`-skipping. Leave them.
- **The repository test seam.** These tests still assert SQL strings through `mockExecute`. That is a separate concern from this refactor, and this plan deliberately depends on it — the string assertions are what prove the generated SQL did not change.
