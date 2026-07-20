# Projects Plan 4: Detail-View Consistency + Motion Token Sweep

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `ProjectDetail` reuses the shared `PageHeader` and `EmptyState` components instead of hand-rolled markup, the destructive "Delete project" action is visually separated from safe actions, and the Projects tab's off-vocabulary `duration-200` transitions move to the DESIGN.md motion token (`--motion-duration-base`, 180ms).

**Architecture:** `PageHeader` (`src\components\layout\PageContainer.tsx:31-38`) gains an optional `description` prop so `ProjectDetail` can adopt it without losing its description line. The detail view's bare `<p>` empty state becomes the shared `EmptyState`. A thin divider separates "Delete project" from the safe actions. Finally, remaining literal `duration-200` classes in Projects-tab files become `duration-[var(--motion-duration-base)]`.

**Tech Stack:** React 18 + TypeScript, Tailwind CSS 4 (arbitrary values like `duration-[var(--motion-duration-base)]` are valid), Vitest + @testing-library/react (jsdom). Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Prefix every shell command with `rtk`. If `rtk` is not found, run the command without it.
- Only modify: `src\components\layout\PageContainer.tsx`, `src\components\layout\PageContainer.test.tsx`, `src\components\projects\ProjectDetail.tsx`, `src\components\projects\ProjectDetail.test.tsx`, `src\components\projects\ProjectCard.tsx`, `src\components\projects\KanbanBoard.tsx`.
- Do NOT touch `src\components\tasks\TaskList.tsx` or `src\components\tasks\TaskItem.tsx` — they are shared with the Tasks tab and their tests assert `duration-200`; sweeping them is out of scope for the Projects tab.
- No `transition-all`, no `focus-visible:ring`, semantic color tokens only (`npm run check:ui-patterns` enforces). `npm run check:motion` must keep passing.
- Accessible names must not change: existing tests query buttons named "Edit project", "Delete project", "List view", "Kanban view", "Back".
- Run tests with: `rtk npx vitest run <path>`.

---

### Task 1: `description` prop on PageHeader

**Files:**
- Modify: `src\components\layout\PageContainer.tsx:26-38`
- Modify: `src\components\layout\PageContainer.test.tsx`

**Interfaces:**
- Produces: `PageHeader({ title: string; description?: string; action?: ReactNode })`. Without `description`, rendered output keeps today's single-row `items-center` layout (other tabs are unaffected). With `description`, the title/description stack left and the layout switches to `items-start`.
- Consumed by: Task 2 (`ProjectDetail`).

- [ ] **Step 1: Write the failing test**

In `src\components\layout\PageContainer.test.tsx`, add inside `describe("PageHeader", ...)`:

```tsx
  it("renders an optional description under the title", () => {
    render(<PageHeader title="Test" description="Ship the MVP" />);
    expect(screen.getByText("Ship the MVP")).toBeInTheDocument();
  });

  it("renders no description paragraph when the prop is absent", () => {
    render(<PageHeader title="Test" />);
    expect(screen.queryByText("Ship the MVP")).not.toBeInTheDocument();
  });
```

- [ ] **Step 2: Run the tests to verify the first fails**

Run: `rtk npx vitest run src/components/layout/PageContainer.test.tsx`
Expected: "renders an optional description" FAILS with a TypeScript/prop error or missing text; the rest PASS.

- [ ] **Step 3: Implement**

In `src\components\layout\PageContainer.tsx`, replace the `PageHeaderProps` interface and `PageHeader` function (lines 26-38) with:

```tsx
interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap justify-between gap-4", description ? "items-start" : "items-center")}>
      <div className="min-w-0">
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-text">{title}</h2>
        {description && <p className="mt-1 text-sm text-text-secondary">{description}</p>}
      </div>
      {action}
    </div>
  );
}
```

(`cn` is already imported at the top of this file.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/layout/PageContainer.test.tsx`
Expected: ALL PASS.

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/layout/PageContainer.tsx src/components/layout/PageContainer.test.tsx
rtk git commit -m "feat(layout): optional description on PageHeader"
```

---

### Task 2: ProjectDetail adopts PageHeader + EmptyState, separates the destructive action

**Files:**
- Modify: `src\components\projects\ProjectDetail.tsx`
- Modify: `src\components\projects\ProjectDetail.test.tsx`

**Interfaces:**
- Consumes: `PageHeader` from Task 1; existing `EmptyState` (`src\components\ui\EmptyState.tsx`, props: `icon: LucideIcon; title: string; description: string; actionLabel?; onAction?`).
- Produces: no API change to `ProjectDetail`.

- [ ] **Step 1: Write the failing tests**

In `src\components\projects\ProjectDetail.test.tsx`, add at the end of the file (top level, alongside the other bare `it(...)` blocks):

```tsx
it("shows the shared empty state when the project has no tasks", async () => {
  await renderDetail();
  expect(screen.getByText("No tasks yet")).toBeInTheDocument();
  expect(screen.getByText("Add the first task to start shaping this project.")).toBeInTheDocument();
});

it("renders the project description in the header", async () => {
  await renderDetail({ ...baseProps, project: { ...project, description: "Ship the MVP" } });
  expect(screen.getByText("Ship the MVP")).toBeInTheDocument();
});
```

(`renderDetail` already accepts a props argument; the default `getTasksByProject` mock resolves to `[]`, so the empty state renders.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `rtk npx vitest run src/components/projects/ProjectDetail.test.tsx`
Expected: both new tests FAIL ("No tasks yet" not found — the current empty state says "No tasks in this project yet."); pre-existing tests PASS.

- [ ] **Step 3: Implement**

In `src\components\projects\ProjectDetail.tsx`:

1. Change the lucide import (line 2) to add `ListTodo`:

```tsx
import { ArrowLeft, Columns3, List, ListTodo, Pencil, StickyNote, Trash2 } from "lucide-react";
```

2. Change the PageContainer import (line 11) to:

```tsx
import { PageContainer, PageHeader } from "../layout/PageContainer";
```

3. Replace the whole hand-rolled header block (lines 124-147 — the `<div className="flex flex-wrap items-start justify-between gap-4">` element containing the `<h2>`, description `<p>`, Edit/Delete buttons, and view-mode toggle) with:

```tsx
      <PageHeader
        title={project.name}
        description={project.description || undefined}
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={16} strokeWidth={1.5} /> Edit project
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
            <span aria-hidden="true" className="h-5 w-px bg-border" />
            <Button variant="ghost" onClick={onDelete} className="text-danger">
              <Trash2 size={16} strokeWidth={1.5} /> Delete project
            </Button>
          </div>
        }
      />
```

(This also reorders the actions: safe actions first, then a 1px divider, then the destructive "Delete project" last — separating destructive from safe per the design critique. Button labels are unchanged.)

4. Replace the bare empty-state paragraph (line 168, `<p className="py-12 text-center text-text-tertiary">No tasks in this project yet.</p>`) with:

```tsx
        <EmptyState
          icon={ListTodo}
          title="No tasks yet"
          description="Add the first task to start shaping this project."
        />
```

(`EmptyState` is already imported in this file. No `actionLabel` — the "Add Task to Project" button is already visible directly above.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/ProjectDetail.test.tsx`
Expected: ALL PASS (including all pre-existing action/toggle/notes tests — the accessible names did not change).

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx
rtk git commit -m "fix(projects): detail view reuses PageHeader/EmptyState, separates destructive action"
```

---

### Task 3: Sweep off-vocabulary `duration-200` to the motion token

**Files:**
- Modify: `src\components\projects\ProjectCard.tsx`
- Modify: `src\components\projects\ProjectDetail.tsx`
- Modify: `src\components\projects\KanbanBoard.tsx`

**Interfaces:**
- Consumes: `--motion-duration-base: 180ms` CSS var (`src/index.css:25`). Tailwind arbitrary value `duration-[var(--motion-duration-base)]` compiles to `transition-duration: var(--motion-duration-base)`.
- Produces: no API changes; class strings only.

- [ ] **Step 1: Apply the mechanical replacements**

In each file below, replace the literal class token `duration-200` with `duration-[var(--motion-duration-base)]`, leaving everything else on the line unchanged. Expected occurrences (if one is already absent because an earlier Projects plan removed it, skip it — that is not an error):

1. `src\components\projects\ProjectCard.tsx` — the outer `<button>` className: `transition-[background-color,border-color,color] duration-200` → `transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]`
2. `src\components\projects\ProjectDetail.tsx` — the Back button className: `transition-colors duration-200` → `transition-colors duration-[var(--motion-duration-base)]`
3. `src\components\projects\KanbanBoard.tsx` — the `KanbanColumn` root div className: `... bg-surface p-3 transition-colors duration-200` → `... bg-surface p-3 transition-colors duration-[var(--motion-duration-base)]` (the `KanbanCard` occurrence was already removed by Projects Plan 2; if it is still present, remove that whole `transition-colors duration-200` fragment there per Plan 2 rather than converting it)

After the edits, verify no stragglers remain in Projects-tab files:

Run: `rtk grep -n "duration-200" src/components/projects src/views/ProjectsView.tsx`
Expected: no matches. (`src/components/tasks/*` will still match if you grep wider — that is intentional; those files are shared with the Tasks tab and out of scope.)

- [ ] **Step 2: Verify nothing broke**

Run: `rtk npx vitest run src/components/projects/ProjectCard.test.tsx src/components/projects/ProjectDetail.test.tsx src/components/projects/KanbanBoard.test.tsx`
Expected: ALL PASS (no test asserts `duration-200` in these files).

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/projects/ProjectCard.tsx src/components/projects/ProjectDetail.tsx src/components/projects/KanbanBoard.tsx
rtk git commit -m "fix(projects): move hover transitions to --motion-duration-base token"
```

---

### Task 4: Final gate

**Files:** none (verification only).

- [ ] **Step 1: Run the full repo check**

Run: `rtk npm run check`
(This runs `tsc && vite build`, then contrast, UI-pattern, and motion-contract checks, then the full vitest suite.)
Expected output ends with all checks passed and vitest reporting 0 failures. If any failure is in a file this plan (or Projects Plans 1-3) did not touch, report it and stop — do not fix unrelated failures.

- [ ] **Step 2: Commit any straggler (only if `git status` shows uncommitted plan files)**

```bash
rtk git status
```
Expected: working tree clean for `src/`. If not, add and commit the remaining files from this plan's task lists with message `chore(projects): plan 4 stragglers`.
