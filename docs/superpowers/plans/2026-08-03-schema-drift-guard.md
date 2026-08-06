# Schema Drift Guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop backup/restore from silently disagreeing with the real SQLite schema, and fix the two live disagreements that already exist.

**Architecture:** The migrations in `src-tauri/src/migrations.rs` are the only source of truth for the schema. A new Vitest test replays those migrations into a real in-memory SQLite database (Node 24's built-in `node:sqlite`), reads `PRAGMA table_info` for every table, and asserts that `BACKUP_TABLES` in `src/lib/backupSchema.ts` and `TABLES`/`INSERT_ORDER` in `src/lib/dataExport.ts` cover every table and column except an explicit, reasoned exclusion list. No new production abstraction, no new dependency, no seam under the repositories — the test is the deliverable.

**Tech Stack:** TypeScript, Vitest 2, `node:sqlite` (Node built-in, no install), existing `src/lib/backupSchema.ts` and `src/lib/dataExport.ts`.

## Global Constraints

- Prefix every terminal command with `rtk` (per `GUARDRAILS.md`). `rtk` compresses `git diff` output — use `rtk proxy git diff …` when you need a raw diff.
- Do not modify files outside the ones named in each task's **Files** block.
- Stop and report immediately if any step's actual output does not match its **Expected** output.
- **The test suite is already red on this branch.** Baseline is 9 failing test files / 10 failing tests. Completion criterion for every task is "no *new* failures against that baseline", never "the suite is green".
- Never pipe `npm run check` through `tail` — you get `tail`'s exit code, not npm's.
- Node must be v24 (`rtk node --version`). `node:sqlite` needs no experimental flag on this version.
- Backup file format stays at `version: 2`. Restore reads missing tables as `[]` (`parsed.data[table] ?? []`), so adding a table is backward compatible with existing v2 backups. Do not bump the version.

---

## Background: the two live bugs

These were confirmed by replaying the migrations and diffing against `BACKUP_TABLES`. They are not hypothetical.

**Bug 1 — every backup taken today is un-restorable.**
Migration 16 added `habits.paused_until`. `BACKUP_TABLES.habits.allowed` was never updated. `exportAllData` does `SELECT * FROM habits`, so the exported JSON *contains* `paused_until`. On restore, `validateBackup` walks each row's keys and throws on any key not in `allowed`:

```
Invalid Aria backup: unknown column "paused_until" in "habits"
```

So the restore path rejects the app's own backups.

**Bug 2 — habit skips are silently dropped.**
Migration 15 added `habit_skips (habit_id, skip_date, created_at)`, written by `skipHabit`/`unskipHabit` in `src/db/repositories/habits.ts:122` and `:130`. The table is in neither `TABLES` nor `BACKUP_TABLES`, so it is never exported and never restored. A user restoring a backup loses every "skip this day" they recorded, with no error.

**Tables deliberately NOT backed up** (the test must encode these with reasons, so a future reader does not "fix" them):

| Table | Reason |
|---|---|
| `calendar_events_cache` | Re-fetchable Google Calendar cache, not user data. Already documented at `src/lib/dataExport.ts:7`. |
| `calendar_sync_state` | Sync bookkeeping (`date_key`, `synced_at`). Re-derived on next sync. |
| `calendar_sync_coverage` | Sync bookkeeping (window coverage). Re-derived on next sync. |
| `search_index` | FTS5 virtual table, rebuilt by triggers on insert. |
| `search_index_config`, `search_index_content`, `search_index_data`, `search_index_docsize`, `search_index_idx` | FTS5 shadow tables owned by `search_index`. |

---

## File Structure

- **Create** `src/lib/schemaDrift.test.ts` — the whole guard. Replays migrations, reads live columns, asserts coverage. Nothing else imports it.
- **Modify** `src/db/types.ts` — add `habit_skips` to `BackupTableName` and `BackupRowByTable`.
- **Modify** `src/lib/backupSchema.ts` — add `paused_until` to `habits.allowed`; add the `habit_skips` entry; add `habit_skips` validation to `validateBackup`.
- **Modify** `src/lib/dataExport.ts` — add `habit_skips` to `TABLES` and `INSERT_ORDER`.

Task order is deliberate: Task 1 writes the guard and watches it go red on the real bugs, Tasks 2–3 make it green.

---

### Task 1: The drift guard test

**Files:**
- Create: `src/lib/schemaDrift.test.ts`

**Interfaces:**
- Consumes: `BACKUP_TABLES` (named export, `src/lib/backupSchema.ts:9`), `TABLES` and `INSERT_ORDER` (currently **module-private** in `src/lib/dataExport.ts:8` and `:60` — this task exports them).
- Produces: nothing importable. The test file is a leaf.

- [ ] **Step 1: Export the two constants the test needs to read**

They are currently `const`, not `export const`. Two one-word edits in `src/lib/dataExport.ts`.

At `src/lib/dataExport.ts:8`, change:

```ts
const TABLES = [
```

to:

```ts
export const TABLES = [
```

At `src/lib/dataExport.ts:60`, change:

```ts
const INSERT_ORDER = [
```

to:

```ts
export const INSERT_ORDER = [
```

- [ ] **Step 2: Write the failing test**

Create `src/lib/schemaDrift.test.ts` with exactly this content:

```ts
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BACKUP_TABLES } from "./backupSchema";
import { INSERT_ORDER, TABLES } from "./dataExport";

/**
 * Tables that exist in SQLite but are deliberately absent from backups.
 * Every entry needs a reason. If you are here because the test failed and you
 * want to make it pass by adding a table to this list, stop and ask whether the
 * table holds user data. If it does, it belongs in BACKUP_TABLES instead.
 */
const EXCLUDED_TABLES: Record<string, string> = {
  calendar_events_cache: "re-fetchable Google Calendar cache, not user data",
  calendar_sync_state: "sync bookkeeping, re-derived on the next sync",
  calendar_sync_coverage: "sync bookkeeping, re-derived on the next sync",
  search_index: "FTS5 virtual table, repopulated by triggers",
  search_index_config: "FTS5 shadow table owned by search_index",
  search_index_content: "FTS5 shadow table owned by search_index",
  search_index_data: "FTS5 shadow table owned by search_index",
  search_index_docsize: "FTS5 shadow table owned by search_index",
  search_index_idx: "FTS5 shadow table owned by search_index",
};

const MIGRATIONS_PATH = fileURLToPath(
  new URL("../../src-tauri/src/migrations.rs", import.meta.url),
);

/**
 * Pulls every `sql:` literal out of migrations.rs, in declaration order.
 * Handles both plain `"…"` and raw `r#"…"#` forms. migrations.rs contains no
 * escaped quotes, so a non-greedy match to the closing delimiter is exact.
 */
function extractMigrationSql(source: string): string[] {
  const pattern = /sql:\s*(?:r#"([\s\S]*?)"#|"([\s\S]*?)")/g;
  const statements: string[] = [];
  let match: RegExpExecArray | null = pattern.exec(source);
  while (match !== null) {
    statements.push(match[1] ?? match[2]);
    match = pattern.exec(source);
  }
  return statements;
}

/** Replays the migrations into a fresh in-memory DB and reads the real schema. */
function liveSchema(): Map<string, string[]> {
  const source = readFileSync(MIGRATIONS_PATH, "utf8");
  const statements = extractMigrationSql(source);
  const db = new DatabaseSync(":memory:");
  try {
    for (const statement of statements) db.exec(statement);
    const names = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as { name: string }[];
    const schema = new Map<string, string[]>();
    for (const { name } of names) {
      const columns = db.prepare(`PRAGMA table_info(${name})`).all() as {
        name: string;
      }[];
      schema.set(
        name,
        columns.map((column) => column.name),
      );
    }
    return schema;
  } finally {
    db.close();
  }
}

describe("schema drift", () => {
  const schema = liveSchema();

  it("replays every migration in migrations.rs", () => {
    const source = readFileSync(MIGRATIONS_PATH, "utf8");
    // One `sql:` literal per Migration struct. If these diverge, the regex
    // stopped matching a literal form and the whole guard is silently partial.
    const declared = source.match(/\bversion:\s*\d+/g)?.length ?? 0;
    expect(extractMigrationSql(source)).toHaveLength(declared);
    expect(schema.size).toBeGreaterThan(0);
  });

  it("backs up every table that is not explicitly excluded", () => {
    const unhandled = [...schema.keys()].filter(
      (table) => !(table in BACKUP_TABLES) && !(table in EXCLUDED_TABLES),
    );
    expect(unhandled).toEqual([]);
  });

  it("declares no backup table that SQLite does not have", () => {
    const phantom = Object.keys(BACKUP_TABLES).filter(
      (table) => !schema.has(table),
    );
    expect(phantom).toEqual([]);
  });

  it("allows every column of every backed-up table", () => {
    const drift: string[] = [];
    for (const [table, definition] of Object.entries(BACKUP_TABLES)) {
      const live = schema.get(table);
      if (live === undefined) continue;
      const allowed = new Set<string>(definition.allowed as readonly string[]);
      for (const column of live) {
        if (!allowed.has(column)) drift.push(`${table}.${column}`);
      }
    }
    expect(drift).toEqual([]);
  });

  it("allows no column that SQLite does not have", () => {
    const phantom: string[] = [];
    for (const [table, definition] of Object.entries(BACKUP_TABLES)) {
      const live = schema.get(table);
      if (live === undefined) continue;
      for (const column of definition.allowed as readonly string[]) {
        if (!live.includes(column)) phantom.push(`${table}.${column}`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it("requires only columns that exist", () => {
    const phantom: string[] = [];
    for (const [table, definition] of Object.entries(BACKUP_TABLES)) {
      const live = schema.get(table);
      if (live === undefined) continue;
      for (const column of definition.required as readonly string[]) {
        if (!live.includes(column)) phantom.push(`${table}.${column}`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it("exports and restores exactly the tables BACKUP_TABLES declares", () => {
    const declared = Object.keys(BACKUP_TABLES).sort();
    expect([...TABLES].sort()).toEqual(declared);
    expect([...INSERT_ORDER].sort()).toEqual(declared);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails on the real bugs**

Run: `rtk npx vitest run src/lib/schemaDrift.test.ts`

Expected: FAIL. Exactly three failing assertions, and nothing else:

1. `backs up every table that is not explicitly excluded` — received `[ 'habit_skips' ]`, expected `[]`.
2. `allows every column of every backed-up table` — received `[ 'habits.paused_until' ]`, expected `[]`.
3. `exports and restores exactly the tables BACKUP_TABLES declares` — passes at this point (both lists match `BACKUP_TABLES`); it will start failing only if Task 2 and Task 3 get out of sync.

The other four assertions must PASS. If `replays every migration in migrations.rs` fails, the extraction regex is broken — stop and report, do not continue to Task 2.

- [ ] **Step 4: Commit the failing guard**

Committing red here is intentional: the next two commits are the fixes it demands, and the pair reads as a bug report followed by its fix.

```bash
rtk git add src/lib/schemaDrift.test.ts src/lib/dataExport.ts
rtk git commit -m "test(backup): guard backup schema against migrations.rs drift

Replays every migration into an in-memory SQLite database and compares
PRAGMA table_info against BACKUP_TABLES, TABLES and INSERT_ORDER.

Currently red on two real defects: habits.paused_until is missing from
BACKUP_TABLES (so validateBackup rejects the app's own backups) and
habit_skips is not exported at all (so skips are lost on restore)."
```

---

### Task 2: Allow `habits.paused_until`

**Files:**
- Modify: `src/lib/backupSchema.ts:108-119`
- Test: `src/lib/schemaDrift.test.ts` (from Task 1), `src/lib/backupSchema.test.ts`

**Interfaces:**
- Consumes: `BACKUP_TABLES` from Task 1's assertions.
- Produces: `BACKUP_TABLES.habits.allowed` gains `"paused_until"`. Nothing else changes shape.

- [ ] **Step 1: Write the failing round-trip test**

Append to `src/lib/backupSchema.test.ts`:

```ts
it("accepts a habit row carrying paused_until", () => {
  const backup = {
    version: 2,
    data: {
      habits: [
        {
          id: 1,
          title: "Read",
          description: "",
          schedule_type: "fixed",
          schedule_config: '{"days":[1,2,3,4,5]}',
          created_at: "2026-07-01T09:00:00.000Z",
          active: 1,
          paused_until: "2026-08-15",
        },
      ],
    },
  };
  expect(() => validateBackup(backup)).not.toThrow();
});
```

If `validateBackup` is not already imported at the top of that file, add it to the existing import from `./backupSchema`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk npx vitest run src/lib/backupSchema.test.ts -t "paused_until"`

Expected: FAIL with `Invalid Aria backup: unknown column "paused_until" in "habits"`.

- [ ] **Step 3: Add the column to the allowlist**

In `src/lib/backupSchema.ts`, replace the `habits` entry:

```ts
  habits: {
    allowed: [
      "id",
      "title",
      "description",
      "schedule_type",
      "schedule_config",
      "created_at",
      "active",
    ],
    required: ["id", "title", "schedule_type", "schedule_config"],
  },
```

with:

```ts
  habits: {
    allowed: [
      "id",
      "title",
      "description",
      "schedule_type",
      "schedule_config",
      "created_at",
      "active",
      "paused_until",
    ],
    required: ["id", "title", "schedule_type", "schedule_config"],
  },
```

`paused_until` stays out of `required`: it is nullable and absent from every backup written before migration 16.

No further validation is needed. `paused_until` is a `YYYY-MM-DD` string or null, and adding a strict check would reject nothing a `SELECT *` export can produce.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/lib/backupSchema.test.ts src/lib/schemaDrift.test.ts`

Expected: `backupSchema.test.ts` fully PASS. In `schemaDrift.test.ts`, `allows every column of every backed-up table` now PASSES; `backs up every table that is not explicitly excluded` still FAILS with `[ 'habit_skips' ]` — that is Task 3.

- [ ] **Step 5: Commit**

```bash
rtk git add src/lib/backupSchema.ts src/lib/backupSchema.test.ts
rtk git commit -m "fix(backup): allow habits.paused_until in restored backups

Migration 16 added the column and exportAllData writes it via SELECT *,
but validateBackup rejected it as unknown, so every backup taken since
that migration failed to restore."
```

---

### Task 3: Back up `habit_skips`

**Files:**
- Modify: `src/db/types.ts:421-460`
- Modify: `src/lib/backupSchema.ts:120-123` (new entry) and the `switch (tableName)` block around `:422-430`, plus the cross-row reference section around `:587-595`
- Modify: `src/lib/dataExport.ts:8-28` and `:60-80`
- Test: `src/lib/schemaDrift.test.ts`, `src/lib/backupSchema.test.ts`

**Interfaces:**
- Consumes: `HabitSkip` (already declared at `src/db/types.ts:115`, shape `{ habit_id: number; skip_date: string; created_at: string }`), `BACKUP_TABLES`, `TABLES`, `INSERT_ORDER`.
- Produces: `BackupTableName` gains `"habit_skips"`; `BackupRowByTable` gains `habit_skips: Partial<HabitSkip>`; `BACKUP_TABLES.habit_skips = { allowed: ["habit_id","skip_date","created_at"], required: ["habit_id","skip_date"] }`.

Note the table has **no `id` column** — its primary key is the composite `(habit_id, skip_date)`. `validateBackup`'s common checks are already guarded by `has(rowObj, "id")`, so no `id` handling is needed.

- [ ] **Step 1: Write the failing validation tests**

Append to `src/lib/backupSchema.test.ts`:

```ts
const habitFixture = {
  id: 3,
  title: "Read",
  schedule_type: "fixed",
  schedule_config: '{"days":[1]}',
};

it("accepts habit_skips rows that reference a habit in the backup", () => {
  const backup = {
    version: 2,
    data: {
      habits: [habitFixture],
      habit_skips: [
        {
          habit_id: 3,
          skip_date: "2026-07-04",
          created_at: "2026-07-04T08:00:00.000Z",
        },
      ],
    },
  };
  expect(() => validateBackup(backup)).not.toThrow();
});

it("rejects a habit_skip that references a missing habit", () => {
  const backup = {
    version: 2,
    data: {
      habits: [habitFixture],
      habit_skips: [{ habit_id: 99, skip_date: "2026-07-04" }],
    },
  };
  expect(() => validateBackup(backup)).toThrow(
    /habit_skips\[0\]\.habit_id references missing habits id 99/,
  );
});

it("rejects a habit_skip with a malformed skip_date", () => {
  const backup = {
    version: 2,
    data: {
      habits: [habitFixture],
      habit_skips: [{ habit_id: 3, skip_date: "04-07-2026" }],
    },
  };
  expect(() => validateBackup(backup)).toThrow(
    /habit_skips\[0\]\.skip_date must be YYYY-MM-DD/,
  );
});

it("rejects duplicate (habit_id, skip_date) pairs", () => {
  const backup = {
    version: 2,
    data: {
      habits: [habitFixture],
      habit_skips: [
        { habit_id: 3, skip_date: "2026-07-04" },
        { habit_id: 3, skip_date: "2026-07-04" },
      ],
    },
  };
  expect(() => validateBackup(backup)).toThrow(
    /habit_skips\[1\]\.\(habit_id, skip_date\) is used more than once/,
  );
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `rtk npx vitest run src/lib/backupSchema.test.ts -t "habit_skip"`

Expected: all four FAIL with `Invalid Aria backup: unknown table "habit_skips"`.

- [ ] **Step 3: Declare the table in the type layer**

In `src/db/types.ts`, in `BackupTableName` (starts at `:421`), add the member after `"habit_logs"`:

```ts
  | "habit_logs"
  | "habit_skips"
  | "calendar_entries"
```

In `BackupRowByTable` (starts at `:446`), add the row type after the `habit_logs` line:

```ts
  habit_logs: Partial<HabitLog>;
  habit_skips: Partial<HabitSkip>;
```

`HabitSkip` is declared in the same file at `:115`, so no import change is needed. Verify it is exported alongside the other row types in whatever export list `BackupRowByTable`'s neighbours use — if `HabitLog` needs no special handling, neither does `HabitSkip`.

- [ ] **Step 4: Add the manifest entry**

In `src/lib/backupSchema.ts`, insert directly after the `habit_logs` entry (which ends at `:123`):

```ts
  habit_skips: {
    allowed: ["habit_id", "skip_date", "created_at"],
    required: ["habit_id", "skip_date"],
  },
```

- [ ] **Step 5: Add the per-row validation**

In `validateBackup`'s `switch (tableName)` block, insert a new case directly after the existing `case "habit_logs":` block (which ends with its `break;` around `:429`):

```ts
        case "habit_skips": {
          if (has(rowObj, "habit_id"))
            id(rowObj.habit_id, `${prefix}.habit_id`);
          if (has(rowObj, "skip_date"))
            dateKey(rowObj.skip_date, `${prefix}.skip_date`);
          break;
        }
```

- [ ] **Step 6: Add the foreign-key and duplicate checks**

In the "Required FK checks" section, directly after the existing `habit_logs` loop (around `:587-595`), add:

```ts
  for (const [i, row] of (rawData.habit_skips ?? []).entries()) {
    requiredFK(
      row.habit_id as number,
      habitIds,
      `habit_skips[${i}].habit_id`,
      "habits",
    );
  }
```

Unlike the neighbouring loops this is not wrapped in `if (typeof row.id === "number")` — `habit_skips` has no `id` column, so that guard would skip every row.

In the "Duplicate tracking" section, directly after the existing `seenHabitPairs` loop (which ends around `:657`), add:

```ts
  const seenSkipPairs = new Set<string>();
  for (const [i, row] of (rawData.habit_skips ?? []).entries()) {
    if (
      typeof row.habit_id === "number" &&
      typeof row.skip_date === "string"
    ) {
      const pair = `${row.habit_id}:${row.skip_date}`;
      if (seenSkipPairs.has(pair))
        fail(
          `habit_skips[${i}].(habit_id, skip_date) is used more than once`,
        );
      seenSkipPairs.add(pair);
    }
  }
```

- [ ] **Step 7: Export and restore the table**

In `src/lib/dataExport.ts`, add `"habit_skips"` to `TABLES` directly after `"habit_logs"`:

```ts
  "habit_logs",
  "habit_skips",
  "calendar_entries",
```

And to `INSERT_ORDER`, also directly after `"habit_logs"`:

```ts
  "habit_logs",
  "habit_skips",
  "calendar_entries",
```

Position matters in `INSERT_ORDER`: it is parents-before-children, and `habit_skips.habit_id` references `habits(id)`, which sits earlier in the list. Deletes run over the reversed list, so children are removed first automatically.

- [ ] **Step 8: Run the full affected suite to verify it passes**

Run: `rtk npx vitest run src/lib/schemaDrift.test.ts src/lib/backupSchema.test.ts src/lib/dataExport.test.ts`

Expected: all three files PASS, including all seven `schema drift` assertions.

- [ ] **Step 9: Typecheck**

Run: `rtk npx tsc --noEmit`

Expected: exit code 0, no output. `BackupData` is `Partial<…>`, so no existing consumer is forced to supply `habit_skips`.

- [ ] **Step 10: Commit**

```bash
rtk git add src/db/types.ts src/lib/backupSchema.ts src/lib/backupSchema.test.ts src/lib/dataExport.ts
rtk git commit -m "fix(backup): include habit_skips in export and restore

Migration 15 added habit_skips and skipHabit/unskipHabit write to it, but
the table was in neither TABLES nor BACKUP_TABLES, so every recorded skip
was silently lost on restore.

The table has no id column, so the foreign-key check keys on habit_id
directly rather than following the id-guarded pattern of its neighbours."
```

---

### Task 4: Verify against the baseline

**Files:**
- No changes. This task only runs checks.

**Interfaces:**
- Consumes: everything from Tasks 1–3.
- Produces: nothing.

- [ ] **Step 1: Run the full gate**

Run: `rtk npm run check`

Do **not** pipe it through `tail`, `head`, or `grep` — you need npm's own exit code, and the failure summary is printed at the end.

Expected: the command fails overall, because the suite is red on this branch already. Read the summary and confirm it reports **9 failed test files / 10 failed tests** — the same baseline recorded in the plan header. The failing files must be exactly:

`AppShell.test.tsx`, `SearchPalette.test.tsx`, `TaskForm.test.tsx`, `useDiscardConfirmation.test.tsx`, `CalendarView.test.tsx`, three `scripts/*.test.mjs` collection errors, and `src/perf/notesInteraction.profile.test.tsx`.

If any *other* file appears, that is a regression from this plan — stop and report which file and which assertion.

`src/perf/notesInteraction.profile.test.tsx` is a p95 timing budget that trips under full-suite parallel load. If it is the only surprise, re-run it alone (`rtk npx vitest run src/perf/notesInteraction.profile.test.tsx`) three times; passing in isolation confirms it is the known flake, not a regression. Do not "fix" it.

- [ ] **Step 2: Confirm the guard actually catches drift**

A guard nobody has seen fail is a guard nobody trusts. Break the schema on purpose and watch it fire.

Temporarily delete the `"paused_until"` line you added in Task 2 from `src/lib/backupSchema.ts`, then run:

Run: `rtk npx vitest run src/lib/schemaDrift.test.ts`

Expected: FAIL on `allows every column of every backed-up table` with received `[ 'habits.paused_until' ]`.

Restore the line:

```bash
rtk git checkout src/lib/backupSchema.ts
```

Run: `rtk npx vitest run src/lib/schemaDrift.test.ts`

Expected: PASS, all seven assertions.

- [ ] **Step 3: Confirm the working tree is clean**

```bash
rtk git status --porcelain
```

Expected: empty output. If Step 2's `git checkout` left anything behind, resolve it before finishing.

---

## Out of scope

Named here so nobody adds them mid-flight:

- **No `src/db/schema.ts` manifest.** The audit sketched one, but a manifest only earns its keep if production code derives from it. The drift test alone closes the failure mode, and it does so without a new module, new mapped types, or a migration of `BACKUP_TABLES` to a derived shape. Add the manifest when a second consumer actually needs the column lists at runtime.
- **No in-memory adapter under `src/db/index.ts`.** `createDatabaseContext(load)` is still an unused seam. `node:sqlite` gives this test a real database without touching production wiring. Revisit the seam when repository tests stop asserting SQL strings — a separate concern with no correctness bug behind it.
- **No repository changes.** `skipHabit`/`unskipHabit` already work correctly; only the backup path was wrong.
