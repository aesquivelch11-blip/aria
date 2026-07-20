# Aria Functionality Repairs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repair every known functional gap: the dead task click on Home, seven components that swallow load errors silently, the placeholder data-export alert, the startup toggle that stores a preference but never registers autostart, and the `window.prompt` link flow in the note editor.

**Architecture:** One tiny shared `LoadErrorNotice` component gives main-content lists a consistent error+retry treatment; quiet aside widgets (GoalPulse, ReminderIndicator) log and stay hidden instead of shouting. Data export dumps every SQLite table to a JSON file via the already-installed dialog/fs plugins (dialog-picked paths are auto-scoped for fs in Tauri v2). Autostart uses the official `tauri-plugin-autostart` — the only new dependency in this plan. The link flow becomes a small inline popover using existing form styling.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS v4, Vitest 2 + Testing Library + jsdom, Tauri 2 (`plugin-dialog`, `plugin-fs`, new `plugin-autostart`), tiptap 3, Rust (one `cargo check` verification).

---

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`** (e.g. `rtk git status`, `rtk npm run test:run`). `rtk` passes unknown commands through unchanged; always safe.
- The working tree is dirty with user-owned work. **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Task 0 saves a backup patch; after that, whole-file staging with `rtk git add <path>` is acceptable.
- The ONLY dependency this plan may add is `tauri-plugin-autostart` (Rust crate) + `@tauri-apps/plugin-autostart` (npm), in Task 8.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Recommended order: run the coherency plan (`2026-07-14-aria-coherency-calm-polish.md`) first. Task 1 below makes this plan safe to run standalone anyway.
- Do not run `npm run tauri dev`. The only Rust command allowed is `cargo check` in Task 8.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/index.css` | Modify (only if needed) | Ensure `--danger` token exists (idempotent guard). |
| `scripts/check-contrast.mjs` | Modify (only if needed) | Same guard. |
| `src/components/ui/LoadErrorNotice.tsx` | Create | Shared inline "couldn't load X" + Retry treatment. |
| `src/components/ui/LoadErrorNotice.test.tsx` | Create | Message + retry behavior. |
| `src/views/HomeView.tsx` | Modify | Task rows on Home navigate to the Tasks view. |
| `src/App.tsx` | Modify | Passes `onOpenTasks` into Home. |
| `src/components/goals/AntiGoalList.tsx` | Modify | Catch load errors, show notice. |
| `src/components/goals/CheckpointList.tsx` | Modify | Same. |
| `src/components/goals/DailySystemList.tsx` | Modify | Same. |
| `src/components/projects/ProjectDetail.tsx` | Modify | Same for its task list. |
| `src/components/calendar/CalendarEventList.tsx` | Modify | Distinguish "not connected" from "no events"; catch errors. |
| `src/components/home/GoalPulse.tsx` | Modify | Log and stay hidden on error. |
| `src/components/reminders/ReminderIndicator.tsx` | Modify | Same. |
| `src/lib/dataExport.ts` | Create | Dump all tables to a JSON backup file. |
| `src/views/SettingsView.tsx` | Modify | Real export with status feedback; autostart toggle actually registers. |
| `src/views/SettingsView.test.tsx` | Modify | Mock the new plugins; cover export + autostart. |
| `src-tauri/capabilities/default.json` | Modify | `dialog:allow-save`, `autostart:default`. |
| `src-tauri/Cargo.toml` | Modify | Add `tauri-plugin-autostart`. |
| `src-tauri/src/lib.rs` | Modify | Register the autostart plugin (desktop only). |
| `package.json` / lockfiles | Modify | `@tauri-apps/plugin-autostart`. |
| `src/components/notes/NoteEditor.tsx` | Modify | Inline link popover replacing `window.prompt`. |

---

### Task 0: Snapshot the dirty working tree

- [ ] **Step 1: Record status and save a backup patch**

```powershell
rtk git status
rtk git diff > .git/pre-repairs-plan-backup.patch
```

Expected: the patch file exists under `.git/`. It is never committed.

- [ ] **Step 2: Baseline guardrails**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: Ensure the `--danger` token exists (idempotent guard)

`LoadErrorNotice` (Task 2) uses `text-danger`. The coherency plan defines the token; this task makes the current plan standalone-safe.

**Files:**
- Maybe modify: `src/index.css`, `scripts/check-contrast.mjs`

- [ ] **Step 1: Check whether the token already exists**

```powershell
rtk grep -- "--danger" src/index.css
```

If it prints matching lines: the token exists — **skip to Task 2, commit nothing here.**

If it prints nothing, do Steps 2–4.

- [ ] **Step 2: Add the token to `src/index.css`**

In the `:root[data-theme="dark"]` block, immediately after the line `--warning: #d0ad72;`, add:

```css
  --danger: #d09a9a;
```

In the `:root[data-theme="light"]` block, immediately after the line `--warning: #8a642b;`, add:

```css
  --danger: #8a3b41;
```

In the `@theme inline` block, immediately after the line `--color-warning: var(--warning);`, add:

```css
  --color-danger: var(--danger);
```

- [ ] **Step 3: Lock it into `scripts/check-contrast.mjs`**

In `expectedPalettes.light`, after `warning: "#8a642b",` add `danger: "#8a3b41",`.
In `expectedPalettes.dark`, after `warning: "#d0ad72",` add `danger: "#d09a9a",`.
In the `textTokens` array, after `"warning",` add `"danger",`.

- [ ] **Step 4: Verify and commit**

```powershell
rtk npm run check:contrast
rtk git add src/index.css scripts/check-contrast.mjs
rtk git commit -m "fix: define the missing danger token and guard its contrast"
```

Expected: `Contrast check passed: 46 pairs across 2 themes.`

---

### Task 2: Create `LoadErrorNotice`

**Files:**
- Create: `src/components/ui/LoadErrorNotice.tsx`
- Create: `src/components/ui/LoadErrorNotice.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/components/ui/LoadErrorNotice.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadErrorNotice } from "./LoadErrorNotice";

describe("LoadErrorNotice", () => {
  it("announces the message and retries on demand", () => {
    const onRetry = vi.fn();
    render(<LoadErrorNotice message="Couldn't load guardrails." onRetry={onRetry} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load guardrails.");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

```powershell
rtk npx vitest run src/components/ui/LoadErrorNotice.test.tsx
```

Expected: FAIL — cannot resolve `./LoadErrorNotice`.

- [ ] **Step 3: Implement the component**

Create `src/components/ui/LoadErrorNotice.tsx`:

```tsx
import { Button } from "./Button";

interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
}

export function LoadErrorNotice({ message, onRetry }: LoadErrorNoticeProps) {
  return (
    <div className="space-y-3 py-4 text-center" role="alert">
      <p className="text-sm text-danger">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
```

- [ ] **Step 4: Run it to verify it passes**

```powershell
rtk npx vitest run src/components/ui/LoadErrorNotice.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/ui/LoadErrorNotice.tsx src/components/ui/LoadErrorNotice.test.tsx
rtk git commit -m "feat: shared LoadErrorNotice for inline load failures"
```

---

### Task 3: Wire the dead task click on Home

`src/views/HomeView.tsx` renders `TaskItem` rows with `onClick={() => {}}` — the "Open task" button does nothing. Clicking a task on Home should take you to the Tasks view.

**Files:**
- Modify: `src/views/HomeView.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Add the prop to HomeView**

In `src/views/HomeView.tsx`, replace:

```tsx
export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
}

export function HomeView({ onOpenNote }: HomeViewProps) {
```

with:

```tsx
export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
  onOpenTasks?: () => void;
}

export function HomeView({ onOpenNote, onOpenTasks }: HomeViewProps) {
```

Then replace:

```tsx
                      onClick={() => {}}
```

with:

```tsx
                      onClick={() => onOpenTasks?.()}
```

- [ ] **Step 2: Pass the handler from App**

In `src/App.tsx`, replace:

```tsx
    home: <HomeView onOpenNote={onOpenNote} />, goals: <GoalsView />, projects: <ProjectsView />,
```

with:

```tsx
    home: <HomeView onOpenNote={onOpenNote} onOpenTasks={() => setActiveView("tasks")} />, goals: <GoalsView />, projects: <ProjectsView />,
```

- [ ] **Step 3: Run the affected tests**

```powershell
rtk npx vitest run src/views/HomeView.test.tsx src/App.test.tsx
```

Expected: PASS — the new prop is optional, existing tests are unaffected.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/views/HomeView.tsx src/App.tsx
rtk git commit -m "fix: task rows on Home navigate to the Tasks view"
```

---

### Task 4: Error states for the three goals lists

`AntiGoalList`, `CheckpointList`, and `DailySystemList` all call repositories inside `load()` with no try/catch — a failed load renders an empty list indistinguishable from "no data".

**Files:**
- Modify: `src/components/goals/AntiGoalList.tsx`
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/DailySystemList.tsx`

- [ ] **Step 1: AntiGoalList**

Add the import (with the other component imports at the top):

```tsx
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
```

Replace:

```tsx
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");

  const load = async () => {
    setAntiGoals(await antiGoalsRepo.getAntiGoalsByBigGoal(bigGoalId));
  };
```

with:

```tsx
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      setAntiGoals(await antiGoalsRepo.getAntiGoalsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load guardrails.");
    }
  };
```

In the JSX, immediately after the closing `</div>` of the info box (the block that starts `<div className="rounded-button border border-accent/20 bg-accent/5 p-2">`), add:

```tsx
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
```

- [ ] **Step 2: CheckpointList**

Add the import:

```tsx
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
```

Replace:

```tsx
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = async () => {
    setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
  };
```

with:

```tsx
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load checkpoints.");
    }
  };
```

In the JSX, replace:

```tsx
  return (
    <div className="space-y-2">
      {checkpoints.map((cp) => (
```

with:

```tsx
  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
      {checkpoints.map((cp) => (
```

- [ ] **Step 3: DailySystemList**

Add the import:

```tsx
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
```

Replace:

```tsx
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [logs, setLogs] = useState<Record<number, string | null>>({});

  const load = async () => {
    const sys = await dailySystemsRepo.getDailySystemsByCheckpoint(checkpointId);
    setSystems(sys);
    const today = new Date().toISOString().split("T")[0];
    const logMap: Record<number, string | null> = {};
    for (const s of sys) {
      const log = await dailySystemsRepo.getTodayLog(s.id);
      logMap[s.id] = log?.level_hit ?? null;
    }
    setLogs(logMap);
  };
```

with:

```tsx
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [logs, setLogs] = useState<Record<number, string | null>>({});
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      const sys = await dailySystemsRepo.getDailySystemsByCheckpoint(checkpointId);
      setSystems(sys);
      const logMap: Record<number, string | null> = {};
      for (const s of sys) {
        const log = await dailySystemsRepo.getTodayLog(s.id);
        logMap[s.id] = log?.level_hit ?? null;
      }
      setLogs(logMap);
    } catch {
      setError("Couldn't load daily systems.");
    }
  };
```

(Note: the unused `const today = ...` line inside the old `load` is dropped deliberately.)

Replace the early-return condition:

```tsx
  if (systems.length === 0 && !showForm) {
```

with:

```tsx
  if (systems.length === 0 && !showForm && !error) {
```

And in the main return, replace:

```tsx
  return (
    <div className="space-y-2">
      {systems.map((sys) => (
```

with:

```tsx
  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
      {systems.map((sys) => (
```

- [ ] **Step 4: Run the goals tests and guardrails**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
rtk npm run check:ui-patterns
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/AntiGoalList.tsx src/components/goals/CheckpointList.tsx src/components/goals/DailySystemList.tsx
rtk git commit -m "fix: goals lists surface load failures with retry"
```

---

### Task 5: Error state for ProjectDetail's task list

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx`

- [ ] **Step 1: Catch the load failure**

Add the import (with the other `../ui/` imports):

```tsx
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
```

Replace:

```tsx
  const [tasks, setTasks] = useState<Task[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const loadTasks = async () => {
    setTasks(await tasksRepo.getTasksByProject(project.id));
  };
```

with:

```tsx
  const [tasks, setTasks] = useState<Task[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadTasks = async () => {
    try {
      setLoadError(null);
      setTasks(await tasksRepo.getTasksByProject(project.id));
    } catch {
      setLoadError("Couldn't load this project's tasks.");
    }
  };
```

- [ ] **Step 2: Render the notice**

Replace:

```tsx
      {tasks.length === 0 && !showForm ? (
        <p className="py-12 text-center text-text-tertiary">No tasks in this project yet.</p>
      ) : viewMode === "list" ? (
```

with:

```tsx
      {loadError ? (
        <LoadErrorNotice message={loadError} onRetry={() => void loadTasks()} />
      ) : tasks.length === 0 && !showForm ? (
        <p className="py-12 text-center text-text-tertiary">No tasks in this project yet.</p>
      ) : viewMode === "list" ? (
```

- [ ] **Step 3: Verify and commit**

```powershell
rtk npx vitest run
rtk npm run check:ui-patterns
rtk git add src/components/projects/ProjectDetail.tsx
rtk git commit -m "fix: project detail surfaces task load failures"
```

Expected: full suite passes.

---

### Task 6: CalendarEventList — "not connected" is not "no events"

Today an expired/absent Google connection renders "No events today.", which lies. Distinguish three states: not connected, load failed, genuinely empty.

**Files:**
- Modify: `src/components/calendar/CalendarEventList.tsx`

- [ ] **Step 1: Replace the whole file**

Overwrite `src/components/calendar/CalendarEventList.tsx` with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Card, CardTitle } from "../ui/Card";
import { Calendar } from "lucide-react";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { googleCalendarProvider } from "../../lib/calendar/googleCalendar";

export function CalendarEventList({ date }: { date: string }) {
  const [events, setEvents] = useState<{ id: string; title: string; startTime: string; endTime: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const authed = await googleCalendarProvider.isAuthenticated();
      setConnected(authed);
      if (authed) {
        setEvents(await googleCalendarProvider.getEventsForDate(date));
      } else {
        setEvents([]);
      }
    } catch {
      setError("Couldn't load calendar events.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center gap-2">
          <Calendar size={18} strokeWidth={1.5} />
          {new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </div>
      </CardTitle>
      {loading ? (
        <p className="text-sm text-text-tertiary">Loading...</p>
      ) : error ? (
        <LoadErrorNotice message={error} onRetry={() => void load()} />
      ) : !connected ? (
        <p className="text-sm text-text-tertiary">Calendar not connected. Connect it in Settings.</p>
      ) : events.length === 0 ? (
        <p className="text-sm text-text-tertiary">No events today.</p>
      ) : (
        <div className="space-y-2">
          {events.map((e) => (
            <div key={e.id} className="flex items-center gap-3 rounded-button border border-border p-2">
              <span className="w-16 text-xs text-text-tertiary">{formatTime(e.startTime)}</span>
              <span className="flex-1 text-sm text-text">{e.title}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
```

(The provider's own internal empty-on-HTTP-failure behavior is left as-is on purpose — component-level auth + error states cover the user-visible gap.)

- [ ] **Step 2: Verify and commit**

```powershell
rtk npx vitest run
rtk npm run check:ui-patterns
rtk git add src/components/calendar/CalendarEventList.tsx
rtk git commit -m "fix: calendar card distinguishes not-connected, error, and empty"
```

Note: `src/views/HomeView.test.tsx` mocks `CalendarEventList`, so Home tests are unaffected.

---

### Task 7: Quiet failure handling for aside widgets

`GoalPulse` and `ReminderIndicator` are optional side-column cards; on failure they should stay hidden (they already render `null` when empty) but leave a trace in the console instead of failing silently with an unhandled rejection.

**Files:**
- Modify: `src/components/home/GoalPulse.tsx`
- Modify: `src/components/reminders/ReminderIndicator.tsx`

- [ ] **Step 1: GoalPulse**

Replace:

```tsx
  useEffect(() => {
    const load = async () => {
      const allGoals = await bigGoalsRepo.getAllBigGoals();
      const enriched = await Promise.all(
        allGoals.map(async (g) => ({
          ...g,
          nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(g.id),
        }))
      );
      setGoals(enriched.slice(0, 3));
    };
    load();
  }, []);
```

with:

```tsx
  useEffect(() => {
    const load = async () => {
      try {
        const allGoals = await bigGoalsRepo.getAllBigGoals();
        const enriched = await Promise.all(
          allGoals.map(async (g) => ({
            ...g,
            nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(g.id),
          }))
        );
        setGoals(enriched.slice(0, 3));
      } catch (loadError) {
        // ponytail: aside widget stays hidden on failure; Home's own error card covers hard outages
        console.error("GoalPulse failed to load", loadError);
      }
    };
    load();
  }, []);
```

- [ ] **Step 2: ReminderIndicator**

Replace:

```tsx
    const load = async () => {
      const allTasks = await tasksRepo.getAllTasks();
      const now = new Date();
      const upcoming = allTasks
        .filter(t => t.completed === 0 && t.reminder_at && t.reminder_at > now.toISOString())
        .sort((a, b) => (a.reminder_at! < b.reminder_at! ? -1 : 1))
        .slice(0, 3);
      setReminders(upcoming);
    };
```

with:

```tsx
    const load = async () => {
      try {
        const allTasks = await tasksRepo.getAllTasks();
        const now = new Date();
        const upcoming = allTasks
          .filter(t => t.completed === 0 && t.reminder_at && t.reminder_at > now.toISOString())
          .sort((a, b) => (a.reminder_at! < b.reminder_at! ? -1 : 1))
          .slice(0, 3);
        setReminders(upcoming);
      } catch (loadError) {
        // ponytail: aside widget stays hidden on failure; polls again in 60s anyway
        console.error("ReminderIndicator failed to load", loadError);
      }
    };
```

- [ ] **Step 3: Verify and commit**

```powershell
rtk npx vitest run
rtk git add src/components/home/GoalPulse.tsx src/components/reminders/ReminderIndicator.tsx
rtk git commit -m "fix: aside widgets log instead of failing silently"
```

---

### Task 8: Real data export

Replace the `alert()` placeholder with a JSON backup of every table, written to a user-chosen path via the save dialog. In Tauri v2, paths picked through the dialog plugin are automatically added to the fs scope, so `writeTextFile` to the chosen path works — the notes export (`src/lib/notesPort.ts`) already relies on this.

**Files:**
- Create: `src/lib/dataExport.ts`
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`
- Modify: `src-tauri/capabilities/default.json`

- [ ] **Step 1: Create `src/lib/dataExport.ts`**

```ts
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { getDb } from "../db";

// ponytail: calendar_events_cache is excluded — it's a re-fetchable cache, not user data
const TABLES = [
  "_meta",
  "tasks",
  "projects",
  "missions",
  "big_goals",
  "checkpoint_goals",
  "daily_systems",
  "daily_system_logs",
  "anti_goals",
  "notes",
  "note_tags",
  "check_ins",
] as const;

/** Returns the written path, or null if the user cancelled the dialog. */
export async function exportAllData(): Promise<string | null> {
  const path = await save({
    defaultPath: `aria-backup-${new Date().toISOString().split("T")[0]}.json`,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path) return null;

  const db = await getDb();
  const data: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    data[table] = await db.select(`SELECT * FROM ${table}`);
  }

  await writeTextFile(
    path,
    JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, data }, null, 2),
  );
  return path;
}
```

- [ ] **Step 2: Rewire SettingsView**

In `src/views/SettingsView.tsx`:

Remove the now-unused dialog import line:

```tsx
import { open } from "@tauri-apps/plugin-dialog";
```

Add with the other `../lib/` imports:

```tsx
import { exportAllData } from "../lib/dataExport";
```

Add a status state next to the other `useState` lines:

```tsx
  const [exportStatus, setExportStatus] = useState<string | null>(null);
```

Replace the placeholder handler:

```tsx
  const handleExportData = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (!selected || typeof selected !== "string") return;
    // Export all data as a JSON backup (simpler than copying the SQLite file)
    // For a full DB backup, use the Rust backend to copy the file
    alert("Data export: copy the SQLite file from the app data directory. Full export coming in a follow-up.");
  };
```

with:

```tsx
  const handleExportData = async () => {
    setExportStatus("Exporting...");
    try {
      const path = await exportAllData();
      setExportStatus(path ? "Backup saved." : "Export cancelled.");
    } catch (exportError) {
      setExportStatus(`Export failed: ${exportError}`);
    }
    setTimeout(() => setExportStatus(null), 4000);
  };
```

Replace the export button JSX:

```tsx
            <Button variant="secondary" onClick={handleExportData}>
              <Download size={14} strokeWidth={1.5} /> Export data (backup)
            </Button>
```

with:

```tsx
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Button variant="secondary" onClick={handleExportData}>
                <Download size={14} strokeWidth={1.5} /> Export data (backup)
              </Button>
              {exportStatus && (
                <span role="status" className="text-xs text-text-tertiary">{exportStatus}</span>
              )}
            </div>
```

- [ ] **Step 3: Add the save-dialog permission**

In `src-tauri/capabilities/default.json`, replace:

```json
    "dialog:default",
    "dialog:allow-open",
```

with:

```json
    "dialog:default",
    "dialog:allow-open",
    "dialog:allow-save",
```

- [ ] **Step 4: Update the SettingsView tests**

In `src/views/SettingsView.test.tsx`:

Replace the hoisted mocks block:

```tsx
const mocks = vi.hoisted(() => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
  isAuthenticated: vi.fn(),
  authenticate: vi.fn(),
  signOut: vi.fn(),
  open: vi.fn(),
}));
```

with:

```tsx
const mocks = vi.hoisted(() => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
  isAuthenticated: vi.fn(),
  authenticate: vi.fn(),
  signOut: vi.fn(),
  open: vi.fn(),
  exportAllData: vi.fn(),
}));
```

After the `vi.mock("@tauri-apps/plugin-dialog", ...)` block, add:

```tsx
vi.mock("../lib/dataExport", () => ({
  exportAllData: mocks.exportAllData,
}));
```

In `beforeEach`, after `mocks.open.mockReset();`, add:

```tsx
    mocks.exportAllData.mockReset();
    mocks.exportAllData.mockResolvedValue("C:/backups/aria-backup.json");
```

At the end of the `describe` block, add a new test:

```tsx
  it("exports a backup and reports the result", async () => {
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /Export data/ }));

    await waitFor(() => expect(mocks.exportAllData).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Backup saved.")).toBeInTheDocument();
  });
```

- [ ] **Step 5: Verify and commit**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
rtk git add src/lib/dataExport.ts src/views/SettingsView.tsx src/views/SettingsView.test.tsx src-tauri/capabilities/default.json
rtk git commit -m "feat: real JSON data export from Settings"
```

Expected: all pass.

---

### Task 9: Wire the autostart toggle for real

The Startup checkbox stores `launch-on-startup` in `_meta` but never registers anything with Windows. Wire `tauri-plugin-autostart` end to end. This is the only dependency addition in this plan.

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/capabilities/default.json`
- Modify: `package.json` (+ lockfile, via npm)
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`

- [ ] **Step 1: Add the Rust crate**

In `src-tauri/Cargo.toml`, replace:

```toml
[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]
tauri-plugin-global-shortcut = "2"
```

with:

```toml
[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]
tauri-plugin-global-shortcut = "2"
tauri-plugin-autostart = "2"
```

- [ ] **Step 2: Register the plugin in `src-tauri/src/lib.rs`**

Inside the `.setup(|app| { ... })` closure, in the existing `#[cfg(desktop)]` block, immediately after the line `app.global_shortcut().register(shortcut)?;`, add:

```rust
                app.handle().plugin(tauri_plugin_autostart::init(
                    tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                    None,
                ))?;
```

- [ ] **Step 3: Add the capability permission**

In `src-tauri/capabilities/default.json`, add `"autostart:default"` to the permissions array, after `"shell:allow-open"`:

```json
    "shell:allow-open",
    "autostart:default"
```

(Watch the comma: `"shell:allow-open"` gains a trailing comma, `"autostart:default"` is last.)

- [ ] **Step 4: Install the JS guest bindings**

```powershell
rtk npm install @tauri-apps/plugin-autostart@^2.0.0
```

Expected: `package.json` gains the dependency; lockfile updates.

- [ ] **Step 5: Verify the Rust side compiles**

```powershell
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: ends with `Finished` and no errors. The first run downloads and compiles crates — this can take several minutes; do not abort it early.

- [ ] **Step 6: Rewire the SettingsView toggle**

In `src/views/SettingsView.tsx`, add the import (with the other plugin imports at the top):

```tsx
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
```

In the `load` function inside the first `useEffect`, replace:

```tsx
      const startup = await metaRepo.getMeta("launch-on-startup");
      setLaunchOnStartup(startup === "true");
```

with:

```tsx
      try {
        setLaunchOnStartup(await isEnabled());
      } catch {
        const startup = await metaRepo.getMeta("launch-on-startup");
        setLaunchOnStartup(startup === "true");
      }
```

Replace the handler:

```tsx
  const handleStartupToggle = async (value: boolean) => {
    setLaunchOnStartup(value);
    await metaRepo.setMeta("launch-on-startup", value ? "true" : "false");
    // Note: actual OS startup registration requires tauri-plugin-autostart
    // This stores the preference; the autostart plugin wiring is a follow-up
  };
```

with:

```tsx
  const handleStartupToggle = async (value: boolean) => {
    try {
      if (value) await enable();
      else await disable();
      setLaunchOnStartup(value);
      await metaRepo.setMeta("launch-on-startup", value ? "true" : "false");
    } catch {
      setLaunchOnStartup(!value);
    }
  };
```

- [ ] **Step 7: Update the SettingsView tests**

In `src/views/SettingsView.test.tsx`:

Extend the hoisted mocks object — replace:

```tsx
  open: vi.fn(),
  exportAllData: vi.fn(),
}));
```

with:

```tsx
  open: vi.fn(),
  exportAllData: vi.fn(),
  autostartEnable: vi.fn(),
  autostartDisable: vi.fn(),
  autostartIsEnabled: vi.fn(),
}));
```

After the `vi.mock("../lib/dataExport", ...)` block, add:

```tsx
vi.mock("@tauri-apps/plugin-autostart", () => ({
  enable: mocks.autostartEnable,
  disable: mocks.autostartDisable,
  isEnabled: mocks.autostartIsEnabled,
}));
```

In `beforeEach`, after the `mocks.exportAllData` lines, add:

```tsx
    mocks.autostartEnable.mockReset();
    mocks.autostartDisable.mockReset();
    mocks.autostartIsEnabled.mockReset();
    mocks.autostartEnable.mockResolvedValue(undefined);
    mocks.autostartDisable.mockResolvedValue(undefined);
    mocks.autostartIsEnabled.mockResolvedValue(false);
```

Replace the startup assertion in the "preserves theme, startup, and calendar controls" test:

```tsx
    fireEvent.click(screen.getByRole("checkbox", { name: "Launch Aria on Windows startup" }));
    expect(mocks.setMeta).toHaveBeenCalledWith("launch-on-startup", "true");
```

with:

```tsx
    fireEvent.click(screen.getByRole("checkbox", { name: "Launch Aria on Windows startup" }));
    await waitFor(() => expect(mocks.autostartEnable).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mocks.setMeta).toHaveBeenCalledWith("launch-on-startup", "true"),
    );
```

- [ ] **Step 8: Verify and commit**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
rtk npx tsc --noEmit
rtk git add src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/src/lib.rs src-tauri/capabilities/default.json package.json package-lock.json src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "feat: startup toggle registers real Windows autostart"
```

Expected: tests and type check pass. (Full end-to-end verification requires `npm run tauri dev` on a real machine; do not run it here — note it in your report instead.)

---

### Task 10: Inline link popover in the note editor

Replace the `window.prompt("Enter URL:")` flow with a small inline popover using existing form styling. Supports setting, updating, and removing a link; Enter applies, Escape closes.

**Files:**
- Modify: `src/components/notes/NoteEditor.tsx`

- [ ] **Step 1: Add state**

Change the React import line:

```tsx
import { useEffect, useRef } from "react";
```

to:

```tsx
import { useEffect, useRef, useState } from "react";
```

Inside the `NoteEditor` function, immediately after `const skipNextUpdate = useRef(false);`, add:

```tsx
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
```

- [ ] **Step 2: Replace the Link toolbar button**

Find:

```tsx
          <button onClick={() => {
            const url = window.prompt("Enter URL:");
            if (url) editor.chain().focus().setLink({ href: url }).run();
          }}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("link") ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text"}`}>
            Link
          </button>
```

(If the coherency plan has not run yet, the class may still read `bg-accent text-white` — match whichever is present.)

Replace it with:

```tsx
          <div className="relative">
            <button
              onClick={() => {
                setLinkUrl((editor.getAttributes("link").href as string | undefined) ?? "");
                setLinkOpen((v) => !v);
              }}
              className={`rounded-button px-2 py-1 text-xs ${editor.isActive("link") ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text"}`}>
              Link
            </button>
            {linkOpen && (
              <div className="motion-inline-form-enter absolute left-0 top-full z-20 mt-1 flex items-center gap-2 rounded-button border border-border bg-surface-elevated p-2 shadow-sm">
                <input
                  autoFocus
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const url = linkUrl.trim();
                      if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                      setLinkOpen(false);
                      setLinkUrl("");
                    }
                    if (e.key === "Escape") {
                      setLinkOpen(false);
                      setLinkUrl("");
                    }
                  }}
                  placeholder="https://…"
                  aria-label="Link URL"
                  className="w-56 rounded-input border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const url = linkUrl.trim();
                    if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }}
                  className="rounded-button bg-accent px-2 py-1 text-xs text-accent-foreground hover:bg-accent-hover"
                >
                  Set
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }}
                  className="rounded-button px-2 py-1 text-xs text-text-secondary hover:text-text"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
```

- [ ] **Step 3: Verify**

```powershell
rtk npx vitest run src/views/NotesView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
```

Expected: all pass. (No `window.prompt` remains in this file: `rtk grep "window.prompt" src` should only match `src/lib/calendar/googleAuth.ts`, which is a documented v1 limitation and stays.)

- [ ] **Step 4: Commit**

```powershell
rtk git add src/components/notes/NoteEditor.tsx
rtk git commit -m "feat: inline link popover in the note editor"
```

---

### Task 11: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Report**

List commits (`rtk git log --oneline -12`), confirm the four commands pass, and note explicitly that autostart + export need one manual `npm run tauri dev` session on the user's machine for end-to-end confirmation.
