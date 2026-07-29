# Layout Relayout — Plan 1: Foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish shared layout primitives (AnimatedInlineForm promotion, consistent EmptyState usage) that Plans 2 and 4 depend on.

**Architecture:** Two targeted changes to existing views — swap bare `InlineForm` for `AnimatedInlineForm` in Goals and Projects, and replace a raw `<p>` empty state in Goals with the `EmptyState` component. Both changes use existing code; no new files or abstractions.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest

## Global Constraints

- Bricolage Grotesque + Crimson Pro font system unchanged
- Sage-mist accent (`--accent: #9fc0ad` dark / `#4a6b5c` light) unchanged
- Motion durations: `120ms` (fast), `180ms` (base), `220ms` (slow) unchanged
- Spacing rhythm: 4/16/36 multiples unchanged
- Component library (Card, Button, EmptyState, etc.) unchanged
- `prefers-reduced-motion` must be respected

---

## File Structure

| File | Responsibility | Action |
|------|---------------|--------|
| `src/views/GoalsView.tsx` | Goals screen with mission/goal CRUD | Modify: swap InlineForm → AnimatedInlineForm, replace raw `<p>` empty state → EmptyState |
| `src/views/ProjectsView.tsx` | Projects screen with project CRUD | Modify: swap InlineForm → AnimatedInlineForm |

No files created. No new tests needed — these are visual/layout changes to existing components with existing test coverage (`src/views/GoalsView.test.tsx`, `src/views/ProjectsView.test.tsx`).

---

### Task 1: Swap InlineForm → AnimatedInlineForm in GoalsView

**Files:**
- Modify: `src/views/GoalsView.tsx`

**Interfaces:**
- Consumes: `AnimatedInlineForm` from `src/components/ui/InlineForm.tsx` (same import path, already exported)
- Produces: GoalsView now uses animated form insertion — Plans 2 and 4 can depend on consistent form behavior

- [ ] **Step 1: Read the current GoalsView imports and InlineForm usage**

Read `src/views/GoalsView.tsx`. Identify:
- Line 22: import of `InlineForm` from `../components/ui/InlineForm`
- Lines 403–446: mission form using `<InlineForm>`
- Lines 448–484: goal form using `<InlineForm>`

- [ ] **Step 2: Add AnimatedInlineForm to the import**

Change line 22 from:
```tsx
import { InlineForm } from "../components/ui/InlineForm";
```
to:
```tsx
import { AnimatedInlineForm, InlineForm } from "../components/ui/InlineForm";
```

Keep `InlineForm` imported — it's still used inside `AnimatedInlineForm` internally, but we also need it for the `headerAction` prop pattern. Actually, check: `AnimatedInlineForm` accepts `title`, `closeLabel`, `onClose`, and `children`. It does NOT accept `headerAction`. So we need to keep using `InlineForm` directly for forms that have `headerAction`.

**Decision:** Only the mission form (lines 403–446) has `headerAction` (the delete button). The goal form (lines 448–484) also has `headerAction`. Both forms use `headerAction`.

**Revised approach:** Check `AnimatedInlineForm`'s interface to see if it forwards `headerAction`.

Read `src/components/ui/InlineForm.tsx` and find the `AnimatedInlineForm` component definition. Check its props interface.

- [ ] **Step 3: Check AnimatedInlineForm's prop interface**

Read `src/components/ui/InlineForm.tsx`. Find `AnimatedInlineForm`. Check if it accepts and forwards `headerAction` to `InlineForm`.

If `AnimatedInlineForm` does NOT accept `headerAction`, then:
- Option A: Add `headerAction` prop to `AnimatedInlineForm` and forward it
- Option B: Only wrap the form body in animation, keep `InlineForm` for the header

**If AnimatedInlineForm does not accept `headerAction`:**

In `src/components/ui/InlineForm.tsx`, find `AnimatedInlineForm` and add `headerAction` to its props:

```tsx
// Find the AnimatedInlineForm interface and add:
headerAction?: React.ReactNode;
```

Then forward it to the inner `<InlineForm>`:
```tsx
<InlineForm title={title} closeLabel={closeLabel} onClose={onClose} headerAction={headerAction}>
  {children}
</InlineForm>
```

- [ ] **Step 4: Replace mission form InlineForm with AnimatedInlineForm**

In `src/views/GoalsView.tsx`, change the mission form block (around lines 403–446). Replace:
```tsx
{showMissionForm && (
  <InlineForm
    title={editingMission ? "Edit Mission" : "New Mission"}
    closeLabel="Close mission form"
    onClose={() => {
      setShowMissionForm(false);
      setEditingMission(null);
    }}
    headerAction={...}
  >
    <MissionForm ... />
  </InlineForm>
)}
```
with:
```tsx
<AnimatedInlineForm
  show={showMissionForm}
  title={editingMission ? "Edit Mission" : "New Mission"}
  closeLabel="Close mission form"
  onClose={() => {
    setShowMissionForm(false);
    setEditingMission(null);
  }}
  headerAction={...}
>
  <MissionForm ... />
</AnimatedInlineForm>
```

Note the key differences:
- `show` prop replaces the `{showMissionForm && (...)}` conditional
- Component name changes from `InlineForm` to `AnimatedInlineForm`
- All other props (`title`, `closeLabel`, `onClose`, `headerAction`, `children`) stay the same

- [ ] **Step 5: Replace goal form InlineForm with AnimatedInlineForm**

In `src/views/GoalsView.tsx`, change the goal form block (around lines 448–484). Same pattern as Step 4:

Replace `{showGoalForm && (<InlineForm ...>...)}` with `<AnimatedInlineForm show={showGoalForm} ...>...</AnimatedInlineForm>`.

- [ ] **Step 6: Remove unused InlineForm import if possible**

Check if `InlineForm` is still used directly anywhere in GoalsView after the swaps. If not, remove it from the import. Keep `AnimatedInlineForm`.

If `InlineForm` is no longer used in GoalsView, change the import to:
```tsx
import { AnimatedInlineForm } from "../components/ui/InlineForm";
```

- [ ] **Step 7: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS (no type errors)

- [ ] **Step 8: Run existing GoalsView tests**

Run: `npx vitest run src/views/GoalsView.test.tsx`
Expected: PASS (existing tests still pass; form behavior is the same, just animated)

- [ ] **Step 9: Run lint**

Run: `npx biome lint src/views/GoalsView.tsx`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add src/views/GoalsView.tsx src/components/ui/InlineForm.tsx
git commit -m "feat(goals): use AnimatedInlineForm for mission/goal forms"
```

---

### Task 2: Swap InlineForm → AnimatedInlineForm in ProjectsView

**Files:**
- Modify: `src/views/ProjectsView.tsx`

**Interfaces:**
- Consumes: `AnimatedInlineForm` from `src/components/ui/InlineForm.tsx` (same as Task 1)
- Produces: ProjectsView now uses animated form insertion

- [ ] **Step 1: Read the current ProjectsView imports and InlineForm usage**

Read `src/views/ProjectsView.tsx`. Identify:
- Line 13: import of `InlineForm` from `../components/ui/InlineForm`
- Lines 176–196: project form using `<InlineForm>`

Check: does the project form use `headerAction`? Read the JSX. The `InlineForm` at line 177 has `title`, `closeLabel`, `onClose` props. It does NOT use `headerAction`. So `AnimatedInlineForm` can be used directly without the prop-forwarding concern from Task 1.

- [ ] **Step 2: Add AnimatedInlineForm to the import**

Change line 13 from:
```tsx
import { InlineForm } from "../components/ui/InlineForm";
```
to:
```tsx
import { AnimatedInlineForm } from "../components/ui/InlineForm";
```

Since the project form doesn't use `headerAction`, we can fully replace `InlineForm` with `AnimatedInlineForm`.

- [ ] **Step 3: Replace project form InlineForm with AnimatedInlineForm**

In `src/views/ProjectsView.tsx`, change the project form block (lines 176–196). Replace:
```tsx
{showForm && (
  <InlineForm
    title={editingProject ? "Edit Project" : "New Project"}
    closeLabel="Close project form"
    onClose={() => {
      if (requestFormDiscardRef.current) requestFormDiscardRef.current();
      else {
        setShowForm(false);
        setEditingProject(null);
      }
    }}
  >
    <ProjectForm
      initial={editingProject}
      goals={goals}
      onSave={handleSave}
      onCancel={closeForm}
      requestDiscardRef={requestFormDiscardRef}
    />
  </InlineForm>
)}
```
with:
```tsx
<AnimatedInlineForm
  show={showForm}
  title={editingProject ? "Edit Project" : "New Project"}
  closeLabel="Close project form"
  onClose={() => {
    if (requestFormDiscardRef.current) requestFormDiscardRef.current();
    else {
      setShowForm(false);
      setEditingProject(null);
    }
  }}
>
  <ProjectForm
    initial={editingProject}
    goals={goals}
    onSave={handleSave}
    onCancel={closeForm}
    requestDiscardRef={requestFormDiscardRef}
  />
</AnimatedInlineForm>
```

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Run lint**

Run: `npx biome lint src/views/ProjectsView.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/views/ProjectsView.tsx
git commit -m "feat(projects): use AnimatedInlineForm for project form"
```

---

### Task 3: Replace raw empty state with EmptyState component in GoalsView

**Files:**
- Modify: `src/views/GoalsView.tsx`

**Interfaces:**
- Consumes: `EmptyState` from `src/components/ui/EmptyState` (already imported at line 20)
- Produces: Consistent empty state UI across all views

- [ ] **Step 1: Find the raw `<p>` empty state**

In `src/views/GoalsView.tsx`, find the block around lines 504–512:
```tsx
{!goalLoadError &&
  !goalLoading &&
  bigGoals.length === 0 &&
  !showGoalForm &&
  selectedMission && (
    <p className="py-8 text-center text-text-tertiary">
      No goals yet for this mission. Add one to get started.
    </p>
  )}
```

- [ ] **Step 2: Replace with EmptyState component**

Replace the `<p>` with:
```tsx
{!goalLoadError &&
  !goalLoading &&
  bigGoals.length === 0 &&
  !showGoalForm &&
  selectedMission && (
    <EmptyState
      icon={Target}
      title="No goals yet"
      description="Add a goal to this mission to start tracking progress."
      actionLabel="New goal"
      onAction={() => {
        setEditingGoal(null);
        setShowGoalForm(true);
      }}
    />
  )}
```

Note: `Target` is already imported from `lucide-react` at line 1. `EmptyState` is already imported at line 20.

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run existing GoalsView tests**

Run: `npx vitest run src/views/GoalsView.test.tsx`
Expected: PASS

- [ ] **Step 5: Run lint**

Run: `npx biome lint src/views/GoalsView.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/views/GoalsView.tsx
git commit -m "feat(goals): use EmptyState component for empty goals state"
```

---

### Task 4: Verify all foundation changes together

**Files:**
- None modified

- [ ] **Step 1: Run full typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 2: Run all affected tests**

Run: `npx vitest run src/views/GoalsView.test.tsx src/views/ProjectsView.test.tsx`
Expected: PASS

- [ ] **Step 3: Run full lint**

Run: `npx biome lint src/views/GoalsView.tsx src/views/ProjectsView.tsx src/components/ui/InlineForm.tsx`
Expected: PASS

- [ ] **Step 4: Run build**

Run: `npm run build`
Expected: PASS (TypeScript compilation + Vite build succeeds)
