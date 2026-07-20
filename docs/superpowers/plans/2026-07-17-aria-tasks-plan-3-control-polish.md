# Plan 3 — Tasks Control Coherence and Progressive Disclosure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Tags, filters, optional task metadata, and group headings feel like one Aria product surface instead of separately styled controls.

**Architecture:** Preserve existing native controls and shared button components. Finish the composite TagInput with one visible focus boundary and the shipped elevation/motion vocabulary; use one explicit disclosure for secondary task metadata; align filter hover/press/disabled states; replace generic uppercase group eyebrows with functional sentence-case hierarchy.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2, Testing Library, Tailwind CSS 4, existing Aria CSS tokens and motion utilities.

## Global Constraints

- Plans 1 and 2 must be complete and green before this plan starts.
- Add no dependency and create no new shared abstraction.
- Keep title, notes, due date, and due time immediately visible. Place project, goal, tags, reminder, and recurrence behind one `More details` disclosure for new tasks.
- Automatically open secondary details when editing a task that already contains any secondary value.
- Closing secondary details must not erase entered values.
- Use only `shadow-lift`; remove the arbitrary TagInput shadow.
- Use the global accent focus outline once. TagInput's inner text field must not draw a second outline.
- Preserve native `<select>` and `<input type="checkbox">` semantics.
- Every interactive control must expose hover/focus/press/disabled behavior appropriate to its state.
- Prefix every shell command with `rtk`; stage exact files only; preserve unrelated dirty files.
- Do not begin Plan 4 until all verification in this plan passes.

---

## File Structure

- Modify `src/components/tasks/TagInput.tsx`: composite focus, Aria elevation, motion, hover, press.
- Create `src/components/tasks/TagInput.test.tsx`: behavior and visual-contract assertions.
- Modify `src/components/tasks/TaskFilter.tsx`: coherent project and Today control states.
- Modify `src/components/tasks/TaskFilter.test.tsx`: interaction-class and disabled-state assertions.
- Modify `src/components/tasks/TaskForm.tsx`: secondary-details disclosure.
- Modify `src/components/tasks/TaskForm.test.tsx`: disclosure behavior, state preservation, existing-task expansion.
- Modify `src/views/TasksView.tsx`: sentence-case group hierarchy and task count.
- Modify `src/views/TasksView.test.tsx`: group heading contract.

### Task 1: Finish TagInput as one accessible composite field

**Files:**
- Modify: `src/components/tasks/TagInput.tsx`
- Create: `src/components/tasks/TagInput.test.tsx`

**Interfaces:**
- Preserves: `TagInputProps`, comma/Enter addition, Backspace removal, suggestions, controlled `value`.
- Produces: one wrapper focus outline, `shadow-lift`, `motion-disclosure-enter`, and complete transition/press classes.

- [ ] **Step 1: Write the failing TagInput tests**

Create `src/components/tasks/TagInput.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TagInput } from "./TagInput";

describe("TagInput", () => {
  it("uses one composite focus boundary and Aria popover vocabulary", () => {
    render(
      <TagInput
        id="task-tags"
        value={[]}
        onChange={vi.fn()}
        suggestions={["focus"]}
      />,
    );

    const input = screen.getByRole("textbox");
    const field = input.parentElement;
    expect(field).toHaveClass(
      "transition-colors",
      "duration-200",
      "has-[input:focus-visible]:border-accent",
      "has-[input:focus-visible]:outline-2",
      "has-[input:focus-visible]:outline-offset-[3px]",
      "has-[input:focus-visible]:outline-accent",
    );
    expect(input).toHaveClass("focus-visible:outline-none");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "fo" } });

    const suggestion = screen.getByRole("button", { name: "focus" });
    expect(suggestion).toHaveClass(
      "transition-colors",
      "duration-200",
      "pressable",
    );
    expect(suggestion.parentElement).toHaveClass(
      "motion-disclosure-enter",
      "shadow-lift",
    );
  });

  it("adds a suggestion and exposes a polished remove action", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TagInput value={[]} onChange={onChange} suggestions={["focus"]} />,
    );

    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "fo" } });
    fireEvent.mouseDown(screen.getByRole("button", { name: "focus" }));
    expect(onChange).toHaveBeenCalledWith(["focus"]);

    rerender(
      <TagInput value={["focus"]} onChange={onChange} suggestions={["focus"]} />,
    );
    expect(screen.getByRole("button", { name: "Remove tag focus" })).toHaveClass(
      "transition-colors",
      "duration-200",
      "pressable",
    );
  });
});
```

- [ ] **Step 2: Run the test and verify failures**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TagInput.test.tsx
```

Expected: FAIL because focus-within classes, named motion, `shadow-lift`, and press/transition classes are missing.

- [ ] **Step 3: Apply the composite focus treatment**

In `src/components/tasks/TagInput.tsx`, replace the inner field-wrapper class with:

```tsx
className="flex flex-wrap items-center gap-2 rounded-input border border-border bg-surface px-3 py-2 transition-colors duration-200 has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[3px] has-[input:focus-visible]:outline-accent"
```

Replace the text input class with:

```tsx
className="min-w-[8rem] flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus-visible:outline-none"
```

`min-w-[8rem]` prevents the editable area from collapsing completely when several tags wrap.

- [ ] **Step 4: Apply Aria motion, elevation, and interaction classes**

Replace the remove-button class with:

```tsx
className="rounded-full transition-colors duration-200 hover:text-accent-hover pressable"
```

Replace the suggestion-popover class with:

```tsx
className="absolute z-10 mt-1 w-full rounded-input border border-border bg-surface-elevated shadow-lift motion-disclosure-enter"
```

Replace each suggestion-button class with:

```tsx
className="block w-full px-3 py-2 text-left text-sm text-text transition-colors duration-200 hover:bg-surface pressable"
```

Do not add another border or shadow token.

- [ ] **Step 5: Run TagInput tests and design checks**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TagInput.test.tsx
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: all commands PASS.

- [ ] **Step 6: Commit TagInput polish**

Run:

```powershell
rtk git add src/components/tasks/TagInput.tsx src/components/tasks/TagInput.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: finish task tag field interactions"
```

### Task 2: Unify filter interaction states

**Files:**
- Modify: `src/components/tasks/TaskFilter.tsx`
- Modify: `src/components/tasks/TaskFilter.test.tsx`

**Interfaces:**
- Consumes: `todayOnlyDisabled` introduced in Plan 1.
- Produces: project select and Today label with visible hover/press/disabled behavior; no API change.

- [ ] **Step 1: Add failing interaction-contract assertions**

Append inside `describe("TaskFilter", ...)`:

```ts
it("uses one interaction vocabulary for project and Today controls", () => {
  renderFilter();

  expect(screen.getByLabelText("Project")).toHaveClass(
    "transition-colors",
    "duration-200",
    "hover:border-accent",
    "pressable",
  );

  const todayOnly = screen.getByRole("checkbox", { name: "Today only" });
  expect(todayOnly.closest("label")).toHaveClass(
    "transition-colors",
    "duration-200",
    "pressable",
  );
});
```

Extend the existing `disables Today only for the Completed status` test with:

```ts
expect(
  screen.getByRole("checkbox", { name: "Today only" }).closest("label"),
).toHaveClass("cursor-not-allowed", "opacity-60");
```

- [ ] **Step 2: Run the filter test and verify failures**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskFilter.test.tsx
```

Expected: FAIL because the project select lacks hover/press transitions and the Today wrapper is a non-interactive `<span>`.

- [ ] **Step 3: Finish the project select**

In `src/components/tasks/TaskFilter.tsx`, replace the project-select class with:

```tsx
className="rounded-button border border-border bg-surface px-3 py-1.5 text-xs text-text transition-colors duration-200 hover:border-accent pressable"
```

Remove `focus:outline-none`. The global `:focus-visible` system must remain visible.

- [ ] **Step 4: Replace the Today wrapper with one stateful label**

Replace the entire `<span>` containing the Today checkbox and label with:

```tsx
<label
  htmlFor={todayOnlyId}
  className={cn(
    "flex cursor-pointer items-center gap-2 rounded-button px-2 py-1.5 text-xs text-text-secondary transition-colors duration-200 hover:bg-surface hover:text-text pressable",
    todayOnlyDisabled &&
      "cursor-not-allowed opacity-60 hover:bg-transparent hover:text-text-secondary",
  )}
>
  <input
    id={todayOnlyId}
    type="checkbox"
    checked={showTodayOnly}
    disabled={todayOnlyDisabled}
    onChange={(event) => onToggleTodayOnly(event.target.checked)}
    className="h-4 w-4 rounded border-border accent-accent disabled:cursor-not-allowed"
  />
  <span>Today only</span>
</label>
```

- [ ] **Step 5: Run filter and UI checks**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskFilter.test.tsx
rtk npm run check:ui-patterns
```

Expected: PASS.

- [ ] **Step 6: Commit filter-state polish**

Run:

```powershell
rtk git add src/components/tasks/TaskFilter.tsx src/components/tasks/TaskFilter.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: unify task filter interactions"
```

### Task 3: Progressively disclose optional task metadata

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/tasks/TaskForm.test.tsx`

**Interfaces:**
- Produces: `More details` button with `aria-expanded` and `aria-controls`.
- Visible by default for a new task: title, notes, due date, due time, actions.
- Secondary region: project, goal, tags, reminder date/time, repeat controls.

- [ ] **Step 1: Add a shared test action for opening details**

Add below `renderTaskForm` in `src/components/tasks/TaskForm.test.tsx`:

```ts
function openTaskDetails() {
  fireEvent.click(screen.getByRole("button", { name: "More details" }));
}
```

Update existing tests before running the new assertions:

- In `associates every visible form control with a label`, call `openTaskDetails()` before the label loop.
- In `submits labeled values and names the remove-tag icon button`, call `openTaskDetails()` before changing Project or Tags.
- In both reminder tests that render a new task, call `openTaskDetails()` before querying Reminder fields.
- In the Plan 1 reminder-only and recurrence-only discard tests, call `openTaskDetails()` first.
- Do not call it when an edited task has a reminder, project, goal, tags, or recurrence; those tasks must open details automatically.

- [ ] **Step 2: Add failing disclosure tests**

Append inside `describe("TaskForm", ...)`:

```ts
it("collapses secondary fields for a new task and preserves values across toggles", () => {
  const onSave = vi.fn();
  renderTaskForm(onSave, vi.fn());

  expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Tags")).not.toBeInTheDocument();
  const toggle = screen.getByRole("button", { name: "More details" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");

  fireEvent.click(toggle);
  expect(screen.getByLabelText("Project")).toBeInTheDocument();
  expect(screen.getByLabelText("Tags")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Project"), {
    target: { value: "2" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Hide details" }));
  expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "More details" }));
  expect(screen.getByLabelText("Project")).toHaveValue("2");
});

it("opens secondary fields when an edited task already uses them", () => {
  render(
    <TaskForm
      initialTask={makeTask({ project_id: 2, tags: '["focus"]' })}
      projects={[{ id: 2, name: "Accessibility" }]}
      goals={[]}
      tagSuggestions={["focus"]}
      onSave={vi.fn()}
      onCancel={vi.fn()}
    />,
  );

  expect(screen.getByRole("button", { name: "Hide details" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  expect(screen.getByLabelText("Project")).toHaveValue("2");
  expect(screen.getByRole("button", { name: "Remove tag focus" })).toBeInTheDocument();
});
```

- [ ] **Step 3: Adjust the Plan 1 reset test for intentional collapsed DOM**

In `resets every controlled field when initialTask changes and when creation starts`:

1. After rerendering with `second`, assert `screen.getByRole("button", { name: "More details" })` exists.
2. Assert Project is absent.
3. Call `openTaskDetails()`.
4. Then assert Project, Goal, Reminder, and Repeat values are blank/default.
5. After rerendering without `initialTask`, assert the button label returns to `More details` and Project is absent.

Use this exact block after the second rerender:

```ts
expect(screen.getByRole("button", { name: "More details" })).toHaveAttribute(
  "aria-expanded",
  "false",
);
expect(screen.queryByLabelText("Project")).not.toBeInTheDocument();
openTaskDetails();
expect(screen.getByLabelText("Project")).toHaveValue("");
expect(screen.getByLabelText("Goal")).toHaveValue("");
expect(screen.queryByRole("button", { name: "Remove tag focus" })).not.toBeInTheDocument();
expect(screen.getByLabelText("Reminder date")).toHaveValue("");
expect(screen.getByLabelText("Reminder time")).toHaveValue("");
expect(screen.getByLabelText("Repeat")).toHaveValue("none");
```

- [ ] **Step 4: Run TaskForm tests and verify failures**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: FAIL because all fields remain visible and no `More details` button exists.

- [ ] **Step 5: Add optional-detail detection and disclosure state**

Change the Lucide import in `src/components/tasks/TaskForm.tsx` to:

```ts
import { ChevronRight, Trash2 } from "lucide-react";
```

Add above `TaskForm`:

```ts
function taskHasSecondaryDetails(task: Task | null | undefined): boolean {
  return Boolean(
    task?.project_id ||
      task?.goal_id ||
      task?.reminder_at ||
      task?.recurrence_rule ||
      parseTaskTags(task).length > 0,
  );
}
```

Add to `fieldIds`:

```ts
details: `${formId}-details`,
```

After the recurrence state, add:

```ts
const [showDetails, setShowDetails] = useState(() =>
  taskHasSecondaryDetails(initialTask),
);
```

Inside the existing `[initialTask]` reset effect from Plan 1, add:

```ts
setShowDetails(taskHasSecondaryDetails(initialTask));
```

Do not include `showDetails` in the dirty snapshot; opening or closing a disclosure does not change task data.

- [ ] **Step 6: Add the disclosure button and region**

Keep title, notes, and the due date/time grid in place. Immediately after the due date/time grid, add:

```tsx
<button
  type="button"
  aria-expanded={showDetails}
  aria-controls={fieldIds.details}
  onClick={() => setShowDetails((open) => !open)}
  className="flex items-center gap-2 rounded-button px-2 py-1.5 text-sm text-text-secondary transition-colors duration-200 hover:bg-surface hover:text-text pressable"
>
  <ChevronRight
    aria-hidden="true"
    size={16}
    strokeWidth={1.5}
    data-open={showDetails}
    className="motion-disclosure-icon"
  />
  {showDetails ? "Hide details" : "More details"}
</button>
```

Move the complete Project/Goal grid, Tags block, Reminder grid, and Repeat grid inside:

```tsx
{showDetails && (
  <div id={fieldIds.details} className="space-y-4 motion-disclosure-enter">
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={fieldIds.project} className={labelClass}>
          Project
        </label>
        <select
          id={fieldIds.project}
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          className={inputClass}
        >
          <option value="">None</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={fieldIds.goal} className={labelClass}>
          Goal
        </label>
        <select
          id={fieldIds.goal}
          value={goalId}
          onChange={(event) => setGoalId(event.target.value)}
          className={inputClass}
        >
          <option value="">None</option>
          {goals.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.title}
            </option>
          ))}
        </select>
      </div>
    </div>

    <div>
      <label htmlFor={fieldIds.tags} className={labelClass}>
        Tags
      </label>
      <TagInput
        id={fieldIds.tags}
        value={tags}
        onChange={setTags}
        suggestions={tagSuggestions}
      />
    </div>

    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={fieldIds.reminderDate} className={labelClass}>
          Reminder date
        </label>
        <input
          id={fieldIds.reminderDate}
          type="date"
          value={reminderDate}
          onChange={(event) => setReminderDate(event.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={fieldIds.reminderTime} className={labelClass}>
          Reminder time
        </label>
        <input
          id={fieldIds.reminderTime}
          type="time"
          value={reminderTime}
          onChange={(event) => setReminderTime(event.target.value)}
          className={inputClass}
        />
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={fieldIds.recurrenceType} className={labelClass}>
          Repeat
        </label>
        <select
          id={fieldIds.recurrenceType}
          value={recurrenceType}
          onChange={(event) =>
            setRecurrenceType(event.target.value as RecurrenceType)
          }
          className={inputClass}
        >
          <option value="none">No repeat</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>
      {recurrenceType !== "none" && (
        <div>
          <label htmlFor={fieldIds.recurrenceInterval} className={labelClass}>
            Repeat interval
          </label>
          <input
            id={fieldIds.recurrenceInterval}
            type="number"
            min="1"
            value={recurrenceInterval}
            onChange={(event) => setRecurrenceInterval(event.target.value)}
            className={inputClass}
          />
        </div>
      )}
    </div>
  </div>
)}
```

Delete the original copies of these four blocks after moving them. Keep the delete/cancel/save footer outside the disclosure so actions remain visible when details are collapsed.

- [ ] **Step 7: Run TaskForm and motion tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
rtk npm run check:motion
```

Expected: PASS. The disclosure content has `motion-disclosure-enter`; the chevron has `motion-disclosure-icon` and `data-open`.

- [ ] **Step 8: Commit progressive disclosure**

Run:

```powershell
rtk git add src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: disclose optional task details progressively"
```

### Task 4: Replace generic uppercase group eyebrows with functional hierarchy

**Files:**
- Modify: `src/views/TasksView.tsx`
- Modify: `src/views/TasksView.test.tsx`

**Interfaces:**
- Produces: sentence-case group heading plus visible singular/plural count.
- Removes: now-unused `cn` import from `TasksView`.

- [ ] **Step 1: Add a failing hierarchy test**

Append inside `describe("TasksView filter and repeat navigation", ...)`:

```ts
it("renders task groups as sentence-case headings with a useful count", async () => {
  vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([
    orderedTask(1, "Someday task", null, 0),
  ]);
  render(<TasksView />);

  const heading = await screen.findByRole("heading", { name: "Someday" });
  expect(heading).toHaveClass("text-sm", "font-semibold", "text-text");
  expect(heading).not.toHaveClass("uppercase", "tracking-wide");
  expect(screen.getByText("1 task")).toBeInTheDocument();
});
```

`orderedTask` was created by Plan 2 and is available in this test file.

- [ ] **Step 2: Run TasksView tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx
```

Expected: FAIL because the heading uses `text-xs uppercase tracking-wide` and no count exists.

- [ ] **Step 3: Replace the group header markup**

In `src/views/TasksView.tsx`, remove:

```ts
import { cn } from "../lib/utils";
```

Replace the group heading with:

```tsx
<div className="mb-2 flex items-baseline justify-between gap-3">
  <h3 className="text-sm font-semibold text-text">{group.label}</h3>
  <span className="text-xs text-text-tertiary">
    {group.tasks.length} {group.tasks.length === 1 ? "task" : "tasks"}
  </span>
</div>
```

Keep the surrounding group `<div>` and `<Card>` unchanged.

- [ ] **Step 4: Run TasksView tests**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit group hierarchy**

Run:

```powershell
rtk git add src/views/TasksView.tsx src/views/TasksView.test.tsx
rtk git diff --cached --check
rtk git commit -m "style: clarify task group hierarchy"
```

### Task 5: Plan 3 verification

**Files:**
- Verify only.

**Interfaces:**
- Consumes: all Plan 3 outputs.
- Produces: coherent control and disclosure baseline required by Plan 4.

- [ ] **Step 1: Run all touched component tests**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TagInput.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx
```

Expected: all four files PASS.

- [ ] **Step 2: Run build and design contracts**

Run separately:

```powershell
rtk npm run build
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: all exit 0.

- [ ] **Step 3: Verify banned local patterns are gone**

Run:

```powershell
rtk grep 'shadow-\[' src/components/tasks
rtk grep 'uppercase tracking-wide' src/views/TasksView.tsx
rtk grep 'focus:outline-none' src/components/tasks/TaskFilter.tsx
rtk git status --short
```

Expected:

- First three greps return zero matches and may exit 1; that is success.
- Existing unrelated dirty files remain untouched.
- Do not create a verification-only commit.
