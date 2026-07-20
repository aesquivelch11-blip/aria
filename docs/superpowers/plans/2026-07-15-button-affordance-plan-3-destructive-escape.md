# Plan 3: Destructive + Escape Hardening

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Plan ID:** Plan 3 of 3 (in the Button Affordance Hardening series). **Requires Plans 1 and 2 to be completed first.** Plan 3 depends on:
- `IconButton` from Plan 1 (for `AntiGoalList`'s delete button)
- `ConfirmDialog` from Plan 1 (for the confirm-before-delete flow)
- `useEscapeKey` from Plan 1 (for Esc-to-dismiss on forms)
- `IconButton` already being wired up everywhere (Plan 2), so this plan doesn't duplicate that work.

**Goal:**
1. Wire the only existing destructive delete (`AntiGoalList`) through the new `IconButton variant="danger"` + `ConfirmDialog` pattern, so that a user cannot delete an anti-goal without explicit confirmation.
2. Apply the `useEscapeKey` hook to every inline form and ritual panel so that pressing Escape dismisses the form/panel by calling its existing `onCancel` callback.

**Architecture:**
- `AntiGoalList` gains a `confirmingId: number | null` state. Clicking the delete `IconButton` sets `confirmingId`; the `ConfirmDialog` renders when `confirmingId !== null`; confirming calls `deleteAntiGoal` then clears the state; cancelling clears the state.
- Each form/ritual calls `useEscapeKey(onCancel)` once at the top of its component body. The hook is already implemented (Plan 1).

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, Vitest.

**Project context (for the executing model):**
- All commands must be prefixed with `rtk`.
- Forms in this codebase all have an `onCancel: () => void` prop already. The `useEscapeKey(onCancel)` call wires the existing prop.
- `AntiGoalList.tsx` currently has NO test file — one is created in this plan.
- `AntiGoalList.tsx` imports from `../../db/repositories/anti_goals` and uses `antiGoalsRepo.deleteAntiGoal(id)`. The new test will mock that module.

---

## File Structure

| Action | Path | Change |
|---|---|---|
| Modify | `src/components/goals/AntiGoalList.tsx` | Add `confirmingId` state + `ConfirmDialog` + `IconButton` for delete. |
| Create | `src/components/goals/AntiGoalList.test.tsx` | New test file covering confirm-required delete. |
| Modify | `src/components/goals/BigGoalForm.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/MissionForm.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/DailySystemForm.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/CheckpointForm.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/tasks/TaskForm.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/rituals/WantsReview.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/rituals/AnnualReview.tsx` | Add `useEscapeKey(onCancel)`. |
| Modify | `src/components/goals/rituals/MonthlyCheckIn.tsx` | Add `useEscapeKey(onCancel)`. |

---

### Task 1: Wire AntiGoalList delete through ConfirmDialog + IconButton

**Files:**
- Modify: `src/components/goals/AntiGoalList.tsx`
- Create: `src/components/goals/AntiGoalList.test.tsx`

- [ ] **Step 1: Read `AntiGoalList.tsx`**

Open and read `src/components/goals/AntiGoalList.tsx` in full. Note:
- The current `handleDelete` at line 38-41 calls `deleteAntiGoal` immediately — this must become a two-step flow (click → confirm → delete).
- The current delete button is at line 58-60 (the bare `<button>` with `<X size={14} />`) — **Plan 2 did NOT touch this file**, so it's still the old bare button.

- [ ] **Step 2: Write the failing test**

Create `src/components/goals/AntiGoalList.test.tsx` with this content:

```tsx
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { AntiGoalList } from "./AntiGoalList";

vi.mock("../../db/repositories/anti_goals", () => ({
  getAntiGoalsByBigGoal: vi.fn().mockResolvedValue([
    { id: 1, title: "Never work weekends" },
    { id: 2, title: "Never skip exercise" },
  ]),
  createAntiGoal: vi.fn().mockResolvedValue(undefined),
  deleteAntiGoal: vi.fn().mockResolvedValue(undefined),
}));

describe("AntiGoalList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a labeled delete IconButton for each anti-goal", async () => {
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete anti-goal",
    });
    expect(deleteButtons).toHaveLength(2);
  });

  it("does not delete immediately when the delete IconButton is clicked", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete anti-goal",
    });
    fireEvent.click(deleteButtons[0]);
    expect(antiGoalsRepo.deleteAntiGoal).not.toHaveBeenCalled();
  });

  it("shows a ConfirmDialog after clicking delete", async () => {
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete anti-goal",
    });
    fireEvent.click(deleteButtons[0]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("deletes only after the user confirms", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete anti-goal",
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(antiGoalsRepo.deleteAntiGoal).toHaveBeenCalledWith(1)
    );
  });

  it("does not delete if the user cancels", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: "Delete anti-goal",
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(antiGoalsRepo.deleteAntiGoal).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run the test, expect failure**

Run:
```
rtk npx vitest run src/components/goals/AntiGoalList.test.tsx
```
Expected: FAIL — multiple tests fail because:
- "renders a labeled delete IconButton": fails (old bare button has no aria-label).
- "does not delete immediately": fails (current code deletes immediately).
- "shows a ConfirmDialog": fails (no dialog renders).
- "deletes only after the user confirms": fails (no confirm flow).
- "does not delete if the user cancels": may pass vacuously since no delete happens.

- [ ] **Step 4: Update AntiGoalList.tsx to use ConfirmDialog + IconButton**

In `src/components/goals/AntiGoalList.tsx`, make these changes:

**Change A** — add imports (place them next to existing imports):
```tsx
import { IconButton } from "../ui/IconButton";
import { ConfirmDialog } from "../ui/ConfirmDialog";
```

**Change B** — add `confirmingId` state inside `AntiGoalList` component. Find the existing `useState` block:
```tsx
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
```
Add a new line after it:
```tsx
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
```

**Change C** — replace the old `handleDelete` (lines 38-41) with two new handlers:
Replace:
```tsx
  const handleDelete = async (id: number) => {
    await antiGoalsRepo.deleteAntiGoal(id);
    load();
  };
```
With:
```tsx
  const handleDeleteClick = (id: number) => {
    setConfirmingId(id);
  };

  const handleDeleteConfirm = async () => {
    if (confirmingId !== null) {
      await antiGoalsRepo.deleteAntiGoal(confirmingId);
      setConfirmingId(null);
      load();
    }
  };

  const handleDeleteCancel = () => {
    setConfirmingId(null);
  };
```

**Change D** — replace the bare delete button inside the `antiGoals.map` (currently the `<button>` with `<X size={14} />`). Find:
```tsx
          <button onClick={() => handleDelete(ag.id)} className="text-text-tertiary hover:text-accent">
            <X size={14} />
          </button>
```
Replace with:
```tsx
          <IconButton
            variant="danger"
            label="Delete anti-goal"
            onClick={() => handleDeleteClick(ag.id)}
            icon={<X size={14} />}
          />
```

**Change E** — render the `ConfirmDialog` at the bottom of the returned JSX, just before the closing `</div>`. Find the final `</div>` of the component and place the dialog immediately before it:
```tsx
      <ConfirmDialog
        open={confirmingId !== null}
        title="Delete this anti-goal?"
        message="This cannot be undone."
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
      />
    </div>
  );
}
```

- [ ] **Step 5: Run the AntiGoalList test, expect pass**

Run:
```
rtk npx vitest run src/components/goals/AntiGoalList.test.tsx
```
Expected: All 5 tests PASS.

- [ ] **Step 6: Commit**

```
rtk git add src/components/goals/AntiGoalList.tsx src/components/goals/AntiGoalList.test.tsx
rtk git commit -m "feat(goals): AntiGoalList delete requires confirm via ConfirmDialog"
```

---

### Task 2: Add `useEscapeKey` to `BigGoalForm`

**Files:**
- Modify: `src/components/goals/BigGoalForm.tsx`

- [ ] **Step 1: Read `BigGoalForm.tsx`**

Open and read the file. Note the `onCancel: () => void` prop and the existing component body.

- [ ] **Step 2: Add the import**

Add this import at the top of the file (with the other imports):
```tsx
import { useEscapeKey } from "../../lib/useEscapeKey";
```

- [ ] **Step 3: Add the hook call**

Inside the `BigGoalForm` function body, add this line near the top (after the existing `useState` declarations):
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Run tests**

Run:
```
rtk npx vitest run src/components/goals/
```
Expected: All existing tests PASS. (No test file specifically targets BigGoalForm, but other goal tests should still work.)

- [ ] **Step 5: Commit**

```
rtk git add src/components/goals/BigGoalForm.tsx
rtk git commit -m "feat(goals): BigGoalForm closes on Escape"
```

---

### Task 3: Add `useEscapeKey` to `MissionForm`

**Files:**
- Modify: `src/components/goals/MissionForm.tsx`

- [ ] **Step 1: Read `MissionForm.tsx`**

Open and read the file. Note the `onCancel: () => void` prop.

- [ ] **Step 2: Add the import**

```tsx
import { useEscapeKey } from "../../lib/useEscapeKey";
```

- [ ] **Step 3: Add the hook call**

Inside the `MissionForm` function body, after the `useState` declarations:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Run tests**

Run:
```
rtk npx vitest run src/components/goals/
```
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/components/goals/MissionForm.tsx
rtk git commit -m "feat(goals): MissionForm closes on Escape"
```

---

### Task 4: Add `useEscapeKey` to `DailySystemForm`

**Files:**
- Modify: `src/components/goals/DailySystemForm.tsx`

- [ ] **Step 1: Read `DailySystemForm.tsx`**

Open and read the file. Note the `onCancel: () => void` prop.

- [ ] **Step 2: Add the import**

```tsx
import { useEscapeKey } from "../../lib/useEscapeKey";
```

- [ ] **Step 3: Add the hook call**

Inside the `DailySystemForm` function body, after the `useState` declarations:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Run tests**

Run:
```
rtk npx vitest run src/components/goals/
```
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/components/goals/DailySystemForm.tsx
rtk git commit -m "feat(goals): DailySystemForm closes on Escape"
```

---

### Task 5: Add `useEscapeKey` to `CheckpointForm`

**Files:**
- Modify: `src/components/goals/CheckpointForm.tsx`

- [ ] **Step 1: Read `CheckpointForm.tsx`**

Open and read the file. Note the `onCancel: () => void` prop.

- [ ] **Step 2: Add the import**

```tsx
import { useEscapeKey } from "../../lib/useEscapeKey";
```

- [ ] **Step 3: Add the hook call**

Inside the `CheckpointForm` function body, after the `useState` declarations:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Run tests**

Run:
```
rtk npx vitest run src/components/goals/
```
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/components/goals/CheckpointForm.tsx
rtk git commit -m "feat(goals): CheckpointForm closes on Escape"
```

---

### Task 6: Add `useEscapeKey` to `TaskForm`

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx`

- [ ] **Step 1: Read `TaskForm.tsx`**

Open and read the file. Note the `onCancel: () => void` prop.

- [ ] **Step 2: Add the import**

```tsx
import { useEscapeKey } from "../../lib/useEscapeKey";
```

- [ ] **Step 3: Add the hook call**

Inside the `TaskForm` function body, after the `useState` declarations:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Run tests**

Run:
```
rtk npx vitest run src/components/tasks/
```
Expected: All existing tests PASS, including `TaskForm.test.tsx`.

- [ ] **Step 5: Commit**

```
rtk git add src/components/tasks/TaskForm.tsx
rtk git commit -m "feat(tasks): TaskForm closes on Escape"
```

---

### Task 7: Add `useEscapeKey` to the three rituals

**Files:**
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/components/goals/rituals/AnnualReview.tsx`
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx`

Note: Plan 2 already added `IconButton` imports to these files. This task only adds the `useEscapeKey` import and hook call.

- [ ] **Step 1: Read all three files**

Open and read the three ritual files. Each has an `onCancel: () => void` prop.

- [ ] **Step 2: Update WantsReview.tsx**

**Change A** — add the import:
```tsx
import { useEscapeKey } from "../../../lib/useEscapeKey";
```

**Change B** — add the hook call inside the `WantsReview` function body, near the top (after any existing `useState` or before the `return`):
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 3: Update AnnualReview.tsx**

**Change A** — add the import:
```tsx
import { useEscapeKey } from "../../../lib/useEscapeKey";
```

**Change B** — add the hook call inside the `AnnualReview` function body:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 4: Update MonthlyCheckIn.tsx**

**Change A** — add the import:
```tsx
import { useEscapeKey } from "../../../lib/useEscapeKey";
```

**Change B** — add the hook call inside the `MonthlyCheckIn` function body:
```tsx
  useEscapeKey(onCancel);
```

- [ ] **Step 5: Run tests**

Run:
```
rtk npx vitest run src/components/goals/rituals/
```
Expected: All existing ritual tests PASS.

- [ ] **Step 6: Commit**

```
rtk git add src/components/goals/rituals/WantsReview.tsx src/components/goals/rituals/AnnualReview.tsx src/components/goals/rituals/MonthlyCheckIn.tsx
rtk git commit -m "feat(rituals): close on Escape"
```

---

### Task 8: Final verification for Plan 3

- [ ] **Step 1: Run all tests**

Run:
```
rtk npm run test:run
```
Expected: All tests pass. If any test fails:
- Check that the `useEscapeKey` import path is correct for each file.
- Check that the `onCancel` prop is in scope where the hook is called.
- Check that `ConfirmDialog` is correctly rendering the dialog with `role="dialog"`.

- [ ] **Step 2: Run the production build**

Run:
```
rtk npm run build
```
Expected: Build succeeds. Pre-existing warnings (dynamic `googleAuth` import, chunk size, `jsdom` canvas mock stderr) are unrelated — ignore them.

- [ ] **Step 3: Commit any fixups**

If Step 1 or Step 2 required changes, commit:
```
rtk git add -A
rtk git commit -m "fix(button-affordance-plan-3): address verification issues"
```
If no fixups needed, skip.

**Plan 3 is complete. All three plans are now done.**

**Summary of what was delivered across all three plans:**
- `Button` has a `danger` variant.
- `IconButton` (required `label` → `aria-label`, focus ring, `ghost`/`danger` variants) is used for every close/exit/remove button across the app.
- `ConfirmDialog` (accessible, calm, Esc-cancelable, backdrop-cancelable) is wired to the only destructive delete (`AntiGoalList`).
- `useEscapeKey` provides Esc-to-dismiss on all inline forms and ritual panels.
- All new behavior is covered by tests; all existing tests pass.
