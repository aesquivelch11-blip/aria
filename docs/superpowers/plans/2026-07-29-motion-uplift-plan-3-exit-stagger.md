# Plan 3: Exit Animations + Stagger

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add exit animations to non-dialog conditional elements (inline forms, error banners, disclosure panels) and implement React-level stagger for initial list loads so sequential content arrives with natural rhythm instead of as a wall.

**Architecture:** This plan introduces a `useConditionalExit` hook (modeled after the existing `useDialogExit` pattern) for conditionally-mounted elements that need exit animations. It also adds a `useStaggerMount` hook for applying entrance classes with a brief stagger cadence on initial renders. Both hooks are lightweight (no animation library dependencies). The stagger uses `requestAnimationFrame` + class toggling, not CSS `animation-delay`.

**Tech Stack:** React hooks, CSS animation classes (existing + new), `requestAnimationFrame`.

## Global Constraints

- Durations: only `--motion-duration-fast` (120ms), `--motion-duration-base` (180ms), `--motion-duration-slow` (220ms).
- Easings: `--motion-ease-standard`, `--motion-ease-emphasized`, `--motion-ease-gravity`.
- No `animation-delay` anywhere (stagger is achieved via React-level class toggling).
- No `transition-all`.
- Every new `.motion-*` class must appear in the `prefers-reduced-motion` block.
- `npm run check:motion` must pass after every task.

---

### Task 1: Create `useConditionalExit` hook

**Files:**
- Create: `src/lib/useConditionalExit.ts`
- Create: `src/lib/useConditionalExit.test.ts`

**Interfaces:**
- Produces: `useConditionalExit(show: boolean, duration?: number) => { visible: boolean; exiting: boolean }`

This hook delays unmounting by `duration` milliseconds (default 180) to allow an exit animation to play. When `show` flips from `true` to `false`, it sets `exiting = true` for `duration` ms, then sets `visible = false`.

- [ ] **Step 1: Write the failing test**

Create `src/lib/useConditionalExit.test.ts`:

```typescript
import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useConditionalExit } from "./useConditionalExit";

describe("useConditionalExit", () => {
  it("returns visible=true and exiting=false when show is true", () => {
    const { result } = renderHook(() => useConditionalExit(true));
    expect(result.current.visible).toBe(true);
    expect(result.current.exiting).toBe(false);
  });

  it("sets exiting=true when show flips to false", () => {
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);
    expect(result.current.visible).toBe(true);
  });

  it("sets visible=false after duration elapses", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show, 200),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.exiting).toBe(false);
    expect(result.current.visible).toBe(false);
    vi.useRealTimers();
  });

  it("resets immediately when show flips back to true", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show, 200),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);

    rerender({ show: true });
    expect(result.current.exiting).toBe(false);
    expect(result.current.visible).toBe(true);
    vi.useRealTimers();
  });

  it("defaults to 180ms duration", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show),
      { initialProps: { show: true } },
    );
    rerender({ show: false });

    act(() => {
      vi.advanceTimersByTime(179);
    });
    expect(result.current.visible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.visible).toBe(false);
    vi.useRealTimers();
  });
});
```

- [ ] **Step 2: Run the test to confirm it fails**

Run: `npx vitest run src/lib/useConditionalExit.test.ts`
Expected: FAIL — "Cannot find module './useConditionalExit'"

- [ ] **Step 3: Implement the hook**

Create `src/lib/useConditionalExit.ts`:

```typescript
import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_DURATION = 180; // matches --motion-duration-base

/**
 * Manages exit animation for conditionally-mounted elements.
 *
 * When `show` flips false → sets exiting=true for `duration` ms, then
 * sets visible=false (caller should unmount). When `show` flips true,
 * resets immediately.
 *
 * Unlike useDialogExit, this hook has no handleClose callback — the
 * caller controls `show` directly.
 */
export function useConditionalExit(show: boolean, duration = DEFAULT_DURATION) {
  const [visible, setVisible] = useState(show);
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const prevShowRef = useRef(show);

  useEffect(() => {
    if (show && !prevShowRef.current) {
      // Re-showing: reset immediately
      setVisible(true);
      setExiting(false);
      if (timerRef.current) clearTimeout(timerRef.current);
    } else if (!show && prevShowRef.current) {
      // Hiding: start exit animation
      setExiting(true);
      timerRef.current = setTimeout(() => {
        setExiting(false);
        setVisible(false);
      }, duration);
    }
    prevShowRef.current = show;
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [show, duration]);

  return { visible, exiting } as const;
}
```

- [ ] **Step 4: Run the test to confirm it passes**

Run: `npx vitest run src/lib/useConditionalExit.test.ts`
Expected: All 5 tests pass.

- [ ] **Step 5: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/useConditionalExit.ts src/lib/useConditionalExit.test.ts
git commit -m "feat(motion): add useConditionalExit hook for non-dialog exit animations

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Add exit class for inline forms

**Files:**
- Modify: `src/index.css` (add keyframe and class)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-inline-form-exit` CSS class

- [ ] **Step 1: Add the `aria-inline-form-exit` keyframe**

In `src/index.css`, after the `aria-inline-form-enter` keyframe block, add:

```css
@keyframes aria-inline-form-exit {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(6px);
  }
}
```

Mirror of the enter animation — exits downward (reverse of entering from below).

- [ ] **Step 2: Add the `.motion-inline-form-exit` class**

After the `.motion-inline-form-enter` class definition, add:

```css
.motion-inline-form-exit {
  animation: aria-inline-form-exit var(--motion-duration-base)
    var(--motion-ease-standard) forwards;
}
```

- [ ] **Step 3: Add to the reduced-motion block**

In the `@media (prefers-reduced-motion: reduce)` block, add `.motion-inline-form-exit` to the animation-killing selectors (same block as `.motion-fade-in`, `.motion-overlay-enter`, etc.).

- [ ] **Step 4: Update the contract script**

Add `.motion-inline-form-exit` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add inline-form-exit keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Wire exit animation into InlineForm component

**Files:**
- Modify: `src/components/ui/InlineForm.tsx` (add exit animation support)

**Interfaces:**
- Consumes: `useConditionalExit` from Task 1, `.motion-inline-form-exit` from Task 2
- Produces: new optional `show` prop on `InlineForm`

- [ ] **Step 1: Update InlineForm to support exit animations**

Replace the entire `src/components/ui/InlineForm.tsx` content with:

```tsx
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useConditionalExit } from "../../lib/useConditionalExit";
import { Card, type CardVariant } from "./Card";
import { IconButton } from "./IconButton";

interface InlineFormProps {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
  variant?: CardVariant;
  className?: string;
  headerAction?: ReactNode;
}

export function InlineForm({
  title,
  onClose,
  closeLabel,
  children,
  variant = "elevated",
  className,
  headerAction,
}: InlineFormProps) {
  return (
    <Card
      variant={variant}
      className={cn("motion-inline-form-enter", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-text">{title}</h3>
        <div className="flex items-center gap-1">
          {headerAction}
          <IconButton
            label={closeLabel}
            onClick={onClose}
            icon={<X size={18} />}
          />
        </div>
      </div>
      {children}
    </Card>
  );
}

/**
 * InlineForm with exit animation. Use this variant when the parent
 * controls visibility via a boolean. The form slides out before unmounting.
 *
 * Usage:
 * ```tsx
 * const [showForm, setShowForm] = useState(false);
 * // ...
 * {showForm && (
 *   <AnimatedInlineForm
 *     show={showForm}
 *     title="New Task"
 *     onClose={() => setShowForm(false)}
 *     closeLabel="Cancel"
 *   >
 *     <TaskForm ... />
 *   </AnimatedInlineForm>
 * )}
 * ```
 */
export function AnimatedInlineForm({
  show,
  title,
  onClose,
  closeLabel,
  children,
  variant = "elevated",
  className,
  headerAction,
}: InlineFormProps & { show: boolean }) {
  const { visible, exiting } = useConditionalExit(show);

  if (!visible) return null;

  return (
    <Card
      variant={variant}
      className={cn(
        exiting ? "motion-inline-form-exit" : "motion-inline-form-enter",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-text">{title}</h3>
        <div className="flex items-center gap-1">
          {headerAction}
          <IconButton
            label={closeLabel}
            onClick={onClose}
            icon={<X size={18} />}
          />
        </div>
      </div>
      {children}
    </Card>
  );
}
```

The original `InlineForm` stays unchanged — it's the simple "always enters" version. `AnimatedInlineForm` is the new variant that supports exit. This avoids breaking any existing callers.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/components/ui/`
Expected: All tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/InlineForm.tsx
git commit -m "feat(motion): add AnimatedInlineForm variant with exit animation

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Wire AnimatedInlineForm into one caller (TasksView) as proof

**Files:**
- Modify: `src/views/TasksView.tsx` (replace InlineForm with AnimatedInlineForm for the task creation form)

**Interfaces:**
- Consumes: `AnimatedInlineForm` from Task 3

- [ ] **Step 1: Update the import in TasksView**

In `src/views/TasksView.tsx`, find the InlineForm import:

```tsx
import { InlineForm } from "../components/ui/InlineForm";
```

Change to:

```tsx
import { AnimatedInlineForm } from "../components/ui/InlineForm";
```

- [ ] **Step 2: Replace the InlineForm usage with AnimatedInlineForm**

Find the conditional form rendering. It will look something like:

```tsx
{showForm ? (
  <InlineForm
    title="New Task"
    onClose={() => setShowForm(false)}
    closeLabel="Cancel task"
  >
    <TaskForm ... />
  </InlineForm>
) : (
  <Button ...>New Task</Button>
)}
```

Change to:

```tsx
{showForm ? (
  <AnimatedInlineForm
    show={showForm}
    title="New Task"
    onClose={() => setShowForm(false)}
    closeLabel="Cancel task"
  >
    <TaskForm ... />
  </AnimatedInlineForm>
) : (
  <Button ...>New Task</Button>
)}
```

Note: The `{showForm ? ... : ...}` ternary already controls mounting. The `AnimatedInlineForm` adds exit animation before unmount. When `showForm` goes false, the `show` prop triggers the exit animation, then the ternary condition removes it from the DOM.

Actually, there's a subtlety here. The ternary `{showForm ? <AnimatedInlineForm show={showForm} ...> : <Button>}` will unmount AnimatedInlineForm immediately when `showForm` becomes false, before the exit animation plays. The `useConditionalExit` hook delays `visible` becoming false, but the parent ternary already removed it.

The fix: always render `AnimatedInlineForm`, and only conditionally render the `Button`:

```tsx
<AnimatedInlineForm
  show={showForm}
  title="New Task"
  onClose={() => setShowForm(false)}
  closeLabel="Cancel task"
>
  <TaskForm ... />
</AnimatedInlineForm>
{!showForm && (
  <Button ...>New Task</Button>
)}
```

Wait, but this means the AnimatedInlineForm is always mounted (just hidden via `visible=false` returning `null`). When `showForm` is false and the exit animation finishes, `visible` becomes false and the component returns null. The Button appears. When `showForm` becomes true, `visible` immediately becomes true and the form appears with the enter animation.

This pattern works. But the Button should only appear when the form is not visible. Let me think about this more carefully...

The cleanest approach: render both, let AnimatedInlineForm manage its own visibility:

```tsx
{!showForm && (
  <Button onClick={() => setShowForm(true)} ...>New Task</Button>
)}
<AnimatedInlineForm
  show={showForm}
  title="New Task"
  onClose={() => setShowForm(false)}
  closeLabel="Cancel task"
>
  <TaskForm ... />
</AnimatedInlineForm>
```

When `showForm` is false: Button shows, AnimatedInlineForm returns null.
When `showForm` becomes true: Button hides, AnimatedInlineForm enters with animation.
When `showForm` becomes false: Button appears immediately, AnimatedInlineForm plays exit animation then returns null.

The brief overlap (Button visible + form exiting) is acceptable — the form is sliding away and the button is below it.

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Navigate to Tasks. Click "New Task" — the form should slide in from below. Close it — the form should slide back down before disappearing. The "New Task" button should reappear as the form exits.

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/views/TasksView.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 6: Commit**

```bash
git add src/views/TasksView.tsx
git commit -m "feat(motion): wire AnimatedInlineForm exit animation in TasksView

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 5: Create `useStaggerMount` hook

**Files:**
- Create: `src/lib/useStaggerMount.ts`
- Create: `src/lib/useStaggerMount.test.ts`

**Interfaces:**
- Produces: `useStaggerMount<T>(items: T[], staggerMs?: number) => Set<T>`

Returns a Set of items that have "arrived." On initial mount, items are added to the set one at a time with `staggerMs` intervals (default 30ms). After all items have arrived, the set includes everything. Subsequent item additions (new items appended to the array) also stagger in.

- [ ] **Step 1: Write the failing test**

Create `src/lib/useStaggerMount.test.ts`:

```typescript
import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStaggerMount } from "./useStaggerMount";

describe("useStaggerMount", () => {
  it("returns empty set initially, then stagger-reveals items", () => {
    vi.useFakeTimers();
    const items = [1, 2, 3, 4, 5];
    const { result } = renderHook(() => useStaggerMount(items, 30));

    // First item appears immediately (rAF fires in next microtask)
    expect(result.current.size).toBe(0);

    // Advance past first rAF
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current.has(1)).toBe(true);
    expect(result.current.size).toBe(1);

    // After 30ms, second item appears
    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(result.current.has(2)).toBe(true);
    expect(result.current.size).toBe(2);

    // After all stagger intervals, all items present
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(result.current.size).toBe(5);

    vi.useRealTimers();
  });

  it("adds new items with stagger when array grows", () => {
    vi.useFakeTimers();
    const initial = [1, 2, 3];
    const { result, rerender } = renderHook(
      ({ items }) => useStaggerMount(items, 30),
      { initialProps: { items: initial } },
    );

    // Let initial items arrive
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.size).toBe(3);

    // Add new items
    rerender({ items: [1, 2, 3, 4, 5] });

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(result.current.has(4)).toBe(true);
    expect(result.current.has(5)).toBe(true);

    vi.useRealTimers();
  });

  it("does not re-stagger existing items", () => {
    vi.useFakeTimers();
    const items = [1, 2, 3];
    const { result, rerender } = renderHook(
      ({ items }) => useStaggerMount(items, 30),
      { initialProps: { items: initial } },
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });
    const sizeBefore = result.current.size;

    // Re-render with same items
    rerender({ items: [1, 2, 3] });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.size).toBe(sizeBefore);

    vi.useRealTimers();
  });
});
```

Fix the test: `initial` is not defined, should be `initial` → `[1, 2, 3]`. Let me correct:

Actually looking again, the test uses `initial` as a variable name but it's not defined. Let me fix:

```typescript
    const initialItems = [1, 2, 3];
    const { result, rerender } = renderHook(
      ({ items }) => useStaggerMount(items, 30),
      { initialProps: { items: initialItems } },
    );
```

And the second test case similarly.

- [ ] **Step 2: Run the test to confirm it fails**

Run: `npx vitest run src/lib/useStaggerMount.test.ts`
Expected: FAIL — "Cannot find module './useStaggerMount'"

- [ ] **Step 3: Implement the hook**

Create `src/lib/useStaggerMount.ts`:

```typescript
import { useEffect, useRef, useState } from "react";

const DEFAULT_STAGGER_MS = 30;

/**
 * Returns a Set of items that have "arrived" with a stagger cadence.
 *
 * On mount, items are revealed one at a time with `staggerMs` intervals.
 * New items appended to the array also stagger in. Existing items are
 * never re-staggered.
 *
 * Usage:
 * ```tsx
 * const arrived = useStaggerMount(tasks, 30);
 * // ...
 * {tasks.map(task => (
 *   <div key={task.id} className={arrived.has(task.id) ? "motion-fade-in" : "opacity-0"}>
 *     ...
 *   </div>
 * ))}
 * ```
 */
export function useStaggerMount<T>(
  items: T[],
  staggerMs = DEFAULT_STAGGER_MS,
): Set<T> {
  const [arrived, setArrived] = useState<Set<T>>(() => new Set());
  const arrivedRef = useRef(new Set<T>());
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    const newItems = items.filter((item) => !arrivedRef.current.has(item));
    if (newItems.length === 0) return;

    // Clear any pending timers from previous runs
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];

    // Use rAF for the first item to avoid layout thrash on mount
    let rafId: number;
    const schedule = () => {
      newItems.forEach((item, index) => {
        const timer = setTimeout(() => {
          arrivedRef.current = new Set(arrivedRef.current).add(item);
          setArrived(new Set(arrivedRef.current));
        }, index * staggerMs);
        timersRef.current.push(timer);
      });
    };

    rafId = requestAnimationFrame(schedule);

    return () => {
      cancelAnimationFrame(rafId);
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [items, staggerMs]);

  // Reset arrived set when items are removed
  useEffect(() => {
    const itemSet = new Set(items);
    const removed = [...arrivedRef.current].filter((item) => !itemSet.has(item));
    if (removed.length > 0) {
      for (const item of removed) arrivedRef.current.delete(item);
      setArrived(new Set(arrivedRef.current));
    }
  }, [items]);

  return arrived;
}
```

- [ ] **Step 4: Run the test to confirm it passes**

Run: `npx vitest run src/lib/useStaggerMount.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/useStaggerMount.ts src/lib/useStaggerMount.test.ts
git commit -m "feat(motion): add useStaggerMount hook for sequential list reveals

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 6: Wire stagger into HomeView task list

**Files:**
- Modify: `src/views/HomeView.tsx` (apply stagger to the task list on initial load)

**Interfaces:**
- Consumes: `useStaggerMount` from Task 5, existing `motion-fade-in` class

- [ ] **Step 1: Add the stagger hook to HomeView**

In `src/views/HomeView.tsx`, add the import:

```tsx
import { useStaggerMount } from "../lib/useStaggerMount";
```

After the state declarations (around line 50), add:

```tsx
const visibleTaskIds = [
  ...(isTodayTab ? [...visibleOverdue, ...visibleToday] : visibleTomorrow),
].map((t) => t.id);
const arrivedTasks = useStaggerMount(visibleTaskIds, 30);
```

- [ ] **Step 2: Update renderTask to use stagger**

Find the `renderTask` function. Update it to apply the fade-in class only to arrived tasks:

```tsx
const renderTask = (task: Task, showDueMetadata: boolean) => (
  <div
    key={task.id}
    className={arrivedTasks.has(task.id) ? "motion-fade-in" : "opacity-0"}
  >
    <TaskItem
      task={task}
      compact
      showDueMetadata={showDueMetadata}
      pending={pendingTaskIds.has(task.id)}
      exiting={completedAndExiting.has(task.id)}
      onToggleComplete={(taskId) => void handleToggleComplete(taskId)}
      onClick={(selectedTask) => onOpenTask(selectedTask.id)}
    />
  </div>
);
```

The wrapper div holds the stagger class. Items start invisible (`opacity-0`) and fade in one by one with 30ms intervals. The total stagger for 6 tasks is 150ms — barely perceptible as a sequence, but enough to prevent the wall-of-content effect.

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Home view should load tasks with a brief cascade — each task fades in ~30ms after the previous one. Navigate away and back — the stagger should replay (because the route wrapper remounts the view with a new key). Navigate between "Today" and "Tomorrow" tabs — the stagger should replay for the new set.

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 6: Commit**

```bash
git add src/views/HomeView.tsx
git commit -m "feat(motion): add stagger to HomeView task list reveal

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 7: Wire stagger into NotesView note list

**Files:**
- Modify: `src/views/NotesView.tsx` (apply stagger to note list on initial load)

**Interfaces:**
- Consumes: `useStaggerMount` from Task 5

- [ ] **Step 1: Add the stagger hook to NotesView**

In `src/views/NotesView.tsx`, add the import:

```tsx
import { useStaggerMount } from "../lib/useStaggerMount";
```

Find the section where notes are rendered in a list. Add the stagger hook before the render:

```tsx
const noteIds = notes.map((n) => n.id);
const arrivedNotes = useStaggerMount(noteIds, 30);
```

- [ ] **Step 2: Wrap each note item with stagger class**

Find the note list rendering (it will be a `.map()` over `notes`). Wrap each item's container:

```tsx
{notes.map((note) => (
  <div
    key={note.id}
    className={arrivedNotes.has(note.id) ? "motion-fade-in" : "opacity-0"}
  >
    <NoteListItem ... />
  </div>
))}
```

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Navigate to Notes. Notes should cascade in with 30ms intervals. Navigate to a different note and back — the list should replay the stagger.

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 6: Commit**

```bash
git add src/views/NotesView.tsx
git commit -m "feat(motion): add stagger to NotesView note list reveal

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```
