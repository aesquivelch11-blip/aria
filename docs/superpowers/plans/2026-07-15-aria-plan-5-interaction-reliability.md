# Plan 5 — Aria Interaction Reliability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:test-driven-development` for every task in this plan and `superpowers:verification-before-completion` before claiming completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the Projects workflow and make Aria's primary failure, dialog, keyboard-dismissal, and control-state behavior explicit and reliable without expanding the product's scope.

**Architecture:** Keep repository access in `src/db/repositories`, keep view-specific async state in the owning view, and add only two shared primitives: a focus-safe confirmation dialog and a small discard-confirmation hook. Use one `DndContext` for the entire Kanban board so a task can move between columns. Prefer native ARIA states over visual-only selection.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, Tailwind CSS v4, dnd-kit, Tauri SQL.

**Plan number:** Plan 5 of 6.

**Sequence:** Execute after Plans 1–4. Plan 1 may have changed task completion and deep-link behavior; preserve those APIs. Plan 2 enables SQLite foreign keys, which makes the existing `ON DELETE SET NULL` project relationship effective. Plan 6 may change styling classes, so finish behavior and tests here first.

**Scope guardrails:** Do not add project templates, project nesting, collaboration, dashboards, analytics, or new database tables. Deleting a project must keep its tasks and set their `project_id` to `NULL`; never delete project tasks. Do not replace Aria's palette, fonts, or component library. Every terminal command below must be run from `C:\Users\aesqu\projects\Life-tracker`, must start with `rtk`, and must produce the stated result. If a result differs, stop and fix that task before continuing.

---

### Task 1: Finish project edit and delete behavior

**Files:**

- Modify: `src/views/ProjectsView.tsx`
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/views/ProjectsView.test.tsx`
- Create: `src/components/projects/ProjectDetail.test.tsx`

- [ ] **Step 1: Write the failing view tests**

In `src/views/ProjectsView.test.tsx`, update the `ProjectForm` mock so it exposes its `initial` value and invokes `onSave`. Update the `ProjectDetail` mock so it exposes `onEdit` and `onDelete`. Add tests proving all of the following:

1. Selecting a project and choosing `Edit project` returns to the project form with that project as `initial`.
2. Saving from edit mode calls `projectsRepo.updateProject(project.id, data)` and never calls `createProject`.
3. Confirming `Delete project` calls `projectsRepo.deleteProject(project.id)`, returns to the project grid, and reloads the list.
4. Cancelling deletion does not call `deleteProject`.
5. A failed initial load renders `Couldn't load projects.` and a `Retry` button; it does not render the empty state.

Mock `deleteProject` and `updateProject` with `mockResolvedValue(undefined)`. For the failure test, use `mockRejectedValueOnce(new Error("database unavailable"))` and then `mockResolvedValueOnce([sampleProject])`; click Retry and assert the project appears.

- [ ] **Step 2: Run the tests and confirm failure**

Run:

```powershell
rtk vitest run src/views/ProjectsView.test.tsx
```

Expected: FAIL because `ProjectDetail` has no edit/delete callbacks and `ProjectsView` has no load-error UI.

- [ ] **Step 3: Add project actions to the detail header**

In `src/components/projects/ProjectDetail.tsx`:

- Add `Pencil` and `Trash2` imports from `lucide-react`.
- Add required props `onEdit: () => void` and `onDelete: () => void`.
- Replace the right-side view toggle-only area with a wrapping action row containing:
  - `Button variant="secondary"` labeled `Edit project`, with the Pencil icon.
  - `Button variant="ghost"` labeled `Delete project`, with the Trash2 icon and `className="text-danger"`.
  - The existing List/Kanban toggle group.
- Do not put edit/delete buttons inside `ProjectCard`; that would create nested interactive controls.

Create `src/components/projects/ProjectDetail.test.tsx` with mocked task repositories. Test that each action invokes only its matching callback.

- [ ] **Step 4: Wire edit, delete confirmation, and failure state in the view**

In `src/views/ProjectsView.tsx`:

- Import `ConfirmDialog` and `LoadErrorNotice`.
- Add `const [projectPendingDelete, setProjectPendingDelete] = useState<Project | null>(null);`.
- Add `const [loadError, setLoadError] = useState<string | null>(null);` and `const [actionError, setActionError] = useState<string | null>(null);`.
- Rewrite `loadData` with `try/catch/finally`. Set loading true before the request, clear `loadError`, await all three reads with `Promise.all`, set state only after all resolve, set `loadError("Couldn't load projects.")` in catch, and set loading false in finally.
- In `handleSave`, clear `actionError`, await create/update, close the form, then `await loadData()`. On failure, keep the form open and set `actionError("Couldn't save the project. Your changes are still here.")`.
- Pass these callbacks to `ProjectDetail`:

```tsx
onEdit={() => {
  setEditingProject(selectedProject);
  setSelectedProject(null);
  setShowForm(true);
}}
onDelete={() => setProjectPendingDelete(selectedProject)}
```

- Render one `ConfirmDialog` at the end of the view with title `Delete project?`, message `Tasks in this project will stay in Tasks and become unassigned.`, confirm label `Delete project`, and cancel label `Keep project`.
- On confirm, await `projectsRepo.deleteProject(projectPendingDelete.id)`, clear selected/pending state, and await `loadData()`. On failure, close the dialog and set `actionError("Couldn't delete the project. Nothing was changed.")`.
- Render `LoadErrorNotice` before empty/grid content when `loadError` exists.
- Render `actionError` as `<p role="alert" className="text-sm text-danger">...</p>` next to the view heading or active form. Do not use a toast library.

The delete behavior relies on the existing schema clause `tasks.project_id REFERENCES projects(id) ON DELETE SET NULL`; do not write a migration that deletes tasks.

- [ ] **Step 5: Run the focused tests**

Run:

```powershell
rtk vitest run src/views/ProjectsView.test.tsx src/components/projects/ProjectDetail.test.tsx
```

Expected: PASS, with zero unhandled promise rejections and zero React `act(...)` warnings.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx
rtk git commit -m "feat: complete project management actions"
```

Expected: one commit containing only the four files above.

---

### Task 2: Make Kanban movement work across columns

**Files:**

- Modify: `src/components/projects/KanbanBoard.tsx`
- Modify: `src/components/projects/KanbanBoard.test.tsx`

- [ ] **Step 1: Write failing behavior tests**

Export a pure helper signature from `KanbanBoard.tsx` for testing:

```ts
export function resolveKanbanStatus(
  overId: string | number | null,
  tasks: Task[],
): "todo" | "in_progress" | "done" | null
```

Before implementing it, add tests for these cases:

- `overId === "in_progress"` returns `"in_progress"`.
- `overId` equal to a task ID returns that task's `kanban_status`.
- `overId === null` returns `null`.
- An unknown ID returns `null`.

Update the dnd-kit mocks to include `useDroppable`. Capture the single `DndContext` `onDragEnd` prop, invoke it with active task `1` and over column `"done"`, and assert `onMoveTask(1, "done")`.

- [ ] **Step 2: Run the focused test and confirm failure**

```powershell
rtk vitest run src/components/projects/KanbanBoard.test.tsx
```

Expected: FAIL because each column owns a separate `DndContext` and `resolveKanbanStatus` does not exist.

- [ ] **Step 3: Implement one board-level drag context**

In `KanbanBoard.tsx`:

- Import `useDroppable` from `@dnd-kit/core`.
- Type `COLUMNS` with literal IDs by appending `as const`.
- Implement `resolveKanbanStatus` exactly according to the four cases above. Treat only `todo`, `in_progress`, and `done` as valid statuses.
- Extract a `KanbanColumn` component. Call `useDroppable({ id: column.id })`, attach `setNodeRef` to the column surface, and add `data-over={isOver || undefined}`. When `isOver`, use `border-accent/60 bg-accent/5`; otherwise retain the current border/surface.
- Move `DndContext` outside the `COLUMNS.map` so there is exactly one context around all three columns.
- In the one `handleDragEnd`, return without side effects when `event.over` is null, when the active task does not exist, or when the resolved destination equals the current status. Otherwise call `onMoveTask(Number(event.active.id), destination)` once.
- Keep the existing local horizontal scroller and `min-w-[720px]`; 800×600 resilience depends on it.
- Keep the existing completion rule in `ProjectDetail.handleMoveTask`: moving to `done` completes, moving out of `done` uncompletes.

- [ ] **Step 4: Run the test**

```powershell
rtk vitest run src/components/projects/KanbanBoard.test.tsx
```

Expected: PASS. The test must also assert there is one region named `Kanban board` and one `DndContext` render.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/projects/KanbanBoard.tsx src/components/projects/KanbanBoard.test.tsx
rtk git commit -m "fix: allow cross-column kanban movement"
```

Expected: one commit containing the board and its test.

---

### Task 3: Make confirmation dialogs keyboard- and focus-safe

**Files:**

- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`

- [ ] **Step 1: Add failing accessibility tests**

Add tests that prove:

1. Opening the dialog focuses the Cancel button by default, not the destructive action.
2. Tab from the last focusable button wraps to the first; Shift+Tab from the first wraps to the last.
3. Closing restores focus to the element that was focused before opening.
4. Escape cancels and calls `preventDefault`.
5. Each mounted dialog has a unique `aria-labelledby` ID; render two dialogs to verify this.

Use `fireEvent.keyDown(document, { key: "Tab" })` and `document.activeElement` assertions. Use `rerender` to test restoration after `open` changes to false.

- [ ] **Step 2: Run the tests and confirm failure**

```powershell
rtk vitest run src/components/ui/ConfirmDialog.test.tsx
```

Expected: FAIL on focus initialization, trapping, restoration, and unique IDs.

- [ ] **Step 3: Implement dialog focus management**

In `ConfirmDialog.tsx`:

- Import `useId`, `useRef`, and `useEffect`.
- Create `titleId = useId()`, `dialogRef`, and `cancelRef`.
- When `open` changes to true, store `document.activeElement` if it is an `HTMLElement`, then focus the Cancel button on the next animation frame.
- On cleanup for that open cycle, cancel the animation frame and restore focus if the stored element is still connected.
- Handle `Escape` and `Tab` on the dialog element, not with a document-wide listener. Escape must call `preventDefault()` and `onCancel()`.
- Query focusable descendants with this exact selector:

```ts
'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
```

- On Tab, wrap only at the first/last element. Do not prevent normal Tab movement between interior controls.
- Add `ref={dialogRef}`, `tabIndex={-1}`, and `aria-labelledby={titleId}` to the dialog.
- Add `ref={cancelRef}` to Cancel.
- Keep backdrop click cancellation and stop propagation inside the panel.

- [ ] **Step 4: Run the focused tests**

```powershell
rtk vitest run src/components/ui/ConfirmDialog.test.tsx
```

Expected: PASS with all prior tests preserved.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git commit -m "fix: make confirm dialogs focus safe"
```

Expected: one commit containing the dialog and its tests.

---

### Task 4: Make Escape behavior preserve dirty forms

**Files:**

- Modify: `src/lib/useEscapeKey.ts`
- Modify: `src/lib/useEscapeKey.test.tsx`
- Create: `src/lib/useDiscardConfirmation.tsx`
- Create: `src/lib/useDiscardConfirmation.test.tsx`
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/projects/ProjectForm.tsx`
- Modify: `src/components/goals/MissionForm.tsx`
- Modify: `src/components/goals/BigGoalForm.tsx`
- Modify: `src/components/goals/CheckpointForm.tsx`
- Modify: `src/components/goals/DailySystemForm.tsx`
- Modify: `src/components/goals/rituals/AnnualReview.tsx`
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx`
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/components/tasks/TaskForm.test.tsx`

- [ ] **Step 1: Specify the hook contracts with failing tests**

Change `useEscapeKey` to accept an optional second argument:

```ts
interface EscapeKeyOptions {
  enabled?: boolean;
  ignoreFormFields?: boolean;
}

export function useEscapeKey(
  onEscape: () => void,
  options: EscapeKeyOptions = {},
): void
```

Required defaults are `enabled: true` and `ignoreFormFields: true`, preserving existing callers. Add tests for disabled handling and `ignoreFormFields: false` firing from an input.

Specify `useDiscardConfirmation` as:

```tsx
export function useDiscardConfirmation({
  dirty,
  onDiscard,
}: {
  dirty: boolean;
  onDiscard: () => void;
}): {
  requestDiscard: () => void;
  discardDialog: React.ReactNode;
}
```

Its behavior must be:

- `requestDiscard()` immediately calls `onDiscard` when `dirty` is false.
- When `dirty` is true, it opens `ConfirmDialog` with title `Discard changes?`, message `Your unsaved changes will be lost.`, confirm label `Discard changes`, and cancel label `Keep editing`.
- Escape from any form field invokes `requestDiscard` because the hook uses `useEscapeKey(requestDiscard, { ignoreFormFields: false })`.
- Confirm invokes `onDiscard`; cancel leaves the form open.

Write hook tests for all four behaviors.

- [ ] **Step 2: Run the hook tests and confirm failure**

```powershell
rtk vitest run src/lib/useEscapeKey.test.tsx src/lib/useDiscardConfirmation.test.tsx
```

Expected: FAIL because the new option and discard hook do not exist.

- [ ] **Step 3: Implement both hooks**

Implement exactly the contracts above. Memoize `requestDiscard` with `useCallback`. Keep dialog-open state inside `useDiscardConfirmation`. Do not use `window.confirm`, browser navigation blockers, or a third-party modal.

- [ ] **Step 4: Adopt the guard in every editable form and ritual**

For every file listed in this task:

1. Compute `dirty` by comparing current primitive state to the initial prop values. Trim nothing for the comparison; typing and then deleting back to the exact initial value must return `dirty` to false.
2. Replace the direct Cancel button callback and the existing `useEscapeKey(onCancel)` call with `requestDiscard`.
3. Render `{discardDialog}` once at the component root.
4. Keep Save/Complete behavior unchanged.

For new forms without initial data, compare against their actual initial values. For arrays/objects in `TaskForm`, `AnnualReview`, `MonthlyCheckIn`, and `WantsReview`, compare deterministic JSON snapshots created with `JSON.stringify`; do not mutate those arrays in place. Replace the existing shallow-copy-and-mutate pattern in `WantsReview` with `map` so dirty snapshots update reliably.

`ProjectForm` currently has no Escape handling; add the guard there. The header X buttons in parent views are outside form state and may continue to close directly in this plan; do not add prop-registration machinery. The required guarantee is that Escape and the form's own Cancel action never silently discard edits.

In `TaskForm.test.tsx`, add two integration tests:

- Escape closes an unchanged form by calling `onCancel` once.
- After changing the title, Escape opens `Discard changes?`; `Keep editing` does not call `onCancel`, while `Discard changes` calls it once.

- [ ] **Step 5: Run all affected tests**

```powershell
rtk vitest run src/lib/useEscapeKey.test.tsx src/lib/useDiscardConfirmation.test.tsx src/components/tasks/TaskForm.test.tsx src/views/GoalsView.test.tsx src/views/ProjectsView.test.tsx
```

Expected: PASS with no duplicate dialogs and no direct Escape cancellation from a dirty form.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/lib/useEscapeKey.ts src/lib/useEscapeKey.test.tsx src/lib/useDiscardConfirmation.tsx src/lib/useDiscardConfirmation.test.tsx src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx src/components/projects/ProjectForm.tsx src/components/goals/MissionForm.tsx src/components/goals/BigGoalForm.tsx src/components/goals/CheckpointForm.tsx src/components/goals/DailySystemForm.tsx src/components/goals/rituals/AnnualReview.tsx src/components/goals/rituals/MonthlyCheckIn.tsx src/components/goals/rituals/WantsReview.tsx
rtk git commit -m "fix: confirm before discarding form changes"
```

Expected: one commit containing only the form-dismissal behavior and tests.

---

### Task 5: Expose async failures in Goals and Settings

**Files:**

- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`

- [ ] **Step 1: Write failing tests for visible failure states**

In `GoalsView.test.tsx`, add tests for:

- Mission load rejection shows `Couldn't load goals.` plus Retry and never shows the empty state.
- Big-goal load rejection shows `Couldn't load goals for this mission.` plus Retry in the right pane.
- Save mission rejection keeps the form visible and shows `Couldn't save the mission. Your changes are still here.`.

In `SettingsView.test.tsx`, add tests for:

- Initial settings load rejection shows `Some settings couldn't be loaded. You can retry safely.` plus Retry.
- Calendar connect rejection shows `Couldn't connect Google Calendar.`.
- Startup toggle rejection restores the previous checked state and shows `Couldn't change the startup setting.`.

Use role `alert` for error messages and role `status` only for non-error progress/success.

- [ ] **Step 2: Run tests and confirm failure**

```powershell
rtk vitest run src/views/GoalsView.test.tsx src/views/SettingsView.test.tsx
```

Expected: FAIL because these errors are currently swallowed or unhandled.

- [ ] **Step 3: Add bounded error handling**

In `GoalsView.tsx`:

- Add separate `missionLoadError`, `goalLoadError`, and `actionError` strings.
- Wrap `loadMissions`, `loadBigGoals`, `handleSaveMission`, and `handleSaveGoal` in `try/catch`; do not clear existing successful data on a refresh failure.
- Show `LoadErrorNotice` in the relevant pane with retry callbacks.
- Keep forms open after failed saves and render `actionError` beside the active form.
- Clear the relevant error immediately before retry/save.

In `SettingsView.tsx`:

- Add `loadError` and `settingsActionError`.
- Wrap the initial `Promise.all` of saved hotkey, calendar auth state, and startup state. Preserve the existing meta fallback for autostart, but surface an error if both plugin and fallback reads fail.
- Add a Retry button using `LoadErrorNotice`; extract the load function with `useCallback` so retry and mount use the same code.
- Wrap connect/disconnect, startup, hotkey, import, and export actions. Existing specific import/export/hotkey messages may remain; use `settingsActionError` for calendar/startup failures.
- Never optimistically leave a failed checkbox in the new state.

- [ ] **Step 4: Run tests**

```powershell
rtk vitest run src/views/GoalsView.test.tsx src/views/SettingsView.test.tsx
```

Expected: PASS. Rejection tests must not print unhandled rejection output.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "fix: surface primary workflow failures"
```

Expected: one commit containing the two views and tests.

---

### Task 6: Add semantic state to visual-only controls

**Files:**

- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/components/projects/ProjectDetail.test.tsx`
- Create: `src/components/goals/CheckpointList.test.tsx`
- Create: `src/components/goals/DailyCheckInCard.test.tsx`
- Create: `src/components/goals/rituals/WantsReview.test.tsx`
- Modify: `src/components/onboarding/steps/ThemeStep.test.tsx` if it exists; otherwise create it.

- [ ] **Step 1: Write failing semantic-state tests**

Add assertions for the exact semantics below:

- Project List/Kanban buttons: accessible names `List view` and `Kanban view`, with `aria-pressed` true only on the active mode.
- Checkpoint completion button: `role="checkbox"`, `aria-checked`, and label `Mark <checkpoint title> complete` or `Mark <checkpoint title> incomplete`.
- Theme choices: parent `role="radiogroup"` named `Theme`; each choice has `role="radio"` and accurate `aria-checked`.
- Daily-system A/B/C buttons: parent `role="group"` named `<system title> level`; each button has `aria-pressed` and an accessible name containing both level and description. These are toggle buttons because selecting the active level again clears it.
- Wants decisions: each row's decision group has `role="group"` named `Decision for want <1-based row number>`; buttons expose `aria-pressed`.

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
rtk vitest run src/components/projects/ProjectDetail.test.tsx src/components/goals/CheckpointList.test.tsx src/components/onboarding/steps/ThemeStep.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/rituals/WantsReview.test.tsx
```

Expected: FAIL on missing ARIA states/names.

- [ ] **Step 3: Implement semantics without changing interaction behavior**

Apply the exact roles, names, and states above. For the Project view toggle, add `type="button"`. Keep Daily Systems click-to-select and click-again-to-clear behavior, represented by `aria-pressed`. Do not add new visible labels unless an accessible name cannot be provided with `aria-label`.

- [ ] **Step 4: Run focused tests**

```powershell
rtk vitest run src/components/projects/ProjectDetail.test.tsx src/components/goals/CheckpointList.test.tsx src/components/onboarding/steps/ThemeStep.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/rituals/WantsReview.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx src/components/onboarding/steps/ThemeStep.tsx src/components/onboarding/steps/ThemeStep.test.tsx src/components/goals/DailyCheckInCard.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/rituals/WantsReview.tsx src/components/goals/rituals/WantsReview.test.tsx
rtk git commit -m "fix: expose selected control states"
```

Expected: one accessibility-focused commit.

---

### Task 7: Verify Plan 5 as one behavior slice

**Files:**

- No new files unless a failing test reveals a defect in a file already listed above.

- [ ] **Step 1: Run all frontend tests**

```powershell
rtk vitest run
```

Expected: all test files pass; zero unhandled rejections; zero React warnings.

- [ ] **Step 2: Run static pattern and contrast checks**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: both exit 0. If a new ARIA role is flagged, correct the role/state combination rather than suppressing the checker.

- [ ] **Step 3: Build the frontend**

```powershell
rtk npm run build
```

Expected: TypeScript and Vite complete with exit code 0.

- [ ] **Step 4: Perform manual interaction checks at both target sizes**

Run:

```powershell
rtk npm run tauri dev
```

Expected: Aria opens. Test at 1200×800 and 800×600:

1. Edit and save a project; reopen it and verify the values persist.
2. Delete a disposable project containing one disposable task. Verify the project disappears and the task remains in Tasks with no project.
3. Drag a task To Do → In Progress → Done → To Do. Verify its completion state follows the Done column.
4. Open a delete dialog from a focused trigger. Verify Cancel receives focus, Tab stays inside, Escape closes it, and focus returns to the trigger.
5. Change a form, press Escape, choose Keep editing, and verify every typed value remains. Then discard and verify the form closes.
6. Navigate theme, view-mode, checkpoint, Daily Systems, and Wants controls with a screen reader or browser accessibility tree; verify state changes are announced.
7. Simulate a database failure only in a disposable development database. Verify Goals/Projects show Retry and do not claim the data is empty.

Stop the dev process after the checks.

- [ ] **Step 5: Inspect the final diff**

```powershell
rtk git status --short
rtk git diff --check
```

Expected: no whitespace errors and no unrelated files.

- [ ] **Step 6: Final plan commit if verification required corrections**

If verification changed any listed file:

```powershell
rtk git add src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx src/views/GoalsView.tsx src/views/GoalsView.test.tsx src/views/SettingsView.tsx src/views/SettingsView.test.tsx src/components/projects src/components/goals src/components/onboarding/steps/ThemeStep.tsx src/components/onboarding/steps/ThemeStep.test.tsx src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx src/lib/useEscapeKey.ts src/lib/useEscapeKey.test.tsx src/lib/useDiscardConfirmation.tsx src/lib/useDiscardConfirmation.test.tsx
rtk git commit -m "test: verify interaction reliability pass"
```

Expected: commit only if corrections were necessary. If nothing changed, do not create an empty commit.

---

## Plan 5 completion criteria

- Projects support create, read, update, and delete; deletion preserves tasks as unassigned.
- Kanban tasks move between all three columns from one board-level drag context.
- Primary Project, Goal, and Settings failures are visible, retryable, and never masquerade as empty data.
- Confirmation dialogs initialize, trap, and restore focus.
- Escape and form Cancel preserve dirty work behind an explicit confirmation.
- Visual selection controls announce their current state.
- All tests, checkers, and builds pass at 1200×800 and remain usable at 800×600.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute only one numbered plan at a time. Do not start Plan 6 until every Plan 5 completion criterion passes.
