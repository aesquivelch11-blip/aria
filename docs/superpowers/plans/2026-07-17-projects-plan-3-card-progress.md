# Projects Plan 3: Project Card Progress + Overflow Guards

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Project cards show completed/total task progress (text + thin accent progress bar) instead of a bare task count, and long project names / goal badges truncate instead of breaking the card grid.

**Architecture:** The SQL in `getProjectsWithTaskCount` (`src\db\repositories\projects.ts:38-44`) already joins tasks per project; we add a `completed_task_count` aggregate (tasks store `completed` as 0/1, so `SUM(t.completed)` counts done tasks). `ProjectsView` passes each row straight into `ProjectCard`, so only the type widens. `ProjectCard` renders the split and a 4px progress bar using existing color tokens.

**Tech Stack:** React 18 + TypeScript, SQLite via tauri-plugin-sql (raw SQL strings in repositories), Tailwind CSS 4, Vitest + @testing-library/react (jsdom). Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Prefix every shell command with `rtk`. If `rtk` is not found, run the command without it.
- Only modify: `src\db\repositories\projects.ts`, `src\views\ProjectsView.tsx`, `src\views\ProjectsView.test.tsx`, `src\components\projects\ProjectCard.tsx`, `src\components\projects\ProjectCard.test.tsx`.
- Color classes must map to `--color-*` tokens in `src/index.css` (`accent`, `border`, `text-tertiary` all exist). No `transition-all`, no `focus-visible:ring` (`npm run check:ui-patterns` enforces).
- Keep the existing card hover treatment exactly: `hover:border-accent/40 hover:bg-surface-elevated` — a pre-existing test asserts it.
- Run tests with: `rtk npx vitest run <path>`.

---

### Task 1: `completed_task_count` in the repository query

**Files:**
- Modify: `src\db\repositories\projects.ts:38-44` (`getProjectsWithTaskCount`)
- Modify: `src\views\ProjectsView.tsx:27` (state type)
- Modify: `src\views\ProjectsView.test.tsx` (fixture)

**Interfaces:**
- Produces: `getProjectsWithTaskCount(): Promise<(Project & { task_count: number; completed_task_count: number })[]>` — Task 2's `ProjectCard` consumes `completed_task_count`.
- Note: there is no unit-test harness for the projects repository (no `projects.test.ts` exists; the db layer is exercised through view tests with mocked repositories). The SQL change is verified by type-check + the full check gate; do not create a new db test harness for this.

- [ ] **Step 1: Update the repository function**

In `src\db\repositories\projects.ts`, replace the `getProjectsWithTaskCount` function (lines 38-44) with:

```ts
export async function getProjectsWithTaskCount(): Promise<(Project & { task_count: number; completed_task_count: number })[]> {
  const db = await getDb();
  return db.select<(Project & { task_count: number; completed_task_count: number })[]>(
    `SELECT p.*, COUNT(t.id) as task_count,
            COALESCE(SUM(t.completed), 0) as completed_task_count
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id GROUP BY p.id ORDER BY p.created_at DESC`
  );
}
```

- [ ] **Step 2: Widen the ProjectsView state type**

In `src\views\ProjectsView.tsx`, replace line 27:

```tsx
  const [projects, setProjects] = useState<(Project & { task_count: number })[]>([]);
```

with:

```tsx
  const [projects, setProjects] = useState<(Project & { task_count: number; completed_task_count: number })[]>([]);
```

- [ ] **Step 3: Update the test fixture**

In `src\views\ProjectsView.test.tsx`, the `sampleProject` object (currently `{ id: 3, name: "Aria polish", description: "", goal_id: null, created_at: "2026-07-14T08:00:00Z", task_count: 2 }`) gains one property:

```tsx
const sampleProject = {
  id: 3,
  name: "Aria polish",
  description: "",
  goal_id: null,
  created_at: "2026-07-14T08:00:00Z",
  task_count: 2,
  completed_task_count: 1,
};
```

- [ ] **Step 4: Verify**

Run: `rtk npx tsc --noEmit`
Expected: no errors.

Run: `rtk npx vitest run src/views/ProjectsView.test.tsx`
Expected: ALL PASS.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/repositories/projects.ts src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx
rtk git commit -m "feat(projects): completed_task_count in project list query"
```

---

### Task 2: Progress display + overflow guards on ProjectCard

**Files:**
- Modify: `src\components\projects\ProjectCard.tsx`
- Modify: `src\components\projects\ProjectCard.test.tsx`

**Interfaces:**
- Consumes: `completed_task_count` from Task 1 (optional on the prop type so existing callers without it still compile).
- Produces: final `ProjectCard`; no downstream consumers change.

- [ ] **Step 1: Write the failing tests**

In `src\components\projects\ProjectCard.test.tsx`, add after the existing tests (inside `describe("ProjectCard", ...)`):

```tsx
  it("shows completed-of-total progress text and an accessible progress bar", () => {
    const withProgress = { ...project, task_count: 5, completed_task_count: 2 };
    render(<ProjectCard project={withProgress} onClick={vi.fn()} />);
    expect(screen.getByText("2 of 5 done")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "2 of 5 tasks done" });
    expect(bar).toBeInTheDocument();
    expect(bar.firstElementChild).toHaveStyle({ width: "40%" });
  });

  it("shows 'No tasks yet' and no progress bar for an empty project", () => {
    const empty = { ...project, task_count: 0, completed_task_count: 0 };
    render(<ProjectCard project={empty} onClick={vi.fn()} />);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("truncates long names and goal badges instead of overflowing", () => {
    render(<ProjectCard project={project} goalTitle="A very long goal title" onClick={vi.fn()} />);
    expect(screen.getByRole("heading", { level: 3 })).toHaveClass("truncate", "min-w-0");
    expect(screen.getByText("A very long goal title")).toHaveClass("truncate");
  });
```

The test file currently imports only `render` from `@testing-library/react` — change that import line to:

```tsx
import { render, screen } from "@testing-library/react";
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `rtk npx vitest run src/components/projects/ProjectCard.test.tsx`
Expected: 3 new tests FAIL ("2 of 5 done" not found, no progressbar role, no truncate classes); the 2 pre-existing tests PASS.

- [ ] **Step 3: Implement**

Replace the entire contents of `src\components\projects\ProjectCard.tsx` with:

```tsx
import { FolderKanban } from "lucide-react";
import type { Project } from "../../db/types";

interface ProjectCardProps {
  project: Project & { task_count?: number; completed_task_count?: number };
  goalTitle?: string;
  onClick: () => void;
}

export function ProjectCard({ project, goalTitle, onClick }: ProjectCardProps) {
  const total = project.task_count ?? 0;
  const done = project.completed_task_count ?? 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable rounded-card border border-border bg-surface p-5 text-left transition-[background-color,border-color,color] duration-200 hover:border-accent/40 hover:bg-surface-elevated"
    >
      <div className="mb-2 flex items-center gap-2">
        <FolderKanban size={18} strokeWidth={1.5} className="flex-shrink-0 text-accent" />
        <h3 className="min-w-0 flex-1 truncate text-lg font-semibold text-text">{project.name}</h3>
      </div>
      {project.description && (
        <p className="mb-3 text-sm text-text-secondary line-clamp-2">{project.description}</p>
      )}
      <div className="flex items-center gap-3 text-xs text-text-tertiary">
        <span>{total === 0 ? "No tasks yet" : `${done} of ${total} done`}</span>
        {goalTitle && (
          <span className="max-w-[12rem] truncate rounded-full bg-accent/10 px-2 py-0.5 text-accent">{goalTitle}</span>
        )}
      </div>
      {total > 0 && (
        <div
          role="progressbar"
          aria-label={`${done} of ${total} tasks done`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-border/60"
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      )}
    </button>
  );
}
```

(Do not change the `className` on the outer `<button>` — the pre-existing tests assert its exact hover classes. `duration-200` on it is addressed later by Projects Plan 4.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/ProjectCard.test.tsx`
Expected: 5 PASS.

- [ ] **Step 5: Full check and commit**

Run: `rtk npm run test:run`
Expected: full suite PASS.

```bash
rtk git add src/components/projects/ProjectCard.tsx src/components/projects/ProjectCard.test.tsx
rtk git commit -m "feat(projects): card progress split with bar, truncation guards"
```
