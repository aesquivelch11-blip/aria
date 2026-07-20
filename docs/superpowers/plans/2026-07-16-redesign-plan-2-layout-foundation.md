# Redesign Plan 2: Layout Foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the intended two-column layouts actually render at the app's default window size, and unify the page frame (one container component, one header component, one width rule, one card-padding system) across every screen.

**Architecture:** Aria's Tauri window opens at 1200px wide (min 800px), but Home's dashboard grid and Goals' mission rail are gated on Tailwind's `xl:` breakpoint (1280px), so users only ever see the single-column fallback. Fix: define a custom `desk` breakpoint at 68rem (1088px) in the Tailwind v4 `@theme` block and switch those layouts to it. Separately, every view hand-rolls its own `mx-auto max-w-* space-y-6` wrapper and title row (six different widths, three header shapes) — replace with shared `PageContainer` + `PageHeader` components. `Card` gets a `padding` prop to kill the four inconsistent padding-override hacks.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4 (breakpoints defined via `--breakpoint-*` in `@theme`), Vitest + Testing Library.

## Global Constraints

- Work on branch `aria-redesign` (created in Plan 1; `git checkout aria-redesign`). This plan assumes Plan 1 is complete.
- Do NOT add any npm dependency.
- Do NOT change feature behavior, database code, or Rust code.
- New shared components live in `src/components/layout/`.
- Width tiers (the single sizing rule): `wide` = `max-w-7xl` (dashboard/workspace: Home, Notes), `roomy` = `max-w-5xl` (multi-pane content: Goals, Projects), `narrow` = `max-w-3xl` (single-column lists/forms: Tasks, Calendar, Settings, rituals).
- Page titles: sans-serif `text-2xl font-semibold tracking-tight` (this is the locked design decision — serif is reserved for emotional moments and gets applied in Plan 3/6).
- Before finishing: `npm run check` passes.
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Define the `desk` breakpoint and fix the invisible layouts

**Files:**
- Modify: `src/index.css` (the first `@theme` block, lines ~9-27)
- Modify: `src/views/HomeView.tsx` (lines ~93-122, 157-159)
- Modify: `src/views/GoalsView.tsx` (lines ~191-198)

**Interfaces:**
- Consumes: Tailwind v4 `@theme` breakpoint convention (`--breakpoint-<name>` creates the `<name>:` variant).
- Produces: `desk:` variant usable everywhere (1088px viewport). Later plans and tasks use `desk:` for any app-shell-level split.

- [ ] **Step 1: Add the breakpoint token**

In `src/index.css`, inside the first `@theme { ... }` block, after the line `--radius-input: 10px;`, add:

```css
  /* Desktop split point. Tauri window: default 1200px, min 800px.
     Stock xl (1280px) is above the default width, so xl-gated layouts
     never rendered. 68rem = 1088px: two-column at default, stacked at min. */
  --breakpoint-desk: 68rem;
```

- [ ] **Step 2: Switch HomeView to `desk:`**

In `src/views/HomeView.tsx`, replace every `xl:` prefix with `desk:`. There are 6 occurrences:

- Line ~95 (loading skeleton grid): `"grid grid-cols-1 gap-6 xl:grid-cols-10"` → `"grid grid-cols-1 gap-6 desk:grid-cols-10"`
- Line ~100: `"space-y-6 xl:col-span-7"` → `"space-y-6 desk:col-span-7"`
- Line ~104: `"space-y-6 xl:col-span-3"` → `"space-y-6 desk:col-span-3"`
- Line ~120 (main grid): `"grid grid-cols-1 gap-6 xl:grid-cols-10"` → `"grid grid-cols-1 gap-6 desk:grid-cols-10"`
- Line ~122: `"space-y-6 xl:col-span-7"` → `"space-y-6 desk:col-span-7"`
- Line ~159: `"space-y-6 xl:col-span-3"` → `"space-y-6 desk:col-span-3"`

Verify afterward: `grep -n "xl:" src/views/HomeView.tsx` (or `Select-String -Path src/views/HomeView.tsx -Pattern "xl:"`) returns zero matches.

- [ ] **Step 3: Switch GoalsView to `desk:`**

In `src/views/GoalsView.tsx`:

- Line ~191: `"flex flex-col gap-6 xl:flex-row"` → `"flex flex-col gap-6 desk:flex-row"`
- Line ~195: `"flex w-full gap-2 overflow-x-auto pb-2 xl:w-64 xl:flex-shrink-0 xl:flex-col xl:gap-0 xl:space-y-2 xl:overflow-visible xl:pb-0"` → `"flex w-full gap-2 overflow-x-auto pb-2 desk:w-64 desk:flex-shrink-0 desk:flex-col desk:gap-0 desk:space-y-2 desk:overflow-visible desk:pb-0"`
- Line ~198: `"min-w-56 flex-shrink-0 xl:min-w-0"` → `"min-w-56 flex-shrink-0 desk:min-w-0"`

Verify: no `xl:` remains in `src/views/GoalsView.tsx`.

- [ ] **Step 4: Run build + affected tests**

Run: `npm run build && npx vitest run src/views/HomeView.test.tsx src/views/GoalsView.test.tsx`
Expected: PASS. If any test asserts a class string containing `xl:` (e.g. `xl:grid-cols-10`), update the assertion to the `desk:` equivalent.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/views/HomeView.tsx src/views/GoalsView.tsx
git commit -m "fix: two-column layouts now render at default 1200px window (desk breakpoint)"
```

---

### Task 2: Create shared PageContainer and PageHeader

**Files:**
- Create: `src/components/layout/PageContainer.tsx`
- Create: `src/components/layout/PageContainer.test.tsx`

**Interfaces:**
- Consumes: `cn` from `src/lib/utils.ts` (signature: `cn(...classes: (string | undefined | false | null)[]): string`).
- Produces (later tasks and plans import these exact names from `src/components/layout/PageContainer`):
  - `PageContainer({ width?: "narrow" | "roomy" | "wide", className?: string, children: ReactNode })` — renders `<div className="mx-auto w-full space-y-6 <max-w> <className>">`.
  - `PageHeader({ title: string, action?: ReactNode })` — renders the title row.

- [ ] **Step 1: Write the failing test**

Create `src/components/layout/PageContainer.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageContainer, PageHeader } from "./PageContainer";

describe("PageContainer", () => {
  it("defaults to the narrow width tier", () => {
    render(<PageContainer><p>content</p></PageContainer>);
    const container = screen.getByText("content").parentElement;
    expect(container).toHaveClass("max-w-3xl", "mx-auto", "space-y-6");
  });

  it("supports the wide tier and extra classes", () => {
    render(<PageContainer width="wide" className="extra"><p>c</p></PageContainer>);
    const container = screen.getByText("c").parentElement;
    expect(container).toHaveClass("max-w-7xl", "extra");
  });
});

describe("PageHeader", () => {
  it("renders an h2 title and an action slot", () => {
    render(<PageHeader title="Tasks" action={<button>New</button>} />);
    expect(screen.getByRole("heading", { level: 2, name: "Tasks" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/layout/PageContainer.test.tsx`
Expected: FAIL — module `./PageContainer` not found.

- [ ] **Step 3: Implement**

Create `src/components/layout/PageContainer.tsx`:

```tsx
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export type PageWidth = "narrow" | "roomy" | "wide";

const WIDTHS: Record<PageWidth, string> = {
  narrow: "max-w-3xl",
  roomy: "max-w-5xl",
  wide: "max-w-7xl",
};

interface PageContainerProps {
  width?: PageWidth;
  className?: string;
  children: ReactNode;
}

export function PageContainer({ width = "narrow", className, children }: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full space-y-6", WIDTHS[width], className)}>
      {children}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  action?: ReactNode;
}

export function PageHeader({ title, action }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-text">{title}</h2>
      {action}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/layout/PageContainer.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/layout/PageContainer.tsx src/components/layout/PageContainer.test.tsx
git commit -m "feat: shared PageContainer and PageHeader components"
```

---

### Task 3: Adopt PageContainer/PageHeader in the simple views

**Files:**
- Modify: `src/views/TasksView.tsx` (lines ~180-186)
- Modify: `src/views/ProjectsView.tsx` (lines ~134-140)
- Modify: `src/views/GoalsView.tsx` (lines ~168-174)
- Modify: `src/views/CalendarView.tsx` (lines ~52-61)
- Modify: `src/views/SettingsView.tsx` (lines ~122-123)

**Interfaces:**
- Consumes: `PageContainer`, `PageHeader` from `../components/layout/PageContainer` (from views) — Task 2.
- Produces: consistent page frames. Import path from `src/views/*` is `../components/layout/PageContainer`.

For each view: add the import, replace the outer wrapper div and the hand-rolled header. The inner content (everything below the header row) stays byte-identical unless noted.

- [ ] **Step 1: TasksView (narrow)**

Add import: `import { PageContainer, PageHeader } from "../components/layout/PageContainer";`

Replace:
```tsx
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Tasks</h2>
        <Button onClick={() => { setEditingTask(null); setShowForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Task
        </Button>
      </div>
```
with:
```tsx
    <PageContainer>
      <PageHeader
        title="Tasks"
        action={
          <Button onClick={() => { setEditingTask(null); setShowForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Task
          </Button>
        }
      />
```
And change the view's final closing `</div>` (the one that closes the `mx-auto` wrapper, last line of the returned JSX) to `</PageContainer>`.

- [ ] **Step 2: ProjectsView (roomy)**

Same import. Replace:
```tsx
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Projects</h2>
        <Button onClick={() => { setEditingProject(null); setShowForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Project
        </Button>
      </div>
```
with:
```tsx
    <PageContainer width="roomy">
      <PageHeader
        title="Projects"
        action={
          <Button onClick={() => { setEditingProject(null); setShowForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Project
          </Button>
        }
      />
```
Close with `</PageContainer>`.

- [ ] **Step 3: GoalsView (roomy)**

Same import (path from `src/views/`). Replace:
```tsx
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Goals</h2>
        <Button onClick={() => { setEditingMission(null); setShowMissionForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Mission
        </Button>
      </div>
```
with:
```tsx
    <PageContainer width="roomy">
      <PageHeader
        title="Goals"
        action={
          <Button onClick={() => { setEditingMission(null); setShowMissionForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Mission
          </Button>
        }
      />
```
Close with `</PageContainer>`.

- [ ] **Step 4: CalendarView (narrow) — also de-duplicate the double header**

The Calendar page currently stacks two "title left / control right" rows (page header, then the CalendarEventList card's own header). Keep the page header; the card header stays because it carries the date label and Refresh (used standalone on Home) — but the page-level date input moves into the page header action slot, which is the pattern everywhere else.

Same import. Replace:
```tsx
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Calendar</h2>
        <input
          type="date"
          value={today}
          onChange={(e) => setToday(e.target.value)}
          className="rounded-button border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none"
        />
      </div>
      <CalendarEventList date={today} />
    </div>
```
with:
```tsx
    <PageContainer>
      <PageHeader
        title="Calendar"
        action={
          <input
            type="date"
            aria-label="Choose date"
            value={today}
            onChange={(e) => setToday(e.target.value)}
            className="rounded-button border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none"
          />
        }
      />
      <CalendarEventList date={today} />
    </PageContainer>
```

- [ ] **Step 5: SettingsView (narrow)**

Same import. Replace:
```tsx
    <div className="mx-auto max-w-2xl space-y-6">
      <h2 className="font-serif text-2xl text-text">Settings</h2>
```
with:
```tsx
    <PageContainer>
      <PageHeader title="Settings" />
```
Close the view's outermost returned element with `</PageContainer>` (it currently closes with `</div>`).

- [ ] **Step 6: Run tests, fix class-string assertions**

Run: `npx vitest run src/views`
Expected: PASS. Known likely failures and their fixes:
- Any assertion on `font-serif text-2xl` page titles → the title is now `text-2xl font-semibold tracking-tight`. Prefer replacing class assertions with `screen.getByRole("heading", { level: 2, name: "<Title>" })`.
- Any assertion on `max-w-2xl` for Settings → now `max-w-3xl`; on `max-w-4xl` for Projects → now `max-w-5xl`.

- [ ] **Step 7: Commit**

```bash
git add src/views
git commit -m "refactor: views adopt shared PageContainer and PageHeader"
```

---

### Task 4: Restructure the ProjectDetail header (title first) and adopt the frame

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx` (lines ~117-148)

**Interfaces:**
- Consumes: `PageContainer` from `../layout/PageContainer` (note the relative path from `src/components/projects/`).
- Produces: nothing new.

**Context:** The current header crams five controls (Back, Edit, Delete, list/kanban toggle) into the top row and demotes the project title below it — inverted hierarchy. New order: quiet back link row, then title row with the actions on the right.

- [ ] **Step 1: Restructure**

Add import: `import { PageContainer } from "../layout/PageContainer";`

Replace this block:
```tsx
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-text-secondary hover:text-text">
          <ArrowLeft size={16} strokeWidth={1.5} /> Back
        </button>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onEdit}>
            <Pencil size={16} strokeWidth={1.5} /> Edit project
          </Button>
          <Button variant="ghost" onClick={onDelete} className="text-danger">
            <Trash2 size={16} strokeWidth={1.5} /> Delete project
          </Button>
          <div className="flex gap-1 rounded-button bg-surface p-1">
            <button type="button" aria-label="List view" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}
              className={cn("rounded-button p-1.5 transition-colors", viewMode === "list" ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text")}>
              <List size={16} strokeWidth={1.5} />
            </button>
            <button type="button" aria-label="Kanban view" aria-pressed={viewMode === "kanban"} onClick={() => setViewMode("kanban")}
              className={cn("rounded-button p-1.5 transition-colors", viewMode === "kanban" ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text")}>
              <Columns3 size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>

      <div>
        <h2 className="font-serif text-2xl text-text">{project.name}</h2>
        {project.description && <p className="mt-1 text-sm text-text-secondary">{project.description}</p>}
      </div>
```
with:
```tsx
    <PageContainer width="roomy">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-text-secondary hover:text-text">
        <ArrowLeft size={16} strokeWidth={1.5} /> Back
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-balance text-2xl font-semibold tracking-tight text-text">{project.name}</h2>
          {project.description && <p className="mt-1 text-sm text-text-secondary">{project.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={onEdit}>
            <Pencil size={16} strokeWidth={1.5} /> Edit project
          </Button>
          <Button variant="ghost" onClick={onDelete} className="text-danger">
            <Trash2 size={16} strokeWidth={1.5} /> Delete project
          </Button>
          <div className="flex gap-1 rounded-button bg-surface p-1">
            <button type="button" aria-label="List view" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}
              className={cn("rounded-button p-1.5 transition-colors", viewMode === "list" ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text")}>
              <List size={16} strokeWidth={1.5} />
            </button>
            <button type="button" aria-label="Kanban view" aria-pressed={viewMode === "kanban"} onClick={() => setViewMode("kanban")}
              className={cn("rounded-button p-1.5 transition-colors", viewMode === "kanban" ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text")}>
              <Columns3 size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
```
And change the component's final closing `</div>` (closing the old `mx-auto` wrapper) to `</PageContainer>`.

- [ ] **Step 2: Run tests**

Run: `npx vitest run src/components/projects`
Expected: PASS (same assertion-fix rule as Task 3 Step 6 if anything references the old header classes).

- [ ] **Step 3: Commit**

```bash
git add src/components/projects/ProjectDetail.tsx
git commit -m "refactor: ProjectDetail header puts title first, actions beside it"
```

---

### Task 5: Adopt the frame in the three ritual screens

**Files:**
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx` (line ~46)
- Modify: `src/components/goals/rituals/AnnualReview.tsx` (line ~34)
- Modify: `src/components/goals/rituals/WantsReview.tsx` (line ~49)

**Interfaces:**
- Consumes: `PageContainer` from `../../layout/PageContainer` (path from `src/components/goals/rituals/`).
- Produces: ritual roots are `PageContainer` elements — Plan 4 attaches an entrance-motion class to exactly these.

**Context:** Ritual headings deliberately KEEP `font-serif` — rituals are emotional beats (locked design decision). Only the wrapper changes.

- [ ] **Step 1: All three files**

In each file, add the import `import { PageContainer } from "../../layout/PageContainer";` and replace the root wrapper:

`<div className="mx-auto max-w-2xl space-y-6">` → `<PageContainer>`

and its matching final closing `</div>` → `</PageContainer>`.

(Note: `narrow` = `max-w-3xl` is a slight widening from `max-w-2xl`; intended — one width rule.)

- [ ] **Step 2: Run tests**

Run: `npx vitest run src/components/goals`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/components/goals/rituals
git commit -m "refactor: ritual screens adopt shared page frame"
```

---

### Task 6: Card padding prop — kill the override hacks

**Files:**
- Modify: `src/components/ui/Card.tsx`
- Modify: `src/components/ui/Card.test.tsx` (add cases)
- Modify: `src/components/projects/ProjectDetail.tsx` (line ~190, the `!p-3` hack)
- Modify: `src/components/goals/CheckpointList.tsx` (lines ~55, ~106)
- Modify: `src/components/goals/DailySystemList.tsx` (line ~110)
- Modify: `src/views/SettingsView.tsx` (line ~132)

**Interfaces:**
- Consumes: existing `Card` component and `cn` helper. `cn` is a plain string join with NO Tailwind-merge — that is exactly why `className="p-3"` overrides were unreliable and one file resorted to `!p-3`.
- Produces: `Card` prop `padding?: "md" | "compact" | "none"` (default `"md"`). `"md"` = `p-6`, `"compact"` = `px-4 py-3`, `"none"` = `p-0`. Later plans use `padding="compact"`.

- [ ] **Step 1: Write the failing tests**

In `src/components/ui/Card.test.tsx`, add these tests inside the existing `describe` for Card (or top-level if there is none):

```tsx
it("supports compact padding", () => {
  render(<Card padding="compact" data-testid="card">x</Card>);
  const card = screen.getByTestId("card");
  expect(card).toHaveClass("px-4", "py-3");
  expect(card).not.toHaveClass("p-6");
});

it("supports no padding", () => {
  render(<Card padding="none" data-testid="card">x</Card>);
  const card = screen.getByTestId("card");
  expect(card).toHaveClass("p-0");
  expect(card).not.toHaveClass("p-6");
});
```

(Reuse the file's existing imports of `render`/`screen`; add `it`/`expect` from vitest if not already imported.)

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/components/ui/Card.test.tsx`
Expected: FAIL — unknown prop / `p-6` always present.

- [ ] **Step 3: Implement the prop**

In `src/components/ui/Card.tsx`, replace the whole `Card` implementation section (keep `CardTitle` untouched):

```tsx
export type CardVariant = "panel" | "plain" | "elevated";
export type CardPadding = "md" | "compact" | "none";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: CardVariant;
  padding?: CardPadding;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  panel: "border border-border bg-surface",
  plain: "bg-transparent",
  elevated: "border border-border bg-surface-elevated shadow-sm",
};

const CARD_PADDING: Record<CardPadding, string> = {
  md: "p-6",
  compact: "px-4 py-3",
  none: "p-0",
};

export function Card({ children, className, variant = "panel", padding = "md", ...props }: CardProps) {
  return (
    <div className={cn("rounded-card", CARD_PADDING[padding], CARD_VARIANTS[variant], className)} {...props}>
      {children}
    </div>
  );
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/components/ui/Card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Replace the four override hacks**

1. `src/components/projects/ProjectDetail.tsx` (~line 190):
   `<Card key={note.id} variant="panel" className="flex items-center justify-between gap-3 !p-3">` → `<Card key={note.id} variant="panel" padding="compact" className="flex items-center justify-between gap-3">`
2. `src/components/goals/CheckpointList.tsx` (~line 55):
   `<Card key={cp.id} className="py-3">` → `<Card key={cp.id} padding="compact">`
3. `src/components/goals/CheckpointList.tsx` (~line 106):
   `<Card className="motion-inline-form-enter py-4">` → `<Card padding="compact" className="motion-inline-form-enter">`
4. `src/components/goals/DailySystemList.tsx` (~line 110): find the `<Card ...>` whose className contains `py-4` (the inline system form) and convert the same way: remove `py-4` from className, add `padding="compact"`.
5. `src/views/SettingsView.tsx` (~line 132):
   `<Card variant="panel" className="overflow-hidden p-0">` → `<Card variant="panel" padding="none" className="overflow-hidden">`

Verify no raw padding overrides remain on Cards: `grep -rn '!p-' src` → zero matches.

- [ ] **Step 6: One-off spacing cleanup**

In `src/components/notes/NoteListItem.tsx` (~line 18): change `px-3 py-3.5` → `px-3 py-3` (`py-3.5` is used nowhere else in the codebase).

In `src/components/goals/AntiGoalList.tsx` (~line 77): the guardrail rows use `rounded-button border border-border bg-surface p-2` while the structurally-parallel checkpoint rows are Cards. Change that row container's classes `rounded-button border border-border bg-surface p-2` → `rounded-card border border-border bg-surface px-4 py-3` (matches Card `compact` geometry without a structural rewrite).

- [ ] **Step 7: Full check**

Run: `npm run check`
Expected: everything passes. Fix any test asserting the old classes (`py-3.5`, `!p-3`, `p-2` on the anti-goal row) by updating to the new strings.

- [ ] **Step 8: Commit**

```bash
git add src/components/ui/Card.tsx src/components/ui/Card.test.tsx src/components/projects/ProjectDetail.tsx src/components/goals/CheckpointList.tsx src/components/goals/DailySystemList.tsx src/views/SettingsView.tsx src/components/notes/NoteListItem.tsx src/components/goals/AntiGoalList.tsx
git commit -m "refactor: Card padding prop replaces ad-hoc padding overrides"
```

---

## Self-Review Notes

- NotesView keeps its bespoke two-pane grid (it is a workspace, not a stacked page) — intentionally NOT converted to PageContainer. Its `max-w-7xl` already matches the `wide` tier.
- HomeView keeps its custom greeting header (signature moment, redesigned in Plan 6) — it gets NO PageHeader. Its container conversion is deliberately skipped here to avoid conflicting with Plan 6's greeting work; its existing `mx-auto max-w-7xl space-y-6` wrapper already matches the `wide` tier exactly.
- Onboarding wizard and SearchPalette are overlays/wizards, not pages — excluded by design.
- Interface check: `PageContainer`/`PageHeader` names and props used in Tasks 3-5 match Task 2's definitions. `padding` prop values used in Task 6 Step 5 match Task 6 Step 3's `CardPadding` type.
