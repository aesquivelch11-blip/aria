# Plan 3: Complexity Cleanups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove two pieces of dead/duplicated code with zero behavior change: a no-op `if` block in `habitChains.ts` and three copy-pasted `setState` updates in `HomeView.tsx`.

**Architecture:** Both changes are pure refactors. The `habitChains.ts` `if` block has an empty body (only a comment) and its condition is re-computed verbatim two lines later. The `HomeView.tsx` `markTaskCompleted` applies the identical `.map()` transform to three separate state arrays that all share the type `Task[]`; a single loop over the three setters replaces the repetition. No tests change — the existing suite guards behavior.

**Tech Stack:** TypeScript, React, Vitest. Package manager: `pnpm`.

## Global Constraints

- Prefix every shell command with `rtk`.
- Windows / PowerShell.
- These are refactors: no test is added. Correctness is verified by the existing suite passing unchanged (`rtk vitest run`).
- Do NOT change any observable output. If a test fails after either change, the change was not behavior-preserving — revert it and stop.

## Deferred (do NOT implement here)

Two audit findings are intentionally left out of this plan; do not act on them:

- **Native focus-trap hook.** The hand-rolled `FOCUSABLE_SELECTOR` + Tab handler is duplicated across `HabitForm.tsx`, `SearchPalette.tsx`, and `ConfirmDialog.tsx`. Consolidating into a `useFocusTrap` hook (or native `<dialog>`) is a cross-file, behavior-sensitive refactor that needs its own plan with focus/keyboard tests. Not here.
- **Deleting the `per: "week"` schedule path.** It has no UI writer today, but it is part of the `HabitFrequencyConfig` type (`src/db/types.ts:86`) and is exercised by `habitChains.test.ts` (`freqWeek` fixtures). Removing it is a typed-API narrowing decision for a human, not a mechanical cleanup.

---

### Task 1: Delete the no-op `atRisk` block in habitChains.ts

**Files:**
- Modify: `src/lib/habitChains.ts` (inside `computeChains`, lines 202-218)

**Interfaces:** none changed. The `atRisk` value and `computeChains` return are identical before and after.

**Background:** The `if (...) { /* comment only */ }` block does nothing at runtime; its condition is duplicated into the real `const atRisk` just below it. The only content worth keeping is the explanatory comment inside the dead block, which is merged into the comment above the surviving `const atRisk`.

- [ ] **Step 1: Replace the block**

Find this exact region in `computeChains` (lines 202-218):

```ts
  // atRisk: exactly one consecutive scheduled miss ending at the last scheduled bead
  const lastSched = schedBeads[schedBeads.length - 1];
  if (
    lastSched &&
    !lastSched.done &&
    consecutiveScheduledMisses === 1 &&
    !breakOpen
  ) {
    // ponytail: schedules ending with a break or >1 miss aren't "at risk" — they're broken or resigned
  }

  const broken = beads.some((b) => b.isBreak);
  const atRisk =
    !!lastSched &&
    !lastSched.done &&
    consecutiveScheduledMisses === 1 &&
    !breakOpen;
```

Replace the entire region with (dead `if` removed, its comment merged upward):

```ts
  // atRisk: exactly one consecutive scheduled miss ending at the last scheduled
  // bead. Schedules ending with a break or >1 miss aren't "at risk" — they're
  // broken or resigned.
  const lastSched = schedBeads[schedBeads.length - 1];
  const broken = beads.some((b) => b.isBreak);
  const atRisk =
    !!lastSched &&
    !lastSched.done &&
    consecutiveScheduledMisses === 1 &&
    !breakOpen;
```

- [ ] **Step 2: Run the habit tests to confirm no behavior change**

Run:

```powershell
rtk vitest run src/lib/habitChains.test.ts
```

Expected: ALL tests PASS (identical results to before the edit).

- [ ] **Step 3: Commit**

```powershell
rtk git add src/lib/habitChains.ts
rtk git commit -m "refactor(habits): delete no-op atRisk block"
```

---

### Task 2: Collapse the three repeated updates in `markTaskCompleted`

**Files:**
- Modify: `src/views/HomeView.tsx` (`markTaskCompleted`, lines 84-107)

**Interfaces:** none changed. `markTaskCompleted(id: number, completed: 0 | 1)` behaves identically.

**Background:** `todaysTasks`, `overdueTasks`, and `tomorrowsTasks` are all declared `useState<Task[]>([])` (lines 35-37), so their setters share the type `React.Dispatch<React.SetStateAction<Task[]>>`. Putting the three setters in one array and looping lets TypeScript infer `current` and `task` with no explicit annotations. The `.map()` body is copied unchanged.

- [ ] **Step 1: Replace the function body**

Find `markTaskCompleted` (lines 84-107):

```ts
  const markTaskCompleted = (id: number, completed: 0 | 1) => {
    const completedAt = completed === 1 ? new Date().toISOString() : null;
    setTodaysTasks((current) =>
      current.map((task) =>
        task.id === id
          ? { ...task, completed, completed_at: completedAt }
          : task,
      ),
    );
    setOverdueTasks((current) =>
      current.map((task) =>
        task.id === id
          ? { ...task, completed, completed_at: completedAt }
          : task,
      ),
    );
    setTomorrowsTasks((current) =>
      current.map((task) =>
        task.id === id
          ? { ...task, completed, completed_at: completedAt }
          : task,
      ),
    );
  };
```

Replace the entire function with:

```ts
  const markTaskCompleted = (id: number, completed: 0 | 1) => {
    const completedAt = completed === 1 ? new Date().toISOString() : null;
    for (const setTasks of [
      setTodaysTasks,
      setOverdueTasks,
      setTomorrowsTasks,
    ]) {
      setTasks((current) =>
        current.map((task) =>
          task.id === id
            ? { ...task, completed, completed_at: completedAt }
            : task,
        ),
      );
    }
  };
```

- [ ] **Step 2: Typecheck + run the HomeView tests**

Run:

```powershell
rtk vitest run src/views/HomeView.test.tsx
```

Expected: ALL tests PASS. If TypeScript reports an error like "This expression is not callable" on `setTasks`, the three state types are not identical — STOP and revert (this should not happen; all three are `useState<Task[]>`).

- [ ] **Step 3: Commit**

```powershell
rtk git add src/views/HomeView.tsx
rtk git commit -m "refactor(home): collapse repeated markTaskCompleted updates"
```

---

### Task 3: Final full-suite verification

**Files:** none.

- [ ] **Step 1: Run the entire test suite**

Run:

```powershell
rtk vitest run
```

Expected: all tests PASS. This confirms both refactors were behavior-preserving across the whole project.

---

## Self-Review

- **Spec coverage:** Complexity findings "no-op atRisk block" (Task 1) and "markTaskCompleted 3× repetition" (Task 2) are both covered. Deferred findings (focus-trap hook, `per: "week"` deletion) are explicitly listed as out of scope with reasons.
- **Placeholder scan:** No TBD/TODO. Full before/after code shown for each edit.
- **Type consistency:** All three setters are `Dispatch<SetStateAction<Task[]>>` (states declared `useState<Task[]>` at `HomeView.tsx:35-37`), so the loop form type-checks. No new types introduced.
