# Milestone Management UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make goal plans understandable and correctable by exposing milestones as ordered, editable, movable relationships with explicit destructive-action context.

**Architecture:** Preserve the existing database names (`checkpoint_goals`) and components because they are internal implementation details. Add the smallest repository APIs required to update a milestone and persist an ordered ID list; pass the currently selected mission’s goal options and one refresh callback from `GoalsView` into `CheckpointList`; keep all controls within the expanded goal plan.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, Tauri SQL (SQLite), Lucide React.

---

## Preconditions and scope

- Execute `docs/superpowers/plans/2026-07-29-goals-correctness-and-integrity.md` first. This plan relies on its `CheckpointList.onMutation` callback and fresh parent-summary reload.
- Do not rename database tables, repository filenames, TypeScript domain types, search keys, or backup fields. Only visible product language changes from “checkpoint” to “milestone.”
- Use native `<select>` and inline form controls. Do not add a modal library, drag-and-drop behavior, or a new dependency.
- A milestone may be moved only between goals in the currently selected mission. To move it to another mission, users first move the goal through the existing goal edit form. This avoids an ambiguous cross-mission relationship.

## Files

- Modify: `src/db/repositories/checkpoint_goals.ts` - add update and ordering persistence APIs.
- Create: `src/db/repositories/checkpoint_goals.test.ts` - cover the new repository APIs.
- Modify: `src/components/goals/CheckpointList.tsx` - visible terminology, inline edit/move controls, move-up/down controls, and named confirmation.
- Modify: `src/components/goals/CheckpointList.test.tsx` - cover interactions and labels.
- Modify: `src/components/goals/CheckpointForm.tsx` - visible milestone terminology.
- Modify: `src/components/goals/BigGoalCard.tsx` - label the summary as “Next milestone.”
- Modify: `src/components/goals/BigGoalCard.test.tsx` - assert the new label.
- Modify: `src/components/ui/ConfirmDialog.tsx` - associate the consequence message with the dialog.
- Modify: `src/components/ui/ConfirmDialog.test.tsx` - assert `aria-describedby`.
- Modify: `src/views/GoalsView.tsx` - pass goal options to each expanded milestone list and use visible milestone copy.
- Modify: `src/views/GoalsView.test.tsx` - update visible terminology assertions.
- Modify: `src/components/home/GoalPulse.tsx` - replace the final visible “checkpoints” string.

### Task 1: Add narrow milestone update and ordering repository APIs

**Files:**
- Modify: `src/db/repositories/checkpoint_goals.ts`
- Create: `src/db/repositories/checkpoint_goals.test.ts`

- [ ] **Step 1: Create failing repository tests**

Create `src/db/repositories/checkpoint_goals.test.ts` with this content:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute, mockSelect } from "../../test/mocks/tauri-sql";
import { reorderCheckpoints, updateCheckpoint } from "./checkpoint_goals";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("checkpoint_goals repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExecute.mockResolvedValue(undefined);
  });

  it("updates a milestone title and parent goal together", async () => {
    await updateCheckpoint(4, { title: "Run 10k", big_goal_id: 8 });

    expect(mockExecute).toHaveBeenCalledWith(
      "UPDATE checkpoint_goals SET title = $1, big_goal_id = $2 WHERE id = $3",
      ["Run 10k", 8, 4],
    );
  });

  it("writes sequential sort orders for the requested milestone order", async () => {
    await reorderCheckpoints([9, 4, 7]);

    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [0, 9],
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [1, 4],
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      3,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [2, 7],
    );
  });
});
```

- [ ] **Step 2: Run the new test and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/checkpoint_goals.test.ts
```

Expected: TypeScript fails because `updateCheckpoint` and `reorderCheckpoints` are not exported.

- [ ] **Step 3: Add the smallest APIs**

Append these exports to `src/db/repositories/checkpoint_goals.ts`:

```ts
export async function updateCheckpoint(
  id: number,
  patch: { title: string; big_goal_id: number },
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE checkpoint_goals SET title = $1, big_goal_id = $2 WHERE id = $3",
    [patch.title, patch.big_goal_id, id],
  );
}

export async function reorderCheckpoints(ids: number[]): Promise<void> {
  const db = await getDb();
  for (const [sortOrder, id] of ids.entries()) {
    await db.execute(
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [sortOrder, id],
    );
  }
}
```

The update API intentionally requires both fields: the only edit form in this plan always supplies the current or changed values, so no dynamic SQL builder is needed. The ordering API overwrites all visible rows sequentially, eliminating duplicate sort orders after deletes or moves.

- [ ] **Step 4: Run the test and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/checkpoint_goals.test.ts
```

Expected: both repository tests pass.

- [ ] **Step 5: Commit the repository APIs**

Run:

```powershell
rtk git add src/db/repositories/checkpoint_goals.ts src/db/repositories/checkpoint_goals.test.ts
rtk git commit -m "feat: support milestone updates and ordering"
```

Expected: Git creates one commit.

### Task 2: Expose minimal milestone editing, moving, and ordering controls

**Files:**
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointList.test.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`

- [ ] **Step 1: Add failing component tests**

Extend the repository mock in `src/components/goals/CheckpointList.test.tsx` with:

```ts
updateCheckpoint: vi.fn().mockResolvedValue(undefined),
reorderCheckpoints: vi.fn().mockResolvedValue(undefined),
```

Add these tests, using the existing two-row fixture:

```tsx
it("moves the second milestone up and persists the new complete order", async () => {
  const repository = await import("../../db/repositories/checkpoint_goals");
  render(<CheckpointList bigGoalId={9} />);

  const upButtons = await screen.findAllByRole("button", {
    name: "Move milestone up",
  });
  expect(upButtons[0]).toBeDisabled();
  fireEvent.click(upButtons[1]);

  await waitFor(() =>
    expect(repository.reorderCheckpoints).toHaveBeenCalledWith([2, 1]),
  );
});

it("saves a renamed milestone in another goal", async () => {
  const repository = await import("../../db/repositories/checkpoint_goals");
  render(
    <CheckpointList
      bigGoalId={9}
      goalOptions={[
        { id: 9, title: "Run a marathon" },
        { id: 12, title: "Build endurance" },
      ]}
    />,
  );

  fireEvent.click(await screen.findByRole("button", { name: "Edit milestone: Run 10k" }));
  fireEvent.change(screen.getByLabelText("Milestone title"), {
    target: { value: "Run 12k" },
  });
  fireEvent.change(screen.getByLabelText("Move milestone to goal"), {
    target: { value: "12" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save milestone" }));

  await waitFor(() =>
    expect(repository.updateCheckpoint).toHaveBeenCalledWith(1, {
      title: "Run 12k",
      big_goal_id: 12,
    }),
  );
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/components/goals/CheckpointList.test.tsx
```

Expected: TypeScript fails because `goalOptions`, edit controls, and movement controls do not exist.

- [ ] **Step 3: Extend the component props and local edit state**

In `CheckpointList.tsx`, use these types and state declarations near the current props/state:

```ts
type GoalOption = { id: number; title: string };

interface CheckpointListProps {
  bigGoalId: number;
  onMutation?: () => void;
  goalOptions?: GoalOption[];
}

const [editingCheckpoint, setEditingCheckpoint] = useState<CheckpointGoal | null>(null);
const [editTitle, setEditTitle] = useState("");
const [editGoalId, setEditGoalId] = useState<number>(bigGoalId);
```

When an Edit button is pressed, set all three edit values from that checkpoint. Render exactly one inline form immediately below the edited row:

```tsx
{editingCheckpoint?.id === checkpoint.id && (
  <form onSubmit={handleEditSave}>
    <InputField
      label="Milestone title"
      value={editTitle}
      onChange={(event) => setEditTitle(event.target.value)}
    />
    <label>
      <span>Move milestone to goal</span>
      <select
        aria-label="Move milestone to goal"
        value={editGoalId}
        onChange={(event) => setEditGoalId(Number(event.target.value))}
      >
        {(goalOptions ?? [{ id: bigGoalId, title: "Current goal" }]).map((goal) => (
          <option key={goal.id} value={goal.id}>{goal.title}</option>
        ))}
      </select>
    </label>
    <Button type="submit">Save milestone</Button>
    <Button type="button" variant="ghost" onClick={() => setEditingCheckpoint(null)}>
      Cancel
    </Button>
  </form>
)}
```

Use the project’s existing `Button` and `InputField` imports; do not hand-style new controls. In `handleEditSave`, trim the title, return without saving if it is empty, call `updateCheckpoint(editingCheckpoint.id, { title: trimmedTitle, big_goal_id: editGoalId })`, clear edit state, call local `load()`, then call `onMutation?.()`.

- [ ] **Step 4: Add movement controls and handlers**

Import `ChevronUp` and `ChevronDown` from `lucide-react`. For each row at index `index`, render these controls next to the existing row actions:

```tsx
<IconButton
  label="Move milestone up"
  icon={<ChevronUp aria-hidden="true" size={14} />}
  disabled={index === 0}
  onClick={() => void moveCheckpoint(index, index - 1)}
/>
<IconButton
  label="Move milestone down"
  icon={<ChevronDown aria-hidden="true" size={14} />}
  disabled={index === checkpoints.length - 1}
  onClick={() => void moveCheckpoint(index, index + 1)}
/>
```

Implement `moveCheckpoint(from, to)` by copying `checkpoints`, swapping the two positions, calling `reorderCheckpoints(next.map((checkpoint) => checkpoint.id))`, setting the local list to `next`, and finally calling `onMutation?.()`. If the repository call rejects, keep the old list and use the existing list error presentation.

When creating a milestone, replace `sort_order: checkpoints.length` with:

```ts
sort_order: Math.max(-1, ...checkpoints.map((checkpoint) => checkpoint.sort_order)) + 1,
```

This is the correct append position when prior deletes left sort-order gaps.

- [ ] **Step 5: Pass selected-mission goal options from the view**

In `GoalsView.tsx`, where it renders each expanded `CheckpointList`, pass:

```tsx
goalOptions={bigGoals.map(({ id, title }) => ({ id, title }))}
```

Keep the existing `onMutation` prop from Plan 1. This makes the target goal list explicit and avoids a new repository query.

Add a `GoalsView.test.tsx` assertion after expanding a goal that the mocked `CheckpointList` receives no extra behavior itself; update its mock prop type to permit optional `goalOptions?: { id: number; title: string }[]` so TypeScript accepts the production prop.

- [ ] **Step 6: Run focused tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/checkpoint_goals.test.ts src/components/goals/CheckpointList.test.tsx src/views/GoalsView.test.tsx
```

Expected: all three files pass.

- [ ] **Step 7: Commit milestone controls**

Run:

```powershell
rtk git add src/db/repositories/checkpoint_goals.ts src/db/repositories/checkpoint_goals.test.ts src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "feat: edit move and reorder milestones"
```

Expected: Git creates one commit.

### Task 3: Align visible goal language and deletion context

**Files:**
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointForm.tsx`
- Modify: `src/components/goals/BigGoalCard.tsx`
- Modify: `src/components/goals/BigGoalCard.test.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`
- Modify: `src/components/home/GoalPulse.tsx`

- [ ] **Step 1: Update failing visible-text assertions**

Make these exact assertion changes before changing product code:

```ts
// src/components/goals/BigGoalCard.test.tsx
expect(screen.getByText("Next milestone")).toBeInTheDocument();

// src/components/goals/CheckpointList.test.tsx
name: "Delete milestone"
name: "Delete milestone permanently"

// src/views/GoalsView.test.tsx
"This deletes 1 milestone and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked."
```

- [ ] **Step 2: Run relevant tests and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/components/goals/BigGoalCard.test.tsx src/components/goals/CheckpointList.test.tsx src/views/GoalsView.test.tsx
```

Expected: assertions fail because current product strings still say “Next move” and “checkpoint.”

- [ ] **Step 3: Change visible terminology only**

Apply these text changes without renaming internal identifiers:

- `BigGoalCard.tsx`: `Next move` to `Next milestone`; displayed count `checkpoints` to `milestones`.
- `CheckpointList.tsx`: heading/ARIA label `Checkpoints` to `Milestones`; `Add Checkpoint` to `Add Milestone`; delete button/dialog/cancel/error strings from checkpoint to milestone.
- `CheckpointForm.tsx`: all displayed “Checkpoint” labels/placeholders/help text to “Milestone.”
- `GoalsView.tsx`: expanded heading `Checkpoints` to `Milestones`; goal deletion singular/plural words from checkpoint(s) to milestone(s).
- `GoalPulse.tsx`: `All checkpoints complete` to `All milestones complete`.

Do not alter repository function names, table names, types, or search categories.

- [ ] **Step 4: Name the selected milestone in its deletion dialog**

In `CheckpointList.tsx`, change the `ConfirmDialog` title to:

```tsx
title={`Delete "${checkpointPendingDelete?.title ?? "this milestone"}"?`}
```

Set the confirm label to `Delete milestone permanently` and retain the existing message about daily systems and logs. Update the deletion test to assert the exact title `Delete "Run 10k"?` after clicking its delete button.

- [ ] **Step 5: Run focused tests and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/components/goals/BigGoalCard.test.tsx src/components/goals/CheckpointList.test.tsx src/views/GoalsView.test.tsx
```

Expected: all tests pass with the visible milestone language.

- [ ] **Step 6: Commit language and context changes**

Run:

```powershell
rtk git add src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/CheckpointForm.tsx src/components/goals/BigGoalCard.tsx src/components/goals/BigGoalCard.test.tsx src/views/GoalsView.tsx src/views/GoalsView.test.tsx src/components/home/GoalPulse.tsx
rtk git commit -m "feat: clarify milestone language and deletion"
```

Expected: Git creates one commit.

### Task 4: Make confirmation consequences accessible

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`

- [ ] **Step 1: Add a failing accessibility test**

In `src/components/ui/ConfirmDialog.test.tsx`, add:

```tsx
it("associates its consequence message with the dialog", () => {
  render(
    <ConfirmDialog
      open
      title="Delete milestone?"
      message="This also deletes its daily systems and logs."
      confirmLabel="Delete milestone permanently"
      cancelLabel="Keep milestone"
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    />,
  );

  const dialog = screen.getByRole("dialog");
  const messageId = dialog.getAttribute("aria-describedby");
  expect(messageId).toBeTruthy();
  expect(document.getElementById(messageId as string)).toHaveTextContent(
    "This also deletes its daily systems and logs.",
  );
});
```

- [ ] **Step 2: Run the test and confirm failure**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: the test fails because the dialog has no `aria-describedby`.

- [ ] **Step 3: Wire the existing message to the dialog**

In `src/components/ui/ConfirmDialog.tsx`, import `useId` from React if it is not already imported. Create a message ID beside the existing title ID:

```ts
const messageId = useId();
```

Pass the attribute to the existing `DialogSurface`:

```tsx
aria-describedby={message ? messageId : undefined}
```

Give the existing conditional message paragraph this ID:

```tsx
<p id={messageId} className="...existing classes...">
```

Preserve all current classes, focus behavior, and button order.

- [ ] **Step 4: Run the test and confirm pass**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: all ConfirmDialog tests pass.

- [ ] **Step 5: Run plan-wide validation and commit**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/checkpoint_goals.test.ts src/components/goals/CheckpointList.test.tsx src/components/goals/CheckpointForm.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/ui/ConfirmDialog.test.tsx src/views/GoalsView.test.tsx src/components/home/GoalPulse.test.tsx
rtk npm run build
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git commit -m "fix: describe confirmation consequences"
```

Expected: all listed Vitest files pass, the build exits `0`, and Git creates the final commit.

## Plan self-review

- Spec coverage: Tasks 1-2 provide rename, parent reassignment, reliable ordering, and self-contained controls; Task 3 clarifies the hierarchy and destructive action; Task 4 completes the accessibility fix.
- Scope protection: no new schema, dependency, modal, drag-and-drop system, or broad internal rename is introduced.
- Terminology is intentional: internal checkpoint names remain stable while the user sees milestones.
