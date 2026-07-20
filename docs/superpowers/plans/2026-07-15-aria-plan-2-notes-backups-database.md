# Plan 2 — Aria Notes, Backups, and SQLite Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent note-edit loss, make note import/export repeatable on Windows, make backup restore atomic and validated, enable SQLite foreign keys, and backfill full-text search.

**Architecture:** Move note autosave into an explicit pending-snapshot controller that can be flushed before selection changes. Validate backup files before destructive work and perform restore inside one SQLite transaction. Initialize the singleton database connection once with foreign keys enabled, then add a migration and real-SQLite test for FTS and cascades.

**Tech Stack:** React 18, TypeScript, Vitest, Tauri SQL/FS/Dialog plugins, Rust, `rusqlite` test dependency, SQLite FTS5.

---

## Execution order and safety

- This is **Plan 2 of 6**. Execute it after Plan 1. Plan 1 must have added migration version 5 and `src/lib/dateTime.ts`.
- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Read `GUARDRAILS.md` first. Prefix every command with `rtk`; stop if `rtk` is unavailable.
- Preserve all pre-existing worktree changes. Never use reset, checkout, clean, or broad staging commands.
- If migration version 5 or `recurrence_source_task_id` is absent, stop: Plan 1 is incomplete.
- Stop on any test, build, or expected-output mismatch.

### Task 1: Replace effect-driven note autosave with a flushable snapshot controller

**Files:**
- Create: `src/lib/noteAutosave.ts`
- Create: `src/lib/noteAutosave.test.ts`
- Modify: `src/views/NotesView.tsx:20-91,125-134`
- Modify: `src/views/NotesView.test.tsx`

- [ ] **Step 1: Verify prerequisites and record the worktree**

```powershell
rtk grep 'version: 5' src-tauri/src/migrations.rs
rtk git status --short
```

Expected: one version-5 match and a recorded status list. If version 5 is missing, stop.

- [ ] **Step 2: Write failing controller tests**

Create `src/lib/noteAutosave.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest";
import { createNoteAutosaveController } from "./noteAutosave";

afterEach(() => vi.useRealTimers());

describe("createNoteAutosaveController", () => {
  it("saves the latest scheduled snapshot after the delay", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "First", content: "a" });
    controller.schedule({ noteId: 1, title: "Latest", content: "b" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ noteId: 1, title: "Latest", content: "b" });
  });

  it("flushes pending content before the delay", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "Draft", content: "unsaved" });
    await controller.flush();
    expect(save).toHaveBeenCalledWith({ noteId: 1, title: "Draft", content: "unsaved" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not clear a newer snapshot while an older save is in flight", async () => {
    let release!: () => void;
    const save = vi.fn().mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "First", content: "a" });
    const firstFlush = controller.flush();
    controller.schedule({ noteId: 1, title: "Second", content: "b" });
    release();
    await firstFlush;
    await controller.flush();
    expect(save).toHaveBeenNthCalledWith(2, { noteId: 1, title: "Second", content: "b" });
  });

  it("flushes and disposes without scheduling another timer", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "Draft", content: "body" });
    await controller.dispose();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run and verify the missing-module failure**

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected: FAIL because `noteAutosave.ts` does not exist.

- [ ] **Step 4: Implement the controller exactly**

Create `src/lib/noteAutosave.ts`:

```ts
export interface NoteSaveSnapshot {
  noteId: number;
  title: string;
  content: string;
}

export interface NoteAutosaveController {
  schedule(snapshot: NoteSaveSnapshot): void;
  flush(): Promise<void>;
  dispose(): Promise<void>;
}

export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  let pending: NoteSaveSnapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue = Promise.resolve();

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = async () => {
    clearTimer();
    const snapshot = pending;
    if (!snapshot) return queue;
    pending = null;
    queue = queue.then(() => save(snapshot));
    await queue;
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      clearTimer();
      timer = setTimeout(() => { void flush(); }, delayMs);
    },
    flush,
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}
```

- [ ] **Step 5: Run controller tests**

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected: PASS, 4 tests.

- [ ] **Step 6: Add view tests for switching, creating, closing, and repeated deep links**

In `NotesView.test.tsx`, add tests that:

1. Change editor content, select a different note before one second, and expect `updateNote(firstId, latestSnapshot)` before the second note becomes active.
2. Change content and click New Note; expect the old note save before `createNote`.
3. Change content and click Close; expect the save before the editor clears.
4. Rerender with `initialNoteId={1}` then `initialNoteId={2}`; expect both notes to open.

Use fake timers only for the debounce assertion; use `await act(async () => vi.runAllTimersAsync())` when advancing them.

- [ ] **Step 7: Integrate the controller into NotesView**

Import:

```ts
import { createNoteAutosaveController, type NoteSaveSnapshot } from "../lib/noteAutosave";
```

Create a stable controller once:

```ts
const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
const autosaveRef = useRef<ReturnType<typeof createNoteAutosaveController> | null>(null);
if (!autosaveRef.current) {
  autosaveRef.current = createNoteAutosaveController(async (snapshot: NoteSaveSnapshot) => {
    setSaveStatus("saving");
    try {
      await notesRepo.updateNote(snapshot.noteId, {
        title: snapshot.title.trim() || "Untitled",
        content_markdown: snapshot.content,
      });
      setNotes((current) => current
        .map((note) => note.id === snapshot.noteId
          ? { ...note, title: snapshot.title.trim() || "Untitled", content_markdown: snapshot.content }
          : note)
        .sort((a, b) => (a.id === snapshot.noteId ? -1 : b.id === snapshot.noteId ? 1 : 0)));
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
      throw new Error("Couldn't save note");
    }
  });
}
```

Replace the effect-driven autosave with explicit handlers:

```ts
const scheduleSave = (nextTitle: string, nextContent: string) => {
  if (!activeNote) return;
  setSaveStatus("saving");
  autosaveRef.current?.schedule({ noteId: activeNote.id, title: nextTitle, content: nextContent });
};

const handleTitleChange = (value: string) => {
  setTitle(value);
  scheduleSave(value, content);
};

const handleContentChange = (value: string) => {
  setContent(value);
  scheduleSave(title, value);
};

const flushPendingSave = async () => {
  await autosaveRef.current?.flush();
};
```

Make `handleSelectNote`, `handleNewNote`, and the close handler `async`; call `await flushPendingSave()` before changing active note state. Use `onChange={(event) => handleTitleChange(event.target.value)}` and `<NoteEditor content={content} onChange={handleContentChange} />`.

On unmount:

```ts
useEffect(() => () => { void autosaveRef.current?.dispose(); }, []);
```

Beside the note title, render:

```tsx
<span aria-live="polite" className="text-xs text-text-tertiary">
  {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : saveStatus === "error" ? "Save failed" : ""}
</span>
```

Replace `handledRef: boolean` with `handledNoteIdRef: number | null` and compare it with `initialNoteId`, exactly as Plan 1 did for Tasks.

- [ ] **Step 8: Run note tests and commit**

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts src/views/NotesView.test.tsx
rtk git add src/lib/noteAutosave.ts src/lib/noteAutosave.test.ts src/views/NotesView.tsx src/views/NotesView.test.tsx
rtk git commit -m "fix: flush note edits before navigation"
```

Expected: all focused tests pass; commit contains only four files.

### Task 2: Make note import/export safe on Windows and repeatable

**Files:**
- Modify: `src/lib/notesPort.ts`
- Modify: `src/lib/notesPort.test.ts`
- Modify: `src/db/repositories/notes.ts`
- Create: `src/db/repositories/notes.test.ts`

- [ ] **Step 1: Write failing CRLF and identity tests**

Add tests for:

```ts
expect(parseFrontmatter("---\r\ntitle: Windows Note\r\naria-id: 7\r\n---\r\n\r\nBody"))
  .toEqual({ title: "Windows Note", body: "\r\nBody", ariaId: 7 });
```

Mock two notes with the same title and assert export writes `Same.md` and `Same-2.md` when the second note ID is 2.

Mock an imported file containing `aria-id: 7`; assert `updateNote(7, ...)` is called and `createNote` is not. Mock a file without `aria-id`; assert `createNote` is called.

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/lib/notesPort.test.ts
```

Expected: FAIL because CRLF, duplicate filenames, and `aria-id` are unsupported.

- [ ] **Step 3: Implement explicit round-trip identity**

Change the parse return type and regex:

```ts
export function parseFrontmatter(content: string): { title: string; body: string; ariaId: number | null } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { title: "", body: content, ariaId: null };
  const title = match[1].match(/^title:\s*(.+)$/m)?.[1].trim() ?? "";
  const rawId = match[1].match(/^aria-id:\s*(\d+)$/m)?.[1];
  return { title, body: match[2], ariaId: rawId ? Number(rawId) : null };
}
```

During export, track filenames and include identity:

```ts
const used = new Set<string>();
for (const note of notes) {
  const base = sanitizeFilename(note.title || `note-${note.id}`);
  const filename = used.has(`${base}.md`) ? `${base}-${note.id}.md` : `${base}.md`;
  used.add(filename);
  const content = `---\ntitle: ${note.title || "Untitled"}\naria-id: ${note.id}\ncreated: ${note.created_at}\nupdated: ${note.updated_at}\n---\n\n${note.content_markdown}`;
  await writeTextFile(`${selected}/${filename}`, content);
  count++;
}
```

During import:

```ts
if (parsed.ariaId !== null && await getNoteById(parsed.ariaId)) {
  await updateNote(parsed.ariaId, { title, content_markdown: parsed.body });
} else {
  await createNote({ title, content_markdown: parsed.body });
}
```

Import `getNoteById` and `updateNote`. Aria-exported files update their source note; external Markdown files without `aria-id` create new notes.

- [ ] **Step 4: Run note-port tests and commit**

```powershell
rtk npm run test:run -- src/lib/notesPort.test.ts src/db/repositories/notes.test.ts
rtk git add src/lib/notesPort.ts src/lib/notesPort.test.ts src/db/repositories/notes.ts src/db/repositories/notes.test.ts
rtk git commit -m "fix: make note import and export repeatable"
```

Expected: PASS. `notes.test.ts` must cover repository lookup/update behavior by stable note ID; do not leave it empty.

### Task 3: Initialize one SQLite connection with foreign keys enabled

**Files:**
- Modify: `src/db/index.ts`
- Create: `src/db/index.test.ts`

- [ ] **Step 1: Write the failing singleton/pragma test**

Mock `Database.load`, `execute`, and `select`. Call `getDb()` twice concurrently and assert:

```ts
expect(Database.load).toHaveBeenCalledTimes(1);
expect(mockExecute).toHaveBeenCalledWith("PRAGMA foreign_keys = ON");
expect(mockSelect).toHaveBeenCalledWith("PRAGMA foreign_keys");
```

Return `[{ foreign_keys: 1 }]` from the pragma select. Add a test returning `0` and expect `getDb()` to reject with `"SQLite foreign keys are not enabled"`.

- [ ] **Step 2: Run and verify failure**

```powershell
rtk npm run test:run -- src/db/index.test.ts
```

Expected: FAIL because current `getDb()` does not issue pragmas and can race two loads.

- [ ] **Step 3: Replace the singleton with an initialization promise**

Replace `src/db/index.ts` with:

```ts
import Database from "@tauri-apps/plugin-sql";

let dbPromise: Promise<Database> | null = null;

async function initializeDb(): Promise<Database> {
  const database = await Database.load("sqlite:aria.db");
  await database.execute("PRAGMA foreign_keys = ON");
  const rows = await database.select<{ foreign_keys: number }[]>("PRAGMA foreign_keys");
  if (rows[0]?.foreign_keys !== 1) throw new Error("SQLite foreign keys are not enabled");
  return database;
}

export function getDb(): Promise<Database> {
  dbPromise ??= initializeDb().catch((error) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}
```

- [ ] **Step 4: Run test and commit**

```powershell
rtk npm run test:run -- src/db/index.test.ts
rtk git add src/db/index.ts src/db/index.test.ts
rtk git commit -m "fix: enable SQLite foreign keys on connection"
```

Expected: PASS.

### Task 4: Validate backups before deletion and restore atomically

**Files:**
- Create: `src/lib/backupSchema.ts`
- Create: `src/lib/backupSchema.test.ts`
- Modify: `src/lib/dataExport.ts`
- Modify: `src/lib/dataExport.test.ts`

- [ ] **Step 1: Define the accepted backup schema in tests**

Write tests requiring:

1. Version 1 and 2 are accepted.
2. Unknown table names are rejected.
3. Non-array table values are rejected.
4. Non-object rows are rejected.
5. Unknown columns are rejected.
6. Each present row contains that table's required columns.
7. `tasks.recurrence_source_task_id` is optional for version-1 compatibility.

Use the exact error prefix `Invalid Aria backup:` in every rejection assertion.

- [ ] **Step 2: Implement `backupSchema.ts` with explicit tables and columns**

Create these exports:

```ts
export const BACKUP_TABLES = {
  _meta: { allowed: ["key", "value"], required: ["key", "value"] },
  missions: { allowed: ["id", "title", "description", "category", "created_at"], required: ["id", "title", "category"] },
  big_goals: { allowed: ["id", "mission_id", "title", "description", "who_does_this_serve", "created_at"], required: ["id", "title"] },
  checkpoint_goals: { allowed: ["id", "big_goal_id", "title", "description", "completed", "completed_at", "sort_order", "created_at"], required: ["id", "big_goal_id", "title"] },
  daily_systems: { allowed: ["id", "checkpoint_goal_id", "title", "level_a", "level_b", "level_c", "active", "created_at"], required: ["id", "checkpoint_goal_id", "title", "level_a", "level_b", "level_c"] },
  daily_system_logs: { allowed: ["id", "daily_system_id", "log_date", "level_hit", "created_at"], required: ["id", "daily_system_id", "log_date"] },
  anti_goals: { allowed: ["id", "big_goal_id", "title", "created_at"], required: ["id", "big_goal_id", "title"] },
  projects: { allowed: ["id", "name", "description", "goal_id", "created_at"], required: ["id", "name"] },
  notes: { allowed: ["id", "title", "content_markdown", "created_at", "updated_at"], required: ["id", "title", "content_markdown"] },
  check_ins: { allowed: ["id", "type", "date", "content_markdown", "created_at"], required: ["id", "type", "date"] },
  tasks: { allowed: ["id", "title", "notes", "due_date", "due_time", "completed", "completed_at", "created_at", "project_id", "goal_id", "reminder_at", "reminder_sent", "recurrence_rule", "tags", "sort_order", "kanban_status", "recurrence_source_task_id"], required: ["id", "title", "completed"] },
} as const;

export interface ValidatedBackup {
  version: 1 | 2;
  data: Partial<Record<keyof typeof BACKUP_TABLES, Record<string, unknown>[]>>;
}
```

Implement `validateBackup(value: unknown): ValidatedBackup` by checking every rule from Step 1. Reject inherited/non-plain objects with `Object.getPrototypeOf(row) !== Object.prototype`.

- [ ] **Step 3: Run schema tests**

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts
```

Expected: PASS.

- [ ] **Step 4: Write failing transaction/rollback tests**

Update `dataExport.test.ts` to assert the statement sequence starts with `BEGIN IMMEDIATE` and ends with `COMMIT`. Make one insert reject and assert `ROLLBACK` occurs and `COMMIT` does not. Assert invalid data never calls `confirm` and never calls `mockExecute`.

- [ ] **Step 5: Implement validated, atomic restore**

In `dataExport.ts`:

```ts
import { BACKUP_TABLES, validateBackup } from "./backupSchema";
import { formatLocalDateKey } from "./dateTime";
```

Use `formatLocalDateKey()` in the backup filename. Export version 2.

Replace the unchecked parse with:

```ts
const parsed = validateBackup(JSON.parse(await readTextFile(path)));
```

After confirmation, wrap all destructive statements:

```ts
await db.execute("BEGIN IMMEDIATE");
try {
  for (const table of [...INSERT_ORDER].reverse()) {
    await db.execute(`DELETE FROM ${table}`);
  }
  for (const table of INSERT_ORDER) {
    const rows = parsed.data[table] ?? [];
    const allowed = new Set<string>(BACKUP_TABLES[table].allowed);
    for (const row of rows) {
      const columns = Object.keys(row).filter((column) => allowed.has(column));
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
      await db.execute(
        `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
        columns.map((column) => row[column]),
      );
    }
  }
  await db.execute("COMMIT");
} catch (error) {
  await db.execute("ROLLBACK");
  throw error;
}
return true;
```

Remove the generic `IDENTIFIER` regex: schema validation now owns allowed identifiers.

- [ ] **Step 6: Run backup tests and commit**

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
rtk git add src/lib/backupSchema.ts src/lib/backupSchema.test.ts src/lib/dataExport.ts src/lib/dataExport.test.ts
rtk git commit -m "fix: validate and atomically restore backups"
```

Expected: PASS.

### Task 5: Backfill FTS and prove migrations against real SQLite

**Files:**
- Modify: `src-tauri/src/migrations.rs`
- Modify: `src-tauri/src/lib.rs:1`
- Modify: `src-tauri/Cargo.toml`
- Create: `src-tauri/tests/migrations.rs`

- [ ] **Step 1: Expose migrations to integration tests**

Change the first line of `src-tauri/src/lib.rs` from:

```rust
mod migrations;
```

to:

```rust
pub mod migrations;
```

- [ ] **Step 2: Add the real-SQLite test dependency**

Add to `src-tauri/Cargo.toml`:

```toml
[dev-dependencies]
rusqlite = { version = "0.32", features = ["bundled"] }
```

If `[dev-dependencies]` already exists, add only the `rusqlite` line.

- [ ] **Step 3: Write the failing migration integration test**

Create `src-tauri/tests/migrations.rs`:

```rust
use rusqlite::{params, Connection};

fn apply_migrations(connection: &Connection) {
    for migration in aria_lib::migrations::get_migrations() {
        connection.execute_batch(migration.sql).unwrap();
    }
}

#[test]
fn migrations_enable_expected_cascades_when_foreign_keys_are_on() {
    let connection = Connection::open_in_memory().unwrap();
    connection.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    apply_migrations(&connection);
    connection.execute("INSERT INTO missions (id, title) VALUES (1, 'Health')", []).unwrap();
    connection.execute("INSERT INTO big_goals (id, mission_id, title) VALUES (2, 1, 'Move')", []).unwrap();
    connection.execute("INSERT INTO checkpoint_goals (id, big_goal_id, title) VALUES (3, 2, 'Walk')", []).unwrap();
    connection.execute("INSERT INTO daily_systems (id, checkpoint_goal_id, title, level_a, level_b, level_c) VALUES (4, 3, 'Steps', '1k', '5k', '10k')", []).unwrap();
    connection.execute("INSERT INTO daily_system_logs (daily_system_id, log_date) VALUES (4, '2026-07-15')", []).unwrap();
    connection.execute("DELETE FROM checkpoint_goals WHERE id = 3", []).unwrap();
    let count: i64 = connection.query_row("SELECT COUNT(*) FROM daily_system_logs", [], |row| row.get(0)).unwrap();
    assert_eq!(count, 0);
}

#[test]
fn fts_migration_backfills_rows_that_predate_the_index() {
    let connection = Connection::open_in_memory().unwrap();
    let migrations = aria_lib::migrations::get_migrations();
    for migration in migrations.iter().filter(|migration| migration.version <= 2) {
        connection.execute_batch(migration.sql).unwrap();
    }
    connection.execute("INSERT INTO notes (id, title, content_markdown) VALUES (?1, ?2, ?3)", params![1, "Quiet pond", "Rain through a window"]).unwrap();
    for migration in migrations.iter().filter(|migration| migration.version > 2) {
        connection.execute_batch(migration.sql).unwrap();
    }
    let count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM search_index WHERE search_index MATCH 'pond'",
        [],
        |row| row.get(0),
    ).unwrap();
    assert_eq!(count, 1);
}
```

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected: cascade test passes; FTS backfill test FAILS with count 0.

- [ ] **Step 4: Add migration version 6 with a complete FTS rebuild**

Append after version 5:

```rust
Migration {
    version: 6,
    description: "backfill_fts_search_index",
    sql: "
        DELETE FROM search_index;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'task', id, title, notes FROM tasks;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'note', id, title, content_markdown FROM notes;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'project', id, name, description FROM projects;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'goal', id, title, description FROM big_goals;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'checkpoint', id, title, description FROM checkpoint_goals;
        INSERT INTO search_index(entity_type, entity_id, title, content)
          SELECT 'mission', id, title, description FROM missions;
    ",
    kind: MigrationKind::Up,
},
```

- [ ] **Step 5: Run Rust integration tests and commit**

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
rtk git add src-tauri/src/migrations.rs src-tauri/src/lib.rs src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/tests/migrations.rs
rtk git commit -m "fix: enforce database integrity and backfill search"
```

Expected: both integration tests pass. `Cargo.lock` changes only for the declared dev dependency.

### Task 6: Verify Plan 2 as a complete unit

**Files:**
- No production changes expected

- [ ] **Step 1: Run all automated verification**

```powershell
rtk npm run test:run
rtk npm run build
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: every command exits 0. Vitest count exceeds the post-Plan-1 count. Rust includes both new integration tests.

- [ ] **Step 2: Inspect scope**

```powershell
rtk git status --short
rtk git log --oneline -6
```

Expected: six Plan 2 commits or fewer if a task legitimately required no new file; no unrelated files staged or committed.

- [ ] **Step 3: Perform destructive restore testing only against disposable data**

Create a disposable Tauri test profile or make a copy of `%APPDATA%` Aria data before testing. Never test restore against the user's only database copy.

Run:

```powershell
rtk npm run tauri dev
```

Expected manual results:

1. Type a note and immediately switch notes; the first note retains the final characters.
2. Export duplicate note titles; both files exist with unique names.
3. Reimport an Aria export; existing notes update instead of duplicating.
4. Import a deliberately malformed backup; Aria rejects it before confirmation and retains all data.
5. Force one restore insert to fail in a disposable build; the transaction rolls back and retains the pre-restore data.
6. Search finds a row inserted before migration 3 after upgrading through migration 6.

Stop and report any mismatch. Do not proceed to Plan 3 until all six results hold.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute Plan 2 only after Plan 1 passes. Do not start Plan 3 until every Plan 2 manual and automated check passes.
