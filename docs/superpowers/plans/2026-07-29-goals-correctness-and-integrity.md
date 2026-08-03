# Goals Correctness and Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore a usable Goals tab, ensure completed milestones no longer create active daily work, and make goal, mission, and daily-system destructive behavior truthful and consistent.

**Architecture:** Keep the existing SQLite schema and repository/component boundaries. Repair the broken goal-screen query, filter daily actions at query time using their parent milestone, use a native browser event to refresh the Home daily check-in after a milestone changes, and have child lists request a parent summary reload after a successful mutation. Daily-system removal remains a soft retirement because existing history must be preserved.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, Tauri SQL (SQLite), Tailwind.

---

## Scope and decisions

- Do not add a `target_date` column. It is not present in `src-tauri/src/migrations.rs`, `src/db/types.ts`, or the milestone form. The next milestone is the first incomplete row by `sort_order`, then `created_at`.
- Do not add a SQLite test dependency. The Tauri SQL plugin is mocked in unit tests; a SQL-contract assertion prevents this exact schema drift without adding a second database driver.
- Keep daily-system history. Rename the operation from delete to retire and make the confirmation explain that the system stops appearing in daily check-in while logs remain.
- This plan does not rename visible “checkpoint” terminology, add milestone editing/reordering/reassignment, or change confirmation-dialog accessibility. Those deliberate UX changes are Plan 2.

## Files

- Modify: `src/db/repositories/big_goals.ts` - remove the invalid column from the goal-screen query.
- Modify: `src/db/repositories/big_goals.test.ts` - assert the exact next-milestone ordering contract.
- Modify: `src/db/repositories/daily_systems.ts` - filter daily check-in rows by parent milestone completion and rename the soft-retirement repository API.
- Modify: `src/db/repositories/daily_systems.test.ts` - test the generated query and retirement update.
- Modify: `src/components/goals/DailyCheckInCard.tsx` - reload after a milestone changes.
- Modify: `src/components/goals/DailyCheckInCard.test.tsx` - verify that reload behavior.
- Modify: `src/components/goals/CheckpointList.tsx` - dispatch the refresh event and notify the owning goal view after successful child mutations.
- Modify: `src/components/goals/CheckpointList.test.tsx` - test the mutation callback and refresh event.
- Modify: `src/components/goals/AntiGoalList.tsx` - notify the owning goal view after successful guardrail mutations.
- Modify: `src/components/goals/AntiGoalList.test.tsx` - test the mutation callback.
- Modify: `src/components/goals/DailySystemList.tsx` - call the renamed retirement API and present accurate copy.
- Modify: `src/components/goals/DailySystemList.test.tsx` - test retirement labels and API call.
- Modify: `src/views/GoalsView.tsx` - pass summary-refresh callbacks and refresh the goal deletion impact immediately before confirmation.
- Modify: `src/views/GoalsView.test.tsx` - test fresh deletion impact and summary reload wiring.
- Modify: `src/db/repositories/missions.ts` - reject deletion of missions that still own goals.
- Create: `src/db/repositories/missions.test.ts` - test the repository-level integrity guard.

### Task 1: Repair the goal-screen query

**Files:**
- Modify: `src/db/repositories/big_goals.ts:14-27`
- Modify: `src/db/repositories/big_goals.test.ts`

- [ ] **Step 1: Add a failing SQL-contract test**

Add this test inside the existing `describe("big_goals repository", ...)` block in `src/db/repositories/big_goals.test.ts`:

```ts
it("uses the stored milestone order without referencing target_date", async () => {
  mockSelect.mockResolvedValue([]);

  await getGoalScreenRows(7);

  const sql = mockSelect.mock.calls[1][0] as string;
  expect(sql).toContain("ORDER BY next.sort_order, next.created_at LIMIT 1");
  expect(sql).not.toContain("target_date");
});
```

The existing one-time `foreign_keys` mock means `mockSelect.mock.calls[1]` is the `getGoalScreenRows` query. Do not change that setup.

- [ ] **Step 2: Run the focused test and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/big_goals.test.ts
```

Expected: the new test fails because the SQL contains `next.target_date` and does not contain `next.sort_order`.

- [ ] **Step 3: Make the smallest query change**

In `src/db/repositories/big_goals.ts`, replace only the nested-query ordering:

```sql
ORDER BY next.target_date IS NULL, next.target_date, next.created_at LIMIT 1
```

with:

```sql
ORDER BY next.sort_order, next.created_at LIMIT 1
```

Do not modify the schema or add a date field. `checkpoint_goals.sort_order` already exists and `getCheckpointsByBigGoal` uses it.

- [ ] **Step 4: Run the focused test and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/big_goals.test.ts
```

Expected: all tests in `big_goals.test.ts` pass.

- [ ] **Step 5: Commit the isolated repair**

Run:

```powershell
rtk git add src/db/repositories/big_goals.ts src/db/repositories/big_goals.test.ts
rtk git commit -m "fix: load goals by milestone order"
```

Expected: Git creates one commit containing only the query repair and its test.

### Task 2: Hide daily actions for completed milestones and refresh immediately

**Files:**
- Modify: `src/db/repositories/daily_systems.ts:28-39`
- Modify: `src/db/repositories/daily_systems.test.ts`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/goals/DailyCheckInCard.test.tsx`
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointList.test.tsx`

- [ ] **Step 1: Add the failing repository SQL-contract test**

In `src/db/repositories/daily_systems.test.ts`, import `getActiveDailySystemsWithTodayLevel` from `./daily_systems`. Add this test:

```ts
it("excludes systems whose parent milestone is complete", async () => {
  mockSelect.mockResolvedValue([]);

  await getActiveDailySystemsWithTodayLevel("2026-07-29");

  const sql = mockSelect.mock.calls[0][0] as string;
  expect(sql).toContain("JOIN checkpoint_goals cg ON cg.id = ds.checkpoint_goal_id");
  expect(sql).toContain("WHERE ds.active = 1 AND cg.completed = 0");
});
```

`daily_systems.test.ts` clears mock call history in `beforeEach`, so this repository query is call index `0`.

- [ ] **Step 2: Add the failing immediate-refresh component test**

In `src/components/goals/DailyCheckInCard.test.tsx`, make the mocked `getActiveDailySystemsWithTodayLevel` return a single system on its first call and an empty array on its second call. Add this test using the existing component render helpers and mock module:

```tsx
it("reloads daily actions when a milestone changes", async () => {
  vi.mocked(dailySystemsRepo.getActiveDailySystemsWithTodayLevel)
    .mockResolvedValueOnce([systemWithLevel])
    .mockResolvedValueOnce([]);

  render(<DailyCheckInCard />);
  expect(await screen.findByText(systemWithLevel.title)).toBeInTheDocument();

  window.dispatchEvent(new Event("daily-systems-changed"));

  await waitFor(() =>
    expect(dailySystemsRepo.getActiveDailySystemsWithTodayLevel).toHaveBeenCalledTimes(2),
  );
  expect(screen.queryByText(systemWithLevel.title)).not.toBeInTheDocument();
});
```

`systemWithLevel` is the existing test fixture declared in this file; use it unchanged.

- [ ] **Step 3: Run both new tests and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/daily_systems.test.ts src/components/goals/DailyCheckInCard.test.tsx
```

Expected: the SQL assertion fails because the query has no milestone join; the component test fails because the card does not listen for the event.

- [ ] **Step 4: Filter at query time**

Replace the SQL in `getActiveDailySystemsWithTodayLevel` in `src/db/repositories/daily_systems.ts` with this query body, retaining `[date]` as the parameter array:

```ts
`SELECT ds.*, dsl.level_hit FROM daily_systems ds
 LEFT JOIN daily_system_logs dsl ON dsl.daily_system_id = ds.id AND dsl.log_date = $1
 JOIN checkpoint_goals cg ON cg.id = ds.checkpoint_goal_id
 WHERE ds.active = 1 AND cg.completed = 0
 ORDER BY ds.created_at`
```

Do not expose `cg.completed` in `DailySystemTodayRow`; it is only a filter. Completion reversal automatically restores daily actions because the query will match again.

- [ ] **Step 5: Listen for the native refresh event**

In `src/components/goals/DailyCheckInCard.tsx`, use the component's existing load function inside a new effect. Register and clean up exactly this event listener:

```ts
useEffect(() => {
  const refresh = () => void load();
  window.addEventListener("daily-systems-changed", refresh);
  return () => window.removeEventListener("daily-systems-changed", refresh);
}, [load]);
```

If `load` is recreated on every render, first make it stable using the project’s existing preferred pattern in this file. Do not add polling or an interval: the mutation source can notify this card directly.

- [ ] **Step 6: Dispatch after successful milestone completion changes**

In `src/components/goals/CheckpointList.tsx`, inside the existing successful branch of `handleToggle`, dispatch only after `markCheckpointComplete` or `markCheckpointIncomplete` resolves:

```ts
window.dispatchEvent(new Event("daily-systems-changed"));
```

Do not dispatch before the repository mutation succeeds. Failed writes must leave the daily check-in unchanged.

- [ ] **Step 7: Run focused tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/daily_systems.test.ts src/components/goals/DailyCheckInCard.test.tsx src/components/goals/CheckpointList.test.tsx
```

Expected: all three test files pass.

- [ ] **Step 8: Commit the daily-action behavior**

Run:

```powershell
rtk git add src/db/repositories/daily_systems.ts src/db/repositories/daily_systems.test.ts src/components/goals/DailyCheckInCard.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx
rtk git commit -m "fix: hide daily actions for completed milestones"
```

Expected: Git creates one commit containing the filter, event refresh, and tests.

### Task 3: Make daily-system retirement truthful

**Files:**
- Modify: `src/db/repositories/daily_systems.ts`
- Modify: `src/db/repositories/daily_systems.test.ts`
- Modify: `src/components/goals/DailySystemList.tsx`
- Modify: `src/components/goals/DailySystemList.test.tsx`

- [ ] **Step 1: Add failing retirement tests**

In `src/db/repositories/daily_systems.test.ts`, import `retireDailySystem` and add:

```ts
it("retires a system without deleting its history", async () => {
  const { mockExecute } = await import("../../test/mocks/tauri-sql");
  mockExecute.mockResolvedValue(undefined);

  await retireDailySystem(5);

  expect(mockExecute).toHaveBeenCalledWith(
    "UPDATE daily_systems SET active = 0 WHERE id = $1",
    [5],
  );
});
```

In `src/components/goals/DailySystemList.test.tsx`, update the module mock and existing deletion test to use `retireDailySystem`, then assert these labels:

```tsx
expect(await screen.findByRole("button", { name: "Retire daily system" })).toBeInTheDocument();
fireEvent.click(screen.getByRole("button", { name: "Retire daily system" }));
expect(screen.getByRole("button", { name: "Retire daily system" })).toBeInTheDocument();
expect(screen.getByText("This removes it from daily check-in but keeps its history.")).toBeInTheDocument();
```

The dialog confirmation label must be `Retire daily system`, and the test must ultimately assert `retireDailySystem` receives `5`.

- [ ] **Step 2: Run tests and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/daily_systems.test.ts src/components/goals/DailySystemList.test.tsx
```

Expected: TypeScript or test failures because `retireDailySystem` does not yet exist and UI labels still say delete.

- [ ] **Step 3: Rename the repository API without changing persistence behavior**

In `src/db/repositories/daily_systems.ts`, replace the old export with:

```ts
export async function retireDailySystem(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE daily_systems SET active = 0 WHERE id = $1", [id]);
}
```

Remove `deleteDailySystem`; do not keep an alias. `DailySystemList.tsx` is its only caller, so compatibility code is unnecessary.

- [ ] **Step 4: Update the UI to match the soft-retirement contract**

In `src/components/goals/DailySystemList.tsx`:

- Import and call `retireDailySystem`.
- Change every user-facing `Delete daily system` label to `Retire daily system`.
- Change the dialog title to `Retire this daily system?`.
- Set its message exactly to `This removes it from daily check-in but keeps its history.`
- Set the confirmation button label to `Retire daily system`.
- Change the cancellation label to `Keep daily system`.
- Change the failure message to `Couldn't retire the daily system. Nothing was changed.`

Do not claim logs are deleted and do not add a hard-delete action.

- [ ] **Step 5: Run tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/daily_systems.test.ts src/components/goals/DailySystemList.test.tsx
```

Expected: both files pass and no code imports `deleteDailySystem`.

- [ ] **Step 6: Commit the semantic correction**

Run:

```powershell
rtk git add src/db/repositories/daily_systems.ts src/db/repositories/daily_systems.test.ts src/components/goals/DailySystemList.tsx src/components/goals/DailySystemList.test.tsx
rtk git commit -m "fix: retire daily systems without losing history"
```

Expected: Git creates one commit.

### Task 4: Refresh goal summaries and deletion impact after child mutations

**Files:**
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointList.test.tsx`
- Modify: `src/components/goals/AntiGoalList.tsx`
- Modify: `src/components/goals/AntiGoalList.test.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

- [ ] **Step 1: Add failing child callback tests**

In `src/components/goals/CheckpointList.test.tsx`, add a test that renders `<CheckpointList bigGoalId={9} onMutation={onMutation} />`, confirms deletion of checkpoint `1`, then waits for `onMutation` to have been called once.

In `src/components/goals/AntiGoalList.test.tsx`, add an equivalent test that confirms guardrail `1` deletion and waits for `onMutation` once.

Use the existing repository mocks and `waitFor`; do not assert a callback after a rejected mutation.

- [ ] **Step 2: Run callback tests and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx
```

Expected: TypeScript errors because the components do not accept `onMutation`.

- [ ] **Step 3: Add optional callback props and invoke them after success**

In both component files, change props to include:

```ts
interface CheckpointListProps {
  bigGoalId: number;
  onMutation?: () => void;
}
```

Use the analogous `AntiGoalListProps` interface in `AntiGoalList.tsx`.

Call `onMutation?.()` only after each successful create, completion toggle, and delete in `CheckpointList.tsx`; call it only after each successful create and delete in `AntiGoalList.tsx`. Keep each component’s local `load()` call so its own rows update immediately.

- [ ] **Step 4: Wire the parent reload**

In `src/views/GoalsView.tsx`, create one callback near the existing goal-loading function:

```ts
const refreshSelectedGoalSummary = () => {
  if (selectedMission !== null) {
    void loadBigGoals(selectedMission);
  }
};
```

Pass it to every rendered child list:

```tsx
<CheckpointList bigGoalId={goal.id} onMutation={refreshSelectedGoalSummary} />
<AntiGoalList bigGoalId={goal.id} onMutation={refreshSelectedGoalSummary} />
```

Use the actual JSX props already present in the expanded plan; do not add duplicate lists.

- [ ] **Step 5: Refresh deletion impact immediately before opening confirmation**

Replace the direct `setGoalPendingDelete(goal)` action in `GoalsView.tsx` with an async handler that reloads rows for `selectedMission`, finds the current goal by ID, updates `bigGoals` with the fresh rows, and opens confirmation with that current row:

```ts
const requestGoalDelete = async (goalId: number) => {
  if (selectedMission === null) return;
  const rows = await bigGoalsRepo.getGoalScreenRows(selectedMission);
  setBigGoals(rows);
  const currentGoal = rows.find((row) => row.id === goalId);
  if (currentGoal) setGoalPendingDelete(currentGoal);
};
```

In the edit action, call `void requestGoalDelete(editingGoal.id)` instead of storing the stale summary object. Keep the existing error handling style: if the reload rejects, set the existing action error text and do not open the confirmation dialog.

- [ ] **Step 6: Add a GoalsView regression test**

In `src/views/GoalsView.test.tsx`, configure `getGoalScreenRows` to return a goal with zero counts on initial load and a goal with `checkpoint_count: 2` and `anti_goal_count: 1` on the next call. Open Edit Goal, click Delete Goal, and assert the confirmation message says:

```text
This deletes 2 checkpoints and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked.
```

Also assert `getGoalScreenRows` was called twice. This test must await the dialog content because the second repository call is asynchronous.

- [ ] **Step 7: Run focused tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx src/views/GoalsView.test.tsx
```

Expected: all three files pass.

- [ ] **Step 8: Commit parent-summary synchronization**

Run:

```powershell
rtk git add src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.tsx src/components/goals/AntiGoalList.test.tsx src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "fix: refresh goal summaries after child changes"
```

Expected: Git creates one commit.

### Task 5: Enforce mission deletion integrity in the repository

**Files:**
- Modify: `src/db/repositories/missions.ts:45-48`
- Create: `src/db/repositories/missions.test.ts`

- [ ] **Step 1: Create failing repository tests**

Create `src/db/repositories/missions.test.ts` with:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute, mockSelect } from "../../test/mocks/tauri-sql";
import { deleteMission } from "./missions";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("missions repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects deletion when the mission has goals", async () => {
    mockSelect.mockResolvedValue([{ count: 2 }]);

    await expect(deleteMission(1)).rejects.toThrow(
      "Cannot delete mission with existing goals.",
    );
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("deletes an empty mission", async () => {
    mockSelect.mockResolvedValue([{ count: 0 }]);
    mockExecute.mockResolvedValue(undefined);

    await expect(deleteMission(1)).resolves.toBeUndefined();
    expect(mockExecute).toHaveBeenCalledWith(
      "DELETE FROM missions WHERE id = $1",
      [1],
    );
  });
});
```

- [ ] **Step 2: Run the new test and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/missions.test.ts
```

Expected: the first test fails because `deleteMission` currently executes the delete without checking `big_goals`.

- [ ] **Step 3: Add the repository guard**

Replace `deleteMission` in `src/db/repositories/missions.ts` with:

```ts
export async function deleteMission(id: number): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) AS count FROM big_goals WHERE mission_id = $1",
    [id],
  );
  if ((rows[0]?.count ?? 0) > 0) {
    throw new Error("Cannot delete mission with existing goals.");
  }
  await db.execute("DELETE FROM missions WHERE id = $1", [id]);
}
```

Do not alter the existing UI guard or migration in this plan. The repository guard protects all callers and prevents a stale UI count from orphaning goals.

- [ ] **Step 4: Run focused tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/missions.test.ts src/views/GoalsView.test.tsx
```

Expected: both files pass. The existing UI test still proves the preflight UX; the new test proves the data-layer safety net.

- [ ] **Step 5: Run the plan-wide validation**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/big_goals.test.ts src/db/repositories/daily_systems.test.ts src/db/repositories/missions.test.ts src/components/goals/DailyCheckInCard.test.tsx src/components/goals/DailySystemList.test.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx src/views/GoalsView.test.tsx
rtk npm run build
```

Expected: every listed Vitest file passes, then TypeScript and the Vite production build complete with exit code `0`.

- [ ] **Step 6: Commit the integrity guard**

Run:

```powershell
rtk git add src/db/repositories/missions.ts src/db/repositories/missions.test.ts
rtk git commit -m "fix: block deletion of missions with goals"
```

Expected: Git creates one commit.

## Plan self-review

- Spec coverage: Tasks 1-5 cover goal loading, milestone completion behavior, daily-system semantics, stale goal summaries/deletion impact, and mission deletion integrity.
- Deliberately deferred: milestone wording, editing, reassignment, ordering controls, and confirmation accessibility are isolated in Plan 2 so Plan 1 can ship the reliability repair independently.
- No new dependency, schema migration, or background polling is required.
