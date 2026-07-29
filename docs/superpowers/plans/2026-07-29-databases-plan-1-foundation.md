# Databases Plan 1: Database Foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the SQLite schema, TypeScript types, and repository functions for the user-defined database system.

**Architecture:** EAV (Entity-Attribute-Value) pattern with 4 new tables: `databases`, `database_columns`, `database_rows`, `database_cells`. All cell values stored as TEXT. Repository functions follow the same pattern as `src/db/repositories/habits.ts`.

**Tech Stack:** SQLite (via `@tauri-apps/plugin-sql`), TypeScript, Vitest

## Global Constraints

- Prefix all terminal commands with `rtk`
- Run `npm run check` before merging (builds, lint, tests, design contracts)
- All new types go in `src/db/types.ts`
- All repository functions go in `src/db/repositories/databases.ts`
- Tests use the `mockSelect`/`mockExecute` harness from `src/test/mocks/tauri-sql.ts`
- No hardcoded hex colors, no `transition-all`, no bare `rounded` classes (design contract)
- Sentence case for all UI copy, no exclamation points

---

## File Structure

| File | Action | Purpose |
|---|---|---|
| `src-tauri/src/migrations.rs` | Modify | Add migration 17: 4 new tables + indexes |
| `src/db/types.ts` | Modify | Add Database, DatabaseColumn, DatabaseRow, DatabaseCell types + Input/Patch |
| `src/db/repositories/databases.ts` | Create | All CRUD functions for databases, columns, rows, cells |
| `src/db/repositories/databases.test.ts` | Create | Tests for repository functions |

---

### Task 1: Add migration 17

**Files:**
- Modify: `src-tauri/src/migrations.rs`

**Interfaces:**
- Produces: 4 new SQLite tables: `databases`, `database_columns`, `database_rows`, `database_cells`

- [ ] **Step 1: Read the current migrations file**

Read `src-tauri/src/migrations.rs` to understand the existing pattern. The file contains a `get_migrations()` function returning a `Vec<Migration>`. Each migration has `version`, `description`, `sql`, and `kind`.

- [ ] **Step 2: Add migration 17**

Add a new `Migration` entry to the `vec![]` at version 17. The SQL creates all 4 tables and their indexes.

Add this entry after the last migration (version 16):

```rust
Migration {
    version: 17,
    description: "create_databases_tables",
    sql: "
        CREATE TABLE IF NOT EXISTS databases (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            icon TEXT NOT NULL DEFAULT 'Database',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS database_columns (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            column_type TEXT NOT NULL CHECK(column_type IN ('text','number','date','select','multi_select','checkbox','url','currency','rating')),
            config TEXT NOT NULL DEFAULT '{}',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS database_rows (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS database_cells (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            row_id INTEGER NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE,
            column_id INTEGER NOT NULL REFERENCES database_columns(id) ON DELETE CASCADE,
            value TEXT,
            UNIQUE(row_id, column_id)
        );

        CREATE INDEX IF NOT EXISTS idx_database_columns_db ON database_columns(database_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_database_rows_db ON database_rows(database_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_database_cells_row ON database_cells(row_id);
        CREATE INDEX IF NOT EXISTS idx_database_cells_col ON database_cells(column_id);
    ",
    kind: MigrationKind::Up,
},
```

- [ ] **Step 3: Verify the Rust code compiles**

Run: `rtk cargo build --manifest-path src-tauri/Cargo.toml`
Expected: Build succeeds with no errors.

- [ ] **Step 4: Commit**

```bash
rtk git add src-tauri/src/migrations.rs
rtk git commit -m "feat(db): add migration 17 — databases tables"
```

---

### Task 2: Add TypeScript types

**Files:**
- Modify: `src/db/types.ts`

**Interfaces:**
- Produces: `ColumnType`, `SelectOption`, `DatabaseColumnConfig`, `Database`, `DatabaseColumn`, `DatabaseRow`, `DatabaseCell`, `DatabaseInput`, `DatabasePatch`, `DatabaseColumnInput`, `DatabaseColumnPatch`

- [ ] **Step 1: Read the current types file**

Read `src/db/types.ts` to understand the existing pattern. Types are simple interfaces with no runtime code. Input types use `Omit` to exclude auto-generated fields. Patch types use `Pick<Partial<...>>`.

- [ ] **Step 2: Add the new types**

Add the following at the end of `src/db/types.ts`, before the `BackupTableName` type:

```typescript
// ── Databases ────────────────────────────────────────────────────────────

export type ColumnType =
  | "text"
  | "number"
  | "date"
  | "select"
  | "multi_select"
  | "checkbox"
  | "url"
  | "currency"
  | "rating";

export interface SelectOption {
  id: string;
  label: string;
  color: string;
}

export interface DatabaseColumnConfig {
  options?: SelectOption[]; // select, multi_select
  symbol?: string; // currency
  decimals?: number; // currency
  max?: number; // rating
}

export interface Database {
  id: number;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DatabaseColumn {
  id: number;
  database_id: number;
  name: string;
  column_type: ColumnType;
  config: string; // JSON.stringify(DatabaseColumnConfig)
  sort_order: number;
  created_at: string;
}

export interface DatabaseRow {
  id: number;
  database_id: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DatabaseCell {
  id: number;
  row_id: number;
  column_id: number;
  value: string | null;
}

export type DatabaseInput = Omit<
  Database,
  "id" | "sort_order" | "created_at" | "updated_at"
>;

export type DatabasePatch = Partial<
  Pick<Database, "name" | "icon" | "sort_order">
>;

export type DatabaseColumnInput = Omit<
  DatabaseColumn,
  "id" | "sort_order" | "created_at"
>;

export type DatabaseColumnPatch = Partial<
  Pick<DatabaseColumn, "name" | "column_type" | "config" | "sort_order">
>;
```

- [ ] **Step 3: Add database tables to BackupTableName and BackupRowByTable**

Find the `BackupTableName` type and add the new tables:

```typescript
export type BackupTableName =
  | "_meta"
  | "missions"
  | "big_goals"
  | "checkpoint_goals"
  | "daily_systems"
  | "daily_system_logs"
  | "anti_goals"
  | "projects"
  | "notes"
  | "check_ins"
  | "tasks"
  | "habits"
  | "habit_logs"
  | "calendar_entries"
  | "databases"
  | "database_columns"
  | "database_rows"
  | "database_cells";
```

Add to `BackupRowByTable`:

```typescript
  databases: Partial<Database>;
  database_columns: Partial<DatabaseColumn>;
  database_rows: Partial<DatabaseRow>;
  database_cells: Partial<DatabaseCell>;
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/types.ts
rtk git commit -m "feat(db): add database types"
```

---

### Task 3: Create database repository

**Files:**
- Create: `src/db/repositories/databases.ts`

**Interfaces:**
- Consumes: `getDb`, `withTransaction` from `src/db/index`; types from `src/db/types.ts`
- Produces: All repository functions listed below

- [ ] **Step 1: Create the repository file with database CRUD**

Create `src/db/repositories/databases.ts` with the following functions. Follow the exact pattern from `src/db/repositories/habits.ts` — use `getDb()`, parameterized queries with `$1, $2, ...`, and return types matching the interfaces.

```typescript
import { getDb } from "../index";
import type {
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseColumnInput,
  DatabaseColumnPatch,
  DatabaseInput,
  DatabasePatch,
  DatabaseRow,
} from "../types";

// ── Databases ────────────────────────────────────────────────────────────

export async function getAllDatabases(): Promise<
  (Database & { row_count: number; column_count: number })[]
> {
  const db = await getDb();
  return db.select<
    (Database & { row_count: number; column_count: number })[]
  >(
    `SELECT d.*,
      (SELECT COUNT(*) FROM database_rows WHERE database_id = d.id) AS row_count,
      (SELECT COUNT(*) FROM database_columns WHERE database_id = d.id) AS column_count
    FROM databases d
    ORDER BY d.sort_order, d.created_at`,
  );
}

export async function getDatabase(id: number): Promise<Database | null> {
  const db = await getDb();
  const rows = await db.select<Database[]>(
    "SELECT * FROM databases WHERE id = $1",
    [id],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function createDatabase(input: DatabaseInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO databases (name, icon) VALUES ($1, $2)",
    [input.name, input.icon ?? "Database"],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function updateDatabase(
  id: number,
  patch: DatabasePatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (col: string, val: unknown) => {
    sets.push(`${col} = $${values.length + 2}`);
    values.push(val);
  };
  if (patch.name !== undefined) add("name", patch.name);
  if (patch.icon !== undefined) add("icon", patch.icon);
  if (patch.sort_order !== undefined) add("sort_order", patch.sort_order);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  await (await getDb()).execute(
    `UPDATE databases SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function deleteDatabase(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM databases WHERE id = $1", [id]);
}

export async function duplicateDatabase(id: number): Promise<number> {
  const db = await getDb();
  const source = await getDatabase(id);
  if (!source) throw new Error(`Database ${id} not found`);

  const newId = await createDatabase({
    name: `${source.name} (copy)`,
    icon: source.icon,
  });

  const columns = await getColumns(id);
  for (const col of columns) {
    await createColumn({
      database_id: newId,
      name: col.name,
      column_type: col.column_type,
      config: col.config,
    });
  }

  return newId;
}
```

- [ ] **Step 2: Add column CRUD functions**

Append to the same file:

```typescript
// ── Columns ──────────────────────────────────────────────────────────────

export async function getColumns(databaseId: number): Promise<DatabaseColumn[]> {
  const db = await getDb();
  return db.select<DatabaseColumn[]>(
    "SELECT * FROM database_columns WHERE database_id = $1 ORDER BY sort_order, created_at",
    [databaseId],
  );
}

export async function createColumn(input: DatabaseColumnInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO database_columns (database_id, name, column_type, config) VALUES ($1, $2, $3, $4)",
    [input.database_id, input.name, input.column_type, input.config ?? "{}"],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function updateColumn(
  id: number,
  patch: DatabaseColumnPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (col: string, val: unknown) => {
    sets.push(`${col} = $${values.length + 2}`);
    values.push(val);
  };
  if (patch.name !== undefined) add("name", patch.name);
  if (patch.column_type !== undefined) add("column_type", patch.column_type);
  if (patch.config !== undefined) add("config", patch.config);
  if (patch.sort_order !== undefined) add("sort_order", patch.sort_order);
  if (sets.length === 0) return;
  await (await getDb()).execute(
    `UPDATE database_columns SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function deleteColumn(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM database_columns WHERE id = $1", [id]);
}

export async function reorderColumns(
  databaseId: number,
  orderedIds: number[],
): Promise<void> {
  const db = await getDb();
  for (let i = 0; i < orderedIds.length; i++) {
    await db.execute(
      "UPDATE database_columns SET sort_order = $1 WHERE id = $2 AND database_id = $3",
      [i, orderedIds[i], databaseId],
    );
  }
}
```

- [ ] **Step 3: Add row CRUD functions**

Append to the same file:

```typescript
// ── Rows ─────────────────────────────────────────────────────────────────

export async function getRows(
  databaseId: number,
  options?: {
    orderBy?: string;
    orderDir?: "ASC" | "DESC";
    offset?: number;
    limit?: number;
  },
): Promise<DatabaseRow[]> {
  const db = await getDb();
  const orderBy = options?.orderBy ?? "sort_order";
  const orderDir = options?.orderDir ?? "ASC";
  const limit = options?.limit ?? 500;
  const offset = options?.offset ?? 0;
  return db.select<DatabaseRow[]>(
    `SELECT * FROM database_rows WHERE database_id = $1 ORDER BY ${orderBy} ${orderDir} LIMIT $2 OFFSET $3`,
    [databaseId, limit, offset],
  );
}

export async function createRow(databaseId: number): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO database_rows (database_id) VALUES ($1)",
    [databaseId],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function deleteRow(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM database_rows WHERE id = $1", [id]);
}

export async function duplicateRow(id: number): Promise<number> {
  const db = await getDb();
  const rows = await db.select<DatabaseRow[]>(
    "SELECT * FROM database_rows WHERE id = $1",
    [id],
  );
  if (rows.length === 0) throw new Error(`Row ${id} not found`);
  const source = rows[0];

  const newId = await createRow(source.database_id);
  const cells = await getCells(id);
  for (const cell of cells) {
    await upsertCell(newId, cell.column_id, cell.value);
  }
  return newId;
}

export async function reorderRows(
  databaseId: number,
  orderedIds: number[],
): Promise<void> {
  const db = await getDb();
  for (let i = 0; i < orderedIds.length; i++) {
    await db.execute(
      "UPDATE database_rows SET sort_order = $1 WHERE id = $2 AND database_id = $3",
      [i, orderedIds[i], databaseId],
    );
  }
}
```

- [ ] **Step 4: Add cell CRUD functions**

Append to the same file:

```typescript
// ── Cells ────────────────────────────────────────────────────────────────

export async function getCells(rowId: number): Promise<DatabaseCell[]> {
  const db = await getDb();
  return db.select<DatabaseCell[]>(
    "SELECT * FROM database_cells WHERE row_id = $1",
    [rowId],
  );
}

export async function getCellsForRows(
  rowIds: number[],
): Promise<Map<number, DatabaseCell[]>> {
  if (rowIds.length === 0) return new Map();
  const db = await getDb();
  const placeholders = rowIds.map((_, i) => `$${i + 1}`).join(", ");
  const cells = await db.select<DatabaseCell[]>(
    `SELECT * FROM database_cells WHERE row_id IN (${placeholders})`,
    rowIds,
  );
  const map = new Map<number, DatabaseCell[]>();
  for (const cell of cells) {
    const list = map.get(cell.row_id) ?? [];
    list.push(cell);
    map.set(cell.row_id, list);
  }
  return map;
}

export async function upsertCell(
  rowId: number,
  columnId: number,
  value: string | null,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO database_cells (row_id, column_id, value)
     VALUES ($1, $2, $3)
     ON CONFLICT(row_id, column_id) DO UPDATE SET value = $3`,
    [rowId, columnId, value],
  );
}

export async function bulkUpsertCells(
  rowId: number,
  cells: { columnId: number; value: string | null }[],
): Promise<void> {
  for (const cell of cells) {
    await upsertCell(rowId, cell.columnId, cell.value);
  }
}

export async function deleteCellsForColumn(columnId: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM database_cells WHERE column_id = $1", [
    columnId,
  ]);
}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
rtk git add src/db/repositories/databases.ts
rtk git commit -m "feat(db): add database repository"
```

---

### Task 4: Write repository tests

**Files:**
- Create: `src/db/repositories/databases.test.ts`

**Interfaces:**
- Consumes: All functions from `src/db/repositories/databases.ts`
- Uses: `mockSelect`, `mockExecute` from `src/test/mocks/tauri-sql.ts`

- [ ] **Step 1: Create the test file with database CRUD tests**

Create `src/db/repositories/databases.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from "vitest";

import { mockSelect, mockExecute } from "../../test/mocks/tauri-sql";
import "../../test/mocks/tauri-sql";
import { getDb } from "../index";
import {
  getAllDatabases,
  getDatabase,
  createDatabase,
  updateDatabase,
  deleteDatabase,
  duplicateDatabase,
  getColumns,
  createColumn,
  updateColumn,
  deleteColumn,
  reorderColumns,
  getRows,
  createRow,
  deleteRow,
  duplicateRow,
  reorderRows,
  getCells,
  getCellsForRows,
  upsertCell,
  bulkUpsertCells,
  deleteCellsForColumn,
} from "./databases";

// Prime getDb
mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

const sampleDb = {
  id: 1,
  name: "Books",
  icon: "Book",
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
  updated_at: "2026-07-29T00:00:00",
};

const sampleColumn = {
  id: 1,
  database_id: 1,
  name: "Title",
  column_type: "text" as const,
  config: "{}",
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
};

const sampleRow = {
  id: 1,
  database_id: 1,
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
  updated_at: "2026-07-29T00:00:00",
};

const sampleCell = {
  id: 1,
  row_id: 1,
  column_id: 1,
  value: "The Great Gatsby",
};

describe("databases repository", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM database_cells");
    await db.execute("DELETE FROM database_rows");
    await db.execute("DELETE FROM database_columns");
    await db.execute("DELETE FROM databases");
  });

  describe("database CRUD", () => {
    it("creates and retrieves a database", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleDb]);

      const id = await createDatabase({ name: "Books", icon: "Book" });
      expect(id).toBe(1);

      const db = await getDatabase(1);
      expect(db).toEqual(sampleDb);
    });

    it("lists all databases with counts", async () => {
      mockSelect.mockResolvedValue([
        { ...sampleDb, row_count: 5, column_count: 3 },
      ]);

      const list = await getAllDatabases();
      expect(list).toHaveLength(1);
      expect(list[0].row_count).toBe(5);
      expect(list[0].column_count).toBe(3);
    });

    it("updates a database", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await updateDatabase(1, { name: "Reading List" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE databases"),
        expect.arrayContaining([1, "Reading List"]),
      );
    });

    it("deletes a database", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteDatabase(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM databases WHERE id = $1",
        [1],
      );
    });

    it("duplicates a database with columns but no rows", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 2 });
      mockSelect
        .mockResolvedValueOnce([sampleDb]) // getDatabase
        .mockResolvedValueOnce([sampleColumn]) // getColumns
        .mockResolvedValueOnce([]); // getRows (not called but safe

      const newId = await duplicateDatabase(1);
      expect(newId).toBe(2);
    });
  });

  describe("column CRUD", () => {
    it("creates and retrieves columns", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleColumn]);

      const id = await createColumn({
        database_id: 1,
        name: "Title",
        column_type: "text",
      });
      expect(id).toBe(1);

      const cols = await getColumns(1);
      expect(cols).toHaveLength(1);
      expect(cols[0].name).toBe("Title");
    });

    it("updates a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await updateColumn(1, { name: "Book Title" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE database_columns"),
        expect.arrayContaining([1, "Book Title"]),
      );
    });

    it("deletes a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteColumn(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_columns WHERE id = $1",
        [1],
      );
    });

    it("reorders columns", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderColumns(1, [3, 1, 2]);
      expect(mockExecute).toHaveBeenCalledTimes(3);
    });
  });

  describe("row CRUD", () => {
    it("creates and retrieves rows", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleRow]);

      const id = await createRow(1);
      expect(id).toBe(1);

      const rows = await getRows(1);
      expect(rows).toHaveLength(1);
    });

    it("deletes a row", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteRow(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_rows WHERE id = $1",
        [1],
      );
    });

    it("duplicates a row with cells", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 2 });
      mockSelect
        .mockResolvedValueOnce([sampleRow]) // getRow
        .mockResolvedValueOnce([sampleCell]); // getCells

      const newId = await duplicateRow(1);
      expect(newId).toBe(2);
    });

    it("reorders rows", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderRows(1, [2, 1, 3]);
      expect(mockExecute).toHaveBeenCalledTimes(3);
    });
  });

  describe("cell CRUD", () => {
    it("upserts a cell", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await upsertCell(1, 1, "The Great Gatsby");
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO database_cells"),
        [1, 1, "The Great Gatsby"],
      );
    });

    it("bulk upserts cells", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await bulkUpsertCells(1, [
        { columnId: 1, value: "Title" },
        { columnId: 2, value: "42" },
      ]);
      expect(mockExecute).toHaveBeenCalledTimes(2);
    });

    it("gets cells for a row", async () => {
      mockSelect.mockResolvedValue([sampleCell]);

      const cells = await getCells(1);
      expect(cells).toHaveLength(1);
      expect(cells[0].value).toBe("The Great Gatsby");
    });

    it("gets cells for multiple rows", async () => {
      mockSelect.mockResolvedValue([
        { ...sampleCell, row_id: 1 },
        { ...sampleCell, id: 2, row_id: 2, value: "1984" },
      ]);

      const map = await getCellsForRows([1, 2]);
      expect(map.size).toBe(2);
      expect(map.get(1)).toHaveLength(1);
      expect(map.get(2)).toHaveLength(1);
    });

    it("deletes cells for a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteCellsForColumn(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_cells WHERE column_id = $1",
        [1],
      );
    });
  });
});
```

- [ ] **Step 2: Run the tests**

Run: `rtk vitest run src/db/repositories/databases.test.ts`
Expected: All tests pass.

- [ ] **Step 3: Run the full test suite**

Run: `rtk vitest run`
Expected: All tests pass (no regressions).

- [ ] **Step 4: Run the design checks**

Run: `rtk npm run check:design`
Expected: All checks pass.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/repositories/databases.test.ts
rtk git commit -m "test(db): add database repository tests"
```

---

## Verification

After completing all tasks:

1. Run `rtk tsc` — no TypeScript errors
2. Run `rtk vitest run` — all tests pass
3. Run `rtk cargo build --manifest-path src-tauri/Cargo.toml` — Rust compiles
4. Run `rtk npm run check:design` — design contract passes

The database layer is now ready for the UI in Plan 2.
