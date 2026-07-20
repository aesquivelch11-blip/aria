# Aria Responsive Home Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria’s desktop shell and core views usable from the 800px Tauri minimum through wide desktop sizes, while adding reliable Home loading/error handling, due-today quick task creation, restrained focus save feedback, and exact recent-note navigation.

**Architecture:** Keep the existing state-driven view switcher—do not add a router. `App` owns a transient `pendingNoteId`, Home emits a note id, and Notes consumes and clears that id only after a successful repository load; responsive behavior remains CSS-only through Tailwind breakpoints, with deliberate local horizontal scrolling for dense Goals and Kanban content.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4 utilities, Vitest 2, Testing Library, existing Tauri SQL repositories, existing Lucide icons.

## Global Constraints

- This is plan 2 and MUST be executed only after `docs/superpowers/plans/2026-07-14-aria-accessibility-token-foundation.md` has been implemented and validated.
- The prerequisite plan is not present in the repository snapshot used to write this plan; stop execution if that file is still absent.
- Source files are already dirty. Preserve all unrelated work: do not run `git reset`, `git checkout --`, `git restore`, or `git stash`, and do not stage pre-existing hunks.
- Prefer an isolated worktree created with `superpowers:using-git-worktrees`, based on the commit containing the completed accessibility/token foundation.
- If execution must occur in the dirty working tree, inspect each target file before editing, stage dirty files with `git add -p`, and verify `git diff --cached` before every commit.
- Current dirty target files include `src/App.tsx`, `src/components/layout/Sidebar.tsx`, `src/views/HomeView.tsx`, `src/views/NotesView.tsx`, and `src/views/GoalsView.tsx`; many unrelated source files are dirty too.
- Keep the sidebar persistent. Below `1024px` it is exactly a `64px` icon rail; labels are visually hidden while navigation buttons retain both `title` and `aria-label`.
- Main content padding is `16px` below `1024px`, `24px` from `1024px`, and `32px` from `1280px`.
- Preserve `src-tauri/tauri.conf.json` main-window `minWidth: 800` and `minHeight: 600`; do not edit that file.
- Do not add a router, dependencies, mobile-app behavior, NLP, priorities, subtasks, scores, streaks, percentages, or adjacent feature work.
- Quick task creation must call the existing `tasksRepo.createTask(input: TaskInput): Promise<number>` and create only a due-today task.
- Home child modules that access repositories must be mocked in Home component tests.
- Use TDD where practical: write a focused failing component test, run it to observe the intended failure, implement the minimum behavior, rerun, then commit.
- Use frequent commits, but do not make any source commits while authoring this plan.

---

## File Map

### Create

- `src/components/layout/AppShell.test.tsx` — verifies shell padding and shrink behavior.
- `src/components/layout/Sidebar.test.tsx` — verifies persistent rail classes and accessible navigation labels.
- `src/components/home/QuickTaskInput.tsx` — owns one-line due-today task submission and submission errors.
- `src/components/home/QuickTaskInput.test.tsx` — verifies the exact `TaskInput`, success reset, and failure retention.
- `src/components/home/IntentionLine.test.tsx` — verifies loading and saving/saved/error live feedback.
- `src/views/HomeView.test.tsx` — verifies Home loading, repository failure/retry, adaptive columns, quick-task reload, and note-id callbacks while mocking repository-backed child modules.
- `src/App.test.tsx` — verifies Home-to-Notes pending-id handoff and clearing.
- `src/views/NotesView.test.tsx` — verifies exact selection, no-match handling, and repository-failure behavior.
- `src/views/GoalsView.test.tsx` — verifies the below-`xl` horizontally scrolling mission selector and `xl` split.
- `src/components/projects/KanbanBoard.test.tsx` — verifies the intentional horizontal scroll region and documented minimum width.

### Modify

- `src/components/layout/AppShell.tsx` — applies adaptive main padding and allows content to shrink safely.
- `src/components/layout/Sidebar.tsx` — collapses to a CSS-only `64px` icon rail below `1024px`.
- `src/components/home/IntentionLine.tsx` — removes `Sparkles` and exposes restrained save status through `aria-live`.
- `src/views/HomeView.tsx` — adds Home state handling, quick entry, adaptive 70/30 layout, and exact note callbacks.
- `src/App.tsx` — owns `pendingNoteId` and switches Home note requests to Notes.
- `src/views/NotesView.tsx` — accepts and consumes an initial note id after notes load.
- `src/views/GoalsView.tsx` — stacks below `xl` with a horizontal mission selector and splits at `xl`.
- `src/components/projects/KanbanBoard.tsx` — keeps usable column widths through a local horizontal scroller.

### Read-only contracts

- `src/db/types.ts` — supplies `Task`, `TaskInput`, and `Note`; do not modify.
- `src/db/repositories/tasks.ts` — supplies task load, completion, and `createTask`; do not modify.
- `src/db/repositories/notes.ts` — supplies `getRecentNotes` and `getAllNotes`; do not modify.
- `src/db/repositories/meta.ts` — supplies Home preferences and focus persistence; do not modify.
- `src-tauri/tauri.conf.json` — preserves the `800x600` minimum; do not modify.

## Shared Interfaces and Decisions

```ts
// Existing contract from src/db/types.ts — consume unchanged.
export type TaskInput = Omit<
  Task,
  | "id"
  | "completed"
  | "completed_at"
  | "created_at"
  | "reminder_sent"
  | "sort_order"
  | "kanban_status"
>;

// New component contract.
export interface QuickTaskInputProps {
  onCreated: () => void | Promise<void>;
}

// New Home contract.
export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
}

// New Notes contract.
export interface NotesViewProps {
  initialNoteId: number | null;
  onInitialNoteHandled: () => void;
}
```

Repository and navigation decisions are explicit:

| Situation | Required behavior |
| --- | --- |
| Any Home-owned initial repository call rejects | Treat the Home snapshot as failed, hide partial dashboard data, show one `role="alert"` message and Retry button. |
| Home Retry succeeds | Replace the failed state with the fresh all-or-nothing snapshot. |
| Quick task create rejects | Keep the typed title, re-enable submission, and announce `Couldn’t add task. Try again.` |
| Focus load rejects or stored JSON is malformed | Render the editable focus field empty and announce `Couldn’t load focus.` |
| Focus save rejects | Keep the edited text and announce `Couldn’t save focus.` |
| Notes load succeeds and `initialNoteId` matches | Select that exact note, populate title/content, then call `onInitialNoteHandled()`. |
| Notes load succeeds and no note matches | Keep the existing selection unchanged (normally no selection), call `onInitialNoteHandled()`, and show the normal Select a note state. |
| Notes load rejects | Show Retry, do not call `onInitialNoteHandled()`, and leave `pendingNoteId` owned by `App` so a successful retry can still select it. |

## Before Implementation

- [ ] **Step 1: Verify the prerequisite exists**

Run:

```bash
test -f docs/superpowers/plans/2026-07-14-aria-accessibility-token-foundation.md && echo "foundation plan present"
```

Expected: exactly `foundation plan present`. If the command exits non-zero, stop; this plan must not be implemented yet.

- [ ] **Step 2: Confirm the foundation plan has been implemented**

Run:

```bash
git --no-pager log --oneline -- docs/superpowers/plans/2026-07-14-aria-accessibility-token-foundation.md
git --no-optional-locks status --short
```

Expected: the first command shows the commit containing the prerequisite plan. The second command is clean in the isolated execution worktree. If using the original working tree, it will show pre-existing changes; record them and preserve every unrelated hunk.

- [ ] **Step 3: Verify the fixed Tauri minimum without editing it**

Run:

```bash
grep -n '"minWidth": 800' src-tauri/tauri.conf.json
grep -n '"minHeight": 600' src-tauri/tauri.conf.json
```

Expected: one match for each value, currently lines `19` and `20`.

---

### Task 1: Responsive AppShell and persistent sidebar rail

**Files:**
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Create: `src/components/layout/AppShell.test.tsx`
- Create: `src/components/layout/Sidebar.test.tsx`

**Interfaces:**
- Consumes: existing `AppShellProps { sidebar: ReactNode; children: ReactNode }` and `SidebarProps { activeView: ViewId; onNavigate: (view: ViewId) => void }`.
- Produces: a shell with `p-4 lg:p-6 xl:p-8`; a sidebar with `w-16 lg:w-64`; navigation labels using `sr-only lg:not-sr-only` while each navigation button exposes `title` and `aria-label`.

- [ ] **Step 1: Write the failing shell test**

Create `src/components/layout/AppShell.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppShell } from "./AppShell";

describe("AppShell", () => {
  it("uses the required responsive main padding", () => {
    render(
      <AppShell sidebar={<aside>Sidebar</aside>}>
        <div>Content</div>
      </AppShell>,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveClass("min-w-0", "p-4", "lg:p-6", "xl:p-8");
    expect(main).not.toHaveClass("p-8");
  });
});
```

- [ ] **Step 2: Write the failing sidebar tests**

Create `src/components/layout/Sidebar.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";

vi.mock("../ui/ThemeToggle", () => ({
  ThemeToggle: () => <button aria-label="Toggle theme">Theme</button>,
}));

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is a 64px rail below lg and expands at lg", () => {
    render(<Sidebar activeView="home" onNavigate={vi.fn()} />);

    const navigation = screen.getByRole("navigation", { name: "Primary" });
    expect(navigation).toHaveClass("w-16", "lg:w-64", "shrink-0");

    const homeLabel = screen.getByText("Home");
    expect(homeLabel).toHaveClass("sr-only", "lg:not-sr-only");

    const homeButton = screen.getByRole("button", { name: "Home" });
    expect(homeButton).toHaveAttribute("title", "Home");
    expect(homeButton).toHaveAttribute("aria-label", "Home");
  });

  it("keeps rail navigation operable by accessible name", () => {
    const onNavigate = vi.fn();
    render(<Sidebar activeView="home" onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));

    expect(onNavigate).toHaveBeenNthCalledWith(1, "notes");
    expect(onNavigate).toHaveBeenNthCalledWith(2, "settings");
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run:

```bash
npm run test:run -- src/components/layout/AppShell.test.tsx src/components/layout/Sidebar.test.tsx
```

Expected: FAIL because `AppShell` still has fixed `p-8`, the sidebar still has fixed `w-64`, and navigation buttons do not yet have the required accessible attributes/classes.

- [ ] **Step 4: Implement the responsive AppShell**

Replace `src/components/layout/AppShell.tsx` with:

```tsx
import type { ReactNode } from "react";

interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
}

export function AppShell({ sidebar, children }: AppShellProps) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      {sidebar}
      <main className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-6 xl:p-8">
        {children}
      </main>
    </div>
  );
}
```

- [ ] **Step 5: Implement the CSS-only sidebar rail**

Replace `src/components/layout/Sidebar.tsx` with:

```tsx
import {
  Calendar,
  CheckSquare,
  FolderKanban,
  Home,
  Settings,
  StickyNote,
  Target,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { ThemeToggle } from "../ui/ThemeToggle";

export type ViewId =
  | "home"
  | "goals"
  | "projects"
  | "tasks"
  | "notes"
  | "calendar"
  | "settings";

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
}

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "goals", label: "Goals", icon: Target },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "calendar", label: "Calendar", icon: Calendar },
];

const itemClassName =
  "flex w-full items-center justify-center gap-0 rounded-button px-2 py-2 text-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface pressable lg:justify-start lg:gap-3 lg:px-3";

export function Sidebar({ activeView, onNavigate }: SidebarProps) {
  return (
    <nav
      aria-label="Primary"
      className="glass flex h-full w-16 shrink-0 flex-col border-r border-border p-2 lg:w-64 lg:p-4"
    >
      <div className="mb-8 flex h-8 items-center justify-center lg:justify-start lg:px-2">
        <h1 className="font-serif text-2xl text-text">
          <span aria-hidden="true" className="lg:hidden">
            A
          </span>
          <span className="sr-only lg:not-sr-only">Aria</span>
        </h1>
      </div>

      <div className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              className={cn(
                itemClassName,
                isActive
                  ? "bg-accent/10 text-accent"
                  : "text-text-secondary hover:bg-surface-elevated hover:text-text",
              )}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.5} />
              <span className="sr-only lg:not-sr-only">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2 border-t border-border pt-3 lg:flex-row lg:justify-between">
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          aria-current={activeView === "settings" ? "page" : undefined}
          onClick={() => onNavigate("settings")}
          className={cn(
            itemClassName,
            activeView === "settings"
              ? "bg-accent/10 text-accent"
              : "text-text-secondary hover:bg-surface-elevated hover:text-text",
          )}
        >
          <Settings aria-hidden="true" size={18} strokeWidth={1.5} />
          <span className="sr-only lg:not-sr-only">Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </nav>
  );
}
```

- [ ] **Step 6: Run the targeted tests**

Run:

```bash
npm run test:run -- src/components/layout/AppShell.test.tsx src/components/layout/Sidebar.test.tsx
```

Expected: PASS with `2` test files and `3` tests passed.

- [ ] **Step 7: Stage only this task and commit**

For clean files, stage directly. For the already-dirty `Sidebar.tsx`, use patch staging:

```bash
git add src/components/layout/AppShell.tsx src/components/layout/AppShell.test.tsx src/components/layout/Sidebar.test.tsx
git add -p src/components/layout/Sidebar.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/components/layout/AppShell.tsx src/components/layout/AppShell.test.tsx src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx
GIT_EDITOR=true git commit -m "Make app shell responsive"
```

Expected: the cached diff contains only Task 1 hunks; commit succeeds with subject `Make app shell responsive`.

---

### Task 2: Due-today quick task input

**Files:**
- Create: `src/components/home/QuickTaskInput.tsx`
- Create: `src/components/home/QuickTaskInput.test.tsx`

**Interfaces:**
- Consumes: `tasksRepo.createTask(input: TaskInput): Promise<number>` and the unchanged `TaskInput` fields from `src/db/types.ts`.
- Produces: `QuickTaskInput({ onCreated }: QuickTaskInputProps)`; it calls `onCreated` after repository success so Home can reload.

- [ ] **Step 1: Write the failing tests**

Create `src/components/home/QuickTaskInput.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../../db/repositories/tasks";
import { QuickTaskInput } from "./QuickTaskInput";

vi.mock("../../db/repositories/tasks", () => ({
  createTask: vi.fn(),
}));

describe("QuickTaskInput", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a minimal due-today TaskInput and reloads Home", async () => {
    vi.mocked(tasksRepo.createTask).mockResolvedValue(41);
    const onCreated = vi.fn().mockResolvedValue(undefined);
    const today = new Date().toISOString().split("T")[0];

    render(<QuickTaskInput onCreated={onCreated} />);

    const input = screen.getByLabelText("Quick task title");
    fireEvent.change(input, { target: { value: "  Call the dentist  " } });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    await waitFor(() => {
      expect(tasksRepo.createTask).toHaveBeenCalledWith({
        title: "Call the dentist",
        notes: "",
        due_date: today,
        due_time: null,
        project_id: null,
        goal_id: null,
        reminder_at: null,
        recurrence_rule: null,
        tags: "[]",
      });
    });
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue("");
  });

  it("keeps the title and announces a repository failure", async () => {
    vi.mocked(tasksRepo.createTask).mockRejectedValue(new Error("database unavailable"));

    render(<QuickTaskInput onCreated={vi.fn()} />);

    const input = screen.getByLabelText("Quick task title");
    fireEvent.change(input, { target: { value: "Call the dentist" } });
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t add task. Try again.",
    );
    expect(input).toHaveValue("Call the dentist");
    expect(screen.getByRole("button", { name: "Add task" })).toBeEnabled();
  });

  it("does not submit an empty title", () => {
    render(<QuickTaskInput onCreated={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Add task" })).toBeDisabled();
    expect(tasksRepo.createTask).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
npm run test:run -- src/components/home/QuickTaskInput.test.tsx
```

Expected: FAIL because `src/components/home/QuickTaskInput.tsx` does not exist.

- [ ] **Step 3: Implement the minimal quick-task component**

Create `src/components/home/QuickTaskInput.tsx`:

```tsx
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import * as tasksRepo from "../../db/repositories/tasks";
import type { TaskInput } from "../../db/types";
import { Button } from "../ui/Button";

export interface QuickTaskInputProps {
  onCreated: () => void | Promise<void>;
}

export function QuickTaskInput({ onCreated }: QuickTaskInputProps) {
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;

    const input: TaskInput = {
      title: trimmedTitle,
      notes: "",
      due_date: new Date().toISOString().split("T")[0],
      due_time: null,
      project_id: null,
      goal_id: null,
      reminder_at: null,
      recurrence_rule: null,
      tags: "[]",
    };

    setSubmitting(true);
    setError(null);
    try {
      await tasksRepo.createTask(input);
      setTitle("");
      await onCreated();
    } catch {
      setError("Couldn’t add task. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="mb-4" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="quick-task-title">
        Quick task title
      </label>
      <div className="flex gap-2">
        <input
          id="quick-task-title"
          type="text"
          value={title}
          disabled={submitting}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
          placeholder="Add a task due today"
          className="min-w-0 flex-1 rounded-input border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        />
        <Button type="submit" disabled={!title.trim() || submitting}>
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {submitting ? "Adding…" : "Add task"}
        </Button>
      </div>
      <p
        aria-live="polite"
        role={error ? "alert" : undefined}
        className="mt-2 min-h-4 text-xs text-danger"
      >
        {error ?? ""}
      </p>
    </form>
  );
}
```

- [ ] **Step 4: Run the targeted test**

Run:

```bash
npm run test:run -- src/components/home/QuickTaskInput.test.tsx
```

Expected: PASS with `1` test file and `3` tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/components/home/QuickTaskInput.tsx src/components/home/QuickTaskInput.test.tsx
git --no-pager diff --cached --check
GIT_EDITOR=true git commit -m "Add quick task creation"
```

Expected: commit succeeds with only the two new quick-task files.

---

### Task 3: Restrained focus field with live save feedback

**Files:**
- Modify: `src/components/home/IntentionLine.tsx`
- Create: `src/components/home/IntentionLine.test.tsx`

**Interfaces:**
- Consumes: `metaRepo.getMeta(key): Promise<string | null>` and `metaRepo.setMeta(key, value): Promise<void>`.
- Produces: the existing no-prop `IntentionLine`, without `Sparkles`, with `Saving…`, `Saved`, `Couldn’t load focus.`, and `Couldn’t save focus.` in an `aria-live="polite"` region.

- [ ] **Step 1: Write the failing tests**

Create `src/components/home/IntentionLine.test.tsx`:

```tsx
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as metaRepo from "../../db/repositories/meta";
import { IntentionLine } from "./IntentionLine";

vi.mock("../../db/repositories/meta", () => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
}));

describe("IntentionLine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue(null);
  });

  it("announces saving and saved states", async () => {
    let resolveSave!: () => void;
    vi.mocked(metaRepo.setMeta).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );

    render(<IntentionLine />);

    const input = await screen.findByLabelText("Today’s focus");
    fireEvent.change(input, { target: { value: "Finish the release notes" } });
    fireEvent.blur(input);

    expect(screen.getByText("Saving…")).toBeInTheDocument();

    await act(async () => {
      resolveSave();
    });

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(metaRepo.setMeta).toHaveBeenCalledWith(
      "daily-intention",
      expect.stringContaining("Finish the release notes"),
    );
  });

  it("keeps edited text and announces a save error", async () => {
    vi.mocked(metaRepo.setMeta).mockRejectedValue(new Error("write failed"));

    render(<IntentionLine />);

    const input = await screen.findByLabelText("Today’s focus");
    fireEvent.change(input, { target: { value: "Protect deep work" } });
    fireEvent.blur(input);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t save focus.",
    );
    expect(input).toHaveValue("Protect deep work");
  });

  it("renders an editable field when loading fails", async () => {
    vi.mocked(metaRepo.getMeta).mockRejectedValue(new Error("read failed"));

    render(<IntentionLine />);

    expect(await screen.findByLabelText("Today’s focus")).toHaveValue("");
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load focus.");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
npm run test:run -- src/components/home/IntentionLine.test.tsx
```

Expected: FAIL because the current component has no label or live save status and does not handle repository rejection.

- [ ] **Step 3: Replace the focus component**

Replace `src/components/home/IntentionLine.tsx` with:

```tsx
import { useEffect, useState } from "react";
import * as metaRepo from "../../db/repositories/meta";

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function IntentionLine() {
  const [intention, setIntention] = useState("");
  const [lastSaved, setLastSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const value = await metaRepo.getMeta("daily-intention");
        const today = new Date().toISOString().split("T")[0];
        const data = value
          ? (JSON.parse(value) as { date?: unknown; text?: unknown })
          : null;
        const text =
          data?.date === today && typeof data.text === "string" ? data.text : "";
        setIntention(text);
        setLastSaved(text);
      } catch {
        setStatus("error");
        setMessage("Couldn’t load focus.");
      } finally {
        setLoaded(true);
      }
    };

    void load();
  }, []);

  const save = async (text: string) => {
    if (text === lastSaved) return;

    setStatus("saving");
    setMessage("Saving…");
    try {
      const today = new Date().toISOString().split("T")[0];
      await metaRepo.setMeta(
        "daily-intention",
        JSON.stringify({ date: today, text }),
      );
      setLastSaved(text);
      setStatus("saved");
      setMessage("Saved");
    } catch {
      setStatus("error");
      setMessage("Couldn’t save focus.");
    }
  };

  if (!loaded) {
    return (
      <div className="border-b border-border pb-3" role="status" aria-live="polite">
        Loading focus…
      </div>
    );
  }

  return (
    <div className="border-b border-border pb-3">
      <label
        className="mb-1 block text-xs font-medium uppercase tracking-wide text-text-tertiary"
        htmlFor="daily-focus"
      >
        Today’s focus
      </label>
      <input
        id="daily-focus"
        type="text"
        value={intention}
        onChange={(event) => {
          setIntention(event.target.value);
          if (status !== "idle") {
            setStatus("idle");
            setMessage("");
          }
        }}
        onBlur={() => void save(intention)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        placeholder="What matters today?"
        className="w-full bg-transparent font-serif text-lg text-text placeholder:text-text-tertiary focus:outline-none"
      />
      <p
        aria-live="polite"
        role={status === "error" ? "alert" : undefined}
        className="mt-1 min-h-4 text-xs text-text-tertiary"
      >
        {message}
      </p>
    </div>
  );
}
```

- [ ] **Step 4: Run the targeted test**

Run:

```bash
npm run test:run -- src/components/home/IntentionLine.test.tsx
```

Expected: PASS with `1` test file and `3` tests passed. `Sparkles` is no longer imported or rendered.

- [ ] **Step 5: Commit**

```bash
git add src/components/home/IntentionLine.tsx src/components/home/IntentionLine.test.tsx
git --no-pager diff --cached --check
GIT_EDITOR=true git commit -m "Add focus save feedback"
```

Expected: commit succeeds with only the focus component and its test.

---

### Task 4: Home state, adaptive layout, quick entry, and note callbacks

**Files:**
- Modify: `src/views/HomeView.tsx`
- Create: `src/views/HomeView.test.tsx`

**Interfaces:**
- Consumes: `QuickTaskInput({ onCreated })`, `IntentionLine`, task/note/meta repositories, and existing Home widgets.
- Produces: `HomeView({ onOpenNote }: HomeViewProps)`; calls `onOpenNote(note.id)` from each Recent Notes button.

- [ ] **Step 1: Write the failing Home tests with repository-backed children mocked**

Create `src/views/HomeView.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "../db/types";
import * as metaRepo from "../db/repositories/meta";
import * as notesRepo from "../db/repositories/notes";
import * as tasksRepo from "../db/repositories/tasks";
import { HomeView } from "./HomeView";

vi.mock("../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../db/repositories/notes", () => ({ getRecentNotes: vi.fn() }));
vi.mock("../db/repositories/tasks", () => ({
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
}));

vi.mock("../components/home/IntentionLine", () => ({
  IntentionLine: () => <div>Focus field</div>,
}));
vi.mock("../components/home/GoalPulse", () => ({
  GoalPulse: () => <div>Goal pulse</div>,
}));
vi.mock("../components/goals/DailyCheckInCard", () => ({
  DailyCheckInCard: () => <div>Daily check-in</div>,
}));
vi.mock("../components/reminders/ReminderIndicator", () => ({
  ReminderIndicator: () => <div>Reminders</div>,
}));
vi.mock("../components/calendar/CalendarEventList", () => ({
  CalendarEventList: () => <div>Calendar events</div>,
}));
vi.mock("../components/tasks/TaskItem", () => ({
  TaskItem: () => <div>Task item</div>,
}));
vi.mock("../components/home/QuickTaskInput", () => ({
  QuickTaskInput: ({ onCreated }: { onCreated: () => void | Promise<void> }) => (
    <button type="button" onClick={() => void onCreated()}>
      Simulate quick task
    </button>
  ),
}));

const recentNote: Note = {
  id: 9,
  title: "Project ideas",
  content_markdown: "A useful note",
  created_at: "2026-07-14T09:00:00Z",
  updated_at: "2026-07-14T10:00:00Z",
};

describe("HomeView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(metaRepo.getMeta).mockImplementation(async (key) =>
      key === "home-show-recent-notes" ? "true" : "true",
    );
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([]);
  });

  it("shows an explicit loading state", () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockReturnValue(new Promise(() => {}));

    render(<HomeView onOpenNote={vi.fn()} />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading Home…");
  });

  it("shows one repository error and retries the complete snapshot", async () => {
    vi.mocked(tasksRepo.getTodaysTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValue([]);

    render(<HomeView onOpenNote={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t load Home. Try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Today's Tasks")).toBeInTheDocument();
    expect(tasksRepo.getTodaysTasks).toHaveBeenCalledTimes(2);
  });

  it("uses the wide 70/30 grid and emits the exact recent note id", async () => {
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([recentNote]);
    const onOpenNote = vi.fn();

    render(<HomeView onOpenNote={onOpenNote} />);

    const grid = await screen.findByTestId("home-grid");
    expect(grid).toHaveClass("grid-cols-1", "xl:grid-cols-10");
    expect(screen.getByTestId("home-primary")).toHaveClass("xl:col-span-7");
    expect(screen.getByTestId("home-secondary")).toHaveClass("xl:col-span-3");

    fireEvent.click(
      screen.getByRole("button", { name: "Open note Project ideas" }),
    );
    expect(onOpenNote).toHaveBeenCalledWith(9);
  });

  it("reloads the Home snapshot after quick task creation", async () => {
    render(<HomeView onOpenNote={vi.fn()} />);

    await screen.findByText("Today's Tasks");
    fireEvent.click(screen.getByRole("button", { name: "Simulate quick task" }));

    await waitFor(() => {
      expect(tasksRepo.getTodaysTasks).toHaveBeenCalledTimes(2);
    });
  });
});
```

These mocks are mandatory. `IntentionLine`, `GoalPulse`, `DailyCheckInCard`, `ReminderIndicator`, `CalendarEventList`, and `QuickTaskInput` can access repositories and must not leak their data loading into Home tests.

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
npm run test:run -- src/views/HomeView.test.tsx
```

Expected: FAIL because `HomeView` has no props, loading/error state, quick-task input, adaptive grid, or note buttons.

- [ ] **Step 3: Replace HomeView with the all-or-nothing loader and adaptive layout**

Replace `src/views/HomeView.tsx` with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { CheckSquare } from "lucide-react";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { DailyCheckInCard } from "../components/goals/DailyCheckInCard";
import { GoalPulse } from "../components/home/GoalPulse";
import { IntentionLine } from "../components/home/IntentionLine";
import { QuickTaskInput } from "../components/home/QuickTaskInput";
import { ReminderIndicator } from "../components/reminders/ReminderIndicator";
import { TaskItem } from "../components/tasks/TaskItem";
import { Button } from "../components/ui/Button";
import { Card, CardTitle } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as metaRepo from "../db/repositories/meta";
import * as notesRepo from "../db/repositories/notes";
import * as tasksRepo from "../db/repositories/tasks";
import type { Note, Task } from "../db/types";
import { formatDate, getGreeting } from "../lib/utils";

export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
}

export function HomeView({ onOpenNote }: HomeViewProps) {
  const [todaysTasks, setTodaysTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [recentNotes, setRecentNotes] = useState<Note[]>([]);
  const [showRecentNotes, setShowRecentNotes] = useState(true);
  const [showReminders, setShowReminders] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [today, overdue, showNotesValue, showRemindersValue] =
        await Promise.all([
          tasksRepo.getTodaysTasks(),
          tasksRepo.getOverdueTasks(),
          metaRepo.getMeta("home-show-recent-notes"),
          metaRepo.getMeta("home-show-reminders"),
        ]);
      const notes =
        showNotesValue !== "false" ? await notesRepo.getRecentNotes(3) : [];

      setTodaysTasks(today);
      setOverdueTasks(overdue);
      setShowRecentNotes(showNotesValue !== "false");
      setShowReminders(showRemindersValue !== "false");
      setRecentNotes(notes);
    } catch {
      setError("Couldn’t load Home. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleComplete = async (id: number) => {
    const task = [...todaysTasks, ...overdueTasks].find(
      (candidate) => candidate.id === id,
    );
    if (!task) return;

    try {
      if (task.completed === 0) await tasksRepo.completeTask(id);
      else await tasksRepo.uncompleteTask(id);
      await load();
    } catch {
      setError("Couldn’t update the task. Try again.");
    }
  };

  const allTodayTasks = [...overdueTasks, ...todaysTasks].slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header>
        <p className="text-sm text-text-tertiary">{formatDate(now)}</p>
        <h2 className="font-serif text-3xl text-text">{getGreeting(now)}</h2>
      </header>

      <IntentionLine />

      {loading ? (
        <div
          className="grid grid-cols-1 gap-6 xl:grid-cols-10"
          role="status"
          aria-live="polite"
        >
          <span className="sr-only">Loading Home…</span>
          <div className="space-y-6 xl:col-span-7">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="space-y-6 xl:col-span-3">
            <SkeletonCard />
          </div>
        </div>
      ) : error ? (
        <Card>
          <div className="space-y-4 text-center" role="alert">
            <p className="text-sm text-danger">{error}</p>
            <Button type="button" variant="secondary" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <div
          data-testid="home-grid"
          className="grid grid-cols-1 gap-6 xl:grid-cols-10"
        >
          <div data-testid="home-primary" className="space-y-6 xl:col-span-7">
            <Card>
              <CardTitle>
                <span className="flex items-center gap-2">
                  <CheckSquare aria-hidden="true" size={18} strokeWidth={1.5} />
                  Today's Tasks
                </span>
              </CardTitle>
              <QuickTaskInput onCreated={load} />
              {allTodayTasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title="A clear day"
                  description="No tasks scheduled for today. Add one above or leave the space open."
                />
              ) : (
                <div className="space-y-1">
                  {allTodayTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggleComplete={handleToggleComplete}
                      onClick={() => {}}
                      compact
                    />
                  ))}
                </div>
              )}
            </Card>

            <CalendarEventList date={now.toISOString().split("T")[0]} />
            <DailyCheckInCard />
          </div>

          <aside
            data-testid="home-secondary"
            className="space-y-6 xl:col-span-3"
            aria-label="Home supporting information"
          >
            <GoalPulse />
            {showReminders && <ReminderIndicator />}
            {showRecentNotes && recentNotes.length > 0 && (
              <Card>
                <CardTitle>Recent Notes</CardTitle>
                <div className="space-y-2">
                  {recentNotes.map((note) => {
                    const title = note.title.trim() || "Untitled";
                    return (
                      <button
                        key={note.id}
                        type="button"
                        aria-label={`Open note ${title}`}
                        onClick={() => onOpenNote(note.id)}
                        className="w-full rounded-button border border-border p-3 text-left transition-colors hover:bg-surface-elevated focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                      >
                        <span className="block text-sm text-text">{title}</span>
                        <span className="block truncate text-xs text-text-tertiary">
                          {note.content_markdown
                            .replace(/[#*`>\-]/g, "")
                            .slice(0, 60)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run Home and child-component tests**

Run:

```bash
npm run test:run -- src/views/HomeView.test.tsx src/components/home/QuickTaskInput.test.tsx src/components/home/IntentionLine.test.tsx
```

Expected: PASS with `3` test files and `10` tests passed.

- [ ] **Step 5: Stage only Home’s new hunks and commit**

`src/views/HomeView.tsx` was already dirty before this plan. Use patch staging and reject all unrelated pre-existing hunks:

```bash
git add src/views/HomeView.test.tsx
git add -p src/views/HomeView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/views/HomeView.tsx src/views/HomeView.test.tsx
GIT_EDITOR=true git commit -m "Widen Home dashboard layout"
```

Expected: commit contains only the Home implementation and test from Task 4.

---

### Task 5: Exact recent-note navigation through App and NotesView

**Files:**
- Modify: `src/App.tsx`
- Create: `src/App.test.tsx`
- Modify: `src/views/NotesView.tsx`
- Create: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: `HomeViewProps.onOpenNote(noteId)`, `notesRepo.getAllNotes(): Promise<Note[]>`, and existing note editor/list contracts.
- Produces: `App` state `pendingNoteId: number | null`; `NotesView({ initialNoteId, onInitialNoteHandled })`.

- [ ] **Step 1: Write the failing App handoff test**

Create `src/App.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./lib/notifications", () => ({
  requestNotificationPermission: vi.fn().mockResolvedValue(true),
}));
vi.mock("./lib/reminderScheduler", () => ({
  startReminderScheduler: vi.fn(() => vi.fn()),
}));
vi.mock("./stores/theme", () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("./components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("./components/layout/Sidebar", () => ({
  Sidebar: () => <div>Sidebar</div>,
}));
vi.mock("./components/onboarding/OnboardingWizard", () => ({
  OnboardingWizard: () => <div>Onboarding</div>,
}));
vi.mock("./components/search/SearchPalette", () => ({
  SearchPalette: () => null,
}));
vi.mock("./views/HomeView", () => ({
  HomeView: ({ onOpenNote }: { onOpenNote: (noteId: number) => void }) => (
    <button type="button" onClick={() => onOpenNote(42)}>
      Open recent note
    </button>
  ),
}));
vi.mock("./views/NotesView", () => ({
  NotesView: ({
    initialNoteId,
    onInitialNoteHandled,
  }: {
    initialNoteId: number | null;
    onInitialNoteHandled: () => void;
  }) => (
    <div>
      <p>Initial note: {initialNoteId ?? "none"}</p>
      <button type="button" onClick={onInitialNoteHandled}>
        Mark note handled
      </button>
    </div>
  ),
}));
vi.mock("./views/GoalsView", () => ({ GoalsView: () => <div>Goals</div> }));
vi.mock("./views/ProjectsView", () => ({ ProjectsView: () => <div>Projects</div> }));
vi.mock("./views/TasksView", () => ({ TasksView: () => <div>Tasks</div> }));
vi.mock("./views/CalendarView", () => ({ CalendarView: () => <div>Calendar</div> }));
vi.mock("./views/SettingsView", () => ({ SettingsView: () => <div>Settings</div> }));

describe("App recent note navigation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-onboarded", "true");
  });

  it("hands the exact note id to Notes and clears it when handled", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Open recent note" }));
    expect(screen.getByText("Initial note: 42")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark note handled" }));
    expect(screen.getByText("Initial note: none")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Write the failing NotesView behavior tests**

Create `src/views/NotesView.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "../db/types";
import * as notesRepo from "../db/repositories/notes";
import { NotesView } from "./NotesView";

vi.mock("../db/repositories/notes", () => ({
  getAllNotes: vi.fn(),
  createNote: vi.fn(),
  updateNote: vi.fn(),
}));
vi.mock("../components/notes/ImportExportButtons", () => ({
  ImportExportButtons: () => <div>Import and export</div>,
}));
vi.mock("../components/notes/NoteList", () => ({
  NoteList: ({
    notes,
    onSelect,
  }: {
    notes: Note[];
    onSelect: (note: Note) => void;
  }) => (
    <div>
      {notes.map((note) => (
        <button key={note.id} type="button" onClick={() => onSelect(note)}>
          {note.title}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("../components/notes/NoteEditor", () => ({
  NoteEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="Note content"
      value={content}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const notes: Note[] = [
  {
    id: 1,
    title: "First",
    content_markdown: "First body",
    created_at: "2026-07-14T08:00:00Z",
    updated_at: "2026-07-14T08:00:00Z",
  },
  {
    id: 2,
    title: "Second",
    content_markdown: "Second body",
    created_at: "2026-07-14T09:00:00Z",
    updated_at: "2026-07-14T09:00:00Z",
  },
];

describe("NotesView initial note", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue(notes);
  });

  it("selects the exact matching note after load and marks it handled", async () => {
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={2}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    expect(await screen.findByDisplayValue("Second")).toBeInTheDocument();
    expect(screen.getByLabelText("Note content")).toHaveValue("Second body");
    expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
  });

  it("clears a successful no-match request without selecting another note", async () => {
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={999}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    await waitFor(() => {
      expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("Select a note")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Note title")).not.toBeInTheDocument();
  });

  it("retains the pending request on failure and consumes it after retry", async () => {
    vi.mocked(notesRepo.getAllNotes)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValue(notes);
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={2}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn’t load notes. Try again.",
    );
    expect(onInitialNoteHandled).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByDisplayValue("Second")).toBeInTheDocument();
    expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run both tests to verify they fail**

Run:

```bash
npm run test:run -- src/App.test.tsx src/views/NotesView.test.tsx
```

Expected: FAIL because App does not own a pending note id and NotesView does not accept the new props or handle load failures.

- [ ] **Step 4: Add pending-note state and callbacks to App**

In `src/App.tsx`, replace the React import:

```tsx
import { useCallback, useEffect, useState } from "react";
```

Immediately after the existing `searchOpen` state, add:

```tsx
const [pendingNoteId, setPendingNoteId] = useState<number | null>(null);

const handleOpenNote = useCallback((noteId: number) => {
  setPendingNoteId(noteId);
  setActiveView("notes");
}, []);

const handleInitialNoteHandled = useCallback(() => {
  setPendingNoteId(null);
}, []);
```

Replace the `views` object with:

```tsx
const views: Record<ViewId, JSX.Element> = {
  home: <HomeView onOpenNote={handleOpenNote} />,
  goals: <GoalsView />,
  projects: <ProjectsView />,
  tasks: <TasksView />,
  notes: (
    <NotesView
      initialNoteId={pendingNoteId}
      onInitialNoteHandled={handleInitialNoteHandled}
    />
  ),
  calendar: <CalendarView />,
  settings: <SettingsView />,
};
```

Do not add router state or URL parsing. Recent-note navigation remains entirely in `App` state.

- [ ] **Step 5: Replace NotesView with the initial-id and retry implementation**

Replace `src/views/NotesView.tsx` with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PenLine, Plus, X } from "lucide-react";
import { ImportExportButtons } from "../components/notes/ImportExportButtons";
import { NoteEditor } from "../components/notes/NoteEditor";
import { NoteList } from "../components/notes/NoteList";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import * as notesRepo from "../db/repositories/notes";
import type { Note } from "../db/types";
import { cn } from "../lib/utils";

export interface NotesViewProps {
  initialNoteId: number | null;
  onInitialNoteHandled: () => void;
}

export function NotesView({
  initialNoteId,
  onInitialNoteHandled,
}: NotesViewProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [showMobileEditor, setShowMobileEditor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectNote = useCallback((note: Note) => {
    setActiveNote(note);
    setTitle(note.title);
    setContent(note.content_markdown);
    setShowMobileEditor(true);
  }, []);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setNotes(await notesRepo.getAllNotes());
    } catch {
      setLoadError("Couldn’t load notes. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    if (initialNoteId === null || loading || loadError !== null) return;

    const matchingNote = notes.find((note) => note.id === initialNoteId);
    if (matchingNote) selectNote(matchingNote);
    onInitialNoteHandled();
  }, [
    initialNoteId,
    loadError,
    loading,
    notes,
    onInitialNoteHandled,
    selectNote,
  ]);

  const handleNewNote = async () => {
    const id = await notesRepo.createNote({ title: "", content_markdown: "" });
    await loadNotes();
    const newNote = (await notesRepo.getAllNotes()).find((note) => note.id === id);
    if (newNote) selectNote(newNote);
  };

  const handleSave = async () => {
    if (!activeNote) return;
    await notesRepo.updateNote(activeNote.id, {
      title: title.trim() || "Untitled",
      content_markdown: content,
    });
    await loadNotes();
  };

  useEffect(() => {
    if (!activeNote) return;
    const timer = window.setTimeout(() => {
      void handleSave();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [title, content, activeNote]);

  return (
    <div className="mx-auto flex h-full max-w-5xl gap-4">
      <div
        className={cn(
          "w-72 flex-shrink-0 space-y-2",
          showMobileEditor && "hidden lg:block",
        )}
      >
        <div className="flex items-center justify-between py-2">
          <h2 className="font-serif text-xl text-text">Notes</h2>
          <div className="flex items-center gap-2">
            <ImportExportButtons onImportComplete={loadNotes} />
            <Button type="button" onClick={handleNewNote} aria-label="New note">
              <Plus aria-hidden="true" size={14} strokeWidth={1.5} />
            </Button>
          </div>
        </div>

        {loading ? (
          <p role="status" aria-live="polite" className="py-8 text-center text-text-tertiary">
            Loading notes…
          </p>
        ) : loadError ? (
          <div className="space-y-3 py-8 text-center" role="alert">
            <p className="text-sm text-danger">{loadError}</p>
            <Button type="button" variant="secondary" onClick={() => void loadNotes()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            {notes.length === 0 && (
              <p className="py-8 text-center text-text-tertiary">
                No notes yet. Create one to get started.
              </p>
            )}
            <NoteList
              notes={notes}
              activeId={activeNote?.id ?? null}
              onSelect={selectNote}
            />
          </>
        )}
      </div>

      <div
        className={cn(
          "flex-1 space-y-3",
          !showMobileEditor && "hidden lg:block",
        )}
      >
        {activeNote ? (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Back to notes"
                onClick={() => setShowMobileEditor(false)}
                className="text-text-tertiary hover:text-text lg:hidden"
              >
                <ArrowLeft aria-hidden="true" size={18} />
              </button>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Note title"
                className="flex-1 rounded-input bg-transparent font-serif text-xl text-text placeholder:text-text-tertiary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:ring-offset-1"
              />
              <button
                type="button"
                aria-label="Close note"
                onClick={() => {
                  void handleSave();
                  setShowMobileEditor(false);
                  setActiveNote(null);
                }}
                className="text-text-tertiary hover:text-text"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </div>
            <NoteEditor content={content} onChange={setContent} />
          </>
        ) : (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              icon={PenLine}
              title="Select a note"
              description="Choose a note from the list or start a new one."
              actionLabel="New note"
              onAction={handleNewNote}
            />
          </div>
        )}
      </div>
    </div>
  );
}
```

Do not clear `initialNoteId` in a `finally` block. The effect deliberately waits for `loading === false` and `loadError === null`, so repository failure retains the pending id and a successful no-match clears it.

- [ ] **Step 6: Run the App and Notes tests**

Run:

```bash
npm run test:run -- src/App.test.tsx src/views/NotesView.test.tsx
```

Expected: PASS with `2` test files and `4` tests passed.

- [ ] **Step 7: Run the Home navigation test with them**

Run:

```bash
npm run test:run -- src/App.test.tsx src/views/HomeView.test.tsx src/views/NotesView.test.tsx
```

Expected: PASS with `3` test files and `8` tests passed.

- [ ] **Step 8: Stage only navigation hunks and commit**

Both modified source files were dirty before this plan. Stage both interactively and inspect every cached hunk:

```bash
git add src/App.test.tsx src/views/NotesView.test.tsx
git add -p src/App.tsx
git add -p src/views/NotesView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/App.tsx src/App.test.tsx src/views/NotesView.tsx src/views/NotesView.test.tsx
GIT_EDITOR=true git commit -m "Open recent notes directly"
```

Expected: commit contains only `pendingNoteId`, the two interfaces’ wiring, Notes load handling, and their tests.

---

### Task 6: Responsive Goals mission selector

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Create: `src/views/GoalsView.test.tsx`

**Interfaces:**
- Consumes: existing `MissionCard`, `Mission`, and mission/goal repository contracts unchanged.
- Produces: below `xl`, goals remain stacked below a horizontally scrollable mission selector; at `xl`, the selector returns to a fixed `w-64` vertical column beside goal content.

- [ ] **Step 1: Write the failing responsive-layout test**

Create `src/views/GoalsView.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as antiGoalsRepo from "../db/repositories/anti_goals";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as missionsRepo from "../db/repositories/missions";
import { GoalsView } from "./GoalsView";

vi.mock("../db/repositories/missions", () => ({
  getMissionsWithGoalCount: vi.fn(),
  createMission: vi.fn(),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getBigGoalsByMission: vi.fn(),
  createBigGoal: vi.fn(),
  updateBigGoal: vi.fn(),
}));
vi.mock("../db/repositories/checkpoint_goals", () => ({
  getCheckpointsByBigGoal: vi.fn(),
  getNextIncompleteCheckpoint: vi.fn(),
}));
vi.mock("../db/repositories/anti_goals", () => ({
  getAntiGoalsByBigGoal: vi.fn(),
}));
vi.mock("../components/goals/rituals/RitualLauncher", () => ({
  RitualLauncher: () => <div>Rituals</div>,
}));
vi.mock("../components/goals/MissionCard", () => ({
  MissionCard: ({ mission }: { mission: { title: string } }) => (
    <button type="button">{mission.title}</button>
  ),
}));
vi.mock("../components/goals/BigGoalCard", () => ({
  BigGoalCard: () => <div>Goal</div>,
}));
vi.mock("../components/goals/MissionForm", () => ({
  MissionForm: () => <div>Mission form</div>,
}));
vi.mock("../components/goals/BigGoalForm", () => ({
  BigGoalForm: () => <div>Goal form</div>,
}));
vi.mock("../components/goals/CheckpointList", () => ({
  CheckpointList: () => <div>Checkpoints</div>,
}));
vi.mock("../components/goals/AntiGoalList", () => ({
  AntiGoalList: () => <div>Guardrails</div>,
}));

describe("GoalsView responsive layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "Protect energy",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue(null);
    vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([]);
  });

  it("scrolls missions horizontally below xl and splits at xl", async () => {
    render(<GoalsView />);

    await screen.findByRole("button", { name: "Health" });
    const selector = screen.getByRole("group", { name: "Mission selector" });

    expect(selector).toHaveClass(
      "overflow-x-auto",
      "xl:w-64",
      "xl:flex-col",
      "xl:overflow-visible",
    );
    expect(selector.parentElement).toHaveClass("flex-col", "xl:flex-row");
    expect(selector.firstElementChild).toHaveClass(
      "min-w-56",
      "xl:min-w-0",
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
npm run test:run -- src/views/GoalsView.test.tsx
```

Expected: FAIL because the current layout is always a horizontal split and the mission list is not a labeled local scroller.

- [ ] **Step 3: Replace the Goals split and mission-list opening markup**

In `src/views/GoalsView.tsx`, replace:

```tsx
<div className="flex gap-6">
  {/* Mission list (left) */}
  <div className="w-64 space-y-2 flex-shrink-0">
    {missions.map((m) => (
      <MissionCard
        key={m.id}
        mission={m}
        isActive={selectedMission?.id === m.id}
        onClick={() => setSelectedMission(m)}
      />
    ))}
  </div>
```

with:

```tsx
<div className="flex flex-col gap-6 xl:flex-row">
  <div
    role="group"
    aria-label="Mission selector"
    className="flex w-full gap-2 overflow-x-auto pb-2 xl:w-64 xl:flex-shrink-0 xl:flex-col xl:gap-0 xl:space-y-2 xl:overflow-visible xl:pb-0"
  >
    {missions.map((mission) => (
      <div key={mission.id} className="min-w-56 flex-shrink-0 xl:min-w-0">
        <MissionCard
          mission={mission}
          isActive={selectedMission?.id === mission.id}
          onClick={() => setSelectedMission(mission)}
        />
      </div>
    ))}
  </div>
```

Leave the existing goal-content `<div className="flex-1 space-y-4">` and the closing tags in place. This is CSS-only: the same mission buttons remain mounted at every width.

- [ ] **Step 4: Run the targeted test**

Run:

```bash
npm run test:run -- src/views/GoalsView.test.tsx
```

Expected: PASS with `1` test file and `1` test passed.

- [ ] **Step 5: Stage only the responsive Goals hunk and commit**

```bash
git add src/views/GoalsView.test.tsx
git add -p src/views/GoalsView.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/views/GoalsView.tsx src/views/GoalsView.test.tsx
GIT_EDITOR=true git commit -m "Adapt Goals mission selector"
```

Expected: commit contains only the responsive mission selector and its test, not pre-existing Goals work.

---

### Task 7: Intentional Kanban horizontal scrolling

**Files:**
- Modify: `src/components/projects/KanbanBoard.tsx`
- Create: `src/components/projects/KanbanBoard.test.tsx`

**Interfaces:**
- Consumes: existing `KanbanBoardProps` unchanged.
- Produces: a keyboard-focusable local scroll region with `overflow-x-auto`; the three-column board has the documented `min-w-[720px]` and never compresses below it.

- [ ] **Step 1: Write the failing overflow test**

Create `src/components/projects/KanbanBoard.test.tsx`:

```tsx
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KanbanBoard } from "./KanbanBoard";

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn() } },
}));

describe("KanbanBoard", () => {
  it("uses a local horizontal scroller with a documented minimum width", () => {
    render(
      <KanbanBoard tasks={[]} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );

    const region = screen.getByRole("region", { name: "Kanban board" });
    expect(region).toHaveClass("overflow-x-auto");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region.firstElementChild).toHaveClass(
      "min-w-[720px]",
      "grid-cols-3",
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
npm run test:run -- src/components/projects/KanbanBoard.test.tsx
```

Expected: FAIL because the current grid has neither a scroll wrapper nor a minimum width.

- [ ] **Step 3: Wrap the existing board in the intentional scroll region**

In `src/components/projects/KanbanBoard.tsx`, replace the function’s current return block with:

```tsx
return (
  <div
    role="region"
    aria-label="Kanban board"
    tabIndex={0}
    className="overflow-x-auto pb-2"
  >
    {/* Keep three usable drag targets at Aria's 800px Tauri minimum. This board intentionally scrolls instead of compressing below 720px. */}
    <div className="grid min-w-[720px] grid-cols-3 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((task) => task.kanban_status === col.id);
        return (
          <div
            key={col.id}
            className="glass min-h-[200px] rounded-card border border-border p-3"
          >
            <h4 className="mb-3 text-xs font-medium uppercase tracking-wide text-text-tertiary">
              {col.label}{" "}
              <span className="text-text-tertiary/50">({colTasks.length})</span>
            </h4>
            <DndContext
              collisionDetection={closestCenter}
              onDragEnd={(event) => handleDragEnd(event, col.id)}
            >
              <SortableContext
                items={colTasks.map((task) => task.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {colTasks.map((task) => (
                    <KanbanCard
                      key={task.id}
                      task={task}
                      onClick={() => onTaskClick(task)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        );
      })}
    </div>
  </div>
);
```

The `min-w-[720px]` value is intentional and documented in the source comment. Do not make the page itself horizontally scroll; only this region may scroll.

- [ ] **Step 4: Run the targeted test**

Run:

```bash
npm run test:run -- src/components/projects/KanbanBoard.test.tsx
```

Expected: PASS with `1` test file and `1` test passed.

- [ ] **Step 5: Commit**

```bash
git add src/components/projects/KanbanBoard.tsx src/components/projects/KanbanBoard.test.tsx
git --no-pager diff --cached --check
GIT_EDITOR=true git commit -m "Allow Kanban horizontal scrolling"
```

Expected: commit succeeds with only the Kanban scroller and its test.

---

### Task 8: Final automated and viewport validation

**Files:**
- Verify only: all files created or modified by Tasks 1–7.
- Verify unchanged: `src/db/types.ts`, `src/db/repositories/tasks.ts`, `src/db/repositories/notes.ts`, `src/db/repositories/meta.ts`, `src-tauri/tauri.conf.json`, `package.json`, and `package-lock.json`.

**Interfaces:**
- Consumes: all prior task outputs.
- Produces: evidence that the plan passes targeted tests, the complete suite, production build, and required desktop viewport checks without changing the Tauri minimum.

- [ ] **Step 1: Run all targeted component tests together**

Run:

```bash
npm run test:run -- src/components/layout/AppShell.test.tsx src/components/layout/Sidebar.test.tsx src/components/home/QuickTaskInput.test.tsx src/components/home/IntentionLine.test.tsx src/views/HomeView.test.tsx src/App.test.tsx src/views/NotesView.test.tsx src/views/GoalsView.test.tsx src/components/projects/KanbanBoard.test.tsx
```

Expected: PASS with `9` test files and `19` tests passed.

- [ ] **Step 2: Run the complete test suite**

Run:

```bash
npm run test:run
```

Expected: Vitest exits `0`; all repository, library, and new component tests pass with no unhandled promise rejection.

- [ ] **Step 3: Run the production build**

Run:

```bash
npm run build
```

Expected: TypeScript exits cleanly, Vite prints `✓ built`, and the command exits `0`.

- [ ] **Step 4: Prove no dependency, repository, type, or Tauri configuration drift**

Run:

```bash
git --no-pager diff HEAD -- package.json package-lock.json src/db/types.ts src/db/repositories/tasks.ts src/db/repositories/notes.ts src/db/repositories/meta.ts src-tauri/tauri.conf.json
grep -n '"minWidth": 800' src-tauri/tauri.conf.json
grep -n '"minHeight": 600' src-tauri/tauri.conf.json
```

Expected: the first command prints nothing. The next two commands show the unchanged `800` and `600` minimums.

- [ ] **Step 5: Start the app for manual viewport checks**

Run in one terminal:

```bash
npm run dev -- --host 127.0.0.1
```

Expected: Vite reports a local URL, normally `http://127.0.0.1:1420/`. Keep this process running only for the manual checks, then stop it with `Ctrl+C`.

- [ ] **Step 6: Check `800x600`**

Open the Vite URL, set the browser viewport to exactly `800x600`, and verify:

- Sidebar remains visible as a `64px` icon rail.
- Nav labels are visually hidden; each icon button exposes a tooltip from `title` and an accessible name.
- Main padding is `16px`.
- Home header and focus field span the available width.
- Home primary and secondary sections form one column.
- There is no page-level horizontal scrollbar.
- Goals missions scroll horizontally inside the mission selector only.
- Kanban scrolls horizontally inside the labeled Kanban region only, with usable columns.

Expected: all items pass; the main content has `720px` before padding (`800 - 64 - borders`), and no content is hidden behind the rail.

- [ ] **Step 7: Check `1024x768`**

Set the viewport to exactly `1024x768` and verify:

- Sidebar expands to `256px` and labels become visible at the `lg` breakpoint.
- Main padding is `24px`.
- Home remains a single column because `xl` has not started.
- Goals mission selector remains above the goal content and scrolls horizontally if needed.

Expected: all items pass with no page-level horizontal overflow.

- [ ] **Step 8: Check `1200x800`**

Set the viewport to exactly `1200x800` and verify:

- Sidebar remains expanded.
- Main padding remains `24px`.
- Home remains a single column below `1280px`.
- Focus, quick task, Retry states, and Recent Notes buttons remain keyboard reachable.

Expected: all items pass with no clipped buttons or text.

- [ ] **Step 9: Check `1565x925`**

Set the viewport to exactly `1565x925` and verify:

- Main padding is `32px`.
- Home header and focus field remain full width.
- Home content uses the `7/3` column split: primary content approximately `70%`, supporting content approximately `30%`.
- Goals uses the horizontal `xl` split with the fixed `256px` mission column.
- Kanban’s three columns fit when space permits and retains its local scroller without forcing page overflow.

Expected: all items pass and the Home layout uses the wider `max-w-7xl` canvas.

- [ ] **Step 10: Exercise failure and navigation decisions manually**

Using the running app and, where needed, temporary repository mocks only in a local debug session (do not commit debug changes), verify:

1. Home repository failure shows `Couldn’t load Home. Try again.` and Retry recovers.
2. Quick task failure keeps the typed title; success creates a task due today and reloads the task list.
3. Focus blur announces `Saving…`, then `Saved`; a write failure keeps text and announces `Couldn’t save focus.`
4. Clicking a Recent Notes item opens that exact note.
5. A missing note id clears the pending request after a successful load and leaves the normal Select a note state.
6. A notes repository failure does not clear the pending request; Retry selects the note after a successful load.

Expected: behavior matches the decision table exactly.

- [ ] **Step 11: Review final repository state**

Run:

```bash
git --no-pager log --oneline -7
git --no-optional-locks status --short
git --no-pager diff --check
```

Expected: the log shows the seven focused implementation commits, the isolated worktree is clean, and `git diff --check` prints nothing. If executing in the original dirty tree, `status --short` may still list the user’s pre-existing work, but none of it is staged, reverted, or included in these commits.
