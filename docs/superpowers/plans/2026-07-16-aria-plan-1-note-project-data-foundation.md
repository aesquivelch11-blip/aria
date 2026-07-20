# Plan 1 — Note–Project Data Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add one optional project link to every note, preserve that link through SQLite, JSON backups, and Markdown import/export, and expose repository queries required by later UI plans.

**Architecture:** Add `notes.project_id` through migration version 8 with `ON DELETE SET NULL`, so deleting a project never deletes a note. Keep the relationship one-to-many: a note has zero or one project; a project has many notes. Extend types, repositories, backup validation, and Markdown frontmatter without changing any UI in this plan.

**Tech Stack:** Tauri v2, Rust migrations, SQLite, TypeScript, Vitest, `@tauri-apps/plugin-sql`, Tauri filesystem/dialog plugins.

## Global Constraints

- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Run every shell command through `rtk`; in command chains prefix every segment separately.
- Preserve all pre-existing worktree changes. Never run `git reset`, `git checkout --`, `git clean`, or broad `git add .`.
- Before editing, run `rtk git status --short` and record the output. Do not stage unrelated files.
- Prerequisite: `src-tauri/src/migrations.rs` must contain migration version 7 named `add_calendar_day_and_all_day`. Stop if absent.
- Use migration version 8 exactly. Do not renumber or rewrite migrations 1–7.
- Do not add packages.
- Do not add note-to-task links or multi-project links.
- `project_id` is optional for backward-compatible callers: omitted input means `null`.
- Project deletion must leave notes intact by setting `notes.project_id` to `NULL`.
- JSON backup format remains version 2. `project_id` is an optional allowed note column, not a newly required column.
- Markdown exports must write `aria-project-id`; old Markdown without that key must still import.

---

## File Map

- Modify `src-tauri/src/migrations.rs` — migration version 8.
- Modify `src-tauri/tests/migrations.rs` — real SQLite foreign-key behavior.
- Modify `src/db/types.ts` — `Note`, `NoteInput`, and `NoteUpdate` contracts.
- Modify `src/db/repositories/notes.ts` — create/update/query project links.
- Modify `src/db/repositories/notes.test.ts` — repository SQL contracts.
- Modify `src/lib/backupSchema.ts` and `src/lib/backupSchema.test.ts` — backup compatibility.
- Modify `src/lib/notesPort.ts` and `src/lib/notesPort.test.ts` — Markdown frontmatter round-trip.
- Read only `src/db/repositories/projects.ts` — reuse `getProjectById`; do not change it.

### Task 1: Add migration 8 and TypeScript note contracts

**Files:**
- Modify: `src-tauri/src/migrations.rs` after migration version 7
- Modify: `src-tauri/tests/migrations.rs`
- Modify: `src/db/types.ts` in the `Note` and input-type sections

**Interfaces:**
- Consumes: existing `projects(id)` table and migration version 7.
- Produces: `notes.project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL`, `Note.project_id`, `NoteInput`, and `NoteUpdate`.

- [ ] **Step 1: Verify prerequisites and dirty-tree safety**

Run:

```powershell
rtk grep 'version: 7' src-tauri/src/migrations.rs
rtk grep 'description: "add_calendar_day_and_all_day"' src-tauri/src/migrations.rs
rtk git status --short
```

Expected: each grep prints one match. Save the status output for comparison before every commit.

- [ ] **Step 2: Write the failing real-SQLite migration test**

Append this test to `src-tauri/tests/migrations.rs`:

```rust
#[test]
fn note_project_link_is_optional_and_project_delete_unlinks_note() {
    let connection = Connection::open_in_memory().unwrap();
    connection.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    apply_migrations(&connection);

    connection
        .execute(
            "INSERT INTO projects (id, name) VALUES (?1, ?2)",
            params![10, "Aria polish"],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO notes (id, title, content_markdown, project_id) VALUES (?1, ?2, ?3, ?4)",
            params![20, "Motion notes", "Body", 10],
        )
        .unwrap();

    connection
        .execute("DELETE FROM projects WHERE id = ?1", params![10])
        .unwrap();

    let project_id: Option<i64> = connection
        .query_row(
            "SELECT project_id FROM notes WHERE id = ?1",
            params![20],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(project_id, None);

    let note_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM notes WHERE id = ?1", params![20], |row| row.get(0))
        .unwrap();
    assert_eq!(note_count, 1);
}
```

- [ ] **Step 3: Run the migration test and verify the intended failure**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations note_project_link_is_optional_and_project_delete_unlinks_note
```

Expected: FAIL with SQLite text containing `no column named project_id`.

- [ ] **Step 4: Add migration version 8**

Insert this `Migration` after version 7 in `src-tauri/src/migrations.rs`:

```rust
Migration {
    version: 8,
    description: "link_notes_to_projects",
    sql: "
        ALTER TABLE notes
        ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_notes_project_id ON notes(project_id);
    ",
    kind: MigrationKind::Up,
},
```

Do not edit migrations 1–7.

- [ ] **Step 5: Extend TypeScript note contracts**

Replace the existing `Note` interface in `src/db/types.ts` with:

```ts
export interface Note {
  id: number;
  title: string;
  content_markdown: string;
  project_id: number | null;
  created_at: string;
  updated_at: string;
}
```

Replace the existing `NoteInput` alias with:

```ts
export type NoteInput = Pick<Note, "title" | "content_markdown"> & {
  project_id?: number | null;
};

export type NoteUpdate = Partial<
  Pick<Note, "title" | "content_markdown" | "project_id">
>;
```

- [ ] **Step 6: Run the migration test**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected: all migration tests PASS, including `note_project_link_is_optional_and_project_delete_unlinks_note`.

- [ ] **Step 7: Run TypeScript build to expose callers needing fixture updates**

Run:

```powershell
rtk npm run build
```

Expected decision logic:

- If build passes, continue.
- If a `Note` test fixture lacks `project_id`, add `project_id: null` only to that fixture.
- If production code constructs a full `Note`, add `project_id: null` there.
- Do not weaken `Note.project_id` to optional; database rows always contain the column after migration 8.

- [ ] **Step 8: Commit migration and type contracts**

Run:

```powershell
rtk git add src-tauri/src/migrations.rs src-tauri/tests/migrations.rs src/db/types.ts
rtk git diff --cached --check
rtk git diff --cached
rtk git commit -m "feat: link notes to projects in storage"
```

Expected: commit contains only the three listed files plus narrowly required `Note` fixture updates discovered in Step 7. If fixtures changed, stage each exact file explicitly.

### Task 2: Extend the notes repository

**Files:**
- Modify: `src/db/repositories/notes.ts`
- Modify: `src/db/repositories/notes.test.ts`

**Interfaces:**
- Consumes: `NoteInput` and `NoteUpdate` from Task 1.
- Produces: `createNote(input)`, `updateNote(id, fields)`, and `getNotesByProject(projectId)` with project-aware SQL.

- [ ] **Step 1: Add failing repository tests**

Change the import in `src/db/repositories/notes.test.ts` to:

```ts
import {
  createNote,
  deleteNote,
  getAllNotes,
  getNoteById,
  getNotesByProject,
  updateNote,
} from "./notes";
```

Append these tests inside `describe("notes repository", ...)`:

```ts
it("createNote writes an optional project id", async () => {
  const { execute } = mockDb();
  execute.mockResolvedValue({ lastInsertId: 42 });

  const id = await createNote({
    title: "Project brief",
    content_markdown: "Body",
    project_id: 9,
  });

  expect(execute).toHaveBeenCalledWith(
    "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
    ["Project brief", "Body", 9],
  );
  expect(id).toBe(42);
});

it("createNote stores null when project id is omitted", async () => {
  const { execute } = mockDb();
  execute.mockResolvedValue({ lastInsertId: 43 });

  await createNote({ title: "Loose note", content_markdown: "Body" });

  expect(execute).toHaveBeenCalledWith(
    "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
    ["Loose note", "Body", null],
  );
});

it("gets notes linked to one project", async () => {
  const { select } = mockDb();
  select.mockResolvedValue([]);

  await getNotesByProject(9);

  expect(select).toHaveBeenCalledWith(
    "SELECT * FROM notes WHERE project_id = $1 ORDER BY updated_at DESC",
    [9],
  );
});

it("updateNote can unlink a project", async () => {
  const { execute } = mockDb();

  await updateNote(7, { project_id: null });

  expect(execute).toHaveBeenCalledWith(
    "UPDATE notes SET project_id = $2, updated_at = datetime('now') WHERE id = $1",
    [7, null],
  );
});
```

- [ ] **Step 2: Run repository tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/notes.test.ts
```

Expected: FAIL because `getNotesByProject` is not exported and `createNote` still uses two columns.

- [ ] **Step 3: Replace the repository implementation**

Replace `src/db/repositories/notes.ts` with:

```ts
import { getDb } from "../index";
import type { Note, NoteInput, NoteUpdate } from "../types";

export async function createNote(input: NoteInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
    [input.title, input.content_markdown, input.project_id ?? null],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getNoteById(id: number): Promise<Note | null> {
  const db = await getDb();
  const rows = await db.select<Note[]>("SELECT * FROM notes WHERE id = $1", [id]);
  return rows[0] ?? null;
}

export async function getAllNotes(): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>("SELECT * FROM notes ORDER BY updated_at DESC");
}

export async function getRecentNotes(limit: number = 3): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>("SELECT * FROM notes ORDER BY updated_at DESC LIMIT $1", [limit]);
}

export async function getNotesByProject(projectId: number): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes WHERE project_id = $1 ORDER BY updated_at DESC",
    [projectId],
  );
}

export async function updateNote(id: number, fields: NoteUpdate): Promise<void> {
  const db = await getDb();
  const entries = Object.entries(fields);
  if (entries.length === 0) return;
  const setClause = entries
    .map(([key], index) => `${key} = $${index + 2}`)
    .join(", ");
  await db.execute(
    `UPDATE notes SET ${setClause}, updated_at = datetime('now') WHERE id = $1`,
    [id, ...entries.map(([, value]) => value)],
  );
}

export async function deleteNote(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM notes WHERE id = $1", [id]);
}

export async function searchNotes(query: string): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes WHERE title LIKE $1 OR content_markdown LIKE $1 ORDER BY updated_at DESC",
    [`%${query}%`],
  );
}
```

- [ ] **Step 4: Run repository tests**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/notes.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit repository changes**

Run:

```powershell
rtk git add src/db/repositories/notes.ts src/db/repositories/notes.test.ts
rtk git diff --cached --check
rtk git commit -m "feat: query notes by project"
```

### Task 3: Preserve project links in JSON backups

**Files:**
- Modify: `src/lib/backupSchema.ts`
- Modify: `src/lib/backupSchema.test.ts`
- Modify: `src/lib/dataExport.ts`
- Modify: `src/lib/dataExport.test.ts`

**Interfaces:**
- Consumes: `notes.project_id` from Task 1.
- Produces: version-2 backups accepting optional `project_id`, preserving valid links, and converting a missing-project reference to `null`; version-1 and existing version-2 backups remain valid.

- [ ] **Step 1: Add backup compatibility tests**

Append to `src/lib/backupSchema.test.ts`:

```ts
it("accepts a version-2 note project link", () => {
  const result = validateBackup({
    version: 2,
    data: {
      notes: [
        {
          id: 1,
          title: "Brief",
          content_markdown: "Body",
          project_id: 8,
        },
      ],
    },
  });

  expect(result.data.notes?.[0].project_id).toBe(8);
});

it("keeps project_id optional for old note backups", () => {
  const result = validateBackup({
    version: 1,
    data: {
      notes: [{ id: 1, title: "Old", content_markdown: "Body" }],
    },
  });

  expect(result.data.notes).toHaveLength(1);
});
```

Append these tests inside `describe("importAllData", ...)` in `src/lib/dataExport.test.ts`:

```ts
it("restores a valid note project link", async () => {
  mocks.readTextFile.mockResolvedValue(JSON.stringify({
    version: 2,
    data: {
      projects: [
        { id: 9, name: "Aria polish", description: "", goal_id: null },
      ],
      notes: [
        { id: 1, title: "Brief", content_markdown: "Body", project_id: 9 },
      ],
    },
  }));

  await importAllData();

  expect(mockExecute).toHaveBeenCalledWith(
    "INSERT INTO notes (id, title, content_markdown, project_id) VALUES ($1, $2, $3, $4)",
    [1, "Brief", "Body", 9],
  );
});

it("unlinks a restored note when its project is absent", async () => {
  mocks.readTextFile.mockResolvedValue(JSON.stringify({
    version: 2,
    data: {
      projects: [],
      notes: [
        { id: 1, title: "Orphaned", content_markdown: "Body", project_id: 999 },
      ],
    },
  }));

  await importAllData();

  expect(mockExecute).toHaveBeenCalledWith(
    "INSERT INTO notes (id, title, content_markdown, project_id) VALUES ($1, $2, $3, $4)",
    [1, "Orphaned", "Body", null],
  );
});
```

- [ ] **Step 2: Run and verify the unknown-column failure**

Run:

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
```

Expected: the schema test and both restore tests FAIL with `unknown column "project_id" in "notes"`; the old-backup test passes.

- [ ] **Step 3: Allow the optional column**

In `src/lib/backupSchema.ts`, replace the `notes` entry with:

```ts
notes: {
  allowed: ["id", "title", "content_markdown", "project_id", "created_at", "updated_at"],
  required: ["id", "title", "content_markdown"],
},
```

Do not add `project_id` to `required`.

- [ ] **Step 4: Verify schema acceptance and expose missing-project normalization**

Run:

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
```

Expected: `backupSchema.test.ts` passes. In `dataExport.test.ts`, the valid link test passes and the missing-project test FAILS because the insert still receives `999` instead of `null`.

- [ ] **Step 5: Normalize missing note projects during restore**

In `src/lib/dataExport.ts`, add immediately after `const parsed = validateBackup(raw);`:

```ts
const validProjectIds = new Set(
  (parsed.data.projects ?? [])
    .map((project) => project.id)
    .filter((id): id is number => typeof id === "number"),
);
```

Inside the insert loop, replace the direct `columns.map((column) => row[column])` argument with:

```ts
columns.map((column) => {
  const value = row[column];
  if (
    table === "notes" &&
    column === "project_id" &&
    typeof value === "number" &&
    !validProjectIds.has(value)
  ) {
    return null;
  }
  return value;
}),
```

Do not remove the foreign key or disable `PRAGMA foreign_keys`; normalization is only for a note whose referenced project is absent from the validated backup.

- [ ] **Step 6: Run backup tests**

Run:

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
```

Expected: both listed test files PASS, including valid-link preservation and missing-link normalization.

- [ ] **Step 7: Commit backup changes**

Run:

```powershell
rtk git add src/lib/backupSchema.ts src/lib/backupSchema.test.ts src/lib/dataExport.ts src/lib/dataExport.test.ts
rtk git diff --cached --check
rtk git commit -m "feat: preserve note project links in backups"
```

### Task 4: Round-trip project identity through Markdown files

**Files:**
- Modify: `src/lib/notesPort.ts`
- Modify: `src/lib/notesPort.test.ts`

**Interfaces:**
- Consumes: `notesRepo.createNote`, `notesRepo.updateNote`, and `projectsRepo.getProjectById`.
- Produces: `ParsedNoteFrontmatter` with `ariaProjectId: number | null | undefined`.

- [ ] **Step 1: Extend mocks and add failing tests**

Add this mock near the existing notes repository mock in `src/lib/notesPort.test.ts`:

```ts
vi.mock("../db/repositories/projects", () => ({
  getProjectById: vi.fn(),
}));
```

Add this import:

```ts
import * as projectsRepo from "../db/repositories/projects";
```

Update every full `Note` fixture in this test file to include `project_id: null` unless that test explicitly uses another value.

Append these tests:

```ts
it("parses a numeric and null aria-project-id", () => {
  expect(
    parseFrontmatter("---\ntitle: Linked\naria-id: 7\naria-project-id: 9\n---\nBody"),
  ).toMatchObject({ ariaProjectId: 9 });
  expect(
    parseFrontmatter("---\ntitle: Loose\naria-id: 8\naria-project-id: null\n---\nBody"),
  ).toMatchObject({ ariaProjectId: null });
});

it("distinguishes old frontmatter with no project field", () => {
  expect(parseFrontmatter("---\ntitle: Old\naria-id: 7\n---\nBody").ariaProjectId)
    .toBeUndefined();
});

it("exports aria-project-id for linked and unlinked notes", async () => {
  vi.mocked(open).mockResolvedValue("/export");
  vi.mocked(notesRepo.getAllNotes).mockResolvedValue([
    {
      id: 1,
      title: "Linked",
      content_markdown: "A",
      project_id: 9,
      created_at: "",
      updated_at: "",
    },
    {
      id: 2,
      title: "Loose",
      content_markdown: "B",
      project_id: null,
      created_at: "",
      updated_at: "",
    },
  ]);

  await exportNotesToFolder();

  expect(writeTextFile).toHaveBeenCalledWith(
    "/export/Linked.md",
    expect.stringContaining("aria-project-id: 9"),
  );
  expect(writeTextFile).toHaveBeenCalledWith(
    "/export/Loose.md",
    expect.stringContaining("aria-project-id: null"),
  );
});

it("restores a valid project link during import", async () => {
  vi.mocked(open).mockResolvedValue("/import");
  vi.mocked(readDir).mockResolvedValue([{ isFile: true, name: "note.md" }] as never);
  vi.mocked(readTextFile).mockResolvedValue(
    "---\ntitle: Linked\naria-id: 7\naria-project-id: 9\n---\nBody",
  );
  vi.mocked(notesRepo.getNoteById).mockResolvedValue({
    id: 7,
    title: "Linked",
    content_markdown: "Old body",
    project_id: null,
    created_at: "2026-07-15T00:00:00Z",
    updated_at: "2026-07-15T00:00:00Z",
  });
  vi.mocked(projectsRepo.getProjectById).mockResolvedValue({
    id: 9,
    name: "Aria polish",
    description: "",
    goal_id: null,
    created_at: "2026-07-15T00:00:00Z",
  });

  await importNotesFromFolder();

  expect(notesRepo.updateNote).toHaveBeenCalledWith(7, {
    title: "Linked",
    content_markdown: "Body",
    project_id: 9,
  });
});

it("clears a missing project instead of creating a broken foreign key", async () => {
  vi.mocked(open).mockResolvedValue("/import");
  vi.mocked(readDir).mockResolvedValue([{ isFile: true, name: "note.md" }] as never);
  vi.mocked(readTextFile).mockResolvedValue(
    "---\ntitle: Missing\naria-id: 7\naria-project-id: 999\n---\nBody",
  );
  vi.mocked(notesRepo.getNoteById).mockResolvedValue({
    id: 7,
    title: "Missing",
    content_markdown: "Old body",
    project_id: 9,
    created_at: "2026-07-15T00:00:00Z",
    updated_at: "2026-07-15T00:00:00Z",
  });
  vi.mocked(projectsRepo.getProjectById).mockResolvedValue(null);

  await importNotesFromFolder();

  expect(notesRepo.updateNote).toHaveBeenCalledWith(7, {
    title: "Missing",
    content_markdown: "Body",
    project_id: null,
  });
});
```

- [ ] **Step 2: Run and verify failures**

Run:

```powershell
rtk npm run test:run -- src/lib/notesPort.test.ts
```

Expected: FAIL because `ariaProjectId` is absent and exported Markdown lacks `aria-project-id`.

- [ ] **Step 3: Add the parsed frontmatter contract**

In `src/lib/notesPort.ts`, add:

```ts
import { getProjectById } from "../db/repositories/projects";
import type { NoteUpdate } from "../db/types";

export interface ParsedNoteFrontmatter {
  title: string;
  body: string;
  ariaId: number | null;
  ariaProjectId: number | null | undefined;
}
```

Replace `parseFrontmatter` with:

```ts
export function parseFrontmatter(content: string): ParsedNoteFrontmatter {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      title: "",
      body: content,
      ariaId: null,
      ariaProjectId: undefined,
    };
  }
  const title = match[1].match(/^title:\s*(.+)$/m)?.[1].trim() ?? "";
  const rawId = match[1].match(/^aria-id:\s*(\d+)$/m)?.[1];
  const projectMatch = match[1].match(/^aria-project-id:\s*(\d+|null)$/m)?.[1];
  return {
    title,
    body: match[2],
    ariaId: rawId ? Number(rawId) : null,
    ariaProjectId:
      projectMatch === undefined
        ? undefined
        : projectMatch === "null"
          ? null
          : Number(projectMatch),
  };
}
```

- [ ] **Step 4: Write project identity during export**

Inside `exportNotesToFolder`, replace the `content` assignment with:

```ts
const content = `---
title: ${note.title || "Untitled"}
aria-id: ${note.id}
aria-project-id: ${note.project_id ?? "null"}
created: ${note.created_at}
updated: ${note.updated_at}
---

${note.content_markdown}`;
```

- [ ] **Step 5: Restore only valid project identity during import**

Inside `importNotesFromFolder`, replace the existing create/update branch with:

```ts
const existing = parsed.ariaId !== null
  ? await getNoteById(parsed.ariaId)
  : null;
let resolvedProjectId: number | null | undefined = parsed.ariaProjectId;
if (typeof resolvedProjectId === "number") {
  resolvedProjectId = await getProjectById(resolvedProjectId)
    ? resolvedProjectId
    : null;
}

if (existing) {
  const fields: NoteUpdate = {
    title,
    content_markdown: parsed.body,
  };
  if (resolvedProjectId !== undefined) {
    fields.project_id = resolvedProjectId;
  }
  await updateNote(existing.id, fields);
} else {
  await createNote({
    title,
    content_markdown: parsed.body,
    project_id: resolvedProjectId ?? null,
  });
}
```

This decision logic is required:

- Old file with no `aria-project-id` + existing note: preserve the existing project link.
- New export with `aria-project-id: null`: clear the link.
- Numeric ID that exists: restore the link.
- Numeric ID that does not exist: store `null`; never violate the foreign key.

- [ ] **Step 6: Update existing frontmatter expectations**

Every exact-object expectation for `parseFrontmatter` must include `ariaProjectId`. For example, change the CRLF expectation to:

```ts
expect(result).toEqual({
  title: "Windows Note",
  body: "\r\nBody",
  ariaId: 7,
  ariaProjectId: undefined,
});
```

In the existing `creates new note when aria-id is absent` test, replace the repository expectation with:

```ts
expect(notesRepo.createNote).toHaveBeenCalledWith({
  title: "Fresh",
  content_markdown: "\nBrand new body",
  project_id: null,
});
```

Do not replace exact assertions with broad `expect.anything()`.

- [ ] **Step 7: Run Markdown port tests**

Run:

```powershell
rtk npm run test:run -- src/lib/notesPort.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit Markdown portability changes**

Run:

```powershell
rtk git add src/lib/notesPort.ts src/lib/notesPort.test.ts
rtk git diff --cached --check
rtk git commit -m "feat: round-trip note project links"
```

### Task 5: Plan 1 final verification

**Files:**
- Verify only

**Interfaces:**
- Consumes: all Task 1–4 outputs.
- Produces: green data-layer baseline for Plan 2.

- [ ] **Step 1: Run focused JavaScript tests**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/notes.test.ts src/lib/backupSchema.test.ts src/lib/dataExport.test.ts src/lib/notesPort.test.ts
```

Expected: all listed test files PASS.

- [ ] **Step 2: Run Rust migration tests**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected: all migration tests PASS.

- [ ] **Step 3: Run full build and suite**

Run:

```powershell
rtk npm run build
rtk npm run test:run
```

Expected: both commands exit 0. Fix only failures directly caused by `Note.project_id`, migration 8, or updated mocks. Do not repair unrelated pre-existing failures inside this plan.

- [ ] **Step 4: Audit schema and forbidden scope**

Run:

```powershell
rtk grep 'version: 8' src-tauri/src/migrations.rs
rtk grep 'idx_notes_project_id' src-tauri/src/migrations.rs
rtk grep 'task_id' src/db/repositories/notes.ts src/db/types.ts
rtk git status --short
```

Expected:

- First two greps print one match each.
- `task_id` grep prints no note-link implementation matches and may exit 1; that is expected.
- Original unrelated dirty files remain untouched.

- [ ] **Step 5: Record Plan 1 completion**

Run:

```powershell
rtk git log --oneline -4
```

Expected: four Plan 1 commits appear in order:

1. `feat: link notes to projects in storage`
2. `feat: query notes by project`
3. `feat: preserve note project links in backups`
4. `feat: round-trip note project links`

Do not create an empty verification commit.
