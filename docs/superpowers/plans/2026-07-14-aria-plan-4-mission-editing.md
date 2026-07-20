# Plan 4: Mission Editing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user edit an existing mission (title, description, category). Today missions are create-only: `GoalsView.tsx` has no `editingMission` state, `MissionForm` is rendered without its `initial` prop, and `missionsRepo.updateMission()` has zero callers.

**Architecture:** Mirror the goal-editing pattern that already exists in the same file (`editingGoal` + `BigGoalForm initial={editingGoal}`). `MissionForm` (`src/components/goals/MissionForm.tsx`) **already accepts** `initial?: Mission | null` and pre-fills from it — no changes there. All work is GoalsView wiring: an "Edit Mission" button in the selected-mission header, an `editingMission` state, and an update branch in the save handler.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2 + Testing Library.

This is Plan 4 of a 6-plan series. Independent of the others. Note: Plans 1 and 3 also edit `GoalsView.tsx`/`GoalsView.test.tsx` in different regions; anchors below are chosen so order doesn't matter. **Plan 6 warning:** `updateMission` must NOT be deleted as "unused" — this plan uses it.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`**.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. No Rust commands are needed in this plan.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/views/GoalsView.tsx` | Modify | `editingMission` state, Edit Mission button, update-vs-create save branch. |
| `src/views/GoalsView.test.tsx` | Modify | Cover the edit flow end to end at the view level. |

Deliberately out of scope (YAGNI): mission deletion UI. `deleteMission` stays unused for now.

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

### Task 1: Edit flow in GoalsView

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

**Interfaces:**
- Consumes: `updateMission(id: number, fields: Partial<Mission>): Promise<void>` from `src/db/repositories/missions.ts:24` (already exists); `MissionForm`'s existing `initial?: Mission | null` prop.
- Produces: no new external API — GoalsView keeps its existing props.

- [ ] **Step 1: Write the failing test**

In `src/views/GoalsView.test.tsx`:

1. Make sure the testing-library import includes `fireEvent` and `waitFor`. If the first line is:

```tsx
import { render, screen } from "@testing-library/react";
```

replace it with:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
```

(If Plan 3 already ran, the line already contains `waitFor` — then just add `fireEvent`.)

2. Replace the missions mock factory:

```tsx
vi.mock("../db/repositories/missions", () => ({
  getMissionsWithGoalCount: vi.fn(),
  createMission: vi.fn(),
}));
```

with:

```tsx
vi.mock("../db/repositories/missions", () => ({
  getMissionsWithGoalCount: vi.fn(),
  createMission: vi.fn(),
  updateMission: vi.fn(),
}));
```

3. Replace the MissionForm mock factory:

```tsx
vi.mock("../components/goals/MissionForm", () => ({
  MissionForm: () => <div>Mission form</div>,
}));
```

with:

```tsx
vi.mock("../components/goals/MissionForm", () => ({
  MissionForm: ({
    initial,
    onSave,
  }: {
    initial?: { title: string } | null;
    onSave: (data: { title: string; description: string; category: string }) => void;
  }) => (
    <div>
      <p>Mission form: {initial ? `editing ${initial.title}` : "new"}</p>
      <button
        type="button"
        onClick={() => onSave({ title: "Renamed", description: "", category: "Health" })}
      >
        Save mission form
      </button>
    </div>
  ),
}));
```

4. At the end of the `describe` block, add:

```tsx
  it("edits the selected mission through the mission form", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /Edit Mission/ }));
    expect(screen.getByText("Mission form: editing Health")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() =>
      expect(vi.mocked(missionsRepo.updateMission)).toHaveBeenCalledWith(1, {
        title: "Renamed",
        description: "",
        category: "Health",
      }),
    );
    expect(vi.mocked(missionsRepo.createMission)).not.toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeInTheDocument();
  });

  it("keeps New Mission in create mode", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    expect(screen.getByText("Mission form: new")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() => expect(vi.mocked(missionsRepo.createMission)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(missionsRepo.updateMission)).not.toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run to verify the new tests fail**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
```

Expected: the edit test FAILS — there is no "Edit Mission" button yet. Existing tests still pass.

- [ ] **Step 3: Implement in `GoalsView.tsx`**

1. Add `Pencil` to the lucide import. Replace:

```tsx
import { Plus, X, Target } from "lucide-react";
```

with:

```tsx
import { Plus, X, Target, Pencil } from "lucide-react";
```

2. Add the editing state. After the line `const [showMissionForm, setShowMissionForm] = useState(false);` add:

```tsx
  const [editingMission, setEditingMission] = useState<Mission | null>(null);
```

3. Replace the save handler:

```tsx
  const handleSaveMission = async (data: MissionFormData) => {
    await missionsRepo.createMission(data);
    setShowMissionForm(false);
    loadMissions();
  };
```

with:

```tsx
  const handleSaveMission = async (data: MissionFormData) => {
    if (editingMission) {
      await missionsRepo.updateMission(editingMission.id, data);
      if (selectedMission?.id === editingMission.id) {
        setSelectedMission({ ...selectedMission, ...data });
      }
    } else {
      await missionsRepo.createMission(data);
    }
    setShowMissionForm(false);
    setEditingMission(null);
    loadMissions();
  };
```

4. Make the "New Mission" button explicitly enter create mode. Replace:

```tsx
        <Button onClick={() => setShowMissionForm(true)}>
          <Plus size={16} strokeWidth={1.5} /> New Mission
        </Button>
```

with:

```tsx
        <Button onClick={() => { setEditingMission(null); setShowMissionForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Mission
        </Button>
```

5. Add the Edit Mission button next to "New Goal" in the selected-mission header. Replace:

```tsx
              <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                <Plus size={14} strokeWidth={1.5} /> New Goal
              </Button>
```

with:

```tsx
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => { setEditingMission(selectedMission); setShowMissionForm(true); }}
                >
                  <Pencil size={14} strokeWidth={1.5} /> Edit Mission
                </Button>
                <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                  <Plus size={14} strokeWidth={1.5} /> New Goal
                </Button>
              </div>
```

6. Wire the form card. Replace:

```tsx
          {showMissionForm && (
            <Card variant="elevated" className="motion-inline-form-enter">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg text-text">New Mission</h3>
                <button onClick={() => setShowMissionForm(false)} className="text-text-tertiary hover:text-text"><X size={18} /></button>
              </div>
              <MissionForm onSave={handleSaveMission} onCancel={() => setShowMissionForm(false)} />
            </Card>
          )}
```

with:

```tsx
          {showMissionForm && (
            <Card variant="elevated" className="motion-inline-form-enter">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg text-text">{editingMission ? "Edit Mission" : "New Mission"}</h3>
                <button onClick={() => { setShowMissionForm(false); setEditingMission(null); }} className="text-text-tertiary hover:text-text"><X size={18} /></button>
              </div>
              <MissionForm
                key={editingMission?.id ?? "new"}
                initial={editingMission}
                onSave={handleSaveMission}
                onCancel={() => { setShowMissionForm(false); setEditingMission(null); }}
              />
            </Card>
          )}
```

The `key` forces a remount when switching between "new" and a specific mission, so `MissionForm`'s internal `useState(initial?.title ?? "")` re-initializes instead of keeping stale text.

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: all pass.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "feat: edit an existing mission from the Goals view"
```

---

### Task 2: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Report**

List the commit (`rtk git log --oneline -3`) and confirm all four commands pass.
