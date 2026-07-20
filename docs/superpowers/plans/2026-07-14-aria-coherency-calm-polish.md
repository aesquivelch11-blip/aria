# Aria Coherency and Calm Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the visual incoherencies left after the token/motion plans — a missing `--danger` token, `text-white` drift on accent fills, emoji icons in search, onboarding theme-label drift, two stray radii, dead skeleton code — and add one signature "water-drop" ripple when a task is completed.

**Architecture:** All changes ride the existing semantic-token system in `src/index.css` and the existing deterministic guardrails (`npm run check:contrast`, `npm run check:ui-patterns`). No new components, no new dependencies, no redesign. The ripple is a one-shot CSS `box-shadow` keyframe gated by a `useRef` transition check so it fires only when a task *transitions* to completed, never on initial render.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS v4 (`@theme` in `src/index.css`), Vitest 2 + Testing Library + jsdom, lucide-react, Node.js ESM scripts.

---

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`); do not create branches or switch.
- **Prefix every terminal command with `rtk`** (e.g. `rtk git status`, `rtk npm run test:run`). `rtk` is a token-saving wrapper; it passes commands through unchanged when it has no filter, so it is always safe.
- The working tree is dirty with user-owned work. **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter.
- Task 0 saves a backup patch of the pre-existing dirty state. After that, staging whole files with `rtk git add <path>` is acceptable even if the file contained pre-existing modifications — the backup patch preserves the original state, and nothing is ever discarded.
- Do not add dependencies. Do not modify `package.json` or lockfiles.
- The scanner `scripts/check-ui-patterns.mjs` fails the build if any file outside `src/components/search/SearchPalette.tsx` / `src/index.css` contains the word "glass", or if any file contains `transition-all`, `animate-check-pop`, or `hover:shadow-lg`, or if `src/App.tsx` contains `animate-fade-in`. Never introduce these.
- After every task, these must pass:
  - `rtk npm run check:ui-patterns` → `UI pattern check passed.`
  - `rtk npm run check:contrast` → `Contrast check passed: ...`
- Do not run `npm run tauri dev` or any cargo command; this plan is frontend-only.
- Keep all existing public component props unchanged.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/index.css` | Modify | Add `--danger` token (both themes) + Tailwind mapping; add task-check ripple keyframe + reduced-motion opt-out. |
| `scripts/check-contrast.mjs` | Modify | Add `danger` to the locked palettes and the checked text tokens. |
| `src/components/notes/NoteEditor.tsx` | Modify | `text-white` → `text-accent-foreground` on active toolbar buttons (6 spots). |
| `src/components/goals/DailyCheckInCard.tsx` | Modify | Same swap (1 spot). |
| `src/components/projects/ProjectDetail.tsx` | Modify | Same swap (2 spots). |
| `src/components/goals/DailySystemList.tsx` | Modify | Same swap (1 spot). |
| `src/components/goals/rituals/WantsReview.tsx` | Modify | Same swap (1 spot). |
| `src/components/search/SearchPalette.tsx` | Modify | Replace emoji entity markers with lucide icons. |
| `src/components/onboarding/steps/ThemeStep.tsx` | Modify | "Paper Light" → "Slate Light"; `rounded-lg` → `rounded-input`; preview hexes match real tokens. |
| `src/capture/CaptureApp.tsx` | Modify | `rounded-2xl` → `rounded-card`. |
| `src/components/ui/Skeleton.tsx` | Modify | Delete unused `SkeletonLine` export. |
| `src/components/tasks/TaskItem.tsx` | Modify | One-shot completion ripple, transition-gated. |
| `src/components/tasks/TaskItem.test.tsx` | Modify | New test: ripple fires only on the 0→1 transition. |

---

### Task 0: Snapshot the dirty working tree

**Files:** none modified.

- [ ] **Step 1: Record status and save a backup patch**

```powershell
rtk git status
rtk git diff > .git/pre-coherency-plan-backup.patch
```

Expected: `.git/pre-coherency-plan-backup.patch` exists and is non-empty (the tree has pre-existing modifications). This file is never committed; it lives under `.git/` purely as a safety copy.

- [ ] **Step 2: Confirm the guardrails pass before you change anything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: `UI pattern check passed.` and `Contrast check passed: 40 pairs across 2 themes.`

If either fails BEFORE you make any change, STOP and report — the baseline is broken and this plan's expectations won't hold.

---

### Task 1: Add the `--danger` token and extend the contrast guardrail

Two components (`src/views/HomeView.tsx:108`, `src/components/home/QuickTaskInput.tsx:72`) already use `text-danger`, but no `--danger` token exists — the class silently generates no CSS and error text renders in the default color. Define the token, map it for Tailwind, and lock it into the contrast checker.

**Files:**
- Modify: `src/index.css`
- Modify: `scripts/check-contrast.mjs`

- [ ] **Step 1: Add the token to both theme blocks in `src/index.css`**

In the `:root[data-theme="dark"]` block, immediately after the line `--warning: #d0ad72;`, add:

```css
  --danger: #d09a9a;
```

In the `:root[data-theme="light"]` block, immediately after the line `--warning: #8a642b;`, add:

```css
  --danger: #8a3b41;
```

- [ ] **Step 2: Add the Tailwind mapping**

In the `@theme inline` block of `src/index.css`, immediately after the line `--color-warning: var(--warning);`, add:

```css
  --color-danger: var(--danger);
```

- [ ] **Step 3: Lock the token into `scripts/check-contrast.mjs`**

In the `expectedPalettes.light` object, after the line `warning: "#8a642b",` add:

```js
    danger: "#8a3b41",
```

In the `expectedPalettes.dark` object, after the line `warning: "#d0ad72",` add:

```js
    danger: "#d09a9a",
```

In the `textTokens` array, after the entry `"warning",` add:

```js
  "danger",
```

- [ ] **Step 4: Run the contrast check**

```powershell
rtk npm run check:contrast
```

Expected: `Contrast check passed: 46 pairs across 2 themes.` (was 40; `danger` adds 3 surface pairs per theme). Both danger values clear WCAG AA 4.5:1 on `bg`, `surface`, and `surface-elevated` — if the script reports a failure, you mistyped a hex; re-check Step 1/3 values character by character.

- [ ] **Step 5: Run the UI pattern check and test suite**

```powershell
rtk npm run check:ui-patterns
rtk npm run test:run
```

Expected: `UI pattern check passed.` and all tests pass (exit code 0).

- [ ] **Step 6: Commit**

```powershell
rtk git add src/index.css scripts/check-contrast.mjs
rtk git commit -m "fix: define the missing danger token and guard its contrast"
```

---

### Task 2: Replace `text-white` with `text-accent-foreground` on accent fills

The token plan established that accent fills use `text-accent-foreground` (dark theme uses a *dark* foreground on the pale accent — `text-white` there is a contrast bug). Eleven code occurrences drifted. Do NOT touch `src/components/ui/Button.test.tsx` — its mention of `text-white` is a `not.toHaveClass` assertion that must stay.

**Files:**
- Modify: `src/components/notes/NoteEditor.tsx` (lines ~60, 64, 72, 76, 80, 87)
- Modify: `src/components/goals/DailyCheckInCard.tsx` (line ~67)
- Modify: `src/components/projects/ProjectDetail.tsx` (lines ~85, 89)
- Modify: `src/components/goals/DailySystemList.tsx` (line ~76)
- Modify: `src/components/goals/rituals/WantsReview.tsx` (line ~77)

- [ ] **Step 1: Apply the replacement in every listed file**

In each listed location, replace the exact substring `bg-accent text-white` with `bg-accent text-accent-foreground`. Examples of the six NoteEditor lines (bold shown; italic/H3/list/tasks/link are identical in shape):

Before:
```tsx
className={`rounded-button px-2 py-1 text-xs ${editor.isActive("bold") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
```

After:
```tsx
className={`rounded-button px-2 py-1 text-xs ${editor.isActive("bold") ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text"}`}>
```

DailySystemList before/after:
```tsx
? "border-accent bg-accent text-white"
```
```tsx
? "border-accent bg-accent text-accent-foreground"
```

DailyCheckInCard before/after:
```tsx
isHit ? "border-accent bg-accent text-white" : "border-border bg-surface text-text-secondary hover:border-accent/50"
```
```tsx
isHit ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-text-secondary hover:border-accent/50"
```

ProjectDetail (both view-mode buttons) before/after:
```tsx
className={cn("rounded-button p-1.5 transition-colors", viewMode === "list" ? "bg-accent text-white" : "text-text-secondary hover:text-text")}>
```
```tsx
className={cn("rounded-button p-1.5 transition-colors", viewMode === "list" ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text")}>
```
(and the same for the `"kanban"` button on the next line)

WantsReview before/after:
```tsx
want.decision === d ? "bg-accent text-white" : "bg-surface text-text-secondary hover:text-text"
```
```tsx
want.decision === d ? "bg-accent text-accent-foreground" : "bg-surface text-text-secondary hover:text-text"
```

- [ ] **Step 2: Verify the sweep is complete**

```powershell
rtk grep "text-white" src
```

Expected: exactly one result — `src/components/ui/Button.test.tsx` (the `not.toHaveClass("text-white")` assertion). If any other file appears, fix it the same way.

- [ ] **Step 3: Run checks and tests**

```powershell
rtk npm run check:ui-patterns
rtk npm run test:run
```

Expected: both pass.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/components/notes/NoteEditor.tsx src/components/goals/DailyCheckInCard.tsx src/components/projects/ProjectDetail.tsx src/components/goals/DailySystemList.tsx src/components/goals/rituals/WantsReview.tsx
rtk git commit -m "fix: use accent-foreground on all accent fills"
```

---

### Task 3: Replace SearchPalette emoji markers with lucide icons

The app uses lucide-react everywhere except the search palette, which uses emoji (📝, 📁, 🎯…). Swap to the same lucide icons the Sidebar already uses for the same entities.

**Files:**
- Modify: `src/components/search/SearchPalette.tsx`

- [ ] **Step 1: Expand the lucide import**

Replace:
```tsx
import { Search, X } from "lucide-react";
```
with:
```tsx
import {
  CheckSquare,
  Compass,
  FolderKanban,
  Mountain,
  Search,
  StickyNote,
  Target,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
```

- [ ] **Step 2: Replace the `ENTITY_ICONS` map**

Replace:
```tsx
const ENTITY_ICONS: Record<string, string> = {
  task: "✓",
  note: "📝",
  project: "📁",
  goal: "🎯",
  checkpoint: "🏔️",
  mission: "🧭",
};
```
with:
```tsx
const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
};
```

- [ ] **Step 3: Render the icon component instead of the string**

Inside the results renderer, find:
```tsx
                  {items.map((result) => {
                    const index = results.indexOf(result);
```
and add one line so it reads:
```tsx
                  {items.map((result) => {
                    const index = results.indexOf(result);
                    const Icon = ENTITY_ICONS[result.entity_type];
```

Then find:
```tsx
                        <span aria-hidden="true" className="text-sm">
                          {ENTITY_ICONS[result.entity_type] ?? "•"}
                        </span>
```
and replace with:
```tsx
                        {Icon ? (
                          <Icon
                            aria-hidden="true"
                            size={16}
                            strokeWidth={1.5}
                            className="flex-shrink-0 text-text-tertiary"
                          />
                        ) : (
                          <span aria-hidden="true" className="text-sm">
                            {"•"}
                          </span>
                        )}
```

- [ ] **Step 4: Run the palette's tests and the checks**

```powershell
rtk npx vitest run src/components/search/SearchPalette.test.tsx
rtk npm run check:ui-patterns
```

Expected: all SearchPalette tests pass (they assert dialog semantics and focus behavior, not the emoji), and the pattern check passes.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/search/SearchPalette.tsx
rtk git commit -m "fix: lucide entity icons in search palette"
```

---

### Task 4: Align onboarding theme step with Settings

Settings (and its tests) call the themes "Slate Dark" / "Slate Light", but onboarding says "Paper Light". The preview swatches also use hexes that don't match the real tokens, and `rounded-lg` instead of the radius scale.

**Files:**
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`

- [ ] **Step 1: Fix the dark preview swatch**

Replace:
```tsx
          <div className="mb-3 h-20 w-32 rounded-lg" style={{ background: "#1a1b1e" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#353840]" />
              <div className="h-2 w-10 rounded bg-[#7e96ac]" />
            </div>
          </div>
```
with:
```tsx
          <div className="mb-3 h-20 w-32 rounded-input" style={{ background: "#1a1b1e" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#383c45]" />
              <div className="h-2 w-10 rounded bg-[#9fb4c7]" />
            </div>
          </div>
```

- [ ] **Step 2: Fix the light preview swatch and its label**

Replace:
```tsx
          <div className="mb-3 h-20 w-32 rounded-lg" style={{ background: "#f2f2f4" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#dcdee3]" />
              <div className="h-2 w-10 rounded bg-[#7e96ac]" />
            </div>
          </div>
          <span className="text-sm text-text">Paper Light</span>
```
with:
```tsx
          <div className="mb-3 h-20 w-32 rounded-input" style={{ background: "#f2f3f5" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#d9dde2]" />
              <div className="h-2 w-10 rounded bg-[#526b82]" />
            </div>
          </div>
          <span className="text-sm text-text">Slate Light</span>
```

- [ ] **Step 3: Run checks and tests**

```powershell
rtk npm run check:ui-patterns
rtk npm run test:run
```

Expected: both pass.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/components/onboarding/steps/ThemeStep.tsx
rtk git commit -m "fix: onboarding theme previews match the real tokens and labels"
```

---

### Task 5: Normalize the capture window radius

**Files:**
- Modify: `src/capture/CaptureApp.tsx` (line ~86)

- [ ] **Step 1: Replace the stray radius**

Replace:
```tsx
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface-elevated px-4 py-3 shadow-sm" style={{ height: "100%" }}>
```
with:
```tsx
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface-elevated px-4 py-3 shadow-sm" style={{ height: "100%" }}>
```

- [ ] **Step 2: Verify no other stray radii remain in app code**

```powershell
rtk grep "rounded-2xl" src
rtk grep "rounded-lg" src
```

Expected: no matches in either search (Task 4 removed the `rounded-lg` pair).

- [ ] **Step 3: Commit**

```powershell
rtk git add src/capture/CaptureApp.tsx
rtk git commit -m "fix: capture window uses the card radius"
```

---

### Task 6: Delete the dead `SkeletonLine` export

**Files:**
- Modify: `src/components/ui/Skeleton.tsx`

- [ ] **Step 1: Confirm it is unused**

```powershell
rtk grep "SkeletonLine" src
```

Expected: exactly one match — the definition in `src/components/ui/Skeleton.tsx`. If any OTHER file imports it, STOP and report instead of deleting.

- [ ] **Step 2: Delete the export**

Remove these three lines from the end of `src/components/ui/Skeleton.tsx`:

```tsx
export function SkeletonLine({ width = "full" }: { width?: string }) {
  return <Skeleton className={`h-4 w-${width}`} />;
}
```

(The template literal `w-${width}` was also broken under Tailwind's static extraction — deleting it removes that hazard too.)

- [ ] **Step 3: Run the type check and tests**

```powershell
rtk npx tsc --noEmit
rtk npm run test:run
```

Expected: both pass with no errors.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/components/ui/Skeleton.tsx
rtk git commit -m "chore: drop unused SkeletonLine"
```

---

### Task 7: One-shot completion ripple on task check

The signature calm moment: completing a task emits a single soft ring from the checkbox, like a drop hitting water. It must fire only when the task *transitions* to completed in place — never on initial render of already-completed tasks (lists reload after toggling; React reconciles by `key={task.id}`, so the component instance survives the reload and the transition is observable via a ref).

**Files:**
- Modify: `src/components/tasks/TaskItem.test.tsx`
- Modify: `src/index.css`
- Modify: `src/components/tasks/TaskItem.tsx`

- [ ] **Step 1: Write the failing test**

Add this test inside the existing `describe("TaskItem", ...)` block in `src/components/tasks/TaskItem.test.tsx`, after the last `it(...)`:

```tsx
  it("ripples only when a task transitions to completed", () => {
    const onToggleComplete = vi.fn();
    const onClick = vi.fn();
    const { rerender } = render(
      <TaskItem task={task} onToggleComplete={onToggleComplete} onClick={onClick} />,
    );

    const pending = screen.getByRole("button", { name: "Mark as done" });
    expect(pending.querySelector("span")).not.toHaveClass("motion-task-check-ripple");

    rerender(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const done = screen.getByRole("button", { name: "Mark as not done" });
    expect(done.querySelector("span")).toHaveClass("motion-task-check-ripple");
  });

  it("does not ripple for tasks that mount already completed", () => {
    render(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
      />,
    );

    const done = screen.getByRole("button", { name: "Mark as not done" });
    expect(done.querySelector("span")).not.toHaveClass("motion-task-check-ripple");
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx
```

Expected: FAIL — the first new test fails on `toHaveClass("motion-task-check-ripple")` because the class does not exist yet. The second new test passes trivially. All pre-existing tests still pass.

- [ ] **Step 3: Add the keyframe to `src/index.css`**

Immediately after the `.motion-task-check-enter { ... }` rule, add:

```css
@keyframes aria-task-check-ripple {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent); }
  to { box-shadow: 0 0 0 14px color-mix(in srgb, var(--accent) 0%, transparent); }
}

.motion-task-check-ripple {
  animation: aria-task-check-ripple 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
```

Inside the existing `@media (prefers-reduced-motion: reduce)` block, add (as its own rule, before the closing brace of the media query):

```css
  .motion-task-check-ripple {
    animation: none !important;
  }
```

Note: 420ms deliberately exceeds the 160–240ms vocabulary of the earlier motion plan — this is the app's single slow "settle" accent, and it animates only `box-shadow` (no layout, no transform), fires once, and is fully disabled under reduced motion.

- [ ] **Step 4: Gate the class on the completion transition in `src/components/tasks/TaskItem.tsx`**

Add the React import at the top of the file (line 1 area):

```tsx
import { useEffect, useRef } from "react";
```

Inside the `TaskItem` function, immediately after the line `const isCompleted = task.completed === 1;`, add:

```tsx
  const wasCompletedRef = useRef(isCompleted);
  const justCompleted = isCompleted && !wasCompletedRef.current;
  useEffect(() => {
    wasCompletedRef.current = isCompleted;
  });
```

Then find the inner check-circle span:

```tsx
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-200",
            isCompleted
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border group-hover:border-accent",
          )}
        >
```

and add the ripple class as a third `cn` argument:

```tsx
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-200",
            isCompleted
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border group-hover:border-accent",
            justCompleted && "motion-task-check-ripple",
          )}
        >
```

(If Task 2 has not run yet and the span still says `text-white`, keep whatever foreground class is present and only append the `justCompleted && ...` line — the two tasks are independent.)

- [ ] **Step 5: Run the tests to verify they pass**

```powershell
rtk npx vitest run src/components/tasks/TaskItem.test.tsx
```

Expected: PASS — all tests including both new ones.

- [ ] **Step 6: Run the full guardrails**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: everything passes.

- [ ] **Step 7: Commit**

```powershell
rtk git add src/index.css src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx
rtk git commit -m "feat: soft one-shot ripple when a task is completed"
```

---

### Task 8: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all four pass.

- [ ] **Step 2: Optional visual spot-check (no Tauri needed)**

```powershell
rtk npm run dev
```

The Vite server prints `Local: http://localhost:1420/`. Open that URL in a browser, run `localStorage.setItem("aria-onboarded", "true")` in the devtools console, reload. Data views show error/skeleton states (no Tauri backend in a plain browser — this is expected); verify the Settings appearance labels, and that no layout is broken. Stop the server afterward (Ctrl+C).

- [ ] **Step 3: Report**

List each task's commit hash (`rtk git log --oneline -8`) and confirm the four verification commands pass.
