# Plan 2: Completion + State Feedback Motion

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make completion moments feel earned (goal checkpoint glow, habit cell fill animation, task exit slide) and give success/error/warning states distinct motion signatures so the user can feel the difference without reading.

**Architecture:** This plan adds 4 new CSS keyframes and 4 new utility classes to `src/index.css`. Component changes wire these classes into existing state-change flows. No new hooks — existing state transitions (completion flags, error states) already exist; we just attach motion to them.

**Tech Stack:** CSS `@keyframes`, CSS custom properties, existing React state patterns.

## Global Constraints

- Durations: only `--motion-duration-fast` (120ms), `--motion-duration-base` (180ms), `--motion-duration-slow` (220ms). Named exceptions: 500ms glow, 1.1s skeleton.
- Easings: `--motion-ease-standard`, `--motion-ease-emphasized`, `--motion-ease-gravity` (from Plan 1).
- No `animation-delay` anywhere.
- No `transition-all`.
- Every new `.motion-*` class must appear in the `prefers-reduced-motion` block.
- All motion uses `transform` and `opacity` only (except the habit cell fill which uses `background-color` — an intentional named exception for the fill effect).
- `npm run check:motion` must pass after every task.

---

### Task 1: Add error-shake keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe after `aria-skeleton-pulse`, add class after `.motion-skeleton`, add to reduced-motion block)
- Modify: `scripts/check-motion-contract.mjs` (add to required CSS and reduced-motion checks)

**Interfaces:**
- Produces: `.motion-error-shake` CSS class

- [ ] **Step 1: Add the `aria-error-shake` keyframe**

In `src/index.css`, after the `aria-skeleton-pulse` keyframe block (after line ~385), add:

```css
@keyframes aria-error-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-3px);
  }
  40% {
    transform: translateX(3px);
  }
  60% {
    transform: translateX(-2px);
  }
  80% {
    transform: translateX(1px);
  }
}
```

This is a 4-oscillation decaying shake. 3px maximum displacement. Brief and useful — draws attention without being theatrical.

- [ ] **Step 2: Add the `.motion-error-shake` class**

After the `.motion-skeleton` class definition, add:

```css
.motion-error-shake {
  animation: aria-error-shake var(--motion-duration-slow)
    var(--motion-ease-standard) both;
}
```

Duration: 220ms (slow). One shake cycle, then done.

- [ ] **Step 3: Add to the reduced-motion block**

In the `@media (prefers-reduced-motion: reduce)` block, add `.motion-error-shake` to the animation-killing selectors. Find the block:

```css
.motion-task-check-ripple,
.motion-glow-pulse,
.motion-skeleton {
```

Change to:

```css
.motion-task-check-ripple,
.motion-glow-pulse,
.motion-skeleton,
.motion-error-shake {
```

- [ ] **Step 4: Update the contract script**

In `scripts/check-motion-contract.mjs`:

Add to `requiredCss` array:
```javascript
".motion-error-shake",
```

Add to the reduced-motion selector check array:
```javascript
".motion-error-shake",
```

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add error-shake keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Add success-settle keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe, class, reduced-motion entry)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-success-settle` CSS class

- [ ] **Step 1: Add the `aria-success-settle` keyframe**

In `src/index.css`, after the `aria-error-shake` keyframe, add:

```css
@keyframes aria-success-settle {
  0% {
    opacity: 0;
    transform: translateY(4px) scale(0.98);
  }
  60% {
    opacity: 1;
    transform: translateY(-1px) scale(1.01);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
```

A brief upward settle with a tiny overshoot. Communicates "this went well, moving forward." Distinct from the route-enter (which is purely fade+translate) because it includes scale.

- [ ] **Step 2: Add the `.motion-success-settle` class**

```css
.motion-success-settle {
  animation: aria-success-settle var(--motion-duration-base)
    var(--motion-ease-emphasized) backwards;
}
```

Duration: 180ms. Fast — success should be acknowledged, not lingered on.

- [ ] **Step 3: Add to the reduced-motion block**

In the `@media (prefers-reduced-motion: reduce)` block, add `.motion-success-settle` to the animation-killing selectors (same block as `.motion-fade-in`, `.motion-overlay-enter`, etc.).

- [ ] **Step 4: Update the contract script**

Add `.motion-success-settle` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add success-settle keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Add habit-cell-fill keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe, class, reduced-motion entry)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-habit-fill` CSS class

- [ ] **Step 1: Add the `aria-habit-fill` keyframe**

In `src/index.css`, after the `aria-success-settle` keyframe, add:

```css
@keyframes aria-habit-fill {
  0% {
    background-color: var(--color-border);
    transform: scale(0.85);
  }
  50% {
    transform: scale(1.1);
  }
  100% {
    background-color: var(--color-accent);
    transform: scale(1);
  }
}
```

This fills the habit grid cell from neutral to accent with a brief scale pulse at the midpoint. The `background-color` animation is an intentional named exception — the entire point of this animation is to show the color filling in. It stays bounded (2 properties, 220ms) and the scale keeps it on the compositor for most of the duration.

- [ ] **Step 2: Add the `.motion-habit-fill` class**

```css
.motion-habit-fill {
  animation: aria-habit-fill var(--motion-duration-slow)
    var(--motion-ease-emphasized) both;
}
```

Duration: 220ms. The `both` fill mode is needed to hold the final accent color state.

- [ ] **Step 3: Add to the reduced-motion block**

In the `@media (prefers-reduced-motion: reduce)` block, add `.motion-habit-fill` to the animation-killing selectors (same block as `.motion-error-shake`, `.motion-glow-pulse`, `.motion-skeleton`).

- [ ] **Step 4: Update the contract script**

Add `.motion-habit-fill` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add habit-cell-fill keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Add task-exit-slide keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe, class, reduced-motion entry)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-task-exit-slide` CSS class

- [ ] **Step 1: Add the `aria-task-exit-slide` keyframe**

In `src/index.css`, after the `aria-habit-fill` keyframe, add:

```css
@keyframes aria-task-exit-slide {
  0% {
    opacity: 1;
    transform: translateX(0);
  }
  100% {
    opacity: 0;
    transform: translateX(-16px);
  }
}
```

A leftward slide-out. Communicates "done, moving off the list." The 16px distance is enough to read as directional without being dramatic.

- [ ] **Step 2: Add the `.motion-task-exit-slide` class**

```css
.motion-task-exit-slide {
  animation: aria-task-exit-slide var(--motion-duration-base)
    var(--motion-ease-standard) forwards;
}
```

Duration: 180ms. `forwards` fill mode holds the final state (invisible, translated) until the element is unmounted.

- [ ] **Step 3: Add to the reduced-motion block**

In the reduced-motion block, add `.motion-task-exit-slide` to the animation-killing selectors (same block as `.motion-fade-in`, etc.).

- [ ] **Step 4: Update the contract script**

Add `.motion-task-exit-slide` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add task-exit-slide keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 5: Wire error-shake into Notice component

**Files:**
- Modify: `src/components/ui/Notice.tsx` (add `motion-error-shake` on mount for danger tone)

**Interfaces:**
- Consumes: `.motion-error-shake` from Task 1

- [ ] **Step 1: Add error shake to the Notice component**

In `src/components/ui/Notice.tsx`, add `useId` to the imports and apply the shake class conditionally. Replace the entire file content with:

```tsx
import { type HTMLAttributes, useId } from "react";
import { cn } from "../../lib/utils";

export type NoticeTone = "danger" | "warning" | "accent";

const TONES: Record<NoticeTone, string> = {
  danger: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warning-border bg-warning-surface text-warning",
  accent: "border-accent-border-subtle bg-accent-surface-subtle text-text",
};

interface NoticeProps extends HTMLAttributes<HTMLDivElement> {
  tone?: NoticeTone;
}

export function Notice({ tone = "danger", className, ...props }: NoticeProps) {
  const key = useId();
  return (
    <div
      key={key}
      className={cn(
        "rounded-md border px-4 py-3 text-sm",
        TONES[tone],
        tone === "danger" && "motion-error-shake",
        className,
      )}
      {...props}
    />
  );
}
```

The `key={key}` is not needed for re-rendering — it's a stable ID. The shake class is applied only for `danger` tone notices. Warning and accent notices get no shake (they use the existing `motion-fade-in` that callers already apply).

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/components/ui/`
Expected: All tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/Notice.tsx
git commit -m "feat(motion): apply error-shake to Notice danger tone

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 6: Wire success-settle into task completion feedback

**Files:**
- Modify: `src/components/tasks/TaskItem.tsx:88-105` (add success-settle class to the check circle on justCompleted)

**Interfaces:**
- Consumes: `.motion-success-settle` from Task 2

- [ ] **Step 1: Add success-settle to the task check circle on completion**

In `src/components/tasks/TaskItem.tsx`, find lines 88-95:

```tsx
<span
  className={cn(
    "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
    isCompleted
      ? "border-accent bg-accent text-accent-foreground"
      : "border-border group-hover:border-accent",
    justCompleted && "motion-task-check-ripple",
  )}
>
```

Change to:

```tsx
<span
  className={cn(
    "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
    isCompleted
      ? "border-accent bg-accent text-accent-foreground"
      : "border-border group-hover:border-accent",
    justCompleted && "motion-task-check-ripple motion-success-settle",
  )}
>
```

The `motion-success-settle` adds the brief upward overshoot to the existing check ripple. Both classes use `transform` and `opacity` so they stack without conflict — the ripple handles `box-shadow`, the settle handles `transform` + `opacity`.

Wait — actually both `motion-task-check-ripple` and `motion-success-settle` have animation properties. CSS will apply the last one for conflicting properties. Since `motion-task-check-ripple` uses `box-shadow` animation and `motion-success-settle` uses `transform` + `opacity`, they don't conflict. This is safe.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Verify visually**

Open the app. Complete a task. Confirm the check circle now has a brief upward settle (scale + translate) in addition to the existing ripple ring. It should feel like a tiny "lift" when the check appears.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/components/tasks/TaskItem.test.tsx`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/components/tasks/TaskItem.tsx
git commit -m "feat(motion): add success-settle to task completion check

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 7: Wire task-exit-slide into task completion removal

**Files:**
- Modify: `src/components/tasks/TaskItem.tsx` (add exit-slide class conditionally)
- Modify: `src/views/HomeView.tsx:110-127` (add exit class before removal timer)
- Modify: `src/views/TasksView.tsx` (same pattern for task list removal)

**Interfaces:**
- Consumes: `.motion-task-exit-slide` from Task 4
- Produces: new `exiting` prop on `TaskItem`

- [ ] **Step 1: Add `exiting` prop to TaskItem**

In `src/components/tasks/TaskItem.tsx`, update the interface and the root div. Find the interface:

```tsx
interface TaskItemProps {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  compact?: boolean;
  showDueMetadata?: boolean;
  pending?: boolean;
  dragHandle?: ReactNode;
}
```

Change to:

```tsx
interface TaskItemProps {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  compact?: boolean;
  showDueMetadata?: boolean;
  pending?: boolean;
  exiting?: boolean;
  dragHandle?: ReactNode;
}
```

Update the destructuring to include `exiting`:

```tsx
export function TaskItem({
  task,
  onToggleComplete,
  onClick,
  compact = false,
  showDueMetadata = false,
  pending = false,
  exiting = false,
  dragHandle,
}: TaskItemProps) {
```

Update the root div's className (line 73):

```tsx
className={cn(
  "group flex items-start gap-3 rounded-button px-3 py-3 transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated",
  compact && "py-2",
  pending && "opacity-70",
  exiting && "motion-task-exit-slide",
)}
```

- [ ] **Step 2: Wire `exiting` in HomeView**

In `src/views/HomeView.tsx`, find the `renderTask` function (around line 167):

```tsx
const renderTask = (task: Task, showDueMetadata: boolean) => (
  <TaskItem
    key={task.id}
    task={task}
    compact
    showDueMetadata={showDueMetadata}
    pending={pendingTaskIds.has(task.id)}
    onToggleComplete={(taskId) => void handleToggleComplete(taskId)}
    onClick={(selectedTask) => onOpenTask(selectedTask.id)}
  />
);
```

Change to:

```tsx
const renderTask = (task: Task, showDueMetadata: boolean) => (
  <TaskItem
    key={task.id}
    task={task}
    compact
    showDueMetadata={showDueMetadata}
    pending={pendingTaskIds.has(task.id)}
    exiting={completedAndExiting.has(task.id)}
    onToggleComplete={(taskId) => void handleToggleComplete(taskId)}
    onClick={(selectedTask) => onOpenTask(selectedTask.id)}
  />
);
```

Now add the `completedAndExiting` state. Near the other `useState` declarations (around line 40-50), add:

```tsx
const [completedAndExiting, setCompletedAndExiting] = useState<Set<number>>(
  () => new Set(),
);
```

In the `handleToggleComplete` function, after the successful `await tasksRepo.completeTask(id)` and before the existing `setTimeout`, add the exit class:

Find (around line 113-114):
```tsx
      await tasksRepo.completeTask(id);
      const timer = window.setTimeout(() => {
```

Change to:
```tsx
      await tasksRepo.completeTask(id);
      setCompletedAndExiting((current) => new Set(current).add(id));
      const timer = window.setTimeout(() => {
```

And clean up the exiting set inside the timeout callback (after the existing filter operations, around line 124):

Find:
```tsx
        completionTimersRef.current.delete(id);
      }, 220);
```

Change to:
```tsx
        setCompletedAndExiting((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        completionTimersRef.current.delete(id);
      }, 220);
```

Also clean up on error. In the `catch` block (around line 128-136), add:

```tsx
    } catch {
      markTaskCompleted(id, 0);
      setCompletedAndExiting((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setPendingTaskIds((current) => {
```

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Complete a task. The task should now slide left and fade out over 180ms before being removed from the DOM. If the completion fails (simulate by disconnecting network), the task should snap back without the slide.

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 6: Commit**

```bash
git add src/components/tasks/TaskItem.tsx src/views/HomeView.tsx
git commit -m "feat(motion): add exit-slide animation to task completion

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 8: Wire habit-cell-fill into HabitGrid cell toggle

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx:29-46` (add fill animation class to done cells)

**Interfaces:**
- Consumes: `.motion-habit-fill` from Task 3

- [ ] **Step 1: Add the habit fill animation to done cells**

In `src/components/habits/HabitGrid.tsx`, find the `cellClasses` function (lines 29-46):

```tsx
function cellClasses(
  scheduled: boolean,
  done: boolean,
  isBreak: boolean,
  isToday: boolean,
): string {
  return cn(
    "h-5 w-5 rounded-micro transition-colors duration-[var(--motion-duration-base)]",
    done
      ? "bg-accent"
      : isBreak
        ? "border border-warning"
        : scheduled
          ? "border border-text-tertiary"
          : "border border-border",
    isToday && "outline outline-1 outline-accent outline-offset-2",
  );
}
```

This is trickier than it looks. The `cellClasses` function doesn't know if the cell was *just* toggled — it only knows the current state. To animate only on toggle (not on initial render), we need a way to detect "just done."

The simplest approach: track the just-toggled date in a ref inside HabitGrid, and pass it down. But that requires prop changes.

A simpler CSS approach: always apply the fill animation to done cells, but use `animation-fill-mode: backwards` so the animation only plays once when the class is first applied. Since React re-renders the `<span>` when the `done` state changes, the class addition triggers the animation. On initial page load, all done cells will also animate — this is acceptable because the grid is behind a skeleton loader that covers the initial render.

Change `cellClasses` to:

```tsx
function cellClasses(
  scheduled: boolean,
  done: boolean,
  isBreak: boolean,
  isToday: boolean,
): string {
  return cn(
    "h-5 w-5 rounded-micro",
    done
      ? "motion-habit-fill bg-accent"
      : "transition-colors duration-[var(--motion-duration-base)]",
    !done && isBreak && "border border-warning",
    !done && !isBreak && scheduled && "border border-text-tertiary",
    !done && !isBreak && !scheduled && "border border-border",
    isToday && "outline outline-1 outline-accent outline-offset-2",
  );
}
```

Wait — the `motion-habit-fill` animation uses `background-color` in its keyframe, which would conflict with the Tailwind `bg-accent` class. The animation's `fill-mode: both` will hold the final `background-color: var(--color-accent)` state, which is the same as `bg-accent`. The keyframe starts from `var(--color-border)` and animates TO `var(--color-accent)`. So the final state matches `bg-accent`. This is correct.

But there's a subtlety: when the animation completes, the `background-color` is held by the animation's fill mode, not by the class. If the user then untoggles the cell (done → not done), the `motion-habit-fill` class is removed, and the background snaps to the border state. This is fine — the reverse transition is instant (untoggle = undo).

Actually, there's a problem. On initial render, all currently-done cells will play the fill animation. This happens because React mounts them with the `motion-habit-fill` class already present. The CSS animation plays on mount. For the initial grid render this is undesirable — you don't want 30 cells all animating their fill simultaneously.

Better approach: only apply `motion-habit-fill` when the cell was just toggled. I'll track this with state.

Let me revise. Instead of modifying `cellClasses`, add a `justToggled` tracking mechanism at the component level.

Actually, the simplest approach that works: add a `Set<string>` tracking just-toggled keys, and only apply the fill class to those cells. The key is `${habitId}-${date}`.

- [ ] **Step 1 (revised): Add just-toggled tracking to HabitGrid**

In `src/components/habits/HabitGrid.tsx`, add `useState` and `useRef` to the imports:

```tsx
import { useRef, useState } from "react";
```

Add state inside the component (after the destructured props):

```tsx
const [justToggled, setJustToggled] = useState<Set<string>>(() => new Set());
const clearTimerRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
  () => new Map(),
);
```

Wait, `useRef` initial value is wrong — `Map` is not a function for `useRef`. Let me fix:

```tsx
const [justToggled, setJustToggled] = useState<Set<string>>(() => new Set());
const clearTimerRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
```

Create a handler that wraps `onToggle` and tracks the key:

```tsx
const handleToggle = (habit: Habit, date: string) => {
  const key = `${habit.id}-${date}`;
  // Clear any existing timer for this key
  const existing = clearTimerRef.current.get(key);
  if (existing) clearTimeout(existing);

  setJustToggled((current) => new Set(current).add(key));
  onToggle(habit, date);

  // Clear the just-toggled flag after the animation completes
  const timer = setTimeout(() => {
    setJustToggled((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    clearTimerRef.current.delete(key);
  }, 220); // matches --motion-duration-slow
  clearTimerRef.current.set(key, timer);
};
```

- [ ] **Step 2: Update cellClasses to accept a `justFilled` parameter**

```tsx
function cellClasses(
  scheduled: boolean,
  done: boolean,
  isBreak: boolean,
  isToday: boolean,
  justFilled: boolean,
): string {
  return cn(
    "h-5 w-5 rounded-micro",
    done && !justFilled && "bg-accent",
    done && justFilled && "motion-habit-fill",
    !done && "transition-colors duration-[var(--motion-duration-base)]",
    !done && isBreak && "border border-warning",
    !done && !isBreak && scheduled && "border border-text-tertiary",
    !done && !isBreak && !scheduled && "border border-border",
    isToday && "outline outline-1 outline-accent outline-offset-2",
  );
}
```

- [ ] **Step 3: Wire `handleToggle` and `justToggled` into the grid cells**

Replace the `onClick={() => onToggle(habit, date)}` with `onClick={() => handleToggle(habit, date)}` in the scheduled cell button (around line 190).

Update the `<span className={cellClasses(...)} />` calls to include the `justFilled` parameter. Find both instances (around lines 193 and 202):

```tsx
<span className={cellClasses(scheduled, done, isBreak, isToday)} />
```

Change to:

```tsx
<span className={cellClasses(scheduled, done, isBreak, isToday, done && justToggled.has(`${habit.id}-${date}`))} />
```

Do this for BOTH the interactive button version (line 193) and the non-interactive div version (line 202).

- [ ] **Step 4: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Verify visually**

Open the app. Navigate to Habits. Toggle a habit cell. Confirm the cell fills from neutral to accent with a brief scale pulse. Toggle it off and confirm it reverts instantly (no fill animation in reverse). Reload the page and confirm existing done cells appear without animation (they appear via the skeleton → content transition).

- [ ] **Step 6: Run tests**

Run: `npx vitest run src/components/habits/`
Expected: All tests pass.

- [ ] **Step 7: Commit**

```bash
git add src/components/habits/HabitGrid.tsx
git commit -m "feat(motion): add fill animation to habit cell toggle

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 9: Wire success-settle into checkpoint completion

**Files:**
- Modify: `src/components/goals/CheckpointList.tsx:88-114` (add success-settle class on just-completed checkpoint)

**Interfaces:**
- Consumes: `.motion-success-settle` from Task 2

- [ ] **Step 1: Track just-completed checkpoint in CheckpointList**

In `src/components/goals/CheckpointList.tsx`, add `useRef` to the imports:

```tsx
import { useEffect, useRef, useState } from "react";
```

Add state to track just-completed checkpoints:

```tsx
const [justCompleted, setJustCompleted] = useState<Set<number>>(() => new Set());
const clearTimerRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
```

- [ ] **Step 2: Track completion in handleToggle**

In the `handleToggle` function (around line 53), after the successful completion call, add tracking:

Find:
```tsx
      if (checkpoint.completed === 0) {
        await checkpointsRepo.markCheckpointComplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked complete.`);
      } else {
```

Change to:
```tsx
      if (checkpoint.completed === 0) {
        await checkpointsRepo.markCheckpointComplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked complete.`);
        setJustCompleted((current) => new Set(current).add(checkpoint.id));
        const timer = setTimeout(() => {
          setJustCompleted((current) => {
            const next = new Set(current);
            next.delete(checkpoint.id);
            return next;
          });
          clearTimerRef.current.delete(checkpoint.id);
        }, 180);
        clearTimerRef.current.set(checkpoint.id, timer);
      } else {
```

- [ ] **Step 3: Apply the settle class to just-completed checkpoints**

Find the checkpoint row div (around line 88):

```tsx
<div key={cp.id} role="listitem" className="px-4 py-3">
```

Change to:

```tsx
<div key={cp.id} role="listitem" className={cn("px-4 py-3", justCompleted.has(cp.id) && "motion-success-settle")}>
```

Make sure `cn` is already imported (it is, on line 5).

- [ ] **Step 4: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Verify visually**

Open the app. Navigate to Goals. Complete a checkpoint. Confirm the checkpoint row briefly lifts (translateY + scale) with the success settle animation. The check icon should already appear — the settle adds the physical motion on top.

- [ ] **Step 6: Run tests**

Run: `npx vitest run src/components/goals/CheckpointList.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 7: Commit**

```bash
git add src/components/goals/CheckpointList.tsx
git commit -m "feat(motion): add success-settle to checkpoint completion

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```
