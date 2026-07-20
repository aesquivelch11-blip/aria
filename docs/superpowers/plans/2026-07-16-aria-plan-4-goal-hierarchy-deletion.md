# Plan 4 — Goal Hierarchy and Check-In Deletion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add explicit, safe deletion for missions, big goals, checkpoints, daily systems, anti-goals, and saved check-ins without producing hidden orphan data.

**Architecture:** Coordinate deletes in each hierarchy-owning component and rely on existing SQLite cascades for true children. Block deletion of a mission that still contains goals. When deleting a big goal, cascade checkpoints/systems/logs/anti-goals while preserving tasks and projects through existing `ON DELETE SET NULL` links. Add a compact check-in history because saved check-ins currently have no UI from which deletion can be initiated.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, SQLite repositories, shared `ConfirmDialog` from Plan 3.

## Global Constraints

- Execute after Plan 3.
- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every command and chain segment with `rtk`.
- Preserve dirty files; never reset, checkout, clean, or stage broadly.
- Every allowed delete uses `ConfirmDialog`; every dialog receives controlled `busy` state.
- Failed deletes keep data visible and show `role="alert"` copy ending `Nothing was changed.`
- Mission with `goal_count > 0`: block before opening a confirmation dialog. Exact error: `Move or delete this mission's goals before deleting the mission.`
- Empty mission: hard delete after confirmation.
- Big goal: delete checkpoints, daily systems/logs, and anti-goals; preserve tasks/projects unlinked.
- Checkpoint: delete daily systems/logs through cascade.
- Daily system: delete its logs through cascade.
- Anti-goal and check-in: delete only that record.
- Do not change foreign keys or add migrations in this plan.
- Do not add bulk deletion, trash, undo, archive, or history restoration.

---

## File Map

- Modify `src/views/GoalsView.tsx` and test — mission and big-goal deletion.
- Modify `src/components/goals/CheckpointList.tsx` and test — checkpoint deletion.
- Modify `src/components/goals/DailySystemList.tsx`; create test — daily-system deletion.
- Modify `src/components/goals/AntiGoalList.tsx` and test — busy/error hardening.
- Modify `src/db/repositories/check_ins.ts`; create repository test — list all check-ins.
- Create `src/components/goals/rituals/CheckInHistory.tsx` and test — check-in deletion UI.
- Modify `src/components/goals/rituals/RitualLauncher.tsx` — mount history.

### Task 1: Delete empty missions and block non-empty missions

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

**Interfaces:**
- Consumes: `selectedMission.goal_count`, `missionsRepo.deleteMission`, `ConfirmDialog.busy`.
- Produces: `Delete mission` control and exact blocker behavior.

- [ ] **Step 1: Extend repository mock**

Add to the missions mock in `GoalsView.test.tsx`:

```ts
deleteMission: vi.fn(),
```

In the main `beforeEach`, add:

```ts
vi.mocked(missionsRepo.deleteMission).mockResolvedValue(undefined);
```

- [ ] **Step 2: Add failing mission-delete tests**

Add `waitFor` to the existing Testing Library import, then append:

```tsx
describe("GoalsView mission deletion", () => {
  it("blocks deletion when the mission still has goals", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-16T00:00:00Z",
        goal_count: 2,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(await screen.findByRole("button", { name: "Delete mission" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Move or delete this mission's goals before deleting the mission.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(missionsRepo.deleteMission).not.toHaveBeenCalled();
  });

  it("confirms deletion of an empty mission", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-16T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(await screen.findByRole("button", { name: "Delete mission" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete mission permanently" }));

    await waitFor(() => expect(missionsRepo.deleteMission).toHaveBeenCalledWith(1));
  });
});
```

- [ ] **Step 3: Run and verify missing-control failure**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected: FAIL because `Delete mission` does not exist.

- [ ] **Step 4: Add mission delete state and behavior**

In `GoalsView.tsx`:

1. Import `Trash2` and `ConfirmDialog`.
2. Add state:

```ts
const [missionPendingDelete, setMissionPendingDelete] = useState<Mission | null>(null);
const [missionDeleteBusy, setMissionDeleteBusy] = useState(false);
```

3. Next to `Edit Mission`, add:

```tsx
<Button
  variant="ghost"
  className="text-danger"
  onClick={() => {
    if (selectedMission.goal_count > 0) {
      setActionError("Move or delete this mission's goals before deleting the mission.");
      return;
    }
    setActionError(null);
    setMissionPendingDelete(selectedMission);
  }}
>
  <Trash2 size={14} strokeWidth={1.5} /> Delete mission
</Button>
```

4. Render once near the end of `GoalsView`:

```tsx
<ConfirmDialog
  open={missionPendingDelete !== null}
  busy={missionDeleteBusy}
  title="Delete this mission?"
  message="The empty mission will be permanently deleted."
  confirmLabel="Delete mission permanently"
  cancelLabel="Keep mission"
  onConfirm={async () => {
    if (!missionPendingDelete) return;
    setMissionDeleteBusy(true);
    setActionError(null);
    try {
      await missionsRepo.deleteMission(missionPendingDelete.id);
      setMissionPendingDelete(null);
      setSelectedMission(null);
      initialLoadDone.current = false;
      await loadMissions();
    } catch {
      setMissionPendingDelete(null);
      setActionError("Couldn't delete the mission. Nothing was changed.");
    } finally {
      setMissionDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!missionDeleteBusy) setMissionPendingDelete(null);
  }}
/>
```

- [ ] **Step 5: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: safely delete empty missions"
```

Expected: PASS.

### Task 2: Delete big goals with explicit cascade copy

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

**Interfaces:**
- Consumes: enriched goal counts already loaded by GoalsView and `bigGoalsRepo.deleteBigGoal`.
- Produces: edit-header delete control and exact consequence dialog.

- [ ] **Step 1: Extend mocks and BigGoalForm test double**

Add to the big-goals repository mock:

```ts
deleteBigGoal: vi.fn(),
```

Change the `BigGoalForm` mock so it renders the current goal title:

```tsx
vi.mock("../components/goals/BigGoalForm", () => ({
  BigGoalForm: ({ initial }: { initial?: { title: string } | null }) => (
    <div>Goal form: {initial?.title ?? "new"}</div>
  ),
}));
```

Change the `BigGoalCard` mock to call its `onClick`:

```tsx
vi.mock("../components/goals/BigGoalCard", () => ({
  BigGoalCard: ({ goal, onClick }: { goal: { title: string }; onClick: () => void }) => (
    <button type="button" onClick={onClick}>{goal.title}</button>
  ),
}));
```

- [ ] **Step 2: Add failing big-goal delete test**

Append:

```tsx
it("explains and confirms big-goal cascade behavior", async () => {
  vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
    {
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-16T00:00:00Z",
    },
  ]);
  vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([
    {
      id: 3,
      big_goal_id: 9,
      title: "Run 10k",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-07-16T00:00:00Z",
    },
  ]);
  vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([
    { id: 4, big_goal_id: 9, title: "No injuries", created_at: "2026-07-16T00:00:00Z" },
  ]);
  vi.mocked(bigGoalsRepo.deleteBigGoal).mockResolvedValue(undefined);
  render(<GoalsView />);

  fireEvent.click(await screen.findByRole("button", { name: "Run a marathon" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete goal" }));

  expect(screen.getByText(
    "This deletes 1 checkpoint and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked.",
  )).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Delete goal permanently" }));
  await waitFor(() => expect(bigGoalsRepo.deleteBigGoal).toHaveBeenCalledWith(9));
});
```

- [ ] **Step 3: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected: FAIL because `Delete goal` does not exist.

- [ ] **Step 4: Add an enriched goal alias and delete state**

Above `GoalsView`, add:

```ts
type GoalSummary = BigGoal & {
  checkpoint_count: number;
  anti_goal_count: number;
  next_checkpoint_title: string | null;
};
```

Change `bigGoals` state to `useState<GoalSummary[]>([])`. Add:

```ts
const [goalPendingDelete, setGoalPendingDelete] = useState<GoalSummary | null>(null);
const [goalDeleteBusy, setGoalDeleteBusy] = useState(false);
```

In the goal-form header, when `editingGoal` exists, add:

```tsx
<Button
  variant="ghost"
  className="text-danger"
  onClick={() => {
    const summary = bigGoals.find((goal) => goal.id === editingGoal.id);
    if (summary) setGoalPendingDelete(summary);
  }}
>
  <Trash2 size={14} strokeWidth={1.5} /> Delete goal
</Button>
```

- [ ] **Step 5: Add plural-safe consequence copy and dialog**

Before the return, add:

```ts
const goalDeleteMessage = goalPendingDelete
  ? `This deletes ${goalPendingDelete.checkpoint_count} ${goalPendingDelete.checkpoint_count === 1 ? "checkpoint" : "checkpoints"} and ${goalPendingDelete.anti_goal_count} ${goalPendingDelete.anti_goal_count === 1 ? "guardrail" : "guardrails"}, including their daily systems and logs. Tasks and projects are kept and become unlinked.`
  : "";
```

Render:

```tsx
<ConfirmDialog
  open={goalPendingDelete !== null}
  busy={goalDeleteBusy}
  title="Delete this goal?"
  message={goalDeleteMessage}
  confirmLabel="Delete goal permanently"
  cancelLabel="Keep goal"
  onConfirm={async () => {
    if (!goalPendingDelete) return;
    setGoalDeleteBusy(true);
    setActionError(null);
    try {
      await bigGoalsRepo.deleteBigGoal(goalPendingDelete.id);
      setGoalPendingDelete(null);
      setEditingGoal(null);
      setShowGoalForm(false);
      setExpandedGoalId((current) => current === goalPendingDelete.id ? null : current);
      await Promise.all([loadBigGoals(), loadMissions()]);
    } catch {
      setGoalPendingDelete(null);
      setActionError("Couldn't delete the goal. Nothing was changed.");
    } finally {
      setGoalDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!goalDeleteBusy) setGoalPendingDelete(null);
  }}
/>
```

- [ ] **Step 6: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: confirm big goal deletion cascades"
```

Expected: PASS.

### Task 3: Delete checkpoints and their child systems

**Files:**
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointList.test.tsx`

**Interfaces:**
- Consumes: `checkpointsRepo.deleteCheckpoint` and `ConfirmDialog`.
- Produces: row-level `Delete checkpoint` action.

- [ ] **Step 1: Extend mock and add failing test**

Add `deleteCheckpoint: vi.fn().mockResolvedValue(undefined)` to the checkpoint repository mock. Append:

```tsx
it("confirms deletion of a checkpoint", async () => {
  const checkpointsRepo = await import("../../db/repositories/checkpoint_goals");
  render(<CheckpointList bigGoalId={9} />);

  const buttons = await screen.findAllByRole("button", { name: "Delete checkpoint" });
  fireEvent.click(buttons[0]);
  expect(checkpointsRepo.deleteCheckpoint).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Delete checkpoint permanently" }));
  await waitFor(() => expect(checkpointsRepo.deleteCheckpoint).toHaveBeenCalledWith(1));
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/goals/CheckpointList.test.tsx
```

Expected: FAIL because no delete control exists.

- [ ] **Step 3: Add checkpoint delete flow**

In `CheckpointList.tsx`:

1. Import `Trash2`, `IconButton`, and `ConfirmDialog`.
2. Add state:

```ts
const [checkpointPendingDelete, setCheckpointPendingDelete] = useState<CheckpointGoal | null>(null);
const [deleteBusy, setDeleteBusy] = useState(false);
```

3. Inside each checkpoint row, after the expandable content button, add:

```tsx
<IconButton
  label="Delete checkpoint"
  variant="danger"
  size="sm"
  onClick={() => setCheckpointPendingDelete(cp)}
  icon={<Trash2 size={14} />}
/>
```

Place it in the row’s top-level flex container, not inside the completion button.

4. Render after the list:

```tsx
<ConfirmDialog
  open={checkpointPendingDelete !== null}
  busy={deleteBusy}
  title="Delete this checkpoint?"
  message="This also deletes its daily systems and logs. This cannot be undone."
  confirmLabel="Delete checkpoint permanently"
  cancelLabel="Keep checkpoint"
  onConfirm={async () => {
    if (!checkpointPendingDelete) return;
    setDeleteBusy(true);
    try {
      await checkpointsRepo.deleteCheckpoint(checkpointPendingDelete.id);
      setCheckpointPendingDelete(null);
      setExpandedId((current) => current === checkpointPendingDelete.id ? null : current);
      await load();
    } catch {
      setCheckpointPendingDelete(null);
      setError("Couldn't delete the checkpoint. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!deleteBusy) setCheckpointPendingDelete(null);
  }}
/>
```

- [ ] **Step 4: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/components/goals/CheckpointList.test.tsx
rtk git add src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: delete checkpoints and child systems"
```

Expected: PASS.

### Task 4: Delete daily systems and their logs

**Files:**
- Modify: `src/components/goals/DailySystemList.tsx`
- Create: `src/components/goals/DailySystemList.test.tsx`

**Interfaces:**
- Consumes: `dailySystemsRepo.deleteDailySystem` and `ConfirmDialog`.
- Produces: row-level `Delete daily system` action.

- [ ] **Step 1: Create failing test**

Create `src/components/goals/DailySystemList.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailySystemList } from "./DailySystemList";

vi.mock("../../db/repositories/daily_systems", () => ({
  getDailySystemsByCheckpoint: vi.fn().mockResolvedValue([
    {
      id: 5,
      checkpoint_goal_id: 3,
      title: "Walk",
      level_a: "5 min",
      level_b: "20 min",
      level_c: "45 min",
      active: 1,
      created_at: "2026-07-16T00:00:00Z",
    },
  ]),
  getTodayLog: vi.fn().mockResolvedValue(null),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
  createDailySystem: vi.fn(),
  deleteDailySystem: vi.fn().mockResolvedValue(undefined),
}));

describe("DailySystemList deletion", () => {
  it("deletes only after confirmation", async () => {
    render(<DailySystemList checkpointId={3} />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete daily system" }));
    expect(dailySystemsRepo.deleteDailySystem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete daily system permanently" }));
    await waitFor(() => expect(dailySystemsRepo.deleteDailySystem).toHaveBeenCalledWith(5));
  });
});
```

- [ ] **Step 2: Run and verify missing-control failure**

Run:

```powershell
rtk npm run test:run -- src/components/goals/DailySystemList.test.tsx
```

Expected: FAIL because no delete button exists.

- [ ] **Step 3: Add daily-system delete flow**

In `DailySystemList.tsx`:

1. Import `Trash2`, `IconButton`, and `ConfirmDialog`.
2. Add state:

```ts
const [systemPendingDelete, setSystemPendingDelete] = useState<DailySystem | null>(null);
const [deleteBusy, setDeleteBusy] = useState(false);
```

3. Replace each system title paragraph with:

```tsx
<div className="mb-2 flex items-center justify-between gap-2">
  <p className="text-sm font-medium text-text">{sys.title}</p>
  <IconButton
    label="Delete daily system"
    variant="danger"
    size="sm"
    onClick={() => setSystemPendingDelete(sys)}
    icon={<Trash2 size={14} />}
  />
</div>
```

4. Render after the list:

```tsx
<ConfirmDialog
  open={systemPendingDelete !== null}
  busy={deleteBusy}
  title="Delete this daily system?"
  message="This also deletes its daily logs. This cannot be undone."
  confirmLabel="Delete daily system permanently"
  cancelLabel="Keep daily system"
  onConfirm={async () => {
    if (!systemPendingDelete) return;
    setDeleteBusy(true);
    try {
      await dailySystemsRepo.deleteDailySystem(systemPendingDelete.id);
      setSystemPendingDelete(null);
      await load();
    } catch {
      setSystemPendingDelete(null);
      setError("Couldn't delete the daily system. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!deleteBusy) setSystemPendingDelete(null);
  }}
/>
```

- [ ] **Step 4: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/components/goals/DailySystemList.test.tsx
rtk git add src/components/goals/DailySystemList.tsx src/components/goals/DailySystemList.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: delete daily systems and logs"
```

Expected: PASS.

### Task 5: Harden anti-goal deletion

**Files:**
- Modify: `src/components/goals/AntiGoalList.tsx`
- Modify: `src/components/goals/AntiGoalList.test.tsx`

**Interfaces:**
- Consumes: existing anti-goal dialog and Plan 3 busy prop.
- Produces: duplicate-action protection and visible failure recovery.

- [ ] **Step 1: Add failing busy/failure test**

Append:

```tsx
it("keeps the anti-goal visible and reports a delete failure", async () => {
  const antiGoalsRepo = await import("../../db/repositories/anti_goals");
  vi.mocked(antiGoalsRepo.deleteAntiGoal).mockRejectedValueOnce(new Error("locked"));
  render(<AntiGoalList bigGoalId={1} />);

  const deleteButtons = await screen.findAllByRole("button", { name: "Delete anti-goal" });
  fireEvent.click(deleteButtons[0]);
  fireEvent.click(screen.getByRole("button", { name: "Delete anti-goal permanently" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't delete the anti-goal. Nothing was changed.",
  );
  expect(screen.getByText("Never work weekends")).toBeInTheDocument();
});
```

Update old tests to query confirm label `Delete anti-goal permanently` instead of default `Delete`.

- [ ] **Step 2: Add busy/error handling**

In `AntiGoalList.tsx`, add `deleteBusy` state. Replace `handleDeleteConfirm` with:

```ts
const handleDeleteConfirm = async () => {
  if (confirmingId === null) return;
  setDeleteBusy(true);
  try {
    await antiGoalsRepo.deleteAntiGoal(confirmingId);
    setConfirmingId(null);
    await load();
  } catch {
    setConfirmingId(null);
    setError("Couldn't delete the anti-goal. Nothing was changed.");
  } finally {
    setDeleteBusy(false);
  }
};
```

Set dialog props:

```tsx
busy={deleteBusy}
confirmLabel="Delete anti-goal permanently"
cancelLabel="Keep anti-goal"
onCancel={() => {
  if (!deleteBusy) handleDeleteCancel();
}}
```

- [ ] **Step 3: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/components/goals/AntiGoalList.test.tsx
rtk git add src/components/goals/AntiGoalList.tsx src/components/goals/AntiGoalList.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: harden anti-goal deletion"
```

Expected: PASS.

### Task 6: Add check-in history and deletion

**Files:**
- Modify: `src/db/repositories/check_ins.ts`
- Create: `src/db/repositories/check_ins.test.ts`
- Create: `src/components/goals/rituals/CheckInHistory.tsx`
- Create: `src/components/goals/rituals/CheckInHistory.test.tsx`
- Modify: `src/components/goals/rituals/RitualLauncher.tsx`

**Interfaces:**
- Consumes: `CheckIn` and `deleteCheckIn`.
- Produces: `getAllCheckIns(): Promise<CheckIn[]>` and visible saved-check-in deletion.

- [ ] **Step 1: Write failing repository test**

Create `src/db/repositories/check_ins.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";

vi.mock("../index", () => ({ getDb: vi.fn() }));

import { getDb } from "../index";
import { getAllCheckIns } from "./check_ins";

it("gets all check-ins newest first", async () => {
  const select = vi.fn().mockResolvedValue([]);
  vi.mocked(getDb).mockResolvedValue({ select } as never);

  await getAllCheckIns();

  expect(select).toHaveBeenCalledWith(
    "SELECT * FROM check_ins ORDER BY date DESC, created_at DESC",
  );
});
```

- [ ] **Step 2: Run and verify missing-export failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/check_ins.test.ts
```

Expected: FAIL because `getAllCheckIns` is not exported.

- [ ] **Step 3: Add repository query**

Add to `src/db/repositories/check_ins.ts` before `deleteCheckIn`:

```ts
export async function getAllCheckIns(): Promise<CheckIn[]> {
  const db = await getDb();
  return db.select<CheckIn[]>(
    "SELECT * FROM check_ins ORDER BY date DESC, created_at DESC",
  );
}
```

Run the repository test; expected PASS.

- [ ] **Step 4: Create failing history test**

Create `src/components/goals/rituals/CheckInHistory.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { CheckInHistory } from "./CheckInHistory";

vi.mock("../../../db/repositories/check_ins", () => ({
  getAllCheckIns: vi.fn().mockResolvedValue([
    {
      id: 12,
      type: "monthly",
      date: "2026-07-01",
      content_markdown: "## Reflection\nBody",
      created_at: "2026-07-01T12:00:00Z",
    },
  ]),
  deleteCheckIn: vi.fn().mockResolvedValue(undefined),
}));

describe("CheckInHistory", () => {
  it("renders and confirms deletion of saved check-ins", async () => {
    render(<CheckInHistory />);
    expect(await screen.findByText("Monthly check-in")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete check-in" }));
    expect(checkInsRepo.deleteCheckIn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete check-in permanently" }));

    await waitFor(() => expect(checkInsRepo.deleteCheckIn).toHaveBeenCalledWith(12));
  });
});
```

- [ ] **Step 5: Create CheckInHistory**

Create `src/components/goals/rituals/CheckInHistory.tsx`:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { CheckIn } from "../../../db/types";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { IconButton } from "../../ui/IconButton";
import { LoadErrorNotice } from "../../ui/LoadErrorNotice";

const TYPE_LABEL: Record<CheckIn["type"], string> = {
  monthly: "Monthly check-in",
  annual: "Annual review",
  wants_review: "Wants review",
};

export function CheckInHistory() {
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [pendingDelete, setPendingDelete] = useState<CheckIn | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCheckIns(await checkInsRepo.getAllCheckIns());
    } catch {
      setError("Couldn't load saved check-ins.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (error && checkIns.length === 0) {
    return <LoadErrorNotice message={error} onRetry={() => void load()} />;
  }
  if (checkIns.length === 0) return null;

  return (
    <section aria-labelledby="check-in-history" className="space-y-2">
      <h3 id="check-in-history" className="font-serif text-lg text-text">Saved reflections</h3>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="space-y-2">
        {checkIns.map((checkIn) => (
          <div key={checkIn.id} className="flex items-start gap-3 rounded-button border border-border bg-surface p-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-text">{TYPE_LABEL[checkIn.type]}</span>
                <span className="text-xs text-text-tertiary">{checkIn.date}</span>
              </div>
              <p className="mt-1 truncate text-xs text-text-secondary">
                {checkIn.content_markdown.replace(/[#*`>\-]/g, "").slice(0, 100)}
              </p>
            </div>
            <IconButton
              label="Delete check-in"
              variant="danger"
              size="sm"
              onClick={() => setPendingDelete(checkIn)}
              icon={<Trash2 size={14} />}
            />
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        busy={deleteBusy}
        title="Delete this saved check-in?"
        message="This permanently deletes the saved reflection."
        confirmLabel="Delete check-in permanently"
        cancelLabel="Keep check-in"
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleteBusy(true);
          try {
            await checkInsRepo.deleteCheckIn(pendingDelete.id);
            setPendingDelete(null);
            await load();
          } catch {
            setPendingDelete(null);
            setError("Couldn't delete the check-in. Nothing was changed.");
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setPendingDelete(null);
        }}
      />
    </section>
  );
}
```

- [ ] **Step 6: Mount history under ritual launch controls**

Import `CheckInHistory` in `RitualLauncher.tsx`. In the non-active return, render:

```tsx
<CheckInHistory />
```

immediately after the button row. Do not render history while a ritual form is active because those branches return early.

- [ ] **Step 7: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/check_ins.test.ts src/components/goals/rituals/CheckInHistory.test.tsx
rtk git add src/db/repositories/check_ins.ts src/db/repositories/check_ins.test.ts src/components/goals/rituals/CheckInHistory.tsx src/components/goals/rituals/CheckInHistory.test.tsx src/components/goals/rituals/RitualLauncher.tsx
rtk git diff --cached --check
rtk git commit -m "feat: delete saved check-ins"
```

Expected: PASS.

### Task 7: Plan 4 final verification

**Files:**
- Verify only

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: complete entity deletion baseline.

- [ ] **Step 1: Run focused tests**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/DailySystemList.test.tsx src/components/goals/AntiGoalList.test.tsx src/db/repositories/check_ins.test.ts src/components/goals/rituals/CheckInHistory.test.tsx
```

Expected: all PASS.

- [ ] **Step 2: Verify repository coverage**

Run:

```powershell
rtk grep 'deleteMission\|deleteBigGoal\|deleteCheckpoint\|deleteDailySystem\|deleteAntiGoal\|deleteCheckIn' src
```

Expected: every repository delete function has at least one production UI caller and at least one test reference.

- [ ] **Step 3: Run full gates**

Run:

```powershell
rtk npm run build
rtk npm run test:run
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected: all exit 0.

- [ ] **Step 4: Manual hierarchy check with disposable data**

Run `rtk npm run tauri -- dev`; verify:

```text
[ ] Mission with goals shows blocker and no confirmation dialog.
[ ] Empty mission can be confirmed and deleted.
[ ] Big-goal dialog names child counts; deleting it removes children.
[ ] Tasks/projects linked to deleted goal remain and become unlinked.
[ ] Checkpoint deletion removes systems/logs.
[ ] Daily-system deletion removes logs.
[ ] Anti-goal deletion retains item on forced failure.
[ ] Saved reflections list newest first and can be deleted.
```

Stop Tauri afterward.

- [ ] **Step 5: Check commits and worktree**

Run:

```powershell
rtk git log --oneline -6
rtk git status --short
```

Expected: six Plan 4 commits and unchanged unrelated dirty files. Do not create an empty verification commit.
