# Plan 2: Quiet Close Pattern Rollout

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Plan ID:** Plan 2 of 3 (in the Button Affordance Hardening series). **Requires Plan 1 to be completed first** (it depends on the `IconButton` primitive created there).

**Goal:** Replace every bare icon-only close/exit button (`<button><X /></button>` with no `aria-label` and no focus ring) across the app with the accessible `IconButton` primitive from Plan 1. This fixes the P1 (missing `aria-label`) and P2 (missing focus ring) audit findings for close buttons.

**Architecture:**
- Each bare `<button onClick={...}><X size={...} /></button>` becomes `<IconButton label="..." onClick={...} icon={<X size={...} />} />`.
- For **destructive removals** (e.g. MissionsStep remove-mission), use `variant="danger"`.
- For **non-destructive close/dismiss**, use the default `variant="ghost"`.
- The form footer `Cancel` + `Save` text buttons stay untouched — they are a standard form pair and already accessible.
- `ProjectDetail`'s back arrow (`ArrowLeft` icon) is not an `<X>` close button but should still get an `aria-label` if missing.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, the `IconButton` from `src/components/ui/IconButton.tsx` (Plan 1), Vitest for tests.

**Project context (for the executing model):**
- All commands must be prefixed with `rtk` (e.g., `rtk npm run test:run`, `rtk git add`).
- `IconButton` is imported from `../ui/IconButton` (or `../../ui/IconButton` for deeper paths — see per-task imports).
- Each task is one file. Each task ends with a commit. Read the file first before editing to confirm line numbers.

---

## File Structure

| Action | Path | Change |
|---|---|---|
| Modify | `src/components/goals/rituals/WantsReview.tsx:46` | Replace bare `<X>` close button with `IconButton` `label="Close"`. |
| Modify | `src/components/goals/rituals/AnnualReview.tsx:34` | Replace bare `<X>` close button with `IconButton` `label="Close"`. |
| Modify | `src/components/goals/rituals/MonthlyCheckIn.tsx:46` | Replace bare `<X>` close button with `IconButton` `label="Close"`. |
| Modify | `src/views/GoalsView.tsx:191` | Replace bare `<X>` close for mission form with `IconButton` `label="Close mission form"`. |
| Modify | `src/views/GoalsView.tsx:206` | Replace bare `<X>` close for goal form with `IconButton` `label="Close goal form"`. |
| Modify | `src/views/NotesView.tsx:133` | Replace bare `<X>` close with `IconButton` `label="Close note"`. |
| Modify | `src/views/ProjectsView.tsx:84` | Replace bare `<X>` close with `IconButton` `label="Close project form"`. |
| Modify | `src/views/TasksView.tsx:176` | Replace bare `<X>` close with `IconButton` `label="Close task form"`. |
| Modify | `src/components/onboarding/steps/MissionsStep.tsx:44` | Replace bare `<X>` remove with `IconButton variant="danger" label="Remove mission"`. |
| Modify | `src/components/goals/GuidancePanel.tsx:26` | Replace bare `<X>` close with `IconButton label="Dismiss"`. |
| Modify | `src/components/projects/ProjectDetail.tsx` | Add `aria-label="Back"` to the `ArrowLeft` back button (read first to confirm exact location). |

---

### Task 1: Replace ritual close buttons (WantsReview, AnnualReview, MonthlyCheckIn)

**Files:**
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/components/goals/rituals/AnnualReview.tsx`
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx`

- [ ] **Step 1: Read all three files**

Open and read these files in full:
- `src/components/goals/rituals/WantsReview.tsx`
- `src/components/goals/rituals/AnnualReview.tsx`
- `src/components/goals/rituals/MonthlyCheckIn.tsx`

Each file has a line like:
```tsx
<button onClick={onCancel} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```

- [ ] **Step 2: Update WantsReview.tsx**

In `src/components/goals/rituals/WantsReview.tsx`, make two changes:

**Change A** — add the `IconButton` import (place it next to the existing `Button` import):
```tsx
import { IconButton } from "../../ui/IconButton";
```

**Change B** — replace the bare close button line (the one that looks like `<button onClick={onCancel} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>`) with:
```tsx
        <IconButton label="Close" onClick={onCancel} icon={<X size={18} />} />
```

- [ ] **Step 3: Update AnnualReview.tsx**

In `src/components/goals/rituals/AnnualReview.tsx`, make the same two changes:

**Change A** — add the import:
```tsx
import { IconButton } from "../../ui/IconButton";
```

**Change B** — replace the bare close button:
```tsx
        <IconButton label="Close" onClick={onCancel} icon={<X size={18} />} />
```

- [ ] **Step 4: Update MonthlyCheckIn.tsx**

In `src/components/goals/rituals/MonthlyCheckIn.tsx`, make the same two changes:

**Change A** — add the import:
```tsx
import { IconButton } from "../../ui/IconButton";
```

**Change B** — replace the bare close button:
```tsx
        <IconButton label="Close" onClick={onCancel} icon={<X size={18} />} />
```

- [ ] **Step 5: Run ritual-related tests**

Run:
```
rtk npx vitest run src/components/goals/rituals/
```
Expected: All existing ritual tests PASS. If any test asserted the old bare button by class (e.g., `toHaveClass("text-text-tertiary")`), update it to assert the `IconButton` by role and label instead: `screen.getByRole("button", { name: "Close" })`.

- [ ] **Step 6: Commit**

```
rtk git add src/components/goals/rituals/WantsReview.tsx src/components/goals/rituals/AnnualReview.tsx src/components/goals/rituals/MonthlyCheckIn.tsx
rtk git commit -m "feat(rituals): replace bare close buttons with IconButton"
```

---

### Task 2: Replace close buttons in form views (GoalsView, NotesView, ProjectsView, TasksView)

**Files:**
- Modify: `src/views/GoalsView.tsx` (two close buttons: lines ~191 and ~206)
- Modify: `src/views/NotesView.tsx` (line ~133)
- Modify: `src/views/ProjectsView.tsx` (line ~84)
- Modify: `src/views/TasksView.tsx` (line ~176)

- [ ] **Step 1: Read all four files**

Open and read these files in full. Locate each bare close button by searching for `<X size={18} />` (or `<X size=.../>`) inside a bare `<button>` element. Each one is paired with an `onCancel` or a state-setter callback.

- [ ] **Step 2: Update GoalsView.tsx**

In `src/views/GoalsView.tsx`, make three changes:

**Change A** — add the `IconButton` import (place it next to existing UI imports):
```tsx
import { IconButton } from "../components/ui/IconButton";
```

**Change B** — replace the first bare close button (mission form close, near line 191). It currently looks like:
```tsx
<button onClick={() => { setShowMissionForm(false); setEditingMission(null); }} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```
Replace with:
```tsx
<IconButton label="Close mission form" onClick={() => { setShowMissionForm(false); setEditingMission(null); }} icon={<X size={18} />} />
```

**Change C** — replace the second bare close button (goal form close, near line 206). It currently looks like:
```tsx
<button onClick={() => { setShowGoalForm(false); setEditingGoal(null); }} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```
Replace with:
```tsx
<IconButton label="Close goal form" onClick={() => { setShowGoalForm(false); setEditingGoal(null); }} icon={<X size={18} />} />
```

- [ ] **Step 3: Update NotesView.tsx**

In `src/views/NotesView.tsx`, make two changes:

**Change A** — add the import:
```tsx
import { IconButton } from "../components/ui/IconButton";
```

**Change B** — replace the bare close button (near line 133). It currently looks like:
```tsx
<button onClick={...} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```
Replace with:
```tsx
<IconButton label="Close note" onClick={...} icon={<X size={18} />} />
```
Preserve the existing `onClick` handler exactly — do not change its behavior.

- [ ] **Step 4: Update ProjectsView.tsx**

In `src/views/ProjectsView.tsx`, make two changes:

**Change A** — add the import:
```tsx
import { IconButton } from "../components/ui/IconButton";
```

**Change B** — replace the bare close button (near line 84). It currently looks like:
```tsx
<button onClick={...} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```
Replace with:
```tsx
<IconButton label="Close project form" onClick={...} icon={<X size={18} />} />
```
Preserve the existing `onClick` handler exactly.

- [ ] **Step 5: Update TasksView.tsx**

In `src/views/TasksView.tsx`, make two changes:

**Change A** — add the import:
```tsx
import { IconButton } from "../components/ui/IconButton";
```

**Change B** — replace the bare close button (near line 176). It currently looks like:
```tsx
<button onClick={...} className="text-text-tertiary hover:text-text pressable"><X size={18} /></button>
```
Replace with:
```tsx
<IconButton label="Close task form" onClick={...} icon={<X size={18} />} />
```
Preserve the existing `onClick` handler exactly.

- [ ] **Step 6: Run view-related tests**

Run:
```
rtk npx vitest run src/views/
```
Expected: All existing view tests PASS. If any test asserted the old bare button by class, update it to assert via `screen.getByRole("button", { name: "Close ..." })`.

- [ ] **Step 7: Commit**

```
rtk git add src/views/GoalsView.tsx src/views/NotesView.tsx src/views/ProjectsView.tsx src/views/TasksView.tsx
rtk git commit -m "feat(views): replace bare close buttons with IconButton"
```

---

### Task 3: Replace MissionsStep remove + GuidancePanel close

**Files:**
- Modify: `src/components/onboarding/steps/MissionsStep.tsx` (line ~44)
- Modify: `src/components/goals/GuidancePanel.tsx` (line ~26)

- [ ] **Step 1: Read both files**

Open and read:
- `src/components/onboarding/steps/MissionsStep.tsx`
- `src/components/goals/GuidancePanel.tsx`

- [ ] **Step 2: Update MissionsStep.tsx**

This file has a bare remove-mission button that is **destructive** (it removes a mission from the onboarding list), so it uses `variant="danger"`.

**Change A** — add the import:
```tsx
import { IconButton } from "../../../components/ui/IconButton";
```

**Change B** — replace the bare remove button. It currently looks like:
```tsx
<button onClick={() => removeMission(i)} className="text-text-tertiary hover:text-text"><X size={14} /></button>
```
Replace with:
```tsx
<IconButton variant="danger" label="Remove mission" onClick={() => removeMission(i)} icon={<X size={14} />} />
```

- [ ] **Step 3: Update GuidancePanel.tsx**

This file has a bare dismiss button that is non-destructive.

**Change A** — add the import:
```tsx
import { IconButton } from "../ui/IconButton";
```

**Change B** — replace the bare close button (near line 26). It currently looks like:
```tsx
<button onClick={onDismiss} className="text-text-tertiary hover:text-text"><X size={14} /></button>
```
(Exact label may vary — confirm by reading the file.)

Replace with:
```tsx
<IconButton label="Dismiss" onClick={onDismiss} icon={<X size={14} />} />
```
Preserve the existing callback prop name (it might be `onDismiss`, `onClose`, or similar — read the file to confirm).

- [ ] **Step 4: Run affected tests**

Run:
```
rtk npx vitest run src/components/onboarding/ src/components/goals/GuidancePanel
```
If no test file exists for GuidancePanel, skip that part. Expected: All existing tests PASS. If any test asserted the old bare button, update it to assert via `screen.getByRole("button", { name: "..." })`.

- [ ] **Step 5: Commit**

```
rtk git add src/components/onboarding/steps/MissionsStep.tsx src/components/goals/GuidancePanel.tsx
rtk git commit -m "feat(onboarding,guidance): replace bare X buttons with IconButton"
```

---

### Task 4: Add aria-label to ProjectDetail back button

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx`

- [ ] **Step 1: Read ProjectDetail.tsx**

Open and read the file. Locate the back button — it uses `ArrowLeft` from `lucide-react` and calls `onBack` on click. Confirm its exact location.

- [ ] **Step 2: Add aria-label**

The back button currently looks like:
```tsx
<Button onClick={onBack}>
  <ArrowLeft size={18} /> Back
</Button>
```
or similar (may be a bare `<button>` or `Button`). Read the file to see the exact structure.

If the back button is a `Button` (text + icon), it already has a text label ("Back") and is accessible — no change needed. Skip to Step 4.

If the back button is a bare `<button>` with only the `ArrowLeft` icon and **no text label**, add `aria-label="Back"`:
```tsx
<button onClick={onBack} aria-label="Back" className="...">
```

Decision: only modify if the button lacks an accessible name. If it already has visible text "Back", leave it alone.

- [ ] **Step 3: Run tests**

Run:
```
rtk npx vitest run src/components/projects/
```
Expected: All existing tests PASS.

- [ ] **Step 4: Commit**

Only commit if you made a change in Step 2:
```
rtk git add src/components/projects/ProjectDetail.tsx
rtk git commit -m "fix(projects): add aria-label to back button"
```
If no change was needed, skip this step.

---

### Task 5: Final verification for Plan 2

- [ ] **Step 1: Run all tests**

Run:
```
rtk npm run test:run
```
Expected: All tests pass. If any test fails because it asserted the old bare button classes (e.g., `toHaveClass("text-text-tertiary")`), update that test to assert the `IconButton` via its role and label instead.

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
rtk git commit -m "fix(button-affordance-plan-2): address verification issues"
```
If no fixups, skip.

**Plan 2 is complete.** Proceed to Plan 3 (`2026-07-15-button-affordance-plan-3-destructive-escape.md`).
