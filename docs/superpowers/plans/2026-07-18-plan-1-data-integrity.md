# Plan 1: Data Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make writes, recurring completions, calendar cache rows, backup imports, and asynchronous result rendering preserve the user’s newest valid data.

**Architecture:** Keep domain behavior at the existing boundaries: the note autosave controller owns retryable snapshots; the tasks repository owns the single SQL transaction for completion and recurrence; the calendar repository owns day-scoped cache replacement. React views call these boundary functions and only render data from the current request generation. Backup validation is a typed, semantic trust boundary immediately before the existing destructive import transaction; no generic service layer is introduced.

**Tech Stack:** React 18, TypeScript 5, Vite, Vitest + Testing Library, Tauri 2, tauri-plugin-sql, SQLite, Rust migrations.

## Global Constraints

- React 18, TypeScript, Vite, Tauri 2, SQLite, and Vitest are the supported runtime and test stack; do not add a validation library or a service layer.
- `DESIGN.md` and `GUARDRAILS.md` are authoritative. Preserve existing UI primitives, the 220ms Home completion exit, accessible live/error states, and `npm run check` guardrails.
- Every shell command in this plan is prefixed with `rtk`; stop if its actual result differs from the stated expected result.
- Work test-first: observe each named new test fail for the specified missing behavior before editing production code.
- Preserve the existing recurrence invariant: a generated occurrence has exactly one direct `recurrence_source_task_id`, and the partial unique index permits at most one generated child per source task.
- Do not alter unrelated user work in the currently dirty worktree. Commit only files listed by each task.

---

## File map and public contracts

| Area | Files | Responsibility and boundary |
| --- | --- | --- |
| Failed note saves | `src/lib/noteAutosave.ts`, `src/lib/noteAutosave.test.ts`, `src/views/NotesView.tsx`, `src/views/NotesView.test.tsx` | Retain the snapshot that failed, expose a deterministic retry, and show the saved/error state without unhandled timer rejections. |
| Task completion | `src/db/index.ts`, `src/db/repositories/tasks.ts`, `src/db/repositories/tasks.test.ts`, `src/db/index.test.ts`, `src/views/TasksView.tsx`, `src/views/TasksView.test.tsx`, `src/views/HomeView.tsx`, `src/views/HomeView.test.tsx`, `src/components/projects/ProjectDetail.tsx`, `src/components/projects/ProjectDetail.test.tsx` | One repository transaction completes a task, optionally changes its Kanban status, and creates the direct next occurrence. Views do not parse recurrence rules. |
| Calendar cache identity | `src-tauri/src/migrations.rs`, `src-tauri/tests/migrations.rs`, `src/db/repositories/calendar_events.ts`, `src/db/repositories/calendar_events.test.ts`, `src/db/repositories/calendar_events.transaction.test.ts`, `src/lib/calendar/googleCalendar.ts`, `src/lib/calendar/googleCalendar.test.ts` | Store a Google event once per local `date_key`, replace one day atomically, and preserve the exact requested cache day. |
| Backup trust boundary | `src/db/types.ts`, `src/lib/backupSchema.ts`, `src/lib/backupSchema.test.ts`, `src/lib/dataExport.ts`, `src/lib/dataExport.test.ts` | Validate fields and cross-row references before confirmation or `BEGIN IMMEDIATE`; import only typed rows. |
| Stale async rendering | `src/components/calendar/CalendarEventList.tsx`, `src/components/calendar/CalendarEventList.test.tsx`, `src/components/search/SearchPalette.tsx`, `src/components/search/SearchPalette.test.tsx` | Increment a request generation for each load/search and ignore resolved/rejected work from an older generation or an unmounted/closed component. |

### Contracts produced by this plan

```ts
// src/lib/noteAutosave.ts
export interface NoteAutosaveController {
  schedule(snapshot: NoteSaveSnapshot): void;
  flush(): Promise<void>;
  retry(): Promise<void>;
  cancel(noteId: number): Promise<void>;
  dispose(): Promise<void>;
}

// src/db/repositories/tasks.ts
export interface TaskCompletionOptions {
  kanbanStatus?: string;
}
export async function completeTask(
  id: number,
  options?: TaskCompletionOptions,
): Promise<void>;

// src/db/types.ts and src/lib/backupSchema.ts
export type BackupTableName = keyof typeof BACKUP_TABLES;
export type BackupData = Partial<{ [K in BackupTableName]: BackupRowByTable[K][] }>;
export interface ValidatedBackup { version: 1 | 2; data: BackupData; }
```

`replaceCacheForDate(date, events, syncedAt)` remains the only calendar cache write API. Its event parameter remains `Omit<CalendarEventCache, "id" | "updated_at">[]`, but SQLite identity becomes `(google_event_id, date_key)`.

### Task 1: Preserve the latest failed note autosave snapshot and retry it

**Root cause and decision:** At `src/lib/noteAutosave.ts:29-32`, `flush()` removes `pending` before running `save(snapshot)`. A rejection leaves no snapshot for the `NotesView` retry control at `src/views/NotesView.tsx:250-256`; the timer also drops a rejected promise. Keep a separate `failed` snapshot. A successful save clears that exact failure; a newer scheduled snapshot always wins over an older failed snapshot for the same note. `retry()` moves the retained failure back through `flush()`, not directly to the repository, so all writes stay serialized.

**Files:**

- Modify: `src/lib/noteAutosave.ts:7-61`
- Test: `src/lib/noteAutosave.test.ts:1-96`
- Modify: `src/views/NotesView.tsx:34-159, 248-258`
- Test: `src/views/NotesView.test.tsx:258-282` (the `NotesView save error retry` describe block)

**Interfaces:**

- Consumes: `save(snapshot: NoteSaveSnapshot): Promise<void>`; `notesRepo.updateNote(id, NoteUpdate): Promise<void>`.
- Produces: `NoteAutosaveController.retry(): Promise<void>`. It rejects while retaining the same failed snapshot if the retry write fails again; it resolves only after the retained snapshot saves successfully.
- Produces: the existing `saveStatus` union with this precise meaning: `saving` after an edit/retry begins, `saved` only after the repository resolves, and `error` while the controller has a retryable snapshot.

- [ ] **Step 1: Write failing controller tests for retained failure and stale failure replacement**

Append these tests inside `describe("createNoteAutosaveController", ...)`:

```ts
it("retains a failed snapshot so retry writes the same snapshot", async () => {
  const save = vi.fn()
    .mockRejectedValueOnce(new Error("disk full"))
    .mockResolvedValueOnce(undefined);
  const controller = createNoteAutosaveController(save, 1000);
  const snapshot = { noteId: 1, title: "Draft", content: "unsaved" };

  controller.schedule(snapshot);
  await expect(controller.flush()).rejects.toThrow("disk full");
  await controller.retry();

  expect(save).toHaveBeenNthCalledWith(1, snapshot);
  expect(save).toHaveBeenNthCalledWith(2, snapshot);
});

it("retries the newer scheduled snapshot instead of overwriting it with an older failure", async () => {
  let rejectFirst!: (error: Error) => void;
  const save = vi.fn()
    .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectFirst = reject; }))
    .mockResolvedValueOnce(undefined);
  const controller = createNoteAutosaveController(save, 1000);
  controller.schedule({ noteId: 1, title: "Old", content: "a" });
  const first = controller.flush();
  await Promise.resolve();
  controller.schedule({ noteId: 1, title: "New", content: "b" });
  rejectFirst(new Error("offline"));
  await expect(first).rejects.toThrow("offline");

  await controller.retry();

  expect(save).toHaveBeenLastCalledWith({ noteId: 1, title: "New", content: "b" });
});
```

- [ ] **Step 2: Verify the controller tests are red for the intended reason**

Run: `rtk npm run test:run -- src/lib/noteAutosave.test.ts -t "retains a failed|retries the newer"`

Expected: both tests FAIL because `retry` does not exist on `NoteAutosaveController`; do not proceed if they fail for a TypeScript, timer, or mock setup error.

- [ ] **Step 3: Implement serialized failure retention with no unhandled timer rejection**

Replace the controller-local state and `flush`/returned methods with this complete behavior (retain the existing `clearTimer` helper and `queue` declaration):

```ts
let pending: NoteSaveSnapshot | null = null;
let failed: NoteSaveSnapshot | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let queue: Promise<void> = Promise.resolve();

const flush = async () => {
  clearTimer();
  const snapshot = pending ?? failed;
  if (!snapshot) {
    await queue;
    return;
  }
  if (pending === snapshot) pending = null;
  if (failed === snapshot) failed = null;

  const run = queue.then(() => save(snapshot));
  queue = run.catch(() => undefined);
  try {
    await run;
  } catch (error) {
    // Do not replace a later edit for this same note; it contains all newer text.
    if (pending === null) failed = snapshot;
    throw error;
  }
};

return {
  schedule(snapshot) {
    pending = snapshot;
    if (failed?.noteId === snapshot.noteId) failed = null;
    clearTimer();
    timer = setTimeout(() => { void flush().catch(() => undefined); }, delayMs);
  },
  flush,
  retry: flush,
  async cancel(noteId) {
    if (pending?.noteId === noteId) {
      pending = null;
      clearTimer();
    }
    if (failed?.noteId === noteId) failed = null;
    await queue;
  },
  async dispose() {
    await flush();
    clearTimer();
  },
};
```

Keep the `NoteAutosaveController` interface in sync by inserting `retry(): Promise<void>;` between `flush` and `cancel`. This intentionally leaves an older failed snapshot available when a different note is pending; opening/switching notes already waits for `flush`, so it cannot silently discard it.

- [ ] **Step 4: Verify the controller is green, including existing cancellation behavior**

Run: `rtk npm run test:run -- src/lib/noteAutosave.test.ts`

Expected: PASS; all existing seven tests plus the two new tests pass, and Vitest reports no unhandled rejection.

- [ ] **Step 5: Write a failing view test that drives the real Retry control**

Replace the idle-only test in `src/views/NotesView.test.tsx` with:

```tsx
it("retries the exact failed edit and changes status to Saved", async () => {
  vi.useFakeTimers();
  vi.mocked(notesRepo.updateNote)
    .mockRejectedValueOnce(new Error("write failed"))
    .mockResolvedValueOnce(undefined);
  render(<NotesView />);
  fireEvent.click(await screen.findByText("First"));
  fireEvent.change(await screen.findByLabelText("Note content"), {
    target: { value: "Retry this body" },
  });

  await act(async () => { await vi.advanceTimersByTimeAsync(700); });
  const retry = await screen.findByRole("button", { name: "Save failed — retry" });
  fireEvent.click(retry);

  await waitFor(() => expect(notesRepo.updateNote).toHaveBeenNthCalledWith(2, 1, {
    title: "First", content_markdown: "Retry this body",
  }));
  expect(await screen.findByText("Saved")).toBeInTheDocument();
});
```

- [ ] **Step 6: Verify the view test is red**

Run: `rtk npm run test:run -- src/views/NotesView.test.tsx -t "retries the exact failed"`

Expected: FAIL because clicking Retry calls `flush()` after the current controller has discarded `pending`; the second `updateNote` call is absent.

- [ ] **Step 7: Wire Retry to the controller contract and make its error state safe**

At `src/views/NotesView.tsx:141-143`, add a retry handler that cannot create an unhandled event-handler rejection:

```ts
const retryFailedSave = async () => {
  try {
    setSaveStatus("saving");
    await autosaveRef.current?.retry();
  } catch {
    setSaveStatus("error");
  }
};
```

At `src/views/NotesView.tsx:252`, replace the Retry `onClick` with `onClick={() => void retryFailedSave()}`. Leave `flushPendingSave()` for navigation, new-note, project-link, and close boundaries; it must continue to reject to stop those destructive transitions after a failed write.

- [ ] **Step 8: Verify view behavior and commit the isolated autosave repair**

Run: `rtk npm run test:run -- src/lib/noteAutosave.test.ts src/views/NotesView.test.tsx`

Expected: PASS; the Retry test observes exactly two writes with the same snapshot and the status becomes `Saved`.

Run: `rtk git add src/lib/noteAutosave.ts src/lib/noteAutosave.test.ts src/views/NotesView.tsx src/views/NotesView.test.tsx && rtk git commit -m "fix: retain failed note autosaves for retry"`

Expected: one commit containing only the four listed files.

### Task 2: Make task completion and recurrence one database transaction

**Root cause and decision:** `TasksView` creates a recurrence after `completeTask`, while `HomeView` and `ProjectDetail` only complete the row (`src/views/TasksView.tsx:89-106`, `src/views/HomeView.tsx:89-120`, `src/components/projects/ProjectDetail.tsx:59-73`). A failure between the separate writes leaves completed source data without its recurrence. Make the existing repository `completeTask` the one command; it reads the source inside `withTransaction`, updates it, then creates one *direct* child with `recurrence_source_task_id = source.id`. Passing `{ kanbanStatus: "done" }` makes the Kanban status update part of that same transaction.

**Files:**

- Modify: `src/db/index.ts:49-66`
- Test: `src/db/index.test.ts:52-70`
- Modify: `src/db/repositories/tasks.ts:1-112`
- Test: `src/db/repositories/tasks.test.ts:1-134`
- Modify: `src/views/TasksView.tsx:18, 89-106`
- Test: `src/views/TasksView.test.tsx` (`TasksView recurring task completion`)
- Modify: `src/views/HomeView.tsx:100`
- Test: `src/views/HomeView.test.tsx:7-12, 163-212`
- Modify: `src/components/projects/ProjectDetail.tsx:59-73`
- Test: `src/components/projects/ProjectDetail.test.tsx:6-15`

**Interfaces:**

- Consumes: `withTransaction<T>(work: (database: DatabaseClient) => Promise<T>): Promise<T>` and `parseRecurrenceRule(raw)` / `getNextOccurrence(rule, dueDate)`.
- Produces: `completeTask(id, options = {}): Promise<void>`. It is idempotent for a missing or already-completed task; for a valid recurring dated task it creates one direct child within the same `BEGIN IMMEDIATE`/`COMMIT`.
- Produces: `TaskCompletionOptions { kanbanStatus?: string }`; only `ProjectDetail` passes `{ kanbanStatus: "done" }`. The task command accepts this existing repository-level status scalar; backup validation independently restricts imported persisted values to known Kanban statuses.

- [ ] **Step 1: Write the repository test for atomic completion and direct-source identity**

In `src/db/repositories/tasks.test.ts`, import `completeTask` and add this test. Mock the repository module’s `withTransaction` to call its callback with the existing SQL mock, and make the first `mockSelect` return this complete `Task`:

```ts
it("completes a recurring task and inserts one direct child in one transaction", async () => {
  const source = {
    id: 10, title: "Weekly standup", notes: "", due_date: "2026-07-13",
    due_time: null, completed: 0, completed_at: null, created_at: "2026-07-13T08:00:00Z",
    project_id: null, goal_id: null, reminder_at: null, reminder_sent: 0,
    recurrence_rule: '{"type":"weekly","interval":1}', tags: "[]",
    sort_order: 0, kanban_status: "todo", recurrence_source_task_id: null,
  } satisfies Task;
  mockSelect.mockResolvedValue([source]);
  mockExecute.mockResolvedValue(undefined);

  await completeTask(10);

  expect(mockExecute.mock.calls.map(([sql]) => sql)).toEqual([
    "BEGIN IMMEDIATE",
    "UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1",
    expect.stringContaining("INSERT OR IGNORE INTO tasks"),
    "COMMIT",
  ]);
  expect(mockExecute.mock.calls[2][1]).toContain("2026-07-20");
  expect(mockExecute.mock.calls[2][1]).toContain(10);
});
```

Also add a second test with `mockExecute.mockRejectedValueOnce(new Error("insert failed"))` for the child insert. Assert the calls end with `ROLLBACK` and `await expect(completeTask(10)).rejects.toMatchObject({ operation: "transaction" })`.

- [ ] **Step 2: Verify repository tests fail at the missing transaction boundary**

Run: `rtk npm run test:run -- src/db/repositories/tasks.test.ts -t "completes a recurring|rolls back"`

Expected: FAIL because the current `completeTask` only performs the update and `createNextOccurrence` is a separate exported operation.

- [ ] **Step 3: Harden `withTransaction` so it never rolls back before a transaction begins**

In `src/db/index.ts`, use this exact implementation; it preserves the original work error even if rollback itself fails:

```ts
async function withTransaction<T>(work: (database: DatabaseClient) => Promise<T>): Promise<T> {
  const database = await getDb();
  let began = false;
  try {
    await database.execute("BEGIN IMMEDIATE");
    began = true;
    const result = await work(database);
    await database.execute("COMMIT");
    return result;
  } catch (error) {
    if (began) {
      try { await database.execute("ROLLBACK"); } catch { /* retain the causal error */ }
    }
    throw mapDatabaseError(error, "transaction");
  }
}
```

Add an index test whose `execute` rejects on `BEGIN IMMEDIATE`; assert `ROLLBACK` is never called and the rejection is `DatabaseError` with `operation: "transaction"`.

- [ ] **Step 4: Implement `completeTask` as the only recurrence-producing command**

In `src/db/repositories/tasks.ts`, import `withTransaction`, `parseRecurrenceRule`, and `getNextOccurrence`; add the `TaskCompletionOptions` interface after imports. Replace both current `completeTask` and exported `createNextOccurrence` with the following implementation and private helper:

```ts
export interface TaskCompletionOptions { kanbanStatus?: string; }

async function insertNextOccurrence(database: DatabaseClient, source: Task, dueDate: string) {
  await database.execute(
    `INSERT OR IGNORE INTO tasks
      (title, notes, due_date, due_time, project_id, goal_id, reminder_at,
       recurrence_rule, tags, recurrence_source_task_id)
     VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, $9)`,
    [source.title, source.notes, dueDate, source.due_time, source.project_id,
      source.goal_id, source.recurrence_rule, source.tags, source.id],
  );
}

export async function completeTask(id: number, options: TaskCompletionOptions = {}): Promise<void> {
  await withTransaction(async (database) => {
    const rows = await database.select<Task[]>("SELECT * FROM tasks WHERE id = $1", [id]);
    const source = rows[0];
    if (!source || source.completed === 1) return;

    if (options.kanbanStatus === undefined) {
      await database.execute(
        "UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1", [id],
      );
    } else {
      await database.execute(
        "UPDATE tasks SET completed = 1, completed_at = datetime('now'), kanban_status = $2 WHERE id = $1",
        [id, options.kanbanStatus],
      );
    }
    const rule = parseRecurrenceRule(source.recurrence_rule);
    const nextDate = source.due_date ? getNextOccurrence(rule, source.due_date) : null;
    if (nextDate) await insertNextOccurrence(database, source, nextDate);
  });
}
```

Keep `uncompleteTask`, `updateKanbanStatus`, and all creation/edit APIs unchanged. Do not add a root-source column: direct source IDs deliberately form the recurrence chain and are what `idx_tasks_recurrence_source` makes unique.

- [ ] **Step 5: Verify the repository and database transaction seam are green**

Run: `rtk npm run test:run -- src/db/index.test.ts src/db/repositories/tasks.test.ts`

Expected: PASS; the update and generated child are bracketed by one transaction, a child failure rolls it back, and a failed `BEGIN` does not issue `ROLLBACK`.

- [ ] **Step 6: Replace all view-local recurrence decisions with the command**

Make these exact call-site changes:

```ts
// src/views/TasksView.tsx: remove the recurrence import; complete branch only.
if (task && task.completed === 0) await tasksRepo.completeTask(id);
else await tasksRepo.uncompleteTask(id);

// src/views/HomeView.tsx: preserve optimistic UI, but call the same command.
await tasksRepo.completeTask(id);

// src/components/projects/ProjectDetail.tsx: list completion.
if (task?.completed === 0) await tasksRepo.completeTask(id);
else await tasksRepo.uncompleteTask(id);

// src/components/projects/ProjectDetail.tsx: moving into Done is atomic with completion.
if (newStatus === "done") await tasksRepo.completeTask(taskId, { kanbanStatus: "done" });
else {
  await tasksRepo.updateKanbanStatus(taskId, newStatus);
  await tasksRepo.uncompleteTask(taskId);
}
```

Update module mocks in `HomeView.test.tsx` and `ProjectDetail.test.tsx` only to keep mocking `completeTask`; add this ProjectDetail test after the existing action tests:

```tsx
it("uses the completion command with done status when Kanban moves a task to Done", async () => {
  vi.mocked(tasksRepo.getTasksByProject).mockResolvedValueOnce([{ ...sampleTask, kanban_status: "todo" }]);
  await renderDetail();
  fireEvent.click(screen.getByRole("button", { name: "Kanban view" }));
  // Invoke the Kanban prop through a focused mock added only in this test file.
  fireEvent.click(await screen.findByRole("button", { name: "Move Existing task to Done" }));
  await waitFor(() => expect(tasksRepo.completeTask).toHaveBeenCalledWith(10, { kanbanStatus: "done" }));
  expect(tasksRepo.updateKanbanStatus).not.toHaveBeenCalledWith(10, "done");
});
```

For that test, mock `KanbanBoard` at the top of `ProjectDetail.test.tsx` as a button that calls `onMoveTask(10, "done")`; do not alter production Kanban accessibility or drag behavior merely for the test.

- [ ] **Step 7: Verify each surface delegates to the same command and commit**

Run: `rtk npm run test:run -- src/views/TasksView.test.tsx src/views/HomeView.test.tsx src/components/projects/ProjectDetail.test.tsx`

Expected: PASS; Tasks no longer tests `createNextOccurrence`, Home’s existing failure rollback still works, and the new Kanban test sees the `{ kanbanStatus: "done" }` command.

Run: `rtk git add src/db/index.ts src/db/index.test.ts src/db/repositories/tasks.ts src/db/repositories/tasks.test.ts src/views/TasksView.tsx src/views/TasksView.test.tsx src/views/HomeView.tsx src/views/HomeView.test.tsx src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx && rtk git commit -m "fix: complete recurring tasks atomically"`

Expected: one commit containing only the listed task-completion files.

### Task 3: Give calendar cache rows a day-scoped identity

**Root cause and decision:** Migration 2 defines `calendar_events_cache.google_event_id` as globally unique (`src-tauri/src/migrations.rs:128-135`). `replaceCacheForDate` deletes one day then upserts on that global key (`src/db/repositories/calendar_events.ts:24-45`), so an event returned by two day queries is moved from the first day cache to the second. Rebuild the table at migration 10 with `UNIQUE(google_event_id, date_key)`, preserving every legacy row and its primary key. The table is a re-fetchable cache, but this migration must still be lossless for cache reads while upgrade occurs.

**Files:**

- Modify: `src-tauri/src/migrations.rs:298-309`
- Test: `src-tauri/tests/migrations.rs:9-18, 91-111`
- Modify: `src/db/repositories/calendar_events.ts:22-52`
- Test: `src/db/repositories/calendar_events.test.ts:20-112`
- Test: `src/db/repositories/calendar_events.transaction.test.ts:24-56`
- Modify: `src/lib/calendar/googleCalendar.ts:43-72`
- Test: `src/lib/calendar/googleCalendar.test.ts:28-98`

**Interfaces:**

- Consumes: one local request day `date: string` and one `CalendarEvent` list from Google.
- Produces: one row for each `(google_event_id, date_key)` pair; `id` stays an opaque SQLite row ID and is not an event identity.
- Produces: unchanged `replaceCacheForDate(date, events, syncedAt): Promise<void>`, where each `event.date_key` must equal the `date` argument. The repository does not infer a day from UTC timestamps.

- [ ] **Step 1: Add an upgrade regression test before writing migration 10**

In `src-tauri/tests/migrations.rs`, add a test that applies migrations `<= 9`, inserts one legacy cache row, then applies migration 10 only. It must verify the old row is preserved and the new schema permits the same Google ID for another day:

```rust
#[test]
fn calendar_cache_upgrade_preserves_legacy_row_and_allows_one_google_event_per_day() {
    let connection = Connection::open_in_memory().unwrap();
    let migrations = aria_lib::migrations::get_migrations();
    for migration in migrations.iter().filter(|migration| migration.version <= 9) {
        connection.execute_batch(migration.sql).unwrap();
    }
    connection.execute(
        "INSERT INTO calendar_events_cache (id, google_event_id, title, start_time, end_time, date_key, all_day) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![7, "evt-1", "Overnight", "2026-07-16T23:00:00Z", "2026-07-17T01:00:00Z", "2026-07-16", 0],
    ).unwrap();
    connection.execute_batch(
        migrations.iter().find(|migration| migration.version == 10).unwrap().sql,
    ).unwrap();

    connection.execute(
        "INSERT INTO calendar_events_cache (google_event_id, title, start_time, end_time, date_key, all_day) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params!["evt-1", "Overnight", "2026-07-16T23:00:00Z", "2026-07-17T01:00:00Z", "2026-07-17", 0],
    ).unwrap();
    let rows: Vec<(i64, String)> = connection.prepare(
        "SELECT id, date_key FROM calendar_events_cache WHERE google_event_id = 'evt-1' ORDER BY date_key"
    ).unwrap().query_map([], |row| Ok((row.get(0)?, row.get(1)?))).unwrap()
        .map(Result::unwrap).collect();
    assert_eq!(rows, vec![(7, "2026-07-16".to_string()), (8, "2026-07-17".to_string())]);
}
```

Change the existing catalog assertion to `assert_eq!(versions, (1..=10).collect::<Vec<_>>());`.

- [ ] **Step 2: Verify the migration test is red because version 10 is absent**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml calendar_cache_upgrade_preserves_legacy_row_and_allows_one_google_event_per_day`

Expected: FAIL because `find(... version == 10)` returns `None`; do not write the migration until this is the observed failure.

- [ ] **Step 3: Add the lossless SQLite table rebuild as migration 10**

Append this exact `MigrationKind::Up` item after version 9 in `src-tauri/src/migrations.rs`:

```rust
Migration {
    version: 10,
    description: "make_calendar_cache_identity_day_scoped",
    sql: "
        CREATE TABLE calendar_events_cache_v10 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            google_event_id TEXT NOT NULL,
            title TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            date_key TEXT NOT NULL,
            all_day INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(google_event_id, date_key)
        );
        INSERT INTO calendar_events_cache_v10
          (id, google_event_id, title, start_time, end_time, date_key, all_day, updated_at)
        SELECT id, google_event_id, title, start_time, end_time,
               COALESCE(date_key, substr(start_time, 1, 10)),
               COALESCE(all_day, 0), updated_at
          FROM calendar_events_cache;
        DROP TABLE calendar_events_cache;
        ALTER TABLE calendar_events_cache_v10 RENAME TO calendar_events_cache;
        CREATE INDEX idx_calendar_events_date_key
          ON calendar_events_cache(date_key);
    ",
    kind: MigrationKind::Up,
},
```

Do not use `CREATE TABLE IF NOT EXISTS` or retain the old unique index: this migration is executed exactly once by the Tauri migration catalog and must fail loudly rather than silently retaining the wrong identity.

- [ ] **Step 4: Write repository tests for composite upsert identity and one-day replacement**

In `src/db/repositories/calendar_events.test.ts`, update the expected upsert SQL string to:

```sql
ON CONFLICT(google_event_id, date_key) DO UPDATE SET
  title = $2, start_time = $3, end_time = $4,
  all_day = $6, updated_at = datetime('now')
```

Add a test that calls `replaceCacheForDate` twice with the same `google_event_id` and distinct `date` arguments, then asserts each insert bind list contains its requested day and every conflict target is `google_event_id, date_key`. Keep the existing assertion that the first operation deletes only `WHERE date_key = $1`; that delete is what makes a network response authoritative for its one requested day.

- [ ] **Step 5: Verify the repository test is red, then change only its conflict target**

Run: `rtk npm run test:run -- src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts`

Expected before implementation: FAIL because current SQL contains `ON CONFLICT(google_event_id)` and overwrites `date_key`.

In `src/db/repositories/calendar_events.ts`, replace the upsert tail with the SQL from Step 4. Keep `event.date_key` in the insert values; remove `date_key = $5` from the update clause because it is now part of the immutable conflict key.

- [ ] **Step 6: Make Google’s conversion explicit about requested-day cache identity**

At `src/lib/calendar/googleCalendar.ts:43`, add this pure converter above `fetchAndCacheEventsForDate` and import `CalendarEventCache` as a type from `../../db/types`:

```ts
function toCacheRow(
  event: CalendarEvent,
  dateKey: string,
): Omit<CalendarEventCache, "id" | "updated_at"> {
  return {
    google_event_id: event.id,
    title: event.title,
    start_time: event.startTime,
    end_time: event.endTime,
    date_key: dateKey,
    all_day: event.allDay ? 1 : 0,
  };
}
```

Replace the inline `events.map(...)` at `src/lib/calendar/googleCalendar.ts:62-70` with `events.map((event) => toCacheRow(event, date))`. Add a Google Calendar test that fetches event ID `overnight` for `2026-07-16` and `2026-07-17`, then asserts the two `replaceCacheForDate` calls carry the same `google_event_id` but distinct `date_key` values. This prevents future code from deriving cache identity from a UTC start time.

- [ ] **Step 7: Run upgrade, repository, and provider checks; record compatibility in release notes/PR**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml migrations`

Expected: PASS, including the v9-to-v10 upgrade test and catalog versions 1 through 10.

Run: `rtk npm run test:run -- src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/calendar/googleCalendar.test.ts`

Expected: PASS; one Google event can be cached in multiple day caches with no cross-day row update.

Migration behavior to put in the commit/PR description:

- **Upgrade:** migration 10 copies every existing row, preserving `id`, timestamps, title, bounds, and `all_day`; a legacy null `date_key` becomes the first ten characters of `start_time`, matching migration 7’s behavior.
- **Rollback:** no down migration is provided because `tauri_plugin_sql` only registers `MigrationKind::Up` here. Downgrade is unsupported after v10: restore a pre-upgrade copy of `aria.db` before launching an older build. App exports intentionally exclude this re-fetchable cache and therefore cannot restore it.
- **Compatibility:** v10 builds require v10 schema. An older build must not open a v10 database because its `ON CONFLICT(google_event_id)` query no longer has a matching unique constraint. Normal forward upgrades from all released schemas are supported.

Run: `rtk git add src-tauri/src/migrations.rs src-tauri/tests/migrations.rs src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/calendar/googleCalendar.ts src/lib/calendar/googleCalendar.test.ts && rtk git commit -m "fix: scope calendar cache identity by day"`

Expected: one commit with only the calendar cache migration, repository, provider, and tests.

### Task 4: Reject semantically invalid backup rows before confirmation

**Root cause and decision:** `validateBackup` currently verifies shape/column names only (`src/lib/backupSchema.ts:23-63`), then `importAllData` sends arbitrary scalar values to SQLite after the user has confirmed destructive replacement (`src/lib/dataExport.ts:72-121`). Treat backup JSON as untrusted: validate scalar types, enum/SQLite-boolean values, JSON strings, calendar dates/timestamps, and relationships before the confirmation dialog. Keep compatibility with v1/v2 by allowing omitted non-required legacy columns. Optional foreign keys that point to omitted rows normalize to `null`, matching the schema’s `ON DELETE SET NULL`; required child relationships and recurrence source relationships reject.

**Files:**

- Modify: `src/db/types.ts:1-127`
- Modify: `src/lib/backupSchema.ts:1-64`
- Test: `src/lib/backupSchema.test.ts:1-75`
- Modify: `src/lib/dataExport.ts:1-125`
- Test: `src/lib/dataExport.test.ts:1-134`

**Interfaces:**

- Produces in `src/db/types.ts`: `SqliteBoolean = 0 | 1`, `KanbanStatus = "todo" | "in_progress" | "done"`, `BackupTableName`, `BackupRowByTable`, and `BackupData`. These types describe values after validation, not arbitrary JSON.
- Produces in `src/lib/backupSchema.ts`: `validateBackup(value: unknown): ValidatedBackup`, which either throws `Error` beginning `Invalid Aria backup:` before any confirm/database call or returns typed, normalized rows.
- Consumes in `src/lib/dataExport.ts`: only `ValidatedBackup`; importing code must not recast unvalidated `Record<string, unknown>` rows.

- [ ] **Step 1: Define typed backup row data in the database type module**

Append these definitions to `src/db/types.ts`. `Partial` preserves omitted legacy/default columns, while every row keeps the required columns enforced by the validator:

```ts
export type SqliteBoolean = 0 | 1;
export type KanbanStatus = "todo" | "in_progress" | "done";
export type BackupTableName =
  | "_meta" | "missions" | "big_goals" | "checkpoint_goals"
  | "daily_systems" | "daily_system_logs" | "anti_goals" | "projects"
  | "notes" | "check_ins" | "tasks";

type BackupId = { id: number };
export type BackupRowByTable = {
  _meta: { key: string; value: string };
  missions: BackupId & Partial<Omit<Mission, "id">>;
  big_goals: BackupId & Partial<Omit<BigGoal, "id">>;
  checkpoint_goals: BackupId & Partial<Omit<CheckpointGoal, "id">>;
  daily_systems: BackupId & Partial<Omit<DailySystem, "id">>;
  daily_system_logs: BackupId & Partial<Omit<DailySystemLog, "id">>;
  anti_goals: BackupId & Partial<Omit<AntiGoal, "id">>;
  projects: BackupId & Partial<Omit<Project, "id">>;
  notes: BackupId & Partial<Omit<Note, "id">>;
  check_ins: BackupId & Partial<Omit<CheckIn, "id">>;
  tasks: BackupId & Omit<Partial<Omit<Task, "id">>, "kanban_status"> & { kanban_status?: KanbanStatus };
};
export type BackupData = Partial<{ [K in BackupTableName]: BackupRowByTable[K][] }>;
```

Then change existing domain `completed`, `reminder_sent`, `all_day`, `active`, and checkpoint `completed` fields to use `SqliteBoolean`. Keep `Task.kanban_status` as the existing broad repository string so Tasks/Kanban APIs retain their current surface; `BackupRowByTable.tasks` narrows only imported persisted values to `KanbanStatus`. Do not change database columns.

- [ ] **Step 2: Add failing semantic validation tests, one assertion per domain rule**

In `src/lib/backupSchema.test.ts`, add these cases exactly; each must assert the shown stable message fragment:

```ts
it.each([
  [{ tasks: [{ id: 1, title: "T", completed: true }] }, "tasks[0].completed must be 0 or 1"],
  [{ tasks: [{ id: 1, title: "T", completed: 0, kanban_status: "later" }] }, "tasks[0].kanban_status"],
  [{ check_ins: [{ id: 1, type: "weekly", date: "2026-07-16" }] }, "check_ins[0].type"],
  [{ daily_system_logs: [{ id: 1, daily_system_id: 1, log_date: "2026-02-30" }] }, "daily_system_logs[0].log_date"],
  [{ tasks: [{ id: 1, title: "T", completed: 0, tags: "{bad" }] }, "tasks[0].tags"],
  [{ tasks: [{ id: 1, title: "T", completed: 0, recurrence_rule: '{"type":"yearly","interval":1}', due_date: "2026-07-16" }] }, "tasks[0].recurrence_rule"],
])("rejects semantic invalid row %#", (data, message) => {
  expect(() => validateBackup({ version: 2, data })).toThrow(message);
});

it("rejects a child with an absent required parent before import", () => {
  expect(() => validateBackup({ version: 2, data: {
    checkpoint_goals: [{ id: 3, big_goal_id: 99, title: "Walk" }],
  } })).toThrow("checkpoint_goals[0].big_goal_id references missing big_goals id 99");
});

it("normalizes an optional missing note project to null", () => {
  const parsed = validateBackup({ version: 2, data: {
    projects: [], notes: [{ id: 1, title: "Orphan", content_markdown: "", project_id: 99 }],
  } });
  expect(parsed.data.notes?.[0].project_id).toBeNull();
});

it("rejects duplicate recurrence children for one source", () => {
  expect(() => validateBackup({ version: 2, data: {
    tasks: [
      { id: 1, title: "Source", completed: 0 },
      { id: 2, title: "A", completed: 0, recurrence_source_task_id: 1 },
      { id: 3, title: "B", completed: 0, recurrence_source_task_id: 1 },
    ],
  } })).toThrow("tasks recurrence_source_task_id 1 is used more than once");
});
```

- [ ] **Step 3: Verify semantic validation is red**

Run: `rtk npm run test:run -- src/lib/backupSchema.test.ts -t "semantic invalid|absent required|optional missing|duplicate recurrence"`

Expected: FAIL because current validation accepts boolean `true`, bad enum/date/JSON values, and foreign-key contradictions.

- [ ] **Step 4: Replace structural-only validation with typed, two-pass semantic validation**

Keep `BACKUP_TABLES` as the whitelist. In `src/lib/backupSchema.ts`, import `BackupData`, `BackupRowByTable`, `BackupTableName`, `KanbanStatus`, and `SqliteBoolean` from `../db/types`, then use these exact helper semantics:

```ts
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}(?:T| )\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})?$/;
const has = (row: Record<string, unknown>, key: string) => Object.prototype.hasOwnProperty.call(row, key);
const fail = (message: string): never => { throw new Error(`Invalid Aria backup: ${message}`); };
function dateKey(value: unknown, path: string): string {
  if (typeof value !== "string") fail(`${path} must be YYYY-MM-DD`);
  const match = DATE_KEY.exec(value);
  if (!match) fail(`${path} must be YYYY-MM-DD`);
  const [year, month, day] = match.slice(1).map(Number);
  const actual = new Date(Date.UTC(year, month - 1, day));
  if (actual.getUTCFullYear() !== year || actual.getUTCMonth() !== month - 1 || actual.getUTCDate() !== day) fail(`${path} must be a real calendar date`);
  return value;
}
function timestamp(value: unknown, path: string): string {
  if (typeof value !== "string" || !TIMESTAMP.test(value) || Number.isNaN(Date.parse(value.replace(" ", "T")))) fail(`${path} must be a timestamp`);
  return value;
}
function id(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) fail(`${path} must be a positive integer`);
  return value as number;
}
function sqliteBoolean(value: unknown, path: string): SqliteBoolean {
  if (value !== 0 && value !== 1) fail(`${path} must be 0 or 1`);
  return value;
}
function nullableId(value: unknown, path: string): number | null {
  return value === null ? null : id(value, path);
}
```

For every present row, retain the existing plain-object/allowed/required checks, then enforce this field matrix before casting it to its `BackupRowByTable` member:

| Table | Required typed fields | Optional fields that must validate when present |
| --- | --- | --- |
| `_meta` | `key`, `value`: strings | none |
| every table except `_meta` | `id`: positive safe integer | `created_at`, `updated_at`, `completed_at`, `reminder_at`: `timestamp`; text fields: strings |
| `tasks` | `title`: string; `completed`: `sqliteBoolean` | `due_date`: `dateKey` or null; `due_time`: `HH:MM` string or null; `reminder_sent`: `sqliteBoolean`; `kanban_status`: one of `todo`, `in_progress`, `done`; `tags`: JSON array of strings; `recurrence_rule`: null or `parseRecurrenceRule(value) !== null`; `recurrence_source_task_id`: positive ID or null |
| `checkpoint_goals` | `big_goal_id`: positive ID; `title`: string | `completed`: `sqliteBoolean` |
| `daily_systems` | `checkpoint_goal_id`: positive ID; `title`, `level_a`, `level_b`, `level_c`: strings | `active`: `sqliteBoolean` |
| `daily_system_logs` | `daily_system_id`: positive ID; `log_date`: `dateKey` | `level_hit`: `A`, `B`, `C`, or null |
| `check_ins` | `type`: `monthly`, `annual`, or `wants_review`; `date`: `dateKey` | `content_markdown`: string |

Use `JSON.parse` in a `try/catch` for `tasks.tags` and reject unless it is an array where every element is a string. Use `parseRecurrenceRule` from `./recurrence`; reject a non-null rule without a non-null `due_date`, because the completion command cannot generate a valid next date from it.

After all individual rows validate, run this second pass over `BackupData`:

```ts
const ids = <K extends BackupTableName>(table: K) => new Set((data[table] ?? []).map((row) => row.id));
const required = (value: number, parents: Set<number>, path: string, parentTable: string) => {
  if (!parents.has(value)) fail(`${path} references missing ${parentTable} id ${value}`);
};
const optional = (row: Record<string, unknown>, key: string, parents: Set<number>) => {
  if (typeof row[key] === "number" && !parents.has(row[key] as number)) row[key] = null;
};
```

Call `required` for `checkpoint_goals.big_goal_id`, `daily_systems.checkpoint_goal_id`, `daily_system_logs.daily_system_id`, `anti_goals.big_goal_id`, and non-null `tasks.recurrence_source_task_id`. Call `optional` for `big_goals.mission_id`, `projects.goal_id`, `notes.project_id`, `tasks.project_id`, and `tasks.goal_id`. Track `(daily_system_id, log_date)` and `recurrence_source_task_id` in `Set`s; reject duplicates using paths/messages from Step 2. This validates before import while retaining the current deliberate note-orphan repair behavior.

Finally, return `{ version, data }` without `as Record<string, unknown>[]`; `ValidatedBackup.data` must be `BackupData`.

- [ ] **Step 5: Make data export consume typed validated rows and prove invalid files never reach confirmation**

In `src/lib/dataExport.ts`, remove the `validProjectIds` pre-pass and the special `notes/project_id` mutation in the INSERT value map: that normalization now happens in `validateBackup`. Keep dynamic column selection, but type its row as `BackupRowByTable[typeof table]` and use:

```ts
const rows = parsed.data[table] ?? [];
for (const row of rows) {
  const columns = Object.keys(row).filter((column) => allowed.has(column));
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
  await db.execute(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
    columns.map((column) => row[column as keyof typeof row]),
  );
}
```

Update `validBackup()` in `src/lib/dataExport.test.ts` so every timestamp is a valid value such as `"2026-07-14T00:00:00Z"`. Add an import test whose file contains `{ tasks: [{ id: 1, title: "T", completed: true }] }`; assert rejection includes `completed must be 0 or 1`, `mocks.confirm` was not called, and `mockExecute` was not called. Retain the existing orphan-note test, which now proves the schema validator’s normalization.

- [ ] **Step 6: Verify all semantic and import-boundary behavior, then commit**

Run: `rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts`

Expected: PASS; valid v1/v2 data remains accepted, invalid semantic rows fail before confirmation, optional broken links become null, and required links/duplicate recurrence children reject.

Run: `rtk git add src/db/types.ts src/lib/backupSchema.ts src/lib/backupSchema.test.ts src/lib/dataExport.ts src/lib/dataExport.test.ts && rtk git commit -m "fix: validate backup data semantics before restore"`

Expected: one commit containing only the five backup contract files.

### Task 5: Ignore out-of-order calendar and search results

**Root cause and decision:** `CalendarEventList.load` writes every resolved request into state (`src/components/calendar/CalendarEventList.tsx:25-36`), so a slow prior date can overwrite a fast newer date. `SearchPalette.doSearch` does the same after a debounce (`src/components/search/SearchPalette.tsx:64-82`). Repository and Google APIs do not accept an `AbortSignal`, so cancellation is logical rather than transport-level: increment a ref-based request generation whenever a new request supersedes the old one, and write state only if the completing generation is current. Cleanup increments the generation on unmount/close.

**Files:**

- Modify: `src/components/calendar/CalendarEventList.tsx:1, 19-67`
- Test: `src/components/calendar/CalendarEventList.test.tsx:1-134`
- Modify: `src/components/search/SearchPalette.tsx:1-82`
- Test: `src/components/search/SearchPalette.test.tsx:1-103`

**Interfaces:**

- Consumes: unchanged `googleCalendarProvider.getEventsForDate(date): Promise<CalendarDayResult>` and `search(query): Promise<SearchResult[]>`.
- Produces: no new public component props. Only the newest Calendar `date`/refresh/reconnect request and newest open SearchPalette query can call React state setters.
- Cancellation rule: supersession is tested by resolution order, not by asserting a promise was physically aborted. A late request may finish but must make zero visible-state changes.

- [ ] **Step 1: Add a deferred-promise test for stale calendar data**

Add this helper and test to `src/components/calendar/CalendarEventList.test.tsx`:

```tsx
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => { resolve = next; });
  return { promise, resolve };
}

it("keeps the newer date when an older calendar request resolves last", async () => {
  const oldRequest = deferred<CalendarDayResult>();
  const newRequest = deferred<CalendarDayResult>();
  mocks.getEventsForDate
    .mockReturnValueOnce(oldRequest.promise)
    .mockReturnValueOnce(newRequest.promise);
  const { rerender } = render(<CalendarEventList date="2026-07-16" />);
  rerender(<CalendarEventList date="2026-07-17" />);

  newRequest.resolve({ events: [{ id: "new", title: "New day", startTime: "2026-07-17T09:00:00Z", endTime: "2026-07-17T10:00:00Z", allDay: false }], source: "network", syncedAt: null, issue: null });
  expect(await screen.findByText("New day")).toBeInTheDocument();
  oldRequest.resolve({ events: [{ id: "old", title: "Old day", startTime: "2026-07-16T09:00:00Z", endTime: "2026-07-16T10:00:00Z", allDay: false }], source: "network", syncedAt: null, issue: null });
  await Promise.resolve();

  expect(screen.getByText("New day")).toBeInTheDocument();
  expect(screen.queryByText("Old day")).not.toBeInTheDocument();
});
```

Import `type CalendarDayResult` from `../../lib/calendar/calendarProvider` in the test.

- [ ] **Step 2: Verify the calendar test is red**

Run: `rtk npm run test:run -- src/components/calendar/CalendarEventList.test.tsx -t "older calendar request resolves last"`

Expected: FAIL because the component renders `Old day` after the first request resolves last.

- [ ] **Step 3: Gate CalendarEventList state updates by a request generation**

Import `useRef`, declare `const requestGenerationRef = useRef(0);` with the other state, and replace `load` and its effect with this code:

```tsx
const load = useCallback(async () => {
  const generation = ++requestGenerationRef.current;
  setLoading(true);
  setError(null);
  try {
    const nextResult = await googleCalendarProvider.getEventsForDate(date);
    if (generation !== requestGenerationRef.current) return;
    setResult(nextResult);
  } catch {
    if (generation !== requestGenerationRef.current) return;
    setError("Couldn't load calendar events or cached data.");
  } finally {
    if (generation === requestGenerationRef.current) setLoading(false);
  }
}, [date]);

useEffect(() => {
  setResult(null);
  void load();
  return () => { requestGenerationRef.current += 1; };
}, [load]);
```

Replace `reconnect` with the following generation-aware version. It deliberately calls `load()` only while the auth attempt is still current; `load()` receives its own newer generation:

```tsx
const reconnect = async () => {
  const generation = ++requestGenerationRef.current;
  setReconnecting(true);
  setError(null);
  try {
    const connected = await googleCalendarProvider.authenticate();
    if (generation !== requestGenerationRef.current) return;
    if (!connected) {
      setError("Google Calendar authorization did not complete.");
      return;
    }
    setReconnecting(false);
    await load();
  } catch {
    if (generation === requestGenerationRef.current) {
      setError("Couldn't reconnect Google Calendar. Try again.");
    }
  } finally {
    if (generation === requestGenerationRef.current) setReconnecting(false);
  }
};
```

- [ ] **Step 4: Add a deferred, debounced search test**

In `src/components/search/SearchPalette.test.tsx`, import `act`, add the same `deferred<T>()` helper, and add:

```tsx
it("keeps newest search results when an older query resolves last", async () => {
  vi.useFakeTimers();
  const oldRequest = deferred<SearchResult[]>();
  const newRequest = deferred<SearchResult[]>();
  searchMock.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);
  render(<SearchPalette open onClose={vi.fn()} onNavigate={vi.fn()} />);
  const input = screen.getByRole("combobox", { name: "Search everything" });

  fireEvent.change(input, { target: { value: "old" } });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  fireEvent.change(input, { target: { value: "new" } });
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  newRequest.resolve([{ entity_type: "note", entity_id: 2, title: "Newest", snippet: "new" }]);
  expect(await screen.findByText("Newest")).toBeInTheDocument();
  oldRequest.resolve([{ entity_type: "task", entity_id: 1, title: "Stale", snippet: "old" }]);
  await act(async () => { await Promise.resolve(); });

  expect(screen.getByText("Newest")).toBeInTheDocument();
  expect(screen.queryByText("Stale")).not.toBeInTheDocument();
});
```

- [ ] **Step 5: Verify search is red, then make the debounced effect generation-aware**

Run: `rtk npm run test:run -- src/components/search/SearchPalette.test.tsx -t "older query resolves last"`

Expected: FAIL because the `old` result replaces `Newest`.

Remove `doSearch` and remove `useCallback` from the React import (it is no longer used). Add `const searchGenerationRef = useRef(0);` beside the other refs, then replace its effect with:

```tsx
useEffect(() => {
  const generation = ++searchGenerationRef.current;
  if (!open || !query.trim()) {
    setResults([]);
    setSelectedIndex(0);
    return;
  }
  const timer = window.setTimeout(() => {
    void search(query).then(
      (nextResults) => {
        if (generation !== searchGenerationRef.current) return;
        setResults(nextResults);
        setSelectedIndex(0);
      },
      () => {
        if (generation !== searchGenerationRef.current) return;
        setResults([]);
        setSelectedIndex(0);
      },
    );
  }, 200);
  return () => window.clearTimeout(timer);
}, [open, query]);
```

The effect runs when `open` becomes false, incrementing generation and clearing results, so an already-started search cannot update a closed palette. Preserve the existing focus-restoration effect unchanged.

- [ ] **Step 6: Verify both race regressions and commit**

Run: `rtk npm run test:run -- src/components/calendar/CalendarEventList.test.tsx src/components/search/SearchPalette.test.tsx`

Expected: PASS; both deferred first requests resolve but their old title is absent, while all existing accessibility, focus trap, reconnect, and keyboard-selection tests pass.

Run: `rtk git add src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx src/components/search/SearchPalette.tsx src/components/search/SearchPalette.test.tsx && rtk git commit -m "fix: ignore stale calendar and search results"`

Expected: one commit containing only the two components and their tests.

## Final integration verification

- [ ] **Step 1: Run all directly affected TypeScript tests together**

Run: `rtk npm run test:run -- src/lib/noteAutosave.test.ts src/views/NotesView.test.tsx src/db/index.test.ts src/db/repositories/tasks.test.ts src/views/TasksView.test.tsx src/views/HomeView.test.tsx src/components/projects/ProjectDetail.test.tsx src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/calendar/googleCalendar.test.ts src/lib/backupSchema.test.ts src/lib/dataExport.test.ts src/components/calendar/CalendarEventList.test.tsx src/components/search/SearchPalette.test.tsx`

Expected: PASS; no unhandled promise rejection, no React act warning, and no failing test file.

- [ ] **Step 2: Run Rust migration coverage**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml migrations`

Expected: PASS; migration catalog is exactly 1 through 10 and the composite calendar identity upgrade is covered from v9 data.

- [ ] **Step 3: Run the repository quality gate**

Run: `rtk npm run check`

Expected: PASS: TypeScript build, Vite build, identity/token/contrast/UI/motion scripts, and the full Vitest suite all succeed.

- [ ] **Step 4: Inspect the intended final diff before handoff**

Run: `rtk git status --short && rtk git diff --check`

Expected: no whitespace errors. The only changed files are the source/tests enumerated in Tasks 1-5 plus the four commits described there; pre-existing unrelated work remains untouched.

## Plan self-review

- **Spec coverage:** Task 1 preserves and retries failed note snapshots. Task 2 makes recurrence completion transactional for Tasks, Home, Project list, and Kanban while preserving direct-source uniqueness. Task 3 provides schema/repository/provider cache identity with upgrade, rollback, and compatibility behavior. Task 4 validates enums, SQLite booleans, JSON tags, valid dates/timestamps, and cross-row/domain decisions before destructive import. Task 5 prevents stale CalendarEventList and SearchPalette results with request generations and deferred-resolution tests.
- **Placeholder scan:** No prohibited placeholder markers or unspecified test/handling instruction remain. Every code-changing step names its file, public interface, command, expected red/green result, and commit scope.
- **Type consistency:** `NoteAutosaveController.retry`, `TaskCompletionOptions`, `SqliteBoolean`, `KanbanStatus`, `BackupRowByTable`, `BackupData`, and the unchanged `replaceCacheForDate` signature are defined before their consuming tasks. The direct recurrence source is consistently `source.id`, and calendar conflict identity is consistently `(google_event_id, date_key)`.
