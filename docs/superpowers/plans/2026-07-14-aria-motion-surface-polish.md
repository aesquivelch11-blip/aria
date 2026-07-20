# Aria Motion and Surface Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce repeated ghost-card, glass, and generic motion treatments without redesigning Aria or changing existing product behavior.

**Architecture:** Build on the accessibility-token and responsive-home-shell plans, then enforce the visual constraints with a deterministic source scanner. Keep one small Card API, a CSS-only purposeful motion vocabulary, solid tonal application surfaces, and a single semantically grouped Settings surface; preserve the responsive shell and Kanban overflow contracts established by plan 2.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Vitest 2, Testing Library, Node.js ESM, Vite 5, Tauri 2

## Global Constraints

- This is plan 3. Execute `docs/superpowers/plans/2026-07-14-aria-accessibility-token-foundation.md` and `docs/superpowers/plans/2026-07-14-aria-responsive-home-shell.md` first.
- Do not execute this plan until both prerequisite implementations are present in the working tree.
- The prerequisite accessibility-token work owns accessible colors, focus treatment, and `npm run check:contrast`; preserve those tokens and behaviors.
- The prerequisite responsive-home-shell work owns shell breakpoints, Sidebar responsive/collapsed behavior, Home layout, and Kanban horizontal overflow; preserve its responsive structure and classes.
- Source files are currently dirty. Treat every pre-existing modification and untracked file as user-owned work. Never run `git reset`, `git restore`, `git checkout`, `git clean`, or an automatic formatter across the repository.
- Before editing a dirty file, inspect its current diff with the exact file-specific commands in each task. Stage only this plan's hunks with `git add -p`, then inspect `git diff --cached` before every commit.
- Do not redesign screens, add product features, or alter persistence, search, drag-and-drop, capture, settings, keyboard, focus, or responsive behavior.
- Add no animation library and no dependency.
- Use CSS transitions/keyframes only, with durations from 160ms through 240ms and non-bouncy easing.
- Keep glass only on the SearchPalette dialog surface. Do not use glass on Sidebar, Kanban, Capture, Cards, Settings, or ordinary content surfaces.
- Do not add inertial scrolling, `scroll-smooth`, parallax, spring/bounce motion, gradients, noise textures, or broadly applied entrance animation.
- Retain and verify `prefers-reduced-motion` behavior.
- Use Bricolage Grotesque semibold for `CardTitle` by default. Crimson Pro is opt-in through `reflective` only.
- Settings theme labels must be exactly `Slate Dark` and `Slate Light`, matching the post-plan-1 onboarding copy.
- Do not commit before beginning execution. The commit commands below are for the implementing agent after each verified task.

---

## Prerequisite Contracts and File Map

The implementing agent must see these contracts before changing code:

- `Card` will expose `variant?: "panel" | "plain" | "elevated"`, defaulting to `"panel"`.
- `CardTitle` will expose `reflective?: boolean`, defaulting to `false`.
- `SearchPalette` is the only component allowed to consume the `glass` utility.
- `motion-dialog-enter`, `motion-inline-form-enter`, `motion-task-check-enter`, `motion-sidebar-width`, and `motion-sidebar-label` are the only new motion classes.
- Plan 2's Sidebar state/props and Kanban horizontal overflow markup remain authoritative. This plan adds motion/surface classes without replacing that state model.
- `scripts/check-ui-patterns.mjs` recursively scans `src/`, sorts paths and diagnostics, reports every violation, and exits non-zero on failure.

Files created by this plan:

- `scripts/check-ui-patterns.mjs` — deterministic prohibited-pattern scanner.
- `src/components/ui/Card.test.tsx` — Card variants and title typography contract.

- `src/views/SettingsView.test.tsx` — grouped Settings semantics, labels, and preserved controls.

Files modified by this plan:

- `package.json` — add `check:ui-patterns` only; do not change dependencies.
- `src/index.css` — purposeful motion classes and reduced-motion equivalents; retain SearchPalette glass utility.
- `src/App.tsx` — remove the universal view fade wrapper.
- `src/components/ui/Card.tsx` — explicit variants and default sans title typography.
- `src/components/ui/Button.tsx` — explicit transition properties.
- `src/components/layout/Sidebar.tsx` — solid surface and purposeful width/label transitions.
- `src/components/search/SearchPalette.tsx` — retain the sole glass use and use dialog-specific entrance motion.
- `src/components/tasks/TaskItem.tsx` and the plan-1-created `src/components/tasks/TaskItem.test.tsx` — explicit transitions and task-check entrance while retaining the accessible sibling-button contract.
- `src/components/projects/KanbanBoard.tsx` — solid tonal columns/cards while preserving plan 2 overflow.
- `src/capture/CaptureApp.tsx` — solid capture surface.
- `src/views/SettingsView.tsx` — one grouped semantic settings surface and consistent theme labels.
- `src/components/goals/AntiGoalList.tsx`, `src/components/goals/CheckpointList.tsx`, `src/components/goals/DailySystemList.tsx`, `src/components/projects/ProjectDetail.tsx`, `src/views/GoalsView.tsx`, `src/views/ProjectsView.tsx`, `src/views/TasksView.tsx` — inline-form entrance class.
- `src/components/goals/rituals/AnnualReview.tsx`, `src/components/goals/rituals/MonthlyCheckIn.tsx`, `src/components/goals/rituals/WantsReview.tsx`, `src/components/projects/ProjectDetail.tsx`, `src/views/GoalsView.tsx`, `src/views/ProjectsView.tsx`, `src/views/TasksView.tsx` — migrate `elevated` boolean Card calls to `variant="elevated"`.
- Every source file returned by the check-first `transition-all` scan, currently `BigGoalCard.tsx`, `DailyCheckInCard.tsx`, `DailySystemList.tsx`, `MissionCard.tsx`, `Sidebar.tsx`, `NoteListItem.tsx`, `OnboardingWizard.tsx`, `ThemeStep.tsx`, `KanbanBoard.tsx`, `ProjectCard.tsx`, `TaskItem.tsx`, `Button.tsx`, and `Card.tsx` — replace broad transitions with the explicit class listed in Task 4.

### Task 1: Verify prerequisites and add the failing UI-pattern checker

**Files:**
- Create: `scripts/check-ui-patterns.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: completed plan 1 script `npm run check:contrast`; completed plan 2 responsive Sidebar/Kanban structure.
- Produces: package script `check:ui-patterns`; executable checker with exit code `0` only when all five prohibited patterns are absent.

- [ ] **Step 1: Verify the prerequisite plan files and implementations before touching source**

Run:

```bash
test -f docs/superpowers/plans/2026-07-14-aria-accessibility-token-foundation.md
test -f docs/superpowers/plans/2026-07-14-aria-responsive-home-shell.md
npm run check:contrast
```

Expected:

```text
Both test commands exit 0.
check:contrast exits 0 and prints its passing contrast summary.
```

If either file check fails or `check:contrast` is not defined, stop execution because plan 1 or plan 2 is not present. Do not compensate for missing prerequisite work inside this plan.

- [ ] **Step 2: Record the dirty baseline without changing it**

Run:

```bash
git --no-optional-locks status --short
git --no-pager diff -- src/App.tsx src/index.css src/components/layout/Sidebar.tsx src/components/search/SearchPalette.tsx src/components/tasks/TaskItem.tsx src/views/SettingsView.tsx
```

Expected:

```text
The status may contain modified and untracked source files. The diff is review-only and must remain intact except for the narrow hunks specified below.
```

Keep the status output available during implementation. If a later status entry disappears without being intentionally staged and committed, stop and recover the user's change before continuing.

- [ ] **Step 3: Run the check-first searches and save the terminal output in the execution log**

Run:

```bash
grep -RIn --include='*.ts' --include='*.tsx' --include='*.css' 'transition-all' src
grep -RIn --include='*.ts' --include='*.tsx' --include='*.css' '\bglass\b' src
grep -n 'animate-fade-in' src/App.tsx
grep -RIn --include='*.ts' --include='*.tsx' --include='*.css' 'animate-check-pop' src
grep -RIn --include='*.tsx' 'hover:shadow-lg' src
```

Expected before cleanup:

```text
transition-all reports the current source matches.
glass reports SearchPalette plus disallowed Sidebar, Kanban, and Capture uses; src/index.css may also report the utility definition.
src/App.tsx reports the view-level animate-fade-in wrapper.
animate-check-pop reports its legacy CSS utility/reduced-motion references.
hover:shadow-lg reports BigGoalCard and ProjectCard unless prerequisite work already removed them.
```

The exact line numbers may differ after plans 1 and 2. Every reported source match must be classified and removed by Tasks 3 and 4, except `glass` in `src/components/search/SearchPalette.tsx` and the `glass` definition/variables in `src/index.css`.

- [ ] **Step 4: Create the deterministic checker**

Create `scripts/check-ui-patterns.mjs` with this complete content:

```js
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(projectRoot, "src");
const sourceExtensions = new Set([".css", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const allowedGlassFiles = new Set([
  "src/components/search/SearchPalette.tsx",
  "src/index.css",
]);

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectSourceFiles(absolutePath));
    } else if (sourceExtensions.has(path.extname(entry.name))) {
      files.push(absolutePath);
    }
  }

  return files;
}

function relativePath(absolutePath) {
  return path.relative(projectRoot, absolutePath).split(path.sep).join("/");
}

function addViolation(violations, file, lineNumber, rule, line) {
  violations.push({ file, lineNumber, rule, excerpt: line.trim() });
}

const violations = [];
const files = await collectSourceFiles(sourceRoot);

for (const absolutePath of files) {
  const file = relativePath(absolutePath);
  const lines = (await readFile(absolutePath, "utf8")).split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;

    if (line.includes("transition-all")) {
      addViolation(violations, file, lineNumber, "Use explicit transition properties instead of transition-all", line);
    }

    if (!allowedGlassFiles.has(file) && /\bglass\b/.test(line)) {
      addViolation(violations, file, lineNumber, "Glass is allowed only in SearchPalette", line);
    }

    if (file === "src/App.tsx" && line.includes("animate-fade-in")) {
      addViolation(violations, file, lineNumber, "App views must not use a universal fade", line);
    }

    if (line.includes("animate-check-pop")) {
      addViolation(violations, file, lineNumber, "Remove the legacy check-pop utility", line);
    }

    if (line.includes("hover:shadow-lg")) {
      addViolation(violations, file, lineNumber, "Ghost-card hover elevation is prohibited", line);
    }
  });
}

violations.sort((a, b) =>
  a.file.localeCompare(b.file)
  || a.lineNumber - b.lineNumber
  || a.rule.localeCompare(b.rule)
);

if (violations.length > 0) {
  console.error("UI pattern check failed:");
  for (const violation of violations) {
    console.error(`- ${violation.file}:${violation.lineNumber} ${violation.rule}`);
    console.error(`  ${violation.excerpt}`);
  }
  process.exitCode = 1;
} else {
  console.log("UI pattern check passed.");
}
```

- [ ] **Step 5: Add the package script without changing any dependency**

Add this entry after `test:run` in `package.json`, including the comma required before it:

```json
"test:run": "vitest run",
"check:ui-patterns": "node scripts/check-ui-patterns.mjs"
```

Run:

```bash
npm install --package-lock-only --ignore-scripts
```

Expected:

```text
up to date
```

Inspect `git diff -- package-lock.json`. Expected: no dependency changes. If npm rewrites unrelated lock metadata, leave `package-lock.json` unstaged and do not include it in this plan's commits.

- [ ] **Step 6: Verify the checker fails on the pre-cleanup source**

Run:

```bash
npm run check:ui-patterns
```

Expected: exit code `1`, beginning with:

```text
UI pattern check failed:
```

Expected diagnostics include at least one current match for `transition-all`, disallowed `glass`, App `animate-fade-in`, `animate-check-pop`, and `hover:shadow-lg`. This is the required red/check-first result.

- [ ] **Step 7: Commit only the checker contract**

Run:

```bash
git add package.json scripts/check-ui-patterns.mjs
git --no-pager diff --cached --check
git --no-pager diff --cached --name-only
git --no-pager diff --cached
git commit -m "Add UI pattern regression checker"
```

Expected staged paths:

```text
package.json
scripts/check-ui-patterns.mjs
```

Expected commit result: one commit containing only the checker and package script. The checker intentionally remains red until Task 4 removes the recorded debt.

### Task 2: Introduce explicit Card variants and title typography

**Files:**
- Create: `src/components/ui/Card.test.tsx`
- Modify: `src/components/ui/Card.tsx`
- Modify: `src/components/goals/rituals/AnnualReview.tsx`
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx`
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/ProjectsView.tsx`
- Modify: `src/views/TasksView.tsx`

**Interfaces:**
- Consumes: existing `cn(...classes): string` from `src/lib/utils.ts`.
- Produces: `CardVariant = "panel" | "plain" | "elevated"`; `<Card variant="panel">`; `<CardTitle reflective>`.

- [ ] **Step 1: Write the failing Card contract tests**

Create `src/components/ui/Card.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, CardTitle } from "./Card";

describe("Card", () => {
  it("renders panel, plain, and elevated variants", () => {
    const { container, rerender } = render(<Card>Panel</Card>);
    expect(container.firstElementChild).toHaveClass("border", "border-border", "bg-surface");
    expect(container.firstElementChild).not.toHaveClass("shadow-sm");

    rerender(<Card variant="plain">Plain</Card>);
    expect(container.firstElementChild).toHaveClass("bg-transparent");
    expect(container.firstElementChild).not.toHaveClass("border", "shadow-sm");

    rerender(<Card variant="elevated">Elevated</Card>);
    expect(container.firstElementChild).toHaveClass("border", "border-border", "bg-surface-elevated", "shadow-sm");
  });

  it("uses sans semibold titles and makes serif reflective titles opt-in", () => {
    const { rerender } = render(<CardTitle>Today</CardTitle>);
    expect(screen.getByRole("heading", { name: "Today" })).toHaveClass("font-sans", "font-semibold");
    expect(screen.getByRole("heading", { name: "Today" })).not.toHaveClass("font-serif");

    rerender(<CardTitle reflective>Reflection</CardTitle>);
    expect(screen.getByRole("heading", { name: "Reflection" })).toHaveClass("font-serif", "font-semibold");
    expect(screen.getByRole("heading", { name: "Reflection" })).not.toHaveClass("font-sans");
  });
});
```

- [ ] **Step 2: Run the Card tests and verify the new API is red**

Run:

```bash
npm run test:run -- src/components/ui/Card.test.tsx
```

Expected: FAIL because `variant`/`reflective` are not implemented and the existing title has `font-serif` rather than `font-sans font-semibold`.

- [ ] **Step 3: Replace Card with the explicit implementation**

Replace `src/components/ui/Card.tsx` with:

```tsx
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

export type CardVariant = "panel" | "plain" | "elevated";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: CardVariant;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  panel: "border border-border bg-surface",
  plain: "bg-transparent",
  elevated: "border border-border bg-surface-elevated shadow-sm",
};

export function Card({ children, className, variant = "panel", ...props }: CardProps) {
  return (
    <div className={cn("rounded-card p-6", CARD_VARIANTS[variant], className)} {...props}>
      {children}
    </div>
  );
}

interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  children: ReactNode;
  reflective?: boolean;
}

export function CardTitle({ children, className, reflective = false, ...props }: CardTitleProps) {
  return (
    <h3
      className={cn(
        "mb-4 text-lg font-semibold text-text",
        reflective ? "font-serif" : "font-sans",
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  );
}
```

This deliberately removes Card-wide transitions. Surface changes are selected explicitly by the caller; ordinary content panels do not hover or animate.

- [ ] **Step 4: Migrate every boolean elevated call site**

Run the discovery command first:

```bash
grep -RIn --include='*.tsx' '<Card elevated' src
```

For every result, replace:

```tsx
<Card elevated>
```

with:

```tsx
<Card variant="elevated">
```

and replace:

```tsx
<Card elevated className="motion-inline-form-enter">
```

or the current pre-Task-3 entrance class form with:

```tsx
<Card variant="elevated" className="motion-inline-form-enter">
```

At the current baseline, the exact files are:

```text
src/components/goals/rituals/AnnualReview.tsx
src/components/goals/rituals/MonthlyCheckIn.tsx
src/components/goals/rituals/WantsReview.tsx
src/components/projects/ProjectDetail.tsx
src/views/GoalsView.tsx
src/views/ProjectsView.tsx
src/views/TasksView.tsx
```

Do not convert default `<Card>` usages mechanically to `plain` or `elevated`; default `panel` preserves their existing solid panel behavior.

- [ ] **Step 5: Verify the Card API and migration**

Run:

```bash
npm run test:run -- src/components/ui/Card.test.tsx
grep -RIn --include='*.tsx' '<Card elevated' src || true
npm run build
```

Expected:

```text
Card.test.tsx passes both tests.
The grep prints no matches.
The TypeScript/Vite build completes successfully.
```

- [ ] **Step 6: Commit only Card API work**

For dirty call-site files, stage only the `elevated`-to-`variant` hunks:

```bash
git add src/components/ui/Card.tsx src/components/ui/Card.test.tsx
git add -p src/components/goals/rituals/AnnualReview.tsx src/components/goals/rituals/MonthlyCheckIn.tsx src/components/goals/rituals/WantsReview.tsx src/components/projects/ProjectDetail.tsx src/views/GoalsView.tsx src/views/ProjectsView.tsx src/views/TasksView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached --name-only
git --no-pager diff --cached
git commit -m "Add explicit Card surface variants"
```

Expected: the cached diff contains the new test/API and only Card prop migration hunks in existing files.

### Task 3: Replace generic entrance motion with purposeful classes

**Files:**
- Modify: `src/components/tasks/TaskItem.test.tsx`
- Modify: `src/index.css`
- Modify: `src/App.tsx`
- Modify: `src/components/search/SearchPalette.tsx`
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/goals/AntiGoalList.tsx`
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/DailySystemList.tsx`
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/ProjectsView.tsx`
- Modify: `src/views/TasksView.tsx`

**Interfaces:**
- Consumes: plan 2's responsive Sidebar classes/state; Task 2's `Card variant="elevated"` API.
- Produces: CSS classes `motion-dialog-enter`, `motion-inline-form-enter`, `motion-task-check-enter`, `motion-sidebar-width`, and `motion-sidebar-label`.

- [ ] **Step 1: Add the failing task-check behavior test to the plan-1 test file**

Plan 1 creates `src/components/tasks/TaskItem.test.tsx` with a shared `task` fixture and a `describe("TaskItem", ...)` block. Append this complete test inside that existing `describe` block; retain the two accessibility tests already present:

```tsx
it("animates only the entering check and preserves toggle isolation", () => {
  const onToggleComplete = vi.fn();
  const onClick = vi.fn();
  render(
    <TaskItem
      task={{ ...task, completed: 1, completed_at: "2026-07-14T12:00:00" }}
      onToggleComplete={onToggleComplete}
      onClick={onClick}
    />,
  );

  const toggle = screen.getByRole("button", { name: "Mark as not done" });
  expect(toggle.querySelector("svg")).toHaveClass("motion-task-check-enter");

  fireEvent.click(toggle);
  expect(onToggleComplete).toHaveBeenCalledWith(7);
  expect(onClick).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run the TaskItem test and verify it fails for the missing class**

Run:

```bash
npm run test:run -- src/components/tasks/TaskItem.test.tsx
```

Expected: FAIL because the rendered check icon does not have `motion-task-check-enter`.

- [ ] **Step 3: Replace the legacy motion section in `src/index.css`**

Preserve all prerequisite token, contrast, focus, scrollbar, editor, and responsive CSS. In the motion section, retain `aria-fade-in` for the SearchPalette backdrop and replace the old slide/scale/check-pop/accordion/stagger definitions with this exact block:

```css
/* ── Purposeful motion system ─────────────────────────────────────── */

@keyframes aria-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes aria-dialog-enter {
  from { opacity: 0; transform: translateY(-6px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes aria-inline-form-enter {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes aria-task-check-enter {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}

.animate-fade-in {
  animation: aria-fade-in 180ms ease-out both;
}

.motion-dialog-enter {
  animation: aria-dialog-enter 200ms cubic-bezier(0.2, 0, 0, 1) both;
}

.motion-inline-form-enter {
  animation: aria-inline-form-enter 180ms cubic-bezier(0.2, 0, 0, 1) both;
}

.motion-task-check-enter {
  animation: aria-task-check-enter 160ms cubic-bezier(0.2, 0, 0, 1) both;
}

.motion-sidebar-width {
  transition: width 220ms cubic-bezier(0.2, 0, 0, 1);
}

.motion-sidebar-label {
  transition: opacity 160ms ease-out, max-width 200ms cubic-bezier(0.2, 0, 0, 1);
}

.pressable {
  transition: transform 100ms ease-out, opacity 100ms ease-out;
  will-change: transform;
}

.pressable:active {
  transform: scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .animate-fade-in,
  .motion-dialog-enter,
  .motion-inline-form-enter,
  .motion-task-check-enter {
    animation: aria-fade-in 100ms ease-out both;
  }

  .motion-sidebar-width,
  .motion-sidebar-label {
    transition: none !important;
  }

  .pressable:active {
    transform: none;
  }

  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 100ms !important;
  }
}
```

The removed definitions must include `aria-check-pop`, `aria-accordion-open`, `.animate-check-pop`, `.stagger-1` through `.stagger-8`, and any unused bounce utility introduced by prerequisite changes. Also remove the now-unused generic `aria-slide-up`, `aria-slide-down`, `aria-scale-in`, `.animate-slide-up`, `.animate-slide-down`, and `.animate-scale-in` definitions after their consumers are migrated in Step 6.

- [ ] **Step 4: Remove the universal App view fade**

In `src/App.tsx`, replace:

```tsx
<AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
  <div key={activeView} className="animate-fade-in">
    {views[activeView]}
  </div>
</AppShell>
```

with:

```tsx
<AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
  {views[activeView]}
</AppShell>
```

If plan 2 added Sidebar props, keep those exact props and remove only the keyed animated wrapper.

- [ ] **Step 5: Apply motion to SearchPalette, TaskItem, and Sidebar**

In `src/components/search/SearchPalette.tsx`, keep `glass` and replace the dialog's generic entrance class:

```tsx
className="motion-dialog-enter glass relative w-full max-w-xl rounded-card border border-border shadow-xl"
```

Keep `animate-fade-in` only on the backdrop:

```tsx
<div className="absolute inset-0 bg-black/30 backdrop-blur-sm animate-fade-in" />
```

In `src/components/tasks/TaskItem.tsx`, add the task-check class only to the conditionally mounted icon:

```tsx
{isCompleted && <Check className="motion-task-check-enter" size={12} strokeWidth={3} />}
```

In `src/components/layout/Sidebar.tsx`, append `motion-sidebar-width` to the existing plan-2 `<nav>` class list without removing its `w-16 lg:w-64` responsive widths. Plan 2 gives every destination button an `aria-label`; replace each visually hidden navigation text span and the Settings text span with these exact classes so the visual label can transition without changing the accessible name:

```tsx
<span
  aria-hidden="true"
  className="motion-sidebar-label max-w-0 overflow-hidden whitespace-nowrap opacity-0 lg:max-w-40 lg:opacity-100"
>
  {item.label}
</span>
```

```tsx
<span
  aria-hidden="true"
  className="motion-sidebar-label max-w-0 overflow-hidden whitespace-nowrap opacity-0 lg:max-w-40 lg:opacity-100"
>
  Settings
</span>
```

Apply the same class list to a plan-2 Aria wordmark text span if that wordmark is hidden in the 64px rail. Do not animate icons, active indicators, focus rings, or the entire Sidebar with transforms.

- [ ] **Step 6: Apply the inline-form class to every directly mounted inline form**

Use these exact class changes:

```tsx
// src/components/goals/AntiGoalList.tsx
<div className="motion-inline-form-enter flex gap-2">

// src/components/goals/CheckpointList.tsx
<Card className="motion-inline-form-enter py-4">

// src/components/goals/DailySystemList.tsx
<Card className="motion-inline-form-enter py-4">

// src/components/projects/ProjectDetail.tsx
<Card variant="elevated" className="motion-inline-form-enter">

// src/views/GoalsView.tsx — both New Mission and New/Edit Goal surfaces
<Card variant="elevated" className="motion-inline-form-enter">

// src/views/ProjectsView.tsx
<Card variant="elevated" className="motion-inline-form-enter">

// src/views/TasksView.tsx
<Card variant="elevated" className="motion-inline-form-enter">
```

Replace each existing `animate-slide-up` token rather than retaining both classes. Do not add entrance motion to lists, pages, cards, Kanban columns, Settings sections, or route/view changes.

- [ ] **Step 7: Verify the purposeful motion contract**

Run:

```bash
npm run test:run -- src/components/tasks/TaskItem.test.tsx
grep -RIn --include='*.tsx' 'animate-slide-up\|animate-slide-down\|animate-scale-in\|animate-check-pop\|stagger-[1-8]' src || true
grep -RIn --include='*.css' 'aria-check-pop\|aria-accordion-open\|aria-bounce\|stagger-[1-8]' src || true
grep -n 'motion-dialog-enter' src/components/search/SearchPalette.tsx
grep -RIn --include='*.tsx' 'motion-inline-form-enter' src/components/goals src/components/projects src/views
grep -n 'motion-task-check-enter' src/components/tasks/TaskItem.tsx
grep -n 'motion-sidebar-width\|motion-sidebar-label' src/components/layout/Sidebar.tsx
```

Expected:

```text
TaskItem.test.tsx passes.
The two legacy-motion greps print no matches.
SearchPalette reports one motion-dialog-enter use.
Inline-form grep reports AntiGoalList, CheckpointList, DailySystemList, ProjectDetail, GoalsView twice, ProjectsView, and TasksView.
TaskItem reports one motion-task-check-enter use.
Sidebar reports its width class and every label class.
```

- [ ] **Step 8: Commit only purposeful motion changes**

Run:

```bash
git add src/components/tasks/TaskItem.test.tsx
git add -p src/index.css src/App.tsx src/components/search/SearchPalette.tsx src/components/tasks/TaskItem.tsx src/components/layout/Sidebar.tsx src/components/goals/AntiGoalList.tsx src/components/goals/CheckpointList.tsx src/components/goals/DailySystemList.tsx src/components/projects/ProjectDetail.tsx src/views/GoalsView.tsx src/views/ProjectsView.tsx src/views/TasksView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached
git commit -m "Replace generic motion with purposeful cues"
```

Expected: no unrelated dirty hunks are staged. The commit contains motion CSS, direct class consumers, the App wrapper removal, and the TaskItem test.

### Task 4: Remove repeated glass/ghost surfaces and all broad transitions

**Files:**
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/projects/KanbanBoard.tsx`
- Modify: `src/capture/CaptureApp.tsx`
- Modify: `src/components/goals/BigGoalCard.tsx`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/goals/DailySystemList.tsx`
- Modify: `src/components/goals/MissionCard.tsx`
- Modify: `src/components/notes/NoteListItem.tsx`
- Modify: `src/components/onboarding/OnboardingWizard.tsx`
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`
- Modify: `src/components/projects/ProjectCard.tsx`
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/ui/Button.tsx`
- Modify: every additional file returned by `grep -RIn 'transition-all' src` after prerequisite plans.

**Interfaces:**
- Consumes: plan 2 Kanban overflow wrapper; Task 1 checker; Task 3 motion classes.
- Produces: only SearchPalette uses `glass`; no `transition-all`; no `hover:shadow-lg`; Kanban uses solid tonal surfaces.

- [ ] **Step 1: Remove glass from Sidebar and Capture without changing behavior**

In `src/components/layout/Sidebar.tsx`, replace only the `glass` token with the solid surface tokens:

```tsx
bg-surface border-r border-border
```

Keep plan 2 responsive/collapsed classes and `motion-sidebar-width` unchanged.

In `src/capture/CaptureApp.tsx`, replace the root class with:

```tsx
<div
  className="flex items-center gap-3 rounded-2xl border border-border bg-surface-elevated px-4 py-3 shadow-sm"
  style={{ height: "100%" }}
>
```

Keep focus-on-mount, prefix parsing, Enter save, Escape close, saved feedback, and Tauri window behavior unchanged.

- [ ] **Step 2: Make Kanban columns/cards solid and retain plan 2 horizontal overflow**

In `src/components/projects/KanbanBoard.tsx`, keep the exact outer `overflow-x-auto` region, documented inner minimum width, and test attributes implemented by plan 2. Do not add a second scroller or change plan 2's width value. Keep all dnd-kit hooks, handlers, attributes, listeners, transforms, and inline drag transition.

Replace only each column's visual class with:

```tsx
className="min-h-[200px] rounded-card border border-border bg-surface p-3"
```

Replace the `KanbanCard` visual class with:

```tsx
className="cursor-pointer rounded-button border border-border bg-surface-elevated p-3 transition-colors duration-200 hover:border-accent"
```

The inline dnd-kit `style.transition` is allowed because it is drag-state-specific and is not the prohibited Tailwind `transition-all` utility.

- [ ] **Step 3: Replace every current broad transition with the listed explicit properties**

Apply these exact replacements while preserving all conditional state classes and event handlers:

```text
src/components/goals/BigGoalCard.tsx
  Base: transition-colors duration-200
  Hover: hover:border-accent/40 hover:bg-surface-elevated
  Remove: hover:shadow-lg

src/components/goals/DailyCheckInCard.tsx
  transition-[background-color,border-color,color] duration-200

src/components/goals/DailySystemList.tsx
  transition-[background-color,border-color,color] duration-200

src/components/goals/MissionCard.tsx
  transition-[background-color,border-color] duration-200

src/components/layout/Sidebar.tsx navigation and Settings buttons
  transition-colors duration-200

src/components/notes/NoteListItem.tsx
  transition-[background-color,border-color] duration-200

src/components/onboarding/OnboardingWizard.tsx progress dots
  transition-colors duration-200

src/components/onboarding/steps/ThemeStep.tsx theme buttons
  transition-colors duration-200

src/components/projects/KanbanBoard.tsx KanbanCard
  transition-colors duration-200

src/components/projects/ProjectCard.tsx
  Base: transition-colors duration-200
  Hover: hover:border-accent/40 hover:bg-surface-elevated
  Remove: hover:shadow-lg

src/components/tasks/TaskItem.tsx row
  transition-colors duration-200

src/components/tasks/TaskItem.tsx toggle button
  transition-colors duration-200

src/components/tasks/TaskItem.tsx visual check circle
  transition-[background-color,border-color,color] duration-200

src/components/ui/Button.tsx base
  transition-[background-color,border-color,color] duration-200
```

`src/components/ui/Card.tsx` must have no transition utility after Task 2. For any additional `transition-all` match introduced by plans 1 or 2, list the CSS properties that component actually changes, choose `transition-colors` when it changes only foreground/background/border colors, and use an arbitrary `transition-[property-a,property-b]` list otherwise. Never replace `transition-all` with another broad selector.

- [ ] **Step 4: Verify all automated UI-pattern rules now pass**

Run:

```bash
npm run check:ui-patterns
grep -RIn --include='*.ts' --include='*.tsx' --include='*.css' 'transition-all' src || true
grep -RIn --include='*.tsx' '\bglass\b' src | grep -v 'src/components/search/SearchPalette.tsx' || true
grep -RIn --include='*.tsx' 'hover:shadow-lg' src || true
```

Expected:

```text
UI pattern check passed.
All three grep pipelines print no matches.
```

Also run:

```bash
npm run test:run -- src/components/ui/Card.test.tsx src/components/tasks/TaskItem.test.tsx
npm run build
```

Expected: both targeted test files pass and the build succeeds.

- [ ] **Step 5: Commit the solid-surface and transition cleanup**

Run:

```bash
git add -p src/components/layout/Sidebar.tsx src/components/projects/KanbanBoard.tsx src/capture/CaptureApp.tsx src/components/goals/BigGoalCard.tsx src/components/goals/DailyCheckInCard.tsx src/components/goals/DailySystemList.tsx src/components/goals/MissionCard.tsx src/components/notes/NoteListItem.tsx src/components/onboarding/OnboardingWizard.tsx src/components/onboarding/steps/ThemeStep.tsx src/components/projects/ProjectCard.tsx src/components/tasks/TaskItem.tsx src/components/ui/Button.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached
git commit -m "Use solid surfaces and explicit transitions"
```



### Task 5: Consolidate Settings into one semantic grouped surface

**Files:**
- Create: `src/views/SettingsView.test.tsx`
- Modify: `src/views/SettingsView.tsx`

**Interfaces:**
- Consumes: Task 2 `<Card variant="panel">`; existing `useTheme`, `metaRepo`, `googleCalendarProvider`, and Tauri dialog APIs.
- Produces: one Card surface containing six named `<section>` regions; exact labels `Slate Dark` and `Slate Light`.

- [ ] **Step 1: Write failing Settings semantics and behavior tests**

Create `src/views/SettingsView.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../stores/theme";
import { SettingsView } from "./SettingsView";

const mocks = vi.hoisted(() => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
  isAuthenticated: vi.fn(),
  authenticate: vi.fn(),
  signOut: vi.fn(),
  open: vi.fn(),
}));

vi.mock("../db/repositories/meta", () => ({
  getMeta: mocks.getMeta,
  setMeta: mocks.setMeta,
}));

vi.mock("../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    isAuthenticated: mocks.isAuthenticated,
    authenticate: mocks.authenticate,
    signOut: mocks.signOut,
  },
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
}));

function renderSettings() {
  return render(
    <ThemeProvider>
      <SettingsView />
    </ThemeProvider>,
  );
}

describe("SettingsView", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-theme", "dark");
    mocks.getMeta.mockReset();
    mocks.setMeta.mockReset();
    mocks.isAuthenticated.mockReset();
    mocks.authenticate.mockReset();
    mocks.signOut.mockReset();
    mocks.open.mockReset();
    mocks.getMeta.mockImplementation(async (key: string) => {
      if (key === "hotkey") return "Ctrl+Shift+Space";
      if (key === "launch-on-startup") return "false";
      return null;
    });
    mocks.isAuthenticated.mockResolvedValue(false);
    mocks.authenticate.mockResolvedValue(true);
    mocks.signOut.mockResolvedValue(undefined);
    mocks.setMeta.mockResolvedValue(undefined);
  });

  it("renders one grouped surface with six named semantic sections", async () => {
    const { container } = renderSettings();

    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());
    expect(container.querySelectorAll("section")).toHaveLength(6);
    expect(screen.getByRole("region", { name: "Appearance" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Quick capture" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Startup" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Data" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "About" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slate Dark" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slate Light" })).toBeInTheDocument();
    expect(screen.queryByText("Warm Dark")).not.toBeInTheDocument();
    expect(screen.queryByText("Warm Light")).not.toBeInTheDocument();
  });

  it("preserves theme, startup, and calendar controls", async () => {
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Slate Light" }));
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-theme", "light");
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Launch Aria on Windows startup" }));
    expect(mocks.setMeta).toHaveBeenCalledWith("launch-on-startup", "true");

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));
    await waitFor(() => expect(mocks.authenticate).toHaveBeenCalled());
    expect(await screen.findByText("Connected (read-only)")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the Settings tests and verify the repeated-card layout is red**

Run:

```bash
npm run test:run -- src/views/SettingsView.test.tsx
```

Expected: FAIL because the current Settings view lacks named `<section>` regions and still renders `Warm Dark`/`Warm Light`.

- [ ] **Step 3: Clean the Settings imports without changing handlers**

Use this import block at the top of `src/views/SettingsView.tsx`:

```tsx
import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Calendar, Database, Download, Info, Keyboard, Moon, Power, Sun } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import * as metaRepo from "../db/repositories/meta";
import { googleCalendarProvider } from "../lib/calendar/googleCalendar";
import { useTheme } from "../stores/theme";
```

Remove unused `CardTitle`, `cn`, `getCurrentWindow`, and `invoke` imports. Keep the state, effects, and handlers from the current component unchanged.

- [ ] **Step 4: Replace only the Settings return block with one grouped surface**

Use this complete return block after the existing handlers:

```tsx
return (
  <div className="mx-auto max-w-2xl space-y-6">
    <h2 className="font-serif text-2xl text-text">Settings</h2>

    <Card variant="panel" className="overflow-hidden p-0">
      <section aria-labelledby="settings-appearance" className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            {theme === "dark" ? (
              <Moon className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            ) : (
              <Sun className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            )}
            <div>
              <h3 id="settings-appearance" className="font-sans text-sm font-semibold text-text">
                Appearance
              </h3>
              <p className="mt-1 text-xs text-text-secondary">Choose the application color theme.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={theme === "dark" ? "primary" : "secondary"}
              onClick={() => setTheme("dark")}
            >
              Slate Dark
            </Button>
            <Button
              variant={theme === "light" ? "primary" : "secondary"}
              onClick={() => setTheme("light")}
            >
              Slate Light
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="settings-capture" className="border-t border-border p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Keyboard className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            <div>
              <h3 id="settings-capture" className="font-sans text-sm font-semibold text-text">
                Quick capture
              </h3>
              <p className="mt-1 text-xs text-text-secondary">Open capture from anywhere with a keyboard shortcut.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-button border border-border bg-surface-elevated px-4 py-2">
              <span className="font-mono text-sm text-text">{hotkey}</span>
            </div>
            <Button variant="secondary" onClick={handleHotkeyRecord}>
              {testingHotkey ? "Press keys..." : "Change"}
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="settings-calendar" className="border-t border-border p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Calendar className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            <div>
              <h3 id="settings-calendar" className="font-sans text-sm font-semibold text-text">
                Calendar
              </h3>
              <p className="mt-1 text-xs text-text-secondary">Read events from Google Calendar.</p>
            </div>
          </div>
          {calendarConnected ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-success">Connected (read-only)</span>
              <Button variant="ghost" onClick={handleCalendarDisconnect}>Disconnect</Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              onClick={async () => {
                const success = await googleCalendarProvider.authenticate();
                if (success) setCalendarConnected(true);
              }}
            >
              Connect Calendar
            </Button>
          )}
        </div>
      </section>

      <section aria-labelledby="settings-startup" className="border-t border-border p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Power className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            <div>
              <h3 id="settings-startup" className="font-sans text-sm font-semibold text-text">
                Startup
              </h3>
              <p className="mt-1 text-xs text-text-secondary">Control whether Aria opens when Windows starts.</p>
            </div>
          </div>
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={launchOnStartup}
              onChange={(event) => handleStartupToggle(event.target.checked)}
              className="h-5 w-5 rounded border-border accent-accent"
            />
            <span className="text-sm text-text">Launch Aria on Windows startup</span>
          </label>
        </div>
      </section>

      <section aria-labelledby="settings-data" className="border-t border-border p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
            <div>
              <h3 id="settings-data" className="font-sans text-sm font-semibold text-text">
                Data
              </h3>
              <p className="mt-1 max-w-md text-xs text-text-secondary">
                All your data is stored locally in a single SQLite file. No cloud, no telemetry.
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={handleExportData}>
            <Download size={14} strokeWidth={1.5} /> Export data (backup)
          </Button>
        </div>
      </section>

      <section aria-labelledby="settings-about" className="border-t border-border p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
          <div>
            <h3 id="settings-about" className="font-sans text-sm font-semibold text-text">
              About
            </h3>
            <div className="mt-2 space-y-1 text-sm text-text-secondary">
              <p><span className="font-medium text-text">Aria</span> v0.1.0</p>
              <p>MIT Licensed — Open Source</p>
              <p>A calm space for your goals, tasks, and thoughts.</p>
              <p className="text-xs text-text-tertiary">Built with Tauri, React, and Tailwind CSS.</p>
            </div>
          </div>
        </div>
      </section>
    </Card>
  </div>
);
```

This is one visual group with six semantic rows. It preserves every existing action and state while removing six identical Cards.

- [ ] **Step 5: Verify Settings semantics, labels, and behavior**

Run:

```bash
npm run test:run -- src/views/SettingsView.test.tsx
grep -n 'Warm Dark\|Warm Light' src/views/SettingsView.tsx || true
grep -n 'Slate Dark\|Slate Light' src/views/SettingsView.tsx src/components/onboarding/steps/ThemeStep.tsx
npm run check:ui-patterns
npm run build
```

Expected:

```text
SettingsView.test.tsx passes both tests.
The Warm-label grep prints no matches.
The Slate-label grep shows both exact labels in Settings and onboarding.
UI pattern check passed.
The build succeeds.
```

If onboarding still says `Paper Light`, the prerequisite accessibility-token implementation is incomplete; fix that prerequisite on its own plan/commit rather than folding it into this plan.

- [ ] **Step 6: Commit the grouped Settings surface**

Run:

```bash
git add src/views/SettingsView.test.tsx
git add -p src/views/SettingsView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached
git commit -m "Group Settings into one semantic surface"
```

Expected: one test file and only the Settings import/markup hunks are committed; existing handler behavior is not rewritten.

### Task 6: Run final automated and manual validation

**Files:**
- Verify only; modify a file only when a failure is directly caused by this plan.

**Interfaces:**
- Consumes: all prior task outputs and prerequisite plan checks.
- Produces: a green checker/test/build record and completed manual reduced-motion/keyboard checklist.

- [ ] **Step 1: Re-run the focused tests first**

Run:

```bash
npm run test:run -- src/components/ui/Card.test.tsx src/components/tasks/TaskItem.test.tsx src/views/SettingsView.test.tsx
```

Expected:

```text
3 test files pass.
All tests in those files pass.
```

- [ ] **Step 2: Run both deterministic design checks**

Run:

```bash
npm run check:contrast
npm run check:ui-patterns
```

Expected:

```text
The contrast checker exits 0 with its passing summary.
UI pattern check passed.
```

- [ ] **Step 3: Run the full unit suite and production build**

Run:

```bash
npm run test:run
npm run build
```

Expected:

```text
Vitest exits 0 with all test files passing.
TypeScript exits 0.
Vite completes a production build and writes dist assets.
```

- [ ] **Step 4: Check the final diff and dirty-tree safety**

Run:

```bash
git --no-pager diff --check
git --no-optional-locks status --short
git --no-pager log -n 5 --oneline
```

Expected:

```text
git diff --check prints nothing.
Pre-existing unrelated dirty entries remain present unless their exact hunks were intentionally included in one of this plan's commits.
The recent log shows the five plan commits without unrelated files.
```

Review each plan commit if needed:

```bash
git --no-pager show --stat --oneline HEAD
git --no-pager show --stat --oneline HEAD~1
git --no-pager show --stat --oneline HEAD~2
git --no-pager show --stat --oneline HEAD~3
git --no-pager show --stat --oneline HEAD~4
```

Expected: only paths listed by Tasks 1 through 5 appear.

- [ ] **Step 5: Manually verify normal-motion behavior**

Run:

```bash
npm run dev
```

Expected: Vite prints a local URL, normally `http://localhost:5173/`. Open that URL and complete this exact checklist:

```text
[ ] Switching Home, Goals, Projects, Tasks, Notes, Calendar, and Settings is immediate; the entire view does not fade.
[ ] Opening SearchPalette fades the backdrop and gives the dialog one short downward entrance; no bounce or spring is visible.
[ ] SearchPalette remains the only blurred/glass content surface.
[ ] Opening each inline goal/project/task/system/checkpoint/anti-goal form gives one subtle 180ms upward entrance.
[ ] Completing a task animates only the entering check icon; the task row does not pop.
[ ] Sidebar width and labels transition only when plan 2's responsive/collapsed state changes.
[ ] Sidebar, Capture, Kanban columns, and Kanban cards are solid tonal surfaces.
[ ] Kanban remains horizontally scrollable at plan 2's narrow breakpoint without causing page-level horizontal overflow.
[ ] Project and goal cards do not jump to a large hover shadow.
[ ] Settings shows one grouped surface with six separated rows and no behavior regression.
[ ] Settings and onboarding both say Slate Dark and Slate Light.
```

Stop the Vite process after the checklist.

- [ ] **Step 6: Manually verify reduced motion**

With the app still available in the browser, open DevTools, open the Rendering panel, set **Emulate CSS media feature prefers-reduced-motion** to `reduce`, and repeat SearchPalette, inline form, task completion, and Sidebar collapse/expand interactions.

Expected:

```text
[ ] Dialog, inline-form, and task-check spatial movement is replaced by a near-instant fade.
[ ] Sidebar width/label transitions are disabled.
[ ] No bounce, spring, scale pop, parallax, or delayed stagger remains.
[ ] Focus rings remain visible and are not suppressed by reduced-motion CSS.
```

- [ ] **Step 7: Manually verify keyboard behavior**

Complete this exact keyboard checklist with no mouse:

```text
[ ] Tab reaches every visible Sidebar destination and Settings control in visual order.
[ ] Enter or Space activates Sidebar destinations and Settings buttons.
[ ] Ctrl+F opens SearchPalette.
[ ] SearchPalette receives input focus after opening.
[ ] ArrowDown and ArrowUp move the selected search result.
[ ] Enter activates the selected result.
[ ] Escape closes SearchPalette and does not navigate.
[ ] Task completion buttons retain their accessible Mark as done/Mark as not done names.
[ ] Focus indicators remain visible on solid surfaces in Slate Dark and Slate Light.
[ ] Kanban horizontal overflow does not trap Tab focus or hide the focused card without a way to scroll it into view.
```

- [ ] **Step 8: Close validation without broad staging**

If all validation passed without edits, make no additional commit. If validation fails because of this plan, return to the task that owns the failing file, apply the narrow correction there, use that task's exact file-specific staging command and commit subject, then repeat Task 6 Steps 1 through 4. Leave every unrelated dirty hunk unstaged.
