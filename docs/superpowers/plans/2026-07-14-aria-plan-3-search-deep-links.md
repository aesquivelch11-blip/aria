# Plan 3: Search Deep-Linking — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicking a search result opens the actual item — task edit form, project detail, note editor, or the goal/checkpoint's expanded card — instead of only switching to the owning view and dropping the `entity_id` (the current `src/App.tsx:75-81` behavior, commented "for v1, just switch the view").

**Architecture:** Reuse the existing pending-id pattern already proven by notes (`pendingNoteId` → `NotesView.initialNoteId` → `onInitialNoteHandled`). Add the same trio for tasks, projects, and a `{ type, id }` target for the Goals view (which owns missions, goals, and checkpoints). Each view resolves its own target after its data loads, using repository functions that already exist: `tasksRepo.getTaskById`, `bigGoalsRepo.getBigGoalById`, `checkpointsRepo.getCheckpointById`.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2 + Testing Library.

This is Plan 3 of a 6-plan series. Independent of the others. Note: Plan 2 also edits `App.tsx`/`App.test.tsx` (different lines) and Plan 4 also edits `GoalsView.tsx`/`GoalsView.test.tsx` (different regions); the anchors below are chosen so order doesn't matter. **Plan 6 warning:** `getCheckpointById` must NOT be deleted as "unused" — this plan uses it.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`**.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. No Rust commands are needed in this plan.
- If a new test's mock object fails TypeScript because `src/db/types.ts` declares extra fields, extend the mock object to satisfy the type (the tests only read the fields they assert on).

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/views/TasksView.tsx` | Modify | Accept `initialTaskId`; open that task's edit form once data loads. |
| `src/views/TasksView.test.tsx` | Create | Deep-link and no-deep-link behavior. |
| `src/views/ProjectsView.tsx` | Modify | Accept `initialProjectId`; open that project's detail view. |
| `src/views/ProjectsView.test.tsx` | Create | Same two behaviors. |
| `src/views/GoalsView.tsx` | Modify | Accept `initialTarget` (mission/goal/checkpoint); select mission and expand goal. |
| `src/views/GoalsView.test.tsx` | Modify | Mission and checkpoint deep-link tests. |
| `src/App.tsx` | Modify | Route `SearchResult.entity_id` into the owning view's pending prop. |
| `src/App.test.tsx` | Modify | Route-level tests via a mocked SearchPalette. |

`SearchPalette.tsx` and `src/db/repositories/search.ts` need **no** changes — they already pass the full `SearchResult` (`{ entity_type, entity_id, title, snippet }`) to `onNavigate`.

---

### Task 0: Baseline

- [ ] **Step 1: Baseline guardrails**

```powershell
rtk git status
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: TasksView deep-link

**Files:**
- Modify: `src/views/TasksView.tsx`
- Create: `src/views/TasksView.test.tsx`

**Interfaces:**
- Consumes: `getTaskById(id: number): Promise<Task | null>` from `src/db/repositories/tasks.ts` (already exists, line 13).
- Produces (used by Task 4): `TasksView({ initialTaskId?: number | null, onInitialTaskHandled?: () => void })` — both props optional; `<TasksView />` with no props must keep compiling.

- [ ] **Step 1: Write the failing test**

Create `src/views/TasksView.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";
import { TasksView } from "./TasksView";

vi.mock("../db/repositories/tasks", () => ({
  getAllTasks: vi.fn(),
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  getCompletedTasks: vi.fn(),
  getTaskById: vi.fn(),
  getAllTags: vi.fn(),
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
  updateSortOrder: vi.fn(),
}));
vi.mock("../db/repositories/projects", () => ({
  getAllProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getAllBigGoals: vi.fn().mockResolvedValue([]),
}));
vi.mock("../components/tasks/TaskList", () => ({
  TaskList: () => <div>Task list</div>,
}));
vi.mock("../components/tasks/TaskForm", () => ({
  TaskForm: ({ initialTask }: { initialTask: { title: string } | null }) => (
    <div>Task form for: {initialTask?.title ?? "new"}</div>
  ),
}));
vi.mock("../components/tasks/TaskFilter", () => ({
  TaskFilter: () => <div>Filters</div>,
}));

const sampleTask = {
  id: 7,
  title: "Deep-linked task",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-14T08:00:00Z",
  project_id: null,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
} as unknown as Task;

describe("TasksView deep-linking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
    vi.mocked(tasksRepo.getTaskById).mockResolvedValue(sampleTask);
  });

  it("opens the edit form for a deep-linked task and reports handled", async () => {
    const onHandled = vi.fn();
    render(<TasksView initialTaskId={7} onInitialTaskHandled={onHandled} />);

    expect(await screen.findByText("Task form for: Deep-linked task")).toBeInTheDocument();
    expect(screen.getByText("Edit Task")).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(vi.mocked(tasksRepo.getTaskById)).toHaveBeenCalledWith(7);
  });

  it("renders normally without a deep link", async () => {
    render(<TasksView />);

    await waitFor(() => expect(vi.mocked(tasksRepo.getAllTasks)).toHaveBeenCalled());
    expect(vi.mocked(tasksRepo.getTaskById)).not.toHaveBeenCalled();
    expect(screen.queryByText(/Task form for:/)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```powershell
rtk npx vitest run src/views/TasksView.test.tsx
```

Expected: FAIL — the deep-link test can't find the form (TasksView ignores the new props; TypeScript may also reject the unknown props, which is the same failure).

- [ ] **Step 3: Implement in `TasksView.tsx`**

1. Change the react import (line 1) from:

```tsx
import { useState, useEffect, useCallback } from "react";
```

to:

```tsx
import { useState, useEffect, useCallback, useRef } from "react";
```

2. Change the component signature from:

```tsx
export function TasksView() {
```

to:

```tsx
export function TasksView({
  initialTaskId,
  onInitialTaskHandled,
}: {
  initialTaskId?: number | null;
  onInitialTaskHandled?: () => void;
} = {}) {
```

3. Immediately after the existing line `useEffect(() => { loadData(); }, [loadData]);` add:

```tsx
  const handledInitialTaskRef = useRef(false);
  useEffect(() => {
    if (loading || initialTaskId == null || handledInitialTaskRef.current) return;
    handledInitialTaskRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const task = await tasksRepo.getTaskById(initialTaskId);
        if (task && !cancelled) {
          setEditingTask(task);
          setShowForm(true);
        }
      } catch (error) {
        console.error("Couldn't open task from search", error);
      }
      onInitialTaskHandled?.();
    })();
    return () => { cancelled = true; };
  }, [loading, initialTaskId, onInitialTaskHandled]);
```

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/views/TasksView.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/TasksView.tsx src/views/TasksView.test.tsx
rtk git commit -m "feat: TasksView opens a deep-linked task in the edit form"
```

---

### Task 2: ProjectsView deep-link

**Files:**
- Modify: `src/views/ProjectsView.tsx`
- Create: `src/views/ProjectsView.test.tsx`

**Interfaces:**
- Consumes: nothing new — the project is found in the already-loaded `projects` list.
- Produces (used by Task 4): `ProjectsView({ initialProjectId?: number | null, onInitialProjectHandled?: () => void })` — both optional; `<ProjectsView />` must keep compiling.

- [ ] **Step 1: Write the failing test**

Create `src/views/ProjectsView.test.tsx`:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as projectsRepo from "../db/repositories/projects";
import { ProjectsView } from "./ProjectsView";

vi.mock("../db/repositories/projects", () => ({
  getProjectsWithTaskCount: vi.fn(),
  getAllProjects: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getAllBigGoals: vi.fn().mockResolvedValue([]),
}));
vi.mock("../db/repositories/tasks", () => ({
  getAllTags: vi.fn().mockResolvedValue([]),
}));
vi.mock("../components/projects/ProjectCard", () => ({
  ProjectCard: ({ project, onClick }: { project: { name: string }; onClick: () => void }) => (
    <button type="button" onClick={onClick}>{project.name}</button>
  ),
}));
vi.mock("../components/projects/ProjectForm", () => ({
  ProjectForm: () => <div>Project form</div>,
}));
vi.mock("../components/projects/ProjectDetail", () => ({
  ProjectDetail: ({ project }: { project: { name: string } }) => (
    <div>Project detail: {project.name}</div>
  ),
}));

const sampleProject = {
  id: 3,
  name: "Aria polish",
  description: "",
  goal_id: null,
  created_at: "2026-07-14T08:00:00Z",
  task_count: 2,
};

describe("ProjectsView deep-linking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(projectsRepo.getProjectsWithTaskCount).mockResolvedValue([sampleProject]);
  });

  it("opens the detail view for a deep-linked project and reports handled", async () => {
    const onHandled = vi.fn();
    render(<ProjectsView initialProjectId={3} onInitialProjectHandled={onHandled} />);

    expect(await screen.findByText("Project detail: Aria polish")).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("renders the project grid without a deep link", async () => {
    render(<ProjectsView />);

    expect(await screen.findByRole("button", { name: "Aria polish" })).toBeInTheDocument();
    expect(screen.queryByText(/Project detail:/)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```powershell
rtk npx vitest run src/views/ProjectsView.test.tsx
```

Expected: FAIL on the deep-link test.

- [ ] **Step 3: Implement in `ProjectsView.tsx`**

1. Change the react import (line 1) from:

```tsx
import { useState, useEffect, useCallback } from "react";
```

to:

```tsx
import { useState, useEffect, useCallback, useRef } from "react";
```

2. Change the component signature from:

```tsx
export function ProjectsView() {
```

to:

```tsx
export function ProjectsView({
  initialProjectId,
  onInitialProjectHandled,
}: {
  initialProjectId?: number | null;
  onInitialProjectHandled?: () => void;
} = {}) {
```

3. Immediately after the existing line `useEffect(() => { loadData(); }, [loadData]);` add:

```tsx
  const handledInitialProjectRef = useRef(false);
  useEffect(() => {
    if (loading || initialProjectId == null || handledInitialProjectRef.current) return;
    handledInitialProjectRef.current = true;
    const match = projects.find((p) => p.id === initialProjectId);
    if (match) setSelectedProject(match);
    onInitialProjectHandled?.();
  }, [loading, initialProjectId, projects, onInitialProjectHandled]);
```

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/views/ProjectsView.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx
rtk git commit -m "feat: ProjectsView opens a deep-linked project detail"
```

---

### Task 3: GoalsView deep-link (mission / goal / checkpoint)

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

**Interfaces:**
- Consumes: `getCheckpointById(id): Promise<CheckpointGoal | null>` (`src/db/repositories/checkpoint_goals.ts:13`) and `getBigGoalById(id): Promise<BigGoal | null>` (`src/db/repositories/big_goals.ts:13`) — both already exist.
- Produces (used by Task 4):
  - `export interface GoalSearchTarget { type: "mission" | "goal" | "checkpoint"; id: number }`
  - `GoalsView({ initialTarget?: GoalSearchTarget | null, onInitialTargetHandled?: () => void })` — both optional; `<GoalsView />` must keep compiling.
- Known limitation (acceptable, do not fix): a goal whose `mission_id` is `NULL` is not visible in this mission-scoped view, so its deep link selects nothing.

- [ ] **Step 1: Write the failing tests**

In `src/views/GoalsView.test.tsx`:

1. Change the first import line from:

```tsx
import { render, screen } from "@testing-library/react";
```

to:

```tsx
import { render, screen, waitFor } from "@testing-library/react";
```

2. Replace the big_goals mock factory:

```tsx
vi.mock("../db/repositories/big_goals", () => ({
  getBigGoalsByMission: vi.fn(),
  createBigGoal: vi.fn(),
  updateBigGoal: vi.fn(),
}));
```

with:

```tsx
vi.mock("../db/repositories/big_goals", () => ({
  getBigGoalsByMission: vi.fn(),
  getBigGoalById: vi.fn(),
  createBigGoal: vi.fn(),
  updateBigGoal: vi.fn(),
}));
```

3. Replace the checkpoint_goals mock factory:

```tsx
vi.mock("../db/repositories/checkpoint_goals", () => ({
  getCheckpointsByBigGoal: vi.fn(),
  getNextIncompleteCheckpoint: vi.fn(),
}));
```

with:

```tsx
vi.mock("../db/repositories/checkpoint_goals", () => ({
  getCheckpointsByBigGoal: vi.fn(),
  getNextIncompleteCheckpoint: vi.fn(),
  getCheckpointById: vi.fn(),
}));
```

4. At the end of the `describe` block (after the existing responsive-layout test), add:

```tsx
  it("selects the mission for a mission deep link", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      { id: 1, title: "Health", description: "", category: "Health", created_at: "2026-07-14T08:00:00Z", goal_count: 0 },
      { id: 2, title: "Craft", description: "", category: "Career", created_at: "2026-07-14T08:00:00Z", goal_count: 0 },
    ]);
    const onHandled = vi.fn();

    render(<GoalsView initialTarget={{ type: "mission", id: 2 }} onInitialTargetHandled={onHandled} />);

    expect(await screen.findByRole("heading", { name: "Craft" })).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("expands the owning goal for a checkpoint deep link", async () => {
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
      { id: 9, mission_id: 1, title: "Run a marathon", description: "", who_does_this_serve: "", created_at: "2026-07-14T08:00:00Z" },
    ]);
    vi.mocked(checkpointsRepo.getCheckpointById).mockResolvedValue({
      id: 33, big_goal_id: 9, title: "Run 10k", description: "", completed: 0,
      completed_at: null, sort_order: 0, created_at: "2026-07-14T08:00:00Z",
    });
    vi.mocked(bigGoalsRepo.getBigGoalById).mockResolvedValue({
      id: 9, mission_id: 1, title: "Run a marathon", description: "", who_does_this_serve: "", created_at: "2026-07-14T08:00:00Z",
    });
    const onHandled = vi.fn();

    render(<GoalsView initialTarget={{ type: "checkpoint", id: 33 }} onInitialTargetHandled={onHandled} />);

    // The expanded goal renders the (mocked) CheckpointList plus the section heading.
    await waitFor(async () => {
      expect((await screen.findAllByText("Checkpoints")).length).toBeGreaterThan(0);
    });
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(vi.mocked(checkpointsRepo.getCheckpointById)).toHaveBeenCalledWith(33);
  });
```

If TypeScript rejects a mock object because `src/db/types.ts` declares extra fields, add the missing fields (or append `as never` to the `mockResolvedValue` argument).

- [ ] **Step 2: Run to verify the new tests fail**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
```

Expected: the two new tests FAIL; the existing test still passes.

- [ ] **Step 3: Implement in `GoalsView.tsx`**

1. Change the react import (line 1) from:

```tsx
import { useState, useEffect, useCallback } from "react";
```

to:

```tsx
import { useState, useEffect, useCallback, useRef } from "react";
```

2. Change the component declaration from:

```tsx
export function GoalsView() {
```

to:

```tsx
export interface GoalSearchTarget {
  type: "mission" | "goal" | "checkpoint";
  id: number;
}

export function GoalsView({
  initialTarget,
  onInitialTargetHandled,
}: {
  initialTarget?: GoalSearchTarget | null;
  onInitialTargetHandled?: () => void;
} = {}) {
```

3. Immediately after the existing line `useEffect(() => { loadBigGoals(); }, [loadBigGoals]);` add:

```tsx
  const handledInitialTargetRef = useRef(false);
  useEffect(() => {
    if (loading || !initialTarget || handledInitialTargetRef.current) return;
    handledInitialTargetRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        if (initialTarget.type === "mission") {
          const match = missions.find((m) => m.id === initialTarget.id);
          if (match && !cancelled) setSelectedMission(match);
        } else {
          const goalId =
            initialTarget.type === "goal"
              ? initialTarget.id
              : (await checkpointsRepo.getCheckpointById(initialTarget.id))?.big_goal_id ?? null;
          const goal = goalId != null ? await bigGoalsRepo.getBigGoalById(goalId) : null;
          if (goal && !cancelled) {
            const mission = missions.find((m) => m.id === goal.mission_id);
            if (mission) setSelectedMission(mission);
            setExpandedGoalId(goal.id);
          }
        }
      } catch (error) {
        console.error("Couldn't open search result in Goals", error);
      }
      if (!cancelled) onInitialTargetHandled?.();
    })();
    return () => { cancelled = true; };
  }, [loading, initialTarget, missions, onInitialTargetHandled]);
```

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "feat: GoalsView resolves mission, goal, and checkpoint deep links"
```

---

### Task 4: App routing — pass entity ids through

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes: the props produced by Tasks 1–3; `SearchResult` from `src/db/repositories/search.ts` (`{ entity_type: string; entity_id: number; title: string; snippet: string }`).

- [ ] **Step 1: Write the failing tests**

In `src/App.test.tsx`:

1. Replace the SearchPalette mock:

```tsx
vi.mock("./components/search/SearchPalette", () => ({
  SearchPalette: () => null,
}));
```

with:

```tsx
vi.mock("./components/search/SearchPalette", () => ({
  SearchPalette: ({ onNavigate }: { onNavigate: (result: { entity_type: string; entity_id: number }) => void }) => (
    <div>
      <button type="button" onClick={() => onNavigate({ entity_type: "task", entity_id: 7 })}>
        Search: task result
      </button>
      <button type="button" onClick={() => onNavigate({ entity_type: "project", entity_id: 3 })}>
        Search: project result
      </button>
      <button type="button" onClick={() => onNavigate({ entity_type: "checkpoint", entity_id: 33 })}>
        Search: checkpoint result
      </button>
    </div>
  ),
}));
```

2. Replace the three view mocks:

```tsx
vi.mock("./views/GoalsView", () => ({ GoalsView: () => <div>Goals</div> }));
vi.mock("./views/ProjectsView", () => ({ ProjectsView: () => <div>Projects</div> }));
vi.mock("./views/TasksView", () => ({ TasksView: () => <div>Tasks</div> }));
```

with:

```tsx
vi.mock("./views/GoalsView", () => ({
  GoalsView: ({ initialTarget }: { initialTarget?: { type: string; id: number } | null }) => (
    <div>Goals (target: {initialTarget ? `${initialTarget.type}-${initialTarget.id}` : "none"})</div>
  ),
}));
vi.mock("./views/ProjectsView", () => ({
  ProjectsView: ({ initialProjectId }: { initialProjectId?: number | null }) => (
    <div>Projects (initial: {initialProjectId ?? "none"})</div>
  ),
}));
vi.mock("./views/TasksView", () => ({
  TasksView: ({ initialTaskId }: { initialTaskId?: number | null }) => (
    <div>Tasks (initial: {initialTaskId ?? "none"})</div>
  ),
}));
```

3. At the end of the `describe` block, add:

```tsx
  it("routes search results to the owning view with the entity id", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Search: task result" }));
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search: project result" }));
    expect(screen.getByText("Projects (initial: 3)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search: checkpoint result" }));
    expect(screen.getByText("Goals (target: checkpoint-33)")).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run to verify the new test fails**

```powershell
rtk npx vitest run src/App.test.tsx
```

Expected: the new test FAILS (views receive no pending ids); the existing note-navigation test still passes.

- [ ] **Step 3: Implement in `App.tsx`**

1. Add a type import. Below `import type { SearchResult } from "./db/repositories/search";` add:

```tsx
import type { GoalSearchTarget } from "./views/GoalsView";
```

2. After the line `const [pendingNoteId, setPendingNoteId] = useState<number | null>(null);` add:

```tsx
  const [pendingTaskId, setPendingTaskId] = useState<number | null>(null);
  const [pendingProjectId, setPendingProjectId] = useState<number | null>(null);
  const [pendingGoalTarget, setPendingGoalTarget] = useState<GoalSearchTarget | null>(null);
```

3. After the existing `onInitialNoteHandled` callback:

```tsx
  const onInitialNoteHandled = useCallback(() => {
    setPendingNoteId(null);
  }, []);
```

add:

```tsx
  const onInitialTaskHandled = useCallback(() => setPendingTaskId(null), []);
  const onInitialProjectHandled = useCallback(() => setPendingProjectId(null), []);
  const onInitialGoalTargetHandled = useCallback(() => setPendingGoalTarget(null), []);
```

4. Replace the views map:

```tsx
  const views: Record<ViewId, JSX.Element> = {
    home: <HomeView onOpenNote={onOpenNote} onOpenTasks={() => setActiveView("tasks")} />, goals: <GoalsView />, projects: <ProjectsView />,
    tasks: <TasksView />, notes: <NotesView initialNoteId={pendingNoteId} onInitialNoteHandled={onInitialNoteHandled} />, calendar: <CalendarView />, settings: <SettingsView />,
  };
```

with:

```tsx
  const views: Record<ViewId, JSX.Element> = {
    home: <HomeView onOpenNote={onOpenNote} onOpenTasks={() => setActiveView("tasks")} />,
    goals: <GoalsView initialTarget={pendingGoalTarget} onInitialTargetHandled={onInitialGoalTargetHandled} />,
    projects: <ProjectsView initialProjectId={pendingProjectId} onInitialProjectHandled={onInitialProjectHandled} />,
    tasks: <TasksView initialTaskId={pendingTaskId} onInitialTaskHandled={onInitialTaskHandled} />,
    notes: <NotesView initialNoteId={pendingNoteId} onInitialNoteHandled={onInitialNoteHandled} />,
    calendar: <CalendarView />,
    settings: <SettingsView />,
  };
```

5. Replace the `onNavigate` prop of `<SearchPalette>`:

```tsx
          onNavigate={(result: SearchResult) => {
            // Navigate to the entity — for v1, just switch the view
            if (result.entity_type === "task" || result.entity_type === "checkpoint") setActiveView("tasks");
            else if (result.entity_type === "note") setActiveView("notes");
            else if (result.entity_type === "project") setActiveView("projects");
            else if (result.entity_type === "goal" || result.entity_type === "mission") setActiveView("goals");
          }}
```

with:

```tsx
          onNavigate={(result: SearchResult) => {
            if (result.entity_type === "task") {
              setPendingTaskId(result.entity_id);
              setActiveView("tasks");
            } else if (result.entity_type === "note") {
              setPendingNoteId(result.entity_id);
              setActiveView("notes");
            } else if (result.entity_type === "project") {
              setPendingProjectId(result.entity_id);
              setActiveView("projects");
            } else if (
              result.entity_type === "goal" ||
              result.entity_type === "checkpoint" ||
              result.entity_type === "mission"
            ) {
              setPendingGoalTarget({ type: result.entity_type as GoalSearchTarget["type"], id: result.entity_id });
              setActiveView("goals");
            }
          }}
```

Note the deliberate behavior change: `checkpoint` results now open the Goals view (where checkpoints live), not the Tasks view.

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/App.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/App.tsx src/App.test.tsx
rtk git commit -m "feat: search results open the actual item, not just the view"
```

---

### Task 5: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Report**

List the commits (`rtk git log --oneline -6`) and confirm all four commands pass. Note that notes deep-linking already worked before this plan (via `pendingNoteId`) and was not changed.
