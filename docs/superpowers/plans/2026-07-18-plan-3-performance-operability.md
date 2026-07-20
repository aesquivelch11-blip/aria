# Plan 3: Performance and Operability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the desktop app measurably faster at startup and representative data scale, while making database, scheduler, calendar, and import/export behaviour bounded, observable, and safe.

**Architecture:** Keep data ownership in the existing repositories and Tauri boundary; add screen-shaped SQL reads where a screen currently composes many repository calls. Split inactive route code at the React/Vite boundary, load the Tiptap editor only after a note is selected, and make network/scheduler work cancellable or single-flight. Record only local aggregate timing/counter data in `_meta`; never transmit user content, identifiers, URLs, titles, or task/note bodies.

**Tech Stack:** React 18, TypeScript 5.5, Vite 5/Rollup, Vitest/Testing Library, Tauri SQL (SQLite), Tiptap, Rust Tauri migrations.

## Global Constraints

- Measure before changing code; retain raw command output under `artifacts/perf/` only when it contains sizes, timings, query plans, and aggregate counts—not user data.
- Treat the existing **830,404-byte** JavaScript artifact total (`dist/assets/main-BtqM-cwf.js` 675,894 + `sticky-note-C_gYpH_6.js` 154,510) as a stale, non-gating baseline. Create a fresh production build before setting the actual baseline.
- Preserve both Vite entrypoints: `index.html` (`main`) and `capture.html` (`capture`). Route splitting must never make capture import `App.tsx` or a lazy route.
- Do not add a generic service layer, global data cache, telemetry SDK, or new runtime dependency. Repositories remain the only SQL callers.
- Use direct imports, static lazy-import specifiers, `React.lazy`, `Suspense`, `useDeferredValue`, and `memo` only where the recorded benchmark identifies the cost; do not add speculative memoization.
- All external Google requests must have a timeout and `AbortSignal`; aborted/stale UI requests must not set state.
- Persist only aggregate local operational measurements in `_meta` behind `import.meta.env.DEV`; no network telemetry and no note/task/calendar payloads.
- Create indexes only after `EXPLAIN QUERY PLAN` shows a scan or temporary sort for the exact bounded query. Verify the post-migration plan names the new index.
- Keep existing user-visible success/error copy unless this plan explicitly changes it. Run commands with `rtk`.

---

## File map

| Path | Responsibility |
| --- | --- |
| `vite.config.ts:5-18` | Preserve main/capture input and enforce fresh asset budgets. |
| `src/App.tsx:1-144` | Route-level lazy imports and only render the active route. |
| `src/views/NotesView.tsx:1-377` | Fetch note summaries, defer filtering/rendering, and lazy-load the editor only for an active note. |
| `src/components/notes/NoteEditor.tsx:1-125` | Keep the Tiptap-only editor module isolated from the notes list chunk. |
| `src/components/notes/NoteListItem.tsx:1-55` | Render a precomputed summary projection; memoize only after benchmark evidence. |
| `src/db/repositories/notes.ts:4-63` | Define `NoteListItem` projection and bounded detail reads. |
| `src/views/GoalsView.tsx:31-127` | Consume one screen-shaped goals read, not per-goal fan-out IPC. |
| `src/components/goals/DailyCheckInCard.tsx:12-110`, `src/components/goals/DailySystemList.tsx:18-179` | Consume one daily-system-plus-today-log read. |
| `src/db/repositories/{missions,big_goals,daily_systems}.ts` | Own the exact bounded SQL reads. |
| `src/components/projects/ProjectDetail.tsx:96-101` | Use the existing `updateTaskOrder(ids)` batch path. |
| `src/db/repositories/tasks.ts:109-121` | Bound due-reminder reads and atomically claim a reminder before notification. |
| `src/lib/reminderScheduler.ts:4-38` | Ensure one active timer and one in-flight check. |
| `src/components/reminders/ReminderIndicator.tsx:31-128` | Read a bounded reminder preview instead of all due rows. |
| `src-tauri/src/migrations.rs:3-309` | Append measured SQLite indexes; do not edit applied migrations. |
| `src/lib/calendar/{googleAuth,googleCalendar}.ts` | Deduplicate token refresh/date fetch, timeout/cancel requests, and enforce cache freshness. |
| `src/components/calendar/CalendarEventList.tsx:16-143` | Abort obsolete date loads and distinguish fresh cache from stale cache. |
| `src/lib/dataExport.ts:23-125` | Benchmark import/export and batch only if representative measurements miss thresholds. |
| `src/views/SettingsView.tsx:48-79` | Clean up hotkey capture listener on cancel, completion, and unmount. |
| `src/lib/operabilityMetrics.ts` (new) | DEV-only, aggregate-only local metric recording and query-plan capture. |

## Interfaces and acceptance thresholds

```ts
// src/db/repositories/notes.ts
export type NoteListRow = Pick<Note, "id" | "title" | "project_id" | "updated_at"> & {
  preview: string;
};
export function getNoteList(limit?: number, offset?: number): Promise<NoteListRow[]>;
export function getNoteById(id: number): Promise<Note | null>;

// src/db/repositories/big_goals.ts (screen-shaped, no UI-owned join)
export type GoalScreenRow = BigGoal & {
  checkpoint_count: number;
  anti_goal_count: number;
  next_checkpoint_title: string | null;
};
export function getGoalScreenRows(missionId: number): Promise<GoalScreenRow[]>;

// src/db/repositories/daily_systems.ts
export type DailySystemTodayRow = DailySystem & { level_hit: DailyLevel | null };
export function getDailySystemsWithTodayLevel(checkpointId: number, date: string): Promise<DailySystemTodayRow[]>;
export function getActiveDailySystemsWithTodayLevel(date: string): Promise<DailySystemTodayRow[]>;

// src/db/repositories/tasks.ts
export function getDueReminderPreview(limit: number): Promise<Pick<Task, "id" | "title" | "reminder_at">[]>;
export function claimDueReminder(id: number, nowIso: string): Promise<boolean>;

// src/lib/calendar/googleCalendar.ts
export type CalendarLoadOptions = { signal?: AbortSignal; force?: boolean };
export function fetchAndCacheEventsForDate(date: string, options?: CalendarLoadOptions): Promise<CalendarDayResult>;
// Plan 2 deletes CalendarProvider; consumers import the concrete calendar functions directly.
export function getEventsForDate(date: string, options?: CalendarLoadOptions): Promise<CalendarDayResult>;
```

The fresh baseline command is `rtk npm run build`. Capture the generated raw asset sizes in `artifacts/perf/bundle-baseline.json`. The release gate is: main entry chunk <= 500,000 raw bytes, capture entry <= 25,000 raw bytes, and a separate lazy Notes/Tiptap chunk <= 350,000 raw bytes. If the fresh baseline is already below a tighter target, use the lower of the baseline and these caps; never claim a reduction from the stale 830,404-byte number.

At 2,000 notes with 2 KiB average Markdown and 250 matching rows, note-list query + first render must be <= 150 ms p95 locally and typing a 20-character query must keep each input event <= 16 ms p95. At 100 goals with 10 checkpoints and 5 anti-goals each, selecting a mission performs <= 2 SQL invocations and completes <= 100 ms p95. At 100 daily systems, Daily Check-in and a checkpoint list each perform one read and complete <= 75 ms p95. Reminder scans fetch <= 50 rows and concurrent scheduler ticks yield no duplicate notification. Calendar requests time out at 10 seconds, one date has at most one in-flight fetch, and cache is fresh for 5 minutes. Export/import at 10,000 tasks + 2,000 notes must each complete <= 3 seconds; only optimize them if this threshold is missed.

### Task 1: Capture a reproducible release, render, and SQL baseline

**Files:**
- Create: `artifacts/perf/README.md`, `src/lib/operabilityMetrics.ts`, `src/lib/operabilityMetrics.test.ts`
- Modify: `package.json:6-17`
- Test: `src/lib/operabilityMetrics.test.ts`

**Interfaces:**
- Produces: `recordLocalMetric(name: MetricName, durationMs: number): Promise<void>` and `captureQueryPlan(label: QueryPlanLabel, sql: string, parameters: unknown[]): Promise<string[]>`.

- [ ] **Step 1: Write failing metric privacy tests**

```ts
it("stores only the metric name, count, sum, max, and ISO day", async () => {
  await recordLocalMetric("notes-list-query-ms", 12.4);
  expect(setMeta).toHaveBeenCalledWith(
    "perf:2026-07-18:notes-list-query-ms",
    JSON.stringify({ count: 1, sumMs: 12.4, maxMs: 12.4 }),
  );
});

it("does not write when DEV is false", async () => {
  await recordLocalMetric("calendar-network-ms", 1);
  expect(setMeta).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk vitest run src/lib/operabilityMetrics.test.ts`

Expected: FAIL because `recordLocalMetric` does not exist.

- [ ] **Step 3: Implement the narrow DEV-only recorder and scripts**

```ts
export const METRIC_NAMES = [
  "notes-list-query-ms", "notes-list-render-ms", "goals-screen-query-ms",
  "daily-systems-query-ms", "reminder-scan-ms", "calendar-network-ms",
  "export-ms", "import-ms",
] as const;
type MetricName = typeof METRIC_NAMES[number];
type QueryPlanLabel = "goals-screen" | "daily-systems" | "due-reminders" | "notes-list";

export async function recordLocalMetric(name: MetricName, durationMs: number): Promise<void> {
  if (!import.meta.env.DEV || !Number.isFinite(durationMs) || durationMs < 0) return;
  const key = `perf:${formatLocalDateKey()}:${name}`;
  const previous = JSON.parse((await metaRepo.getMeta(key)) ?? "{\"count\":0,\"sumMs\":0,\"maxMs\":0}") as { count: number; sumMs: number; maxMs: number };
  await metaRepo.setMeta(key, JSON.stringify({ count: previous.count + 1, sumMs: previous.sumMs + durationMs, maxMs: Math.max(previous.maxMs, durationMs) }));
}

export async function captureQueryPlan(label: QueryPlanLabel, sql: string, parameters: unknown[]): Promise<string[]> {
  const db = await getDb();
  const plan = await db.select<{ detail: string }[]>(`EXPLAIN QUERY PLAN ${sql}`, parameters);
  const lines = plan.map((row) => `${label}: ${row.detail}`);
  if (import.meta.env.DEV) console.info(lines.join("\n"));
  return lines;
}
```

Add scripts: `"perf:bundle": "npm run build && node scripts/check-performance-budget.mjs"` and `"perf:scale": "vitest run src/perf/representativeScale.test.ts"`. `artifacts/perf/README.md` states that artifacts contain only raw asset sizes, benchmark durations, and `EXPLAIN QUERY PLAN` text.

- [ ] **Step 4: Measure the untouched baseline**

Run: `rtk npm run build; rtk proxy powershell -NoProfile -Command "Get-ChildItem dist/assets -File | Select Name,Length | ConvertTo-Json | Set-Content artifacts/perf/bundle-baseline.json"`

Expected: build succeeds and `bundle-baseline.json` contains fresh sizes. Record the stale 830,404-byte figure in the README as historical only.

- [ ] **Step 5: Commit**

Run: `rtk git add package.json src/lib/operabilityMetrics.ts src/lib/operabilityMetrics.test.ts artifacts/perf/README.md && rtk git commit -m "test: establish local performance baseline tooling"`

### Task 2: Split inactive routes and Notes editor without breaking capture

**Files:**
- Modify: `src/App.tsx:1-144`, `src/views/NotesView.tsx:1-377`, `vite.config.ts:5-18`, `scripts/check-performance-budget.mjs` (new)
- Test: `src/App.test.tsx` (new), `src/views/NotesView.test.tsx:1-520`

**Interfaces:**
- Consumes: lazy modules with default/named exports; `capture.html` remains Vite input `capture`.
- Produces: `preloadNotesView(): Promise<void>` called only on Notes navigation intent.

- [ ] **Step 1: Write failing route and entrypoint tests**

```ts
it("does not evaluate NotesView until the notes route is selected", async () => {
  render(<App />);
  expect(await screen.findByText(/home/i)).toBeInTheDocument();
  expect(notesViewModule).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /notes/i }));
  await waitFor(() => expect(notesViewModule).toHaveBeenCalledTimes(1));
});

it("budget checker requires main, capture, and a notes chunk", () => {
  expect(() => checkBudget(fixtureManifest)).not.toThrow();
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `rtk vitest run src/App.test.tsx src/views/NotesView.test.tsx`

Expected: FAIL because static imports eagerly evaluate the modules and no budget checker exists.

- [ ] **Step 3: Implement static-analyzable lazy imports and budget check**

```tsx
const NotesView = lazy(() => import("./views/NotesView").then((m) => ({ default: m.NotesView })));
const GoalsView = lazy(() => import("./views/GoalsView").then((m) => ({ default: m.GoalsView })));
const CalendarView = lazy(() => import("./views/CalendarView").then((m) => ({ default: m.CalendarView })));
const preloadNotesView = () => import("./views/NotesView");

// Sidebar's Notes control receives onPointerEnter/onFocus={preloadNotesView}; it does not preload at startup.
<Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>{views[activeView]}</Suspense>
```

In `NotesView`, replace the direct editor import with `const NoteEditor = lazy(() => import("../components/notes/NoteEditor").then((m) => ({ default: m.NoteEditor })));` and render it only inside the active-note branch as `<Suspense fallback={<div role="status" className="p-4 text-text-tertiary">Loading editor…</div>}><NoteEditor content={content} onChange={handleContentChange} fontSize={fontSize} onFontSizeChange={handleFontSizeChange} /></Suspense>`. Do not lazy-load `App`, `Sidebar`, or capture imports. Keep `rollupOptions.input.main` and `.capture` exactly as present. `check-performance-budget.mjs` reads `dist/.vite/manifest.json`, finds entry names `main`, `capture`, and dynamic paths containing `NotesView`/`NoteEditor`, and throws with actual bytes if any cap above is exceeded.

- [ ] **Step 4: Verify code split and capture**

Run: `rtk npm run perf:bundle; rtk proxy powershell -NoProfile -Command "Test-Path dist/capture.html"`

Expected: exit 0; output names all checked chunks and `True` for `capture.html`.

- [ ] **Step 5: Commit**

Run: `rtk git add src/App.tsx src/views/NotesView.tsx vite.config.ts scripts/check-performance-budget.mjs src/App.test.tsx src/views/NotesView.test.tsx && rtk git commit -m "perf: split inactive routes and notes editor"`

### Task 3: Replace Goals and daily-system N+1 reads with bounded screen queries

**Files:**
- Modify: `src/db/repositories/big_goals.ts:19-22`, `src/db/repositories/daily_systems.ts:20-59`, `src/views/GoalsView.tsx:31-127`, `src/components/goals/DailyCheckInCard.tsx:12-110`, `src/components/goals/DailySystemList.tsx:18-179`
- Test: `src/db/repositories/big_goals.test.ts`, `src/db/repositories/daily_systems.test.ts`, `src/views/GoalsView.test.tsx`, `src/components/goals/{DailyCheckInCard,DailySystemList}.test.tsx`

**Interfaces:**
- Consumes: Plan 1’s task-command convention for commands that mutate goal/daily-system state; this task does not introduce a client service or duplicate command wrapper.
- Produces: `getGoalScreenRows(missionId)` and `getDailySystemsWithTodayLevel(checkpointId, date)` exactly as declared above.

- [ ] **Step 1: Write SQL-shape and invocation-count failures**

```ts
it("reads all goal counts and the next checkpoint in one query", async () => {
  await expect(getGoalScreenRows(7)).resolves.toEqual([expect.objectContaining({ id: 3, checkpoint_count: 2, anti_goal_count: 1, next_checkpoint_title: "Ship" })]);
  expect(select).toHaveBeenCalledTimes(1);
  expect(select.mock.calls[0][0]).toContain("COUNT(DISTINCT cg.id)");
});

it("loads one checkpoint's systems and today's levels with one select", async () => {
  await getDailySystemsWithTodayLevel(4, "2026-07-18");
  expect(select).toHaveBeenCalledTimes(1);
  expect(select.mock.calls[0][0]).toContain("LEFT JOIN daily_system_logs");
});
```

- [ ] **Step 2: Run the focused tests**

Run: `rtk vitest run src/db/repositories/big_goals.test.ts src/db/repositories/daily_systems.test.ts src/views/GoalsView.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/DailySystemList.test.tsx`

Expected: FAIL because the current view calls three repositories per goal and one `getTodayLog` per system.

- [ ] **Step 3: Implement repository-owned screen queries and replace fan-out**

```ts
export async function getGoalScreenRows(missionId: number): Promise<GoalScreenRow[]> {
  const db = await getDb();
  return db.select<GoalScreenRow[]>(`
    SELECT bg.*, COUNT(DISTINCT cg.id) AS checkpoint_count,
      COUNT(DISTINCT ag.id) AS anti_goal_count,
      (SELECT title FROM checkpoint_goals next
       WHERE next.big_goal_id = bg.id AND next.completed = 0
       ORDER BY next.target_date IS NULL, next.target_date, next.created_at LIMIT 1) AS next_checkpoint_title
    FROM big_goals bg
    LEFT JOIN checkpoint_goals cg ON cg.big_goal_id = bg.id
    LEFT JOIN anti_goals ag ON ag.big_goal_id = bg.id
    WHERE bg.mission_id = $1 GROUP BY bg.id ORDER BY bg.created_at DESC`, [missionId]);
}

export async function getDailySystemsWithTodayLevel(checkpointId: number, date: string): Promise<DailySystemTodayRow[]> {
  const db = await getDb();
  return db.select<DailySystemTodayRow[]>(`
    SELECT ds.*, dsl.level_hit FROM daily_systems ds
    LEFT JOIN daily_system_logs dsl ON dsl.daily_system_id = ds.id AND dsl.log_date = $2
    WHERE ds.checkpoint_goal_id = $1 AND ds.active = 1 ORDER BY ds.created_at`, [checkpointId, date]);
}
```

`GoalsView.loadBigGoals` calls only `bigGoalsRepo.getGoalScreenRows(mission.id)`. `DailyCheckInCard` calls `getActiveDailySystemsWithTodayLevel(formatLocalDateKey())`; `DailySystemList.load` calls the checkpoint version and derives its `{[id]: level}` map locally. Their write handlers continue using the Plan 1 command interface/current repository mutations.

- [ ] **Step 4: Measure representative scale and validate the plan**

Run: `rtk vitest run src/perf/representativeScale.test.ts --reporter=verbose`

Expected: 2,000-note/100-goal/100-system fixtures meet the p95 thresholds; `EXPLAIN QUERY PLAN` uses indexes before any migration is proposed.

- [ ] **Step 5: Commit**

Run: `rtk git add src/db/repositories/big_goals.ts src/db/repositories/daily_systems.ts src/views/GoalsView.tsx src/components/goals/DailyCheckInCard.tsx src/components/goals/DailySystemList.tsx src/db/repositories/*.test.ts src/views/GoalsView.test.tsx src/components/goals/*test.tsx && rtk git commit -m "perf: bound goals and daily system reads"`

### Task 4: Reuse batch task reorder and bound reminder work

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx:96-101`, `src/db/repositories/tasks.ts:109-121`, `src/components/reminders/ReminderIndicator.tsx:31-128`, `src/lib/reminderScheduler.ts:1-38`
- Test: `src/components/projects/ProjectDetail.test.tsx`, `src/db/repositories/tasks.test.ts`, `src/components/reminders/ReminderIndicator.test.tsx`, `src/lib/reminderScheduler.test.ts`

**Interfaces:**
- Consumes: existing `updateTaskOrder(taskIds: number[]): Promise<void>`.
- Produces: `claimDueReminder(id, nowIso): Promise<boolean>`, where true means this scheduler owns one unsent, incomplete, due task.

- [ ] **Step 1: Write failing batch and concurrency tests**

```ts
it("persists a project reorder with one batch repository call", async () => {
  await reorder([task3, task1, task2]);
  expect(tasksRepo.updateTaskOrder).toHaveBeenCalledWith([3, 1, 2]);
  expect(tasksRepo.updateSortOrder).not.toHaveBeenCalled();
});

it("does not send twice when two ticks overlap", async () => {
  vi.mocked(tasksRepo.claimDueReminder).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await Promise.all([checkAndSendReminders(), checkAndSendReminders()]);
  expect(sendTaskReminder).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `rtk vitest run src/components/projects/ProjectDetail.test.tsx src/db/repositories/tasks.test.ts src/components/reminders/ReminderIndicator.test.tsx src/lib/reminderScheduler.test.ts`

Expected: FAIL because ProjectDetail loops writes and scheduler calls may overlap.

- [ ] **Step 3: Implement bounded preview, atomic claim, and single-flight**

```ts
export async function claimDueReminder(id: number, nowIso: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute(
    "UPDATE tasks SET reminder_sent = 1 WHERE id = $1 AND reminder_sent = 0 AND completed = 0 AND reminder_at <= $2",
    [id, nowIso],
  );
  return Number((result as { rowsAffected?: number }).rowsAffected ?? 0) === 1;
}

let inFlight: Promise<void> | null = null;
export function checkAndSendReminders(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = checkOnce().finally(() => { inFlight = null; });
  return inFlight;
}
```

`checkOnce` fetches `getDueReminders(50)`, claims before `sendTaskReminder`, and sets `reminder_sent` back to `0` only if notification delivery throws; make that reset a conditional repository update. `startReminderScheduler` first stops an existing interval, then calls `void checkAndSendReminders()`. `ReminderIndicator` requests `getDueReminderPreview(5)` and displays at most five rows plus “N more” only if a separate `COUNT(*)` query says more exist.

- [ ] **Step 4: Verify correctness and query bound**

Run: `rtk vitest run src/components/projects/ProjectDetail.test.tsx src/db/repositories/tasks.test.ts src/components/reminders/ReminderIndicator.test.tsx src/lib/reminderScheduler.test.ts`

Expected: PASS; mock assertions prove one reorder write, maximum 50 scheduler rows, and one sent notification for overlap.

- [ ] **Step 5: Commit**

Run: `rtk git add src/components/projects/ProjectDetail.tsx src/db/repositories/tasks.ts src/components/reminders/ReminderIndicator.tsx src/lib/reminderScheduler.ts src/components/projects/ProjectDetail.test.tsx src/db/repositories/tasks.test.ts src/components/reminders/ReminderIndicator.test.tsx src/lib/reminderScheduler.test.ts && rtk git commit -m "perf: batch reorder and bound reminder scheduling"`

### Task 5: Add only query-plan-proven indexes through a new migration

**Files:**
- Modify: `src-tauri/src/migrations.rs:298-309`
- Test: `src-tauri/tests/migrations_test.rs` (new), `src/db/repositories/tasks.test.ts`, `src/db/repositories/{big_goals,daily_systems,notes}.test.ts`

**Interfaces:**
- Consumes: exact SQL from Tasks 3–4 and the new notes query in Task 6.
- Produces: one append-only migration named `performance_bounded_read_indexes`.

- [ ] **Step 1: Capture and assert failing plans before adding indexes**

```rust
#[test]
fn performance_indexes_are_append_only_and_cover_bounded_reads() {
    let sql = migrations_sql();
    assert!(sql.contains("idx_tasks_due_reminder_pending"));
    assert!(sql.contains("idx_daily_systems_checkpoint_active"));
    assert!(sql.contains("idx_daily_logs_system_date"));
}
```

- [ ] **Step 2: Run the test to verify failure**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml migrations_test`

Expected: FAIL because the named indexes do not exist.

- [ ] **Step 3: Add indexes only when the captured plan warrants them**

Append—not modify—this migration, but omit an index if its recorded pre-index plan already uses an equivalent existing index:

```rust
Migration { version: 9, description: "performance_bounded_read_indexes", kind: MigrationKind::Up, sql: r#"
  CREATE INDEX IF NOT EXISTS idx_tasks_due_reminder_pending
    ON tasks(reminder_at) WHERE reminder_at IS NOT NULL AND reminder_sent = 0 AND completed = 0;
  CREATE INDEX IF NOT EXISTS idx_daily_systems_checkpoint_active
    ON daily_systems(checkpoint_goal_id, created_at) WHERE active = 1;
  CREATE INDEX IF NOT EXISTS idx_daily_logs_system_date
    ON daily_system_logs(daily_system_id, log_date);
  CREATE INDEX IF NOT EXISTS idx_big_goals_mission_created
    ON big_goals(mission_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_notes_updated_id
    ON notes(updated_at DESC, id DESC);
"# },
```

Run `EXPLAIN QUERY PLAN` against each repository SQL after migration. A valid outcome includes `USING INDEX idx_tasks_due_reminder_pending` (or a documented SQLite partial-index equivalent) and no `USE TEMP B-TREE` for its specified ordering.

- [ ] **Step 4: Run migration and repository gates**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml; rtk vitest run src/db/repositories/tasks.test.ts src/db/repositories/big_goals.test.ts src/db/repositories/daily_systems.test.ts src/db/repositories/notes.test.ts`

Expected: PASS; post-migration plans are saved as redacted text in `artifacts/perf/query-plans.txt`.

- [ ] **Step 5: Commit**

Run: `rtk git add src-tauri/src/migrations.rs src-tauri/tests/migrations_test.rs artifacts/perf/query-plans.txt && rtk git commit -m "perf: add query-plan-proven bounded read indexes"`

### Task 6: Project notes as list rows; defer and measure expensive notes rendering

**Files:**
- Modify: `src/db/repositories/notes.ts:13-63`, `src/views/NotesView.tsx:18-377`, `src/components/notes/{NoteList,NoteListItem,NoteEditor}.tsx`
- Test: `src/db/repositories/notes.test.ts`, `src/views/NotesView.test.tsx`, `src/components/notes/{NoteListItem,NoteEditor}.test.tsx`, `src/perf/representativeScale.test.ts` (new)

**Interfaces:**
- Consumes: `NoteListRow`; selecting a row calls existing `getNoteById(id)` before opening the editor.
- Produces: a list that never pulls `content_markdown` for 2,000 rows and a full editor that loads only after selection.

- [ ] **Step 1: Write failing projection and responsiveness tests**

```ts
it("selects list fields and a bounded preview, never full markdown", async () => {
  await getNoteList(100, 0);
  expect(select.mock.calls[0][0]).toContain("substr(content_markdown, 1, 240) AS preview");
  expect(select.mock.calls[0][0]).not.toMatch(/SELECT \*/);
});

it("loads full content only after selecting a summary", async () => {
  render(<NotesView />);
  await user.click(await screen.findByRole("button", { name: /meeting/i }));
  expect(notesRepo.getNoteById).toHaveBeenCalledWith(9);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `rtk vitest run src/db/repositories/notes.test.ts src/views/NotesView.test.tsx src/components/notes/NoteListItem.test.tsx`

Expected: FAIL because `getAllNotes()` selects full documents and list items calculate preview from them.

- [ ] **Step 3: Implement bounded query and measured rendering changes**

```ts
export async function getNoteList(limit = 100, offset = 0): Promise<NoteListRow[]> {
  const db = await getDb();
  return db.select<NoteListRow[]>(
    "SELECT id, title, project_id, updated_at, substr(content_markdown, 1, 240) AS preview FROM notes ORDER BY updated_at DESC, id DESC LIMIT $1 OFFSET $2",
    [Math.min(Math.max(limit, 1), 100), Math.max(offset, 0)],
  );
}
```

Use `useDeferredValue(searchQuery)` plus `useMemo` for filtering only after the scale test records a missed input threshold. Pass `NoteListRow` to a `memo(NoteListItem)` that receives primitive `isActive`, `projectName`, and a stable `onSelect(id)` callback. Render the first 100 rows, then an explicit “Load 100 more” button; do not add a virtual-list dependency. Add `content-visibility: auto; contain-intrinsic-size: 76px` to each list item only when the 250-row render benchmark is above 150 ms; record the before/after in the artifact. Editor behaviour must retain `setContent(..., { emitUpdate: false })` and autosave semantics.

- [ ] **Step 4: Run representative benchmark and all notes tests**

Run: `rtk npm run perf:scale; rtk vitest run src/db/repositories/notes.test.ts src/views/NotesView.test.tsx src/components/notes/NoteListItem.test.tsx src/components/notes/NoteEditor.test.tsx`

Expected: p95 thresholds pass; bundle still has a lazy editor chunk; no full content appears in list SQL.

- [ ] **Step 5: Commit**

Run: `rtk git add src/db/repositories/notes.ts src/views/NotesView.tsx src/components/notes/NoteList.tsx src/components/notes/NoteListItem.tsx src/components/notes/NoteEditor.tsx src/perf/representativeScale.test.ts src/db/repositories/notes.test.ts src/views/NotesView.test.tsx src/components/notes/*.test.tsx && rtk git commit -m "perf: project and defer notes workspace data"`

### Task 7: Make Google Calendar timeout, cancel, deduplicate, and honor cache freshness

**Files:**
- Modify: `src/lib/calendar/googleAuth.ts:1-88`, `src/lib/calendar/googleCalendar.ts:13-125`, `src/components/calendar/CalendarEventList.tsx:16-143`
- Test: `src/lib/calendar/{googleAuth,googleCalendar}.test.ts`, `src/components/calendar/CalendarEventList.test.tsx`

**Interfaces:**
- Consumes: Plan 1’s cache schema/freshness field (`calendar_sync_state.synced_at`) and Plan 2’s native fetch/abort adapter if it owns the transport boundary.
- Produces: `getEventsForDate(date, { signal, force })`; the same `(date, force=false)` shares one promise, never a module-global mutable cache result.

- [ ] **Step 1: Write timeout, dedupe, stale-response, and freshness failures**

```ts
it("shares one network request for concurrent loads of the same stale date", async () => {
  await Promise.all([googleCalendarProvider.getEventsForDate("2026-07-18"), googleCalendarProvider.getEventsForDate("2026-07-18")]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("does not replace a newer date with an aborted older request", async () => {
  const { rerender } = render(<CalendarEventList date="2026-07-18" />);
  rerender(<CalendarEventList date="2026-07-19" />);
  expect(firstSignal.aborted).toBe(true);
  await screen.findByText(/July 19/);
  expect(screen.queryByText("Old event")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `rtk vitest run src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/components/calendar/CalendarEventList.test.tsx`

Expected: FAIL because every call fetches immediately and component effects do not abort.

- [ ] **Step 3: Implement the smallest explicit lifecycle**

```ts
const DAY_FRESH_MS = 5 * 60_000;
const inFlightByDate = new Map<string, Promise<CalendarDayResult>>();

function withTimeout(signal?: AbortSignal): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(10_000)].filter(Boolean) as AbortSignal[]);
}

async function loadDate(date: string, { signal, force = false }: CalendarLoadOptions = {}) {
  const cached = await getCachedResultForDate(date);
  if (!force && cached.syncedAt && Date.now() - Date.parse(cached.syncedAt) < DAY_FRESH_MS) return { ...cached, issue: null };
  // fetch(url, { headers, signal: withTimeout(signal) }); cache only after complete JSON parse.
}
```

Store only pending promises in `inFlightByDate`; `finally` removes the exact promise. Do not cache failures or aborted results. `CalendarEventList` creates `AbortController` in its effect, passes `signal`, ignores `AbortError`, and aborts in cleanup. Force refresh bypasses freshness but still joins an existing force request. `googleAuth` token refresh follows the same single pending promise rule and passes its timeout signal to token fetch. Map timeout/network error to cached `offline`; map 401/403 to `auth-expired` without deleting cache.

- [ ] **Step 4: Verify calendar suite**

Run: `rtk vitest run src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/components/calendar/CalendarEventList.test.tsx`

Expected: PASS; assertions prove one fetch, 10,000 ms timeout signal, aborted obsolete request, and 5-minute fresh cache avoids network.

- [ ] **Step 5: Commit**

Run: `rtk git add src/lib/calendar/googleAuth.ts src/lib/calendar/googleCalendar.ts src/components/calendar/CalendarEventList.tsx src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/components/calendar/CalendarEventList.test.tsx && rtk git commit -m "perf: bound calendar request lifecycle"`

### Task 8: Benchmark import/export; batch only after a failed threshold

**Files:**
- Modify only if measured failure: `src/lib/dataExport.ts:23-125`, `src/lib/dataExport.test.ts`
- Create: `src/perf/importExport.bench.test.ts`

**Interfaces:**
- Consumes: Plan 2’s transaction interface if it exposes one; otherwise retain the existing `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK` in `dataExport.ts`.
- Produces: no production API change if the 3-second representative threshold passes.

- [ ] **Step 1: Write the deterministic representative benchmark**

```ts
it("exports and imports 10k tasks and 2k notes within the operational budget", async () => {
  seedBackup({ tasks: makeTasks(10_000), notes: makeNotes(2_000, 2_048) });
  const exportMs = await measure(exportAllData);
  const importMs = await measure(importAllData);
  expect(exportMs).toBeLessThanOrEqual(3_000);
  expect(importMs).toBeLessThanOrEqual(3_000);
});
```

- [ ] **Step 2: Measure before changing implementation**

Run: `rtk vitest run src/perf/importExport.bench.test.ts --reporter=verbose`

Expected: report `exportMs` and `importMs` in the test output and local aggregate metrics; do not modify `dataExport.ts` if both pass.

- [ ] **Step 3: If and only if a threshold fails, add bounded batches inside the existing transaction**

```ts
for (let start = 0; start < rows.length; start += 250) {
  for (const row of rows.slice(start, start + 250)) await insertValidatedRow(db, table, row, validProjectIds);
}
```

Do not move validation, confirmation, filesystem dialogs, foreign-key ordering, rollback, or cache exclusion into a new service. Use the Plan 2 transaction adapter only when it provides `transaction(async (db) => ...)` with rollback-on-throw semantics; add a rollback test that injects a failure in batch 2 and proves no batch persists.

- [ ] **Step 4: Re-run correctness plus threshold benchmark**

Run: `rtk vitest run src/lib/dataExport.test.ts src/perf/importExport.bench.test.ts`

Expected: all existing destructive-restore safeguards pass and the failed metric is now <= 3,000 ms.

- [ ] **Step 5: Commit conditionally**

Run: `rtk git add src/perf/importExport.bench.test.ts src/lib/dataExport.ts src/lib/dataExport.test.ts && rtk git commit -m "perf: batch measured import export bottleneck"`

If no production code changed, commit only the benchmark as `test: benchmark import export scale`.

### Task 9: Fix Settings hotkey listener ownership and finish the operability gate

**Files:**
- Modify: `src/views/SettingsView.tsx:1-79`
- Test: `src/views/SettingsView.test.tsx:1-250`

**Interfaces:**
- Produces: exactly zero `keydown` listeners after unmount, Escape cancel, or successful capture; repeated “Change” creates one listener.

- [ ] **Step 1: Write failing listener lifecycle tests**

```ts
it("removes the capture listener when unmounted before a key completes capture", () => {
  const remove = vi.spyOn(window, "removeEventListener");
  const { unmount } = render(<SettingsView />);
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  unmount();
  expect(remove).toHaveBeenCalledWith("keydown", expect.any(Function));
});

it("does not register a second listener while recording", () => {
  fireEvent.click(screen.getByRole("button", { name: "Change" }));
  fireEvent.click(screen.getByRole("button", { name: /press keys/i }));
  expect(addEventListener).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the test to verify failure**

Run: `rtk vitest run src/views/SettingsView.test.tsx`

Expected: FAIL because the listener is only removed after a non-modifier key.

- [ ] **Step 3: Implement ref-owned cleanup**

```tsx
const captureCleanupRef = useRef<(() => void) | null>(null);
const stopHotkeyRecording = useCallback(() => {
  captureCleanupRef.current?.();
  captureCleanupRef.current = null;
  setTestingHotkey(false);
}, []);
useEffect(() => stopHotkeyRecording, [stopHotkeyRecording]);

const handleHotkeyRecord = () => {
  if (captureCleanupRef.current) return;
  const handler = (event: KeyboardEvent) => {
    if (event.key === "Escape") return stopHotkeyRecording();
    if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
    event.preventDefault();
    const parts = [event.ctrlKey && "Ctrl", event.shiftKey && "Shift", event.altKey && "Alt", event.key === " " ? "Space" : event.key.toUpperCase()].filter(Boolean);
    const nextHotkey = parts.join("+");
    stopHotkeyRecording();
    void registerCaptureHotkey(nextHotkey).then(async (active) => {
      setHotkey(active);
      await metaRepo.setMeta("hotkey", active);
    }).catch(async () => {
      const active = await getActiveCaptureHotkey();
      setHotkey(active);
      await metaRepo.setMeta("hotkey", active);
      setHotkeyStatus(`That shortcut is unavailable. Active shortcut: ${active}.`);
      window.setTimeout(() => setHotkeyStatus(null), 4_000);
    });
  };
  window.addEventListener("keydown", handler);
  captureCleanupRef.current = () => window.removeEventListener("keydown", handler);
  setTestingHotkey(true);
};
```

- [ ] **Step 4: Execute the complete verification gate**

Run: `rtk npm run check; rtk npm run perf:bundle; rtk npm run perf:scale; rtk cargo test --manifest-path src-tauri/Cargo.toml`

Expected: all pass. Archive the fresh bundle JSON, representative-scale output, and query-plan text locally; inspect them to confirm only aggregate/non-content data was recorded.

- [ ] **Step 5: Commit**

Run: `rtk git add src/views/SettingsView.tsx src/views/SettingsView.test.tsx artifacts/perf && rtk git commit -m "fix: clean up settings hotkey capture listener"`

## Decision log: measured work only

1. Always take the fresh release and representative-scale measurements in Task 1 before accepting the stale 830,404-byte historical number or adding optimization code.
2. Route split is required because the current root statically imports every view and `NotesView` statically imports Tiptap; budget values validate it. Hover/focus preloading is optional and stays only if route-open latency measured without it is above 150 ms p95.
3. Screen-shaped Goals/Daily System reads and bounded reminder/calendar work are required because source inspection proves N+1/unbounded or overlapping behaviour. Indexes are conditional on `EXPLAIN QUERY PLAN` evidence.
4. `useDeferredValue`, `memo`, `content-visibility`, and import/export batching are conditional. Keep each only when its named benchmark misses the threshold first and its after result meets it without a semantic regression.
5. Do not batch unrelated writes, add an ORM, virtualize with a dependency, or create a cross-domain cache/metrics service. These are hypothetical abstractions, not measured bottleneck fixes.

## Cross-plan handoff

- **Plan 1:** must expose its chosen task command/mutation signatures for daily-system/goal writes and its exact `calendar_sync_state` freshness schema before Task 3/7 implementation. Plan 3 consumes them; it does not create alternatives.
- **Plan 2:** if its native boundary owns fetch cancellation or SQL transactions, it must expose the typed `AbortSignal` calendar transport and transaction callback before Task 7/8. Plan 3 wires those interfaces into React/repository callers.
- Integration order: Plan 1 schema/commands, Plan 2 native adapters, then this plan’s Tasks 3, 5, 7, and 8. Tasks 1, 2, 4, 6, and 9 can proceed independently.

## Self-review

- Spec coverage: Tasks 1–2 cover bundle baseline/budget/splitting; Task 3 covers Goals/Daily System N+1; Task 4 covers project reorder/reminders/scheduler; Task 5 covers query-plan indexes; Task 6 covers Notes projection/rendering; Task 7 covers calendar lifecycle; Task 8 covers conditional import/export batching; Task 9 covers hotkey lifecycle and privacy-preserving verification.
- Placeholder scan: no `TODO`, `TBD`, or unspecified “appropriate” implementation steps remain. Conditional branches state the measured predicate and exact code path.
- Type consistency: repository and calendar signatures are declared once in “Interfaces and acceptance thresholds” and reused verbatim in their tasks.
