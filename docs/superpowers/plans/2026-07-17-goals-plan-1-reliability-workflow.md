# Goals Plan 1: Reliability, Workflow Continuity, and Status Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Goals tab impossible to act on under the wrong mission, select newly created missions automatically, allow goals to move between missions, expose selected/loading/saved state accessibly, and prevent duplicate checkpoint completion writes.

**Architecture:** Keep `GoalsView` as the orchestration boundary, but separate mission-list loading from request-guarded goal loading. Mission refreshes preserve selection by ID or accept an explicit preferred ID after creation. `BigGoalForm` owns mission reassignment input; repository APIs already support `mission_id` updates, so no schema migration is needed. Accessible status is rendered in the view and checkpoint list using existing Aria tokens—no new motion or color tokens.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Vitest 2, Testing Library, Tauri SQL repositories. Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Execute this plan before `2026-07-17-goals-plan-2-ux-elevation.md`; Plan 2 assumes these interfaces and tests exist.
- Prefix every shell command with `rtk`. If `rtk` itself is unavailable, run the underlying command directly and report that fallback.
- Preserve user changes outside files listed in each task. Never reset, checkout, or reformat unrelated files.
- Use TDD: add the stated failing test, observe the expected failure, implement only the required behavior, rerun the focused test, then commit.
- Never display goals from a request whose mission ID is no longer selected.
- Never clear or hide a save form after a failed save; existing user input must remain mounted.
- Never use `transition-all`, custom focus rings, raw hex colors, undefined Tailwind color tokens, or new animation timing values.
- Keep category colors decorative only. Status uses existing `text-accent`; errors use existing `text-danger`/`LoadErrorNotice` patterns.
- Do not add an undo system in this plan. Existing explicit destructive confirmations remain the recovery boundary.
- Do not change database schema. `big_goals.mission_id` and `updateBigGoal()` already support reassignment.
- Focused tests: `rtk npx vitest run <test-path>`.
- Final gate: `rtk npm run check`; expected build, contrast check, UI-pattern check, motion-contract check, and full Vitest suite all PASS.

---

### Task 1: Announce the selected mission on every mission card

**Files:**
- Modify: `src\components\goals\MissionCard.tsx:24-33`
- Modify: `src\components\goals\MissionCard.test.tsx`

**Interfaces:**
- Consumes: existing `MissionCardProps.isActive: boolean`.
- Produces: mission selector button with `aria-pressed="true" | "false"`; component props remain unchanged.

- [ ] **Step 1: Write the failing semantics test**

Append this test inside the existing `describe("MissionCard", ...)` block in `src\components\goals\MissionCard.test.tsx`:

```tsx
  it("announces whether the mission is selected", () => {
    const { rerender } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: /Stay healthy/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    rerender(
      <MissionCard mission={activeMission} isActive={false} onClick={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: /Stay healthy/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
```

Also change the test-file import from:

```tsx
import { render } from "@testing-library/react";
```

to:

```tsx
import { render, screen } from "@testing-library/react";
```

- [ ] **Step 2: Run the focused test and verify failure**

Run: `rtk npx vitest run src/components/goals/MissionCard.test.tsx`

Expected: new test FAILS because the button does not have `aria-pressed`; existing visual-token tests PASS.

- [ ] **Step 3: Implement selected-state semantics**

In `src\components\goals\MissionCard.tsx`, add `aria-pressed={isActive}` immediately after `type="button"`:

```tsx
    <button
      type="button"
      aria-pressed={isActive}
      onClick={onClick}
      className={cn(
        "pressable rounded-card border bg-surface p-5 text-left transition-[background-color,border-color,color] duration-200",
        isActive
          ? "border-accent/50 bg-accent/5"
          : "border-border hover:border-accent/40 hover:bg-surface-elevated",
      )}
    >
```

Do not add `aria-current`, `role="tab"`, or roving-tabindex logic. `aria-pressed` accurately describes the current button group and works with the existing layout.

- [ ] **Step 4: Rerun the focused test**

Run: `rtk npx vitest run src/components/goals/MissionCard.test.tsx`

Expected: all `MissionCard` tests PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/MissionCard.tsx src/components/goals/MissionCard.test.tsx
rtk git commit -m "fix(goals): announce selected mission state"
```

---

### Task 2: Allow an edited goal to move to another mission

**Files:**
- Modify: `src\components\goals\BigGoalForm.tsx`
- Create: `src\components\goals\BigGoalForm.test.tsx`

**Interfaces:**
- Removes prop: `missionCategory?: string`.
- Adds exported type: `GoalMissionOption = { id: number; title: string; category: string }`.
- Adds props: `missions: GoalMissionOption[]` and `defaultMissionId: number | null`.
- Preserves output: `BigGoalFormData`, now always uses form state for `mission_id`.
- Decision: show the Mission selector only while editing and only when at least two missions exist. New-goal creation inherits the selected mission without adding another decision to the form.

- [ ] **Step 1: Create failing form tests**

Create `src\components\goals\BigGoalForm.test.tsx` with exactly:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BigGoalForm } from "./BigGoalForm";

vi.mock("./GuidancePanel", () => ({ GuidancePanel: () => null }));

const missions = [
  { id: 1, title: "Health", category: "Health" },
  { id: 2, title: "Craft", category: "Professional" },
];

describe("BigGoalForm mission assignment", () => {
  it("lets an edited goal move to another mission", () => {
    const onSave = vi.fn();
    render(
      <BigGoalForm
        initial={{
          id: 9,
          mission_id: 1,
          title: "Run a marathon",
          description: "Build endurance",
          who_does_this_serve: "My family",
          created_at: "2026-07-17T00:00:00Z",
        }}
        missions={missions}
        defaultMissionId={1}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Mission"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Goal" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Run a marathon",
      description: "Build endurance",
      who_does_this_serve: "My family",
      mission_id: 2,
    });
  });

  it("inherits the selected mission when creating a goal", () => {
    const onSave = vi.fn();
    render(
      <BigGoalForm
        missions={missions}
        defaultMissionId={2}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Mission")).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("What are you working toward?"), {
      target: { value: "Publish a collection" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Goal" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Publish a collection",
      description: "",
      who_does_this_serve: "",
      mission_id: 2,
    });
  });
});
```

- [ ] **Step 2: Run tests and verify interface failure**

Run: `rtk npx vitest run src/components/goals/BigGoalForm.test.tsx`

Expected: TypeScript/test transform FAILS because `missions` and `defaultMissionId` are not valid props, or runtime assertions FAIL because no Mission selector exists.

- [ ] **Step 3: Replace `BigGoalForm.tsx` with the mission-aware implementation**

Replace the entire contents of `src\components\goals\BigGoalForm.tsx` with:

```tsx
import { useId, useState } from "react";
import { Button } from "../ui/Button";
import { GuidancePanel } from "./GuidancePanel";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { BigGoal } from "../../db/types";

export interface BigGoalFormData {
  title: string;
  description: string;
  who_does_this_serve: string;
  mission_id: number | null;
}

export interface GoalMissionOption {
  id: number;
  title: string;
  category: string;
}

interface BigGoalFormProps {
  initial?: BigGoal | null;
  missions: GoalMissionOption[];
  defaultMissionId: number | null;
  onSave: (data: BigGoalFormData) => void;
  onCancel: () => void;
}

export function BigGoalForm({
  initial,
  missions,
  defaultMissionId,
  onSave,
  onCancel,
}: BigGoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [whoServes, setWhoServes] = useState(initial?.who_does_this_serve ?? "");
  const [missionId, setMissionId] = useState<number | null>(
    initial?.mission_id ?? defaultMissionId,
  );
  const fieldId = useId();

  const dirty = title !== (initial?.title ?? "")
    || description !== (initial?.description ?? "")
    || whoServes !== (initial?.who_does_this_serve ?? "")
    || missionId !== (initial?.mission_id ?? defaultMissionId);

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });
  const selectedMission = missions.find((mission) => mission.id === missionId);

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      description,
      who_does_this_serve: whoServes,
      mission_id: missionId,
    });
  };

  return (
    <div className="space-y-4">
      {discardDialog}
      <GuidancePanel
        category={selectedMission?.category}
        storageKey="guidance-big-goal-dismissed"
      />

      <div>
        <label htmlFor={`${fieldId}-title`} className={labelClass}>Goal (your “star” to follow)</label>
        <input
          id={`${fieldId}-title`}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="What are you working toward?"
          autoFocus
          className={inputClass}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.ctrlKey) handleSave();
          }}
        />
      </div>

      <div>
        <label htmlFor={`${fieldId}-description`} className={labelClass}>Description</label>
        <textarea
          id={`${fieldId}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Describe this goal in your own words"
          rows={3}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor={`${fieldId}-who`} className={labelClass}>Who does this serve? (optional)</label>
        <input
          id={`${fieldId}-who`}
          type="text"
          value={whoServes}
          onChange={(event) => setWhoServes(event.target.value)}
          placeholder="Beyond yourself, who benefits from this goal?"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-text-tertiary">Encourages goals that benefit others, not just you.</p>
      </div>

      {initial && missions.length > 1 && (
        <div>
          <label htmlFor={`${fieldId}-mission`} className={labelClass}>Mission</label>
          <select
            id={`${fieldId}-mission`}
            value={missionId ?? ""}
            onChange={(event) => setMissionId(Number(event.target.value))}
            className={inputClass}
          >
            {missions.map((mission) => (
              <option key={mission.id} value={mission.id}>{mission.title}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-text-tertiary">Move this goal by choosing a different mission.</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={handleSave} disabled={!title.trim()}>Save Goal</Button>
      </div>
    </div>
  );
}
```

Important decisions in this replacement:

- `focus:outline-none` is removed so the global focus outline in `src\index.css` remains visible.
- Labels receive `htmlFor`/`id` associations.
- `mission_id` comes from state for both button and Ctrl+Enter save paths.
- No repository call occurs here; the form remains a controlled data collector.

- [ ] **Step 4: Run the focused test**

Run: `rtk npx vitest run src/components/goals/BigGoalForm.test.tsx`

Expected: 2 PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/BigGoalForm.tsx src/components/goals/BigGoalForm.test.tsx
rtk git commit -m "feat(goals): allow goal mission reassignment"
```

---

### Task 3: Guard mission context, select created missions, and announce outcomes

**Files:**
- Modify: `src\views\GoalsView.tsx:35-383`
- Modify: `src\views\GoalsView.test.tsx`

**Interfaces:**
- Consumes: Task 1 `MissionCard` semantics; Task 2 `BigGoalForm` props.
- Produces: `loadMissions(preferredMissionId?: number): Promise<MissionSummary[] | null>`; `loadBigGoals(mission: MissionSummary | null): Promise<void>`; visible/live `statusMessage`; request-ID guard for goal loading.
- `MissionSummary` means `Mission & { goal_count: number }`.
- Selection rule: explicit preferred mission ID wins; otherwise preserve current selection by ID; otherwise select first mission; empty list selects `null`.
- Stale-response rule: only the latest `goalRequestIdRef` may write goals, goal errors, or goal-loading completion.

- [ ] **Step 1: Upgrade component mocks in `GoalsView.test.tsx`**

Replace the existing `MissionCard` mock with:

```tsx
vi.mock("../components/goals/MissionCard", () => ({
  MissionCard: ({
    mission,
    isActive,
    onClick,
  }: {
    mission: { title: string };
    isActive: boolean;
    onClick: () => void;
  }) => (
    <button type="button" aria-pressed={isActive} onClick={onClick}>
      {mission.title}
    </button>
  ),
}));
```

Replace the existing `BigGoalForm` mock with:

```tsx
vi.mock("../components/goals/BigGoalForm", () => ({
  BigGoalForm: ({
    initial,
    onSave,
    defaultMissionId,
  }: {
    initial?: { title: string; mission_id: number | null } | null;
    onSave: (data: {
      title: string;
      description: string;
      who_does_this_serve: string;
      mission_id: number | null;
    }) => void;
    defaultMissionId: number | null;
  }) => (
    <div>
      Goal form: {initial?.title ?? "new"}
      <button
        type="button"
        onClick={() => onSave({
          title: initial?.title ?? "New goal",
          description: "",
          who_does_this_serve: "",
          mission_id: initial ? 2 : defaultMissionId,
        })}
      >
        Save goal form
      </button>
    </div>
  ),
}));
```

Add this helper below the mocks and above the first `describe`:

```tsx
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}
```

- [ ] **Step 2: Add failing mission-continuity and stale-response tests**

Append this describe block to `src\views\GoalsView.test.tsx`:

```tsx
describe("GoalsView mission context integrity", () => {
  const health = {
    id: 1,
    title: "Health",
    description: "Protect energy",
    category: "Health",
    created_at: "2026-07-17T00:00:00Z",
    goal_count: 1,
  };
  const craft = {
    id: 2,
    title: "Craft",
    description: "Make meaningful work",
    category: "Professional",
    created_at: "2026-07-17T00:00:01Z",
    goal_count: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue(null);
    vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([]);
  });

  it("selects a newly created mission and confirms the new context", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount)
      .mockResolvedValueOnce([health])
      .mockResolvedValueOnce([craft, health]);
    vi.mocked(missionsRepo.createMission).mockResolvedValue(2);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);

    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });
    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    expect(await screen.findByRole("heading", { name: "Craft" })).toBeInTheDocument();
    expect(screen.getByText("Mission created — now planning Craft.")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("never renders a stale mission response under the new mission", async () => {
    const healthGoals = deferred<any[]>();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([health, craft]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockImplementation((missionId) => {
      if (missionId === 1) return healthGoals.promise;
      return Promise.resolve([{
        id: 22,
        mission_id: 2,
        title: "Publish a collection",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-17T00:00:00Z",
      }]);
    });

    render(<GoalsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Craft" }));
    expect(await screen.findByText("Publish a collection")).toBeInTheDocument();

    healthGoals.resolve([{
      id: 11,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-17T00:00:00Z",
    }]);

    await waitFor(() => {
      expect(screen.queryByText("Run a marathon")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Craft" })).toBeInTheDocument();
  });

  it("shows mission-specific loading instead of previous goals", async () => {
    const craftGoals = deferred<any[]>();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([health, craft]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockImplementation((missionId) => {
      if (missionId === 1) {
        return Promise.resolve([{
          id: 11,
          mission_id: 1,
          title: "Run a marathon",
          description: "",
          who_does_this_serve: "",
          created_at: "2026-07-17T00:00:00Z",
        }]);
      }
      return craftGoals.promise;
    });

    render(<GoalsView />);
    expect(await screen.findByText("Run a marathon")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Craft" }));

    expect(screen.getByRole("status", { name: "Loading goals for Craft" })).toBeInTheDocument();
    expect(screen.queryByText("Run a marathon")).not.toBeInTheDocument();

    craftGoals.resolve([]);
    expect(await screen.findByText("No goals yet for this mission. Add one to get started.")).toBeInTheDocument();
  });

  it("moves an edited goal and confirms its destination", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([health, craft]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([{
      id: 11,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-17T00:00:00Z",
    }]);
    vi.mocked(bigGoalsRepo.updateBigGoal).mockResolvedValue(undefined);

    render(<GoalsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Run a marathon" }));
    fireEvent.click(screen.getByRole("button", { name: "Save goal form" }));

    await waitFor(() => expect(bigGoalsRepo.updateBigGoal).toHaveBeenCalledWith(11, {
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      mission_id: 2,
    }));
    expect(screen.getByText("Goal moved to Craft.")).toHaveAttribute("role", "status");
  });
});
```

- [ ] **Step 3: Run tests and verify the four failures**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected failures:

- new mission remains on Health and no success status exists;
- stale Health goal appears after its deferred request resolves;
- prior goal remains visible and no named loading status exists;
- `BigGoalForm` receives no mission list/default ID, and no move status is rendered.

- [ ] **Step 4: Add state/type primitives and replace both loaders**

In `src\views\GoalsView.tsx`:

1. Add this type below `GoalSummary`:

```tsx
type MissionSummary = Mission & { goal_count: number };
```

2. Change mission state declarations to:

```tsx
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedMission, setSelectedMission] = useState<MissionSummary | null>(null);
```

3. Add these declarations beside existing loading/error state:

```tsx
  const [goalLoading, setGoalLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const goalRequestIdRef = useRef(0);
```

4. Delete `const initialLoadDone = useRef(false);`.

5. Replace the existing `loadMissions` and `loadBigGoals` callbacks with:

```tsx
  const loadMissions = useCallback(async (
    preferredMissionId?: number,
  ): Promise<MissionSummary[] | null> => {
    setMissionLoadError(null);
    try {
      const nextMissions = await missionsRepo.getMissionsWithGoalCount();
      setMissions(nextMissions);
      setSelectedMission((current) => {
        const preferred = preferredMissionId == null
          ? null
          : nextMissions.find((mission) => mission.id === preferredMissionId) ?? null;
        if (preferred) return preferred;
        if (current) {
          const preserved = nextMissions.find((mission) => mission.id === current.id);
          if (preserved) return preserved;
        }
        return nextMissions[0] ?? null;
      });
      return nextMissions;
    } catch {
      setMissionLoadError("Couldn't load goals.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBigGoals = useCallback(async (mission: MissionSummary | null) => {
    const requestId = ++goalRequestIdRef.current;
    setGoalLoadError(null);
    setBigGoals([]);

    if (!mission) {
      setGoalLoading(false);
      return;
    }

    setGoalLoading(true);
    try {
      const goals = await bigGoalsRepo.getBigGoalsByMission(mission.id);
      const enriched = await Promise.all(
        goals.map(async (goal) => {
          const [checkpoints, antiGoals, next] = await Promise.all([
            checkpointsRepo.getCheckpointsByBigGoal(goal.id),
            antiGoalsRepo.getAntiGoalsByBigGoal(goal.id),
            checkpointsRepo.getNextIncompleteCheckpoint(goal.id),
          ]);
          return {
            ...goal,
            checkpoint_count: checkpoints.length,
            anti_goal_count: antiGoals.length,
            next_checkpoint_title: next?.title ?? null,
          };
        }),
      );
      if (requestId !== goalRequestIdRef.current) return;
      setBigGoals(enriched);
    } catch {
      if (requestId !== goalRequestIdRef.current) return;
      setGoalLoadError(`Couldn't load goals for ${mission.title}.`);
    } finally {
      if (requestId === goalRequestIdRef.current) setGoalLoading(false);
    }
  }, []);
```

6. Replace the two initial effects with:

```tsx
  useEffect(() => { void loadMissions(); }, [loadMissions]);
  useEffect(() => { void loadBigGoals(selectedMission); }, [loadBigGoals, selectedMission]);

  useEffect(() => {
    if (!statusMessage) return;
    const timeoutId = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [statusMessage]);
```

Do not set `goalLoading` from mission-list loading. They represent separate async regions.

- [ ] **Step 5: Replace save handlers with selection-aware versions**

Replace `handleSaveMission` with:

```tsx
  const handleSaveMission = async (data: MissionFormData) => {
    setActionError(null);
    try {
      if (editingMission) {
        await missionsRepo.updateMission(editingMission.id, data);
        await loadMissions(editingMission.id);
        setStatusMessage(`Mission updated — now planning ${data.title}.`);
      } else {
        const createdMissionId = await missionsRepo.createMission(data);
        const refreshed = await loadMissions(createdMissionId);
        const created = refreshed?.find((mission) => mission.id === createdMissionId);
        setStatusMessage(`Mission created — now planning ${created?.title ?? data.title}.`);
      }
      setShowMissionForm(false);
      setEditingMission(null);
    } catch {
      setActionError(`Couldn't save ${data.title}. Your changes are still here.`);
    }
  };
```

Replace `handleSaveGoal` with:

```tsx
  const handleSaveGoal = async (data: BigGoalFormData) => {
    setActionError(null);
    try {
      const moved = Boolean(editingGoal && editingGoal.mission_id !== data.mission_id);
      if (editingGoal) {
        await bigGoalsRepo.updateBigGoal(editingGoal.id, data);
      } else {
        await bigGoalsRepo.createBigGoal(data);
      }

      setShowGoalForm(false);
      setEditingGoal(null);
      await Promise.all([
        loadBigGoals(selectedMission),
        loadMissions(selectedMission?.id),
      ]);

      if (moved) {
        const destination = missions.find((mission) => mission.id === data.mission_id);
        setStatusMessage(`Goal moved to ${destination?.title ?? "its new mission"}.`);
      } else {
        setStatusMessage(editingGoal ? "Goal updated." : "Goal created.");
      }
    } catch {
      setActionError(`Couldn't save ${data.title}. Your changes are still here.`);
    }
  };
```

This task intentionally leaves repository query batching unchanged: the request guard fixes correctness; a repository-level aggregate query is a separate performance project requiring measurement.

- [ ] **Step 6: Wire mission selection, new form props, status, and loading UI**

In each `MissionCard`, replace its `onClick` prop with:

```tsx
                onClick={() => {
                  setSelectedMission(mission);
                  setExpandedGoalId(null);
                  setActionError(null);
                  setStatusMessage(`Showing goals for ${mission.title}.`);
                }}
```

Replace the `BigGoalForm` invocation with:

```tsx
              <BigGoalForm
                initial={editingGoal}
                missions={missions}
                defaultMissionId={selectedMission?.id ?? null}
                onSave={handleSaveGoal}
                onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}
              />
```

Immediately before the existing `actionError` render, add:

```tsx
          {statusMessage && (
            <p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-accent">
              {statusMessage}
            </p>
          )}
```

Immediately after `goalLoadError`, add the mission-specific skeleton and gate empty/list rendering on `goalLoading`:

```tsx
          {goalLoading && selectedMission && (
            <div
              role="status"
              aria-label={`Loading goals for ${selectedMission.title}`}
              className="space-y-3"
            >
              <span className="sr-only">Loading goals for {selectedMission.title}.</span>
              <SkeletonCard />
            </div>
          )}
          {!goalLoadError && !goalLoading && bigGoals.length === 0 && !showGoalForm && selectedMission && (
            <p className="py-8 text-center text-text-tertiary">No goals yet for this mission. Add one to get started.</p>
          )}
```

Change the existing goal-map opening expression from:

```tsx
          {!goalLoadError && bigGoals.map((g) => (
```

to this exact opening expression, without changing the existing map body in this step:

```tsx
          {!goalLoadError && !goalLoading && bigGoals.map((g) => (
```

Delete the old ungated empty-state expression so it renders only once.

- [ ] **Step 7: Make mission deletion guidance truthful and remove the deleted ref use**

Change the non-empty mission error string to:

```tsx
setActionError("Move or delete this mission's goals before deleting it. Edit a goal to change its mission.");
```

In mission delete confirmation, delete both lines:

```tsx
setSelectedMission(null);
initialLoadDone.current = false;
```

Replace them with:

```tsx
            setSelectedMission(null);
```

`loadMissions()` will now choose the first remaining mission because current selection is `null`.

- [ ] **Step 8: Run the view test and fix only integration errors**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected: all tests PASS. If the legacy mission deletion test fails, update its expected error text to the exact new string. If any test sees two `role="status"` nodes, query the named loading status or exact status text rather than weakening production semantics.

Also update two pre-existing expectations made stale by this task:

1. In `edits the selected mission through the mission form`, make `getMissionsWithGoalCount` return Health for initial load and a second mission summary titled Renamed after update:

```tsx
    vi.mocked(missionsRepo.getMissionsWithGoalCount)
      .mockResolvedValueOnce([{
        id: 1,
        title: "Health",
        description: "Protect energy",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      }])
      .mockResolvedValueOnce([{
        id: 1,
        title: "Renamed",
        description: "",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      }]);
```

2. Change the goal-load rejection expectation to the mission-specific text:

```tsx
expect(await screen.findByText("Couldn't load goals for Health.")).toBeInTheDocument();
```

3. Change the mission-save rejection expectation to the submitted title from the mock form:

```tsx
expect(await screen.findByText("Couldn't save Renamed. Your changes are still here.")).toBeInTheDocument();
```

- [ ] **Step 9: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "fix(goals): preserve mission context across async work"
```

---

### Task 4: Prevent duplicate checkpoint toggles and announce completion

**Files:**
- Modify: `src\components\goals\CheckpointList.tsx:20-66`
- Modify: `src\components\goals\CheckpointList.test.tsx`

**Interfaces:**
- Produces local state: `pendingToggleId: number | null`, `statusMessage: string | null`.
- Toggle buttons are disabled and `aria-busy="true"` only for the checkpoint currently writing.
- Successful completion/incompletion produces a polite status message naming the checkpoint and state.
- Failed toggle keeps the existing list visible and uses the existing error region.

- [ ] **Step 1: Add a deferred-promise helper and failing toggle test**

Change the Vitest import in `src\components\goals\CheckpointList.test.tsx` to include `beforeEach`:

```tsx
import { beforeEach, describe, expect, it, vi } from "vitest";
```

Add this helper below the mocks:

```tsx
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}
```

Add this setup and test:

```tsx
beforeEach(() => {
  vi.clearAllMocks();
});

describe("CheckpointList completion feedback", () => {
  it("blocks duplicate writes and announces the completed checkpoint", async () => {
    const checkpointsRepo = await import("../../db/repositories/checkpoint_goals");
    const pending = deferred<void>();
    vi.mocked(checkpointsRepo.markCheckpointComplete).mockReturnValueOnce(pending.promise);
    render(<CheckpointList bigGoalId={9} />);

    const toggle = await screen.findByRole("checkbox", { name: "Mark Run 10k complete" });
    fireEvent.click(toggle);

    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-busy", "true");
    fireEvent.click(toggle);
    expect(checkpointsRepo.markCheckpointComplete).toHaveBeenCalledTimes(1);

    pending.resolve();
    expect(await screen.findByRole("status")).toHaveTextContent("Run 10k marked complete.");
    await waitFor(() => expect(toggle).not.toBeDisabled());
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/components/goals/CheckpointList.test.tsx`

Expected: new test FAILS because toggle remains enabled, has no `aria-busy`, and no status is rendered.

- [ ] **Step 3: Implement guarded toggle state**

Add state beside existing declarations in `CheckpointList.tsx`:

```tsx
  const [pendingToggleId, setPendingToggleId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
```

Replace `handleToggle` with:

```tsx
  const handleToggle = async (checkpoint: CheckpointGoal) => {
    if (pendingToggleId !== null) return;
    setPendingToggleId(checkpoint.id);
    setError(null);
    try {
      if (checkpoint.completed === 0) {
        await checkpointsRepo.markCheckpointComplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked complete.`);
      } else {
        await checkpointsRepo.markCheckpointIncomplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked incomplete.`);
      }
      await load();
    } catch {
      setError(`Couldn't update ${checkpoint.title}. Nothing was changed.`);
    } finally {
      setPendingToggleId(null);
    }
  };
```

Add this immediately after the error notice render:

```tsx
      {statusMessage && (
        <p role="status" aria-live="polite" className="sr-only">{statusMessage}</p>
      )}
```

Replace the checkbox button opening tag with:

```tsx
            <button
              role="checkbox"
              aria-checked={cp.completed === 1}
              aria-busy={pendingToggleId === cp.id}
              aria-label={cp.completed === 1 ? `Mark ${cp.title} incomplete` : `Mark ${cp.title} complete`}
              disabled={pendingToggleId === cp.id}
              onClick={() => { void handleToggle(cp); }}
              className="mt-0.5 disabled:cursor-wait"
            >
```

Do not animate the entire checkpoint row. Icon state plus status announcement is sufficient feedback and remains reduced-motion safe.

- [ ] **Step 4: Run focused tests**

Run: `rtk npx vitest run src/components/goals/CheckpointList.test.tsx`

Expected: all `CheckpointList` tests PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx
rtk git commit -m "fix(goals): guard checkpoint completion writes"
```

---

### Task 5: Expose MissionForm labels and its existing save shortcut

**Files:**
- Modify: `src\components\goals\MissionForm.tsx`
- Create: `src\components\goals\MissionForm.test.tsx`

**Interfaces:**
- Keeps `MissionFormProps` and `MissionFormData` unchanged.
- Associates Title, Description, and Category labels with controls.
- Preserves Ctrl+Enter behavior and makes it visible as `Ctrl+Enter saves`.
- Removes local outline suppression so global focus-visible styling applies.

- [ ] **Step 1: Create failing accessibility/efficiency tests**

Create `src\components\goals\MissionForm.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MissionForm } from "./MissionForm";

describe("MissionForm", () => {
  it("associates labels and preserves the global focus outline", () => {
    render(<MissionForm onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText("Title")).not.toHaveClass("focus:outline-none");
    expect(screen.getByLabelText("Description")).toBeInstanceOf(HTMLTextAreaElement);
    expect(screen.getByLabelText("Category")).toBeInstanceOf(HTMLSelectElement);
  });

  it("shows and honors the Ctrl+Enter save shortcut", () => {
    const onSave = vi.fn();
    render(<MissionForm onSave={onSave} onCancel={vi.fn()} />);
    const title = screen.getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Protect my energy" } });
    expect(screen.getByText("Ctrl+Enter saves")).toBeInTheDocument();
    fireEvent.keyDown(title, { key: "Enter", ctrlKey: true });
    expect(onSave).toHaveBeenCalledWith({
      title: "Protect my energy",
      description: "",
      category: "Personal",
    });
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/components/goals/MissionForm.test.tsx`

Expected: label queries FAIL or outline assertion fails; shortcut hint is absent.

- [ ] **Step 3: Implement IDs, global focus behavior, and hint**

Change the React import to:

```tsx
import { useId, useState } from "react";
```

Add this after state declarations:

```tsx
  const fieldId = useId();
```

Change `inputClass` to:

```tsx
  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent";
```

Replace the three field blocks with:

```tsx
      <div>
        <label htmlFor={`${fieldId}-title`} className={labelClass}>Title</label>
        <input
          id={`${fieldId}-title`}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Your life direction"
          autoFocus
          className={inputClass}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.ctrlKey) {
              onSave({ title: title.trim(), description, category });
            }
          }}
        />
      </div>
      <div>
        <label htmlFor={`${fieldId}-description`} className={labelClass}>Description</label>
        <textarea
          id={`${fieldId}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What does this direction mean to you?"
          rows={2}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${fieldId}-category`} className={labelClass}>Category</label>
        <select
          id={`${fieldId}-category`}
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className={inputClass}
        >
          {MISSION_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
```

Replace the footer with:

```tsx
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button
          onClick={() => onSave({ title: title.trim(), description, category })}
          disabled={!title.trim()}
        >
          Save
        </Button>
      </div>
```

- [ ] **Step 4: Run focused tests**

Run: `rtk npx vitest run src/components/goals/MissionForm.test.tsx`

Expected: 2 PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/MissionForm.tsx src/components/goals/MissionForm.test.tsx
rtk git commit -m "fix(goals): expose mission form labels and shortcut"
```

---

### Task 6: Document the reliability contract and run the full gate

**Files:**
- Modify: `DESIGN.md`
- Verify only: all files modified by Tasks 1-5

**Interfaces:**
- Documents execution guarantees consumed by Plan 2 and future Goals work.

- [ ] **Step 1: Add the Goals reliability contract to `DESIGN.md`**

Append this section after `## Focus & interaction states` and before `## Guardrails (npm run check)`:

```markdown
## Goals workspace contract

- Mission selection is explicit state: mission controls announce `aria-pressed`, and mission switches replace old goal content with a mission-named loading skeleton.
- Only the newest mission goal request may update the visible workspace. Late responses are ignored.
- Creating a mission selects it immediately. Editing a goal may reassign it to another mission; the destination is confirmed in the status region.
- Goal and mission saves render a polite status message. Failed saves keep the form and user input mounted.
- Checkpoint completion disables only the checkpoint being written and announces the resulting state. No decorative whole-list animation is added.
- Goal deletion remains confirm-before-delete. Mission deletion stays blocked until goals are moved or deleted.
```

- [ ] **Step 2: Run focused Goals tests together**

Run:

```powershell
rtk npx vitest run src/components/goals/MissionCard.test.tsx src/components/goals/MissionForm.test.tsx src/components/goals/BigGoalForm.test.tsx src/components/goals/CheckpointList.test.tsx src/views/GoalsView.test.tsx
```

Expected: all focused tests PASS; no unhandled promise rejections or React `act(...)` warnings.

- [ ] **Step 3: Run full project verification**

Run: `rtk npm run check`

Expected:

- `tsc && vite build`: PASS;
- `check:contrast`: PASS for all pinned token pairs;
- `check:ui-patterns`: PASS with no undefined colors, stray glass, rings, `transition-all`, or shadow violations;
- `check:motion`: PASS with no new motion vocabulary;
- full Vitest suite: PASS.

If a failure is unrelated to files in this plan, record exact command and error, then stop. Do not modify unrelated code.

- [ ] **Step 4: Commit documentation**

```powershell
rtk git add DESIGN.md
rtk git commit -m "docs(goals): define mission context reliability contract"
```

- [ ] **Step 5: Record execution handoff**

Report these exact facts to the next executor:

```text
Plan 1 complete.
MissionCard now exposes aria-pressed.
BigGoalForm props are missions + defaultMissionId; missionCategory was removed.
GoalsView goal loads are request-ID guarded and mission-specific.
New missions select immediately; edited goals can move missions.
Checkpoint writes are locally busy-guarded.
Proceed to Plan 2 only if `rtk npm run check` passed.
```
