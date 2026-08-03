# Database Tab Redesign Plan 1: Data Foundation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the storage, repository, view-configuration, search-index, and backup foundations required by the database workspace redesign without changing the UI.

**Architecture:** Migration 19 upgrades database rows into first-class records, adds saved views, and expands the column type contract with relations. The TypeScript repository exposes row, view, relation, and deep-link operations. Pure view configuration helpers keep filtering and sorting deterministic and independently testable.

**Tech Stack:** Rust SQLite migrations, Tauri SQL repository functions, TypeScript, Vitest, Rust integration tests, existing FTS5 search index, existing JSON backup/export system.

---

## Dependencies and Starting State

Execute this plan after `docs/superpowers/specs/2026-07-30-database-tab-redesign-design.md` has been approved.

The repository currently has:

- Migration 17 in `src-tauri/src/migrations.rs` creating `databases`, `database_columns`, `database_rows`, and `database_cells`.
- Migration 18 in `src-tauri/src/migrations.rs` creating FTS triggers for database cells and rows.
- Database types and repository functions in `src/db/types.ts` and `src/db/repositories/databases.ts`.
- Backup table declarations in `src/lib/backupSchema.ts` and table ordering in `src/lib/dataExport.ts`.
- Database-row search results with `entity_id` equal to the row id in `src/db/repositories/search.ts`.
- `App.tsx` and `DatabasesView.tsx` currently treating a database-row search result as a database id. Plan 3 will consume the resolver added here.

Do not edit unrelated dirty files. Do not add a dependency. Do not change the visual components in this plan.

## File Map

- Modify `src-tauri/src/migrations.rs`: add migration 19 and all SQL needed for record fields, relation columns, views, and FTS triggers.
- Modify `src-tauri/tests/migrations.rs`: update the migration catalog assertion and add migration 19/FTS coverage.
- Modify `src/db/types.ts`: add row title/body, view types, relation types, row patches, and backup table types.
- Modify `src/db/repositories/databases.ts`: add row updates, row-to-database resolution, saved-view CRUD, and default-view creation.
- Modify `src/db/repositories/databases.test.ts`: cover the new repository functions and changed duplication/default behavior.
- Create `src/lib/databaseViews.ts`: parse and apply saved-view configuration without React or database I/O.
- Create `src/lib/databaseViews.test.ts`: test view config normalization, filters, sorting, visible columns, and relation JSON helpers if placed here.
- Modify `src/lib/backupSchema.ts`: validate the new `database_views` table and the optional new row fields for old backups.
- Modify `src/lib/dataExport.ts`: include `database_views` in export and restore order.
- Modify `src/lib/backupSchema.test.ts`: test old and new database row backups and saved-view backups.
- Modify `src/lib/dataExport.test.ts`: test that saved views are restored and exported.

## Global Rules

- Prefix every command with `rtk`.
- Use TDD: add a failing test, run the smallest relevant test, implement the smallest change, rerun the test, then run the related suite.
- Migration 19 must be append-only. Never edit migration 17 or 18 SQL.
- Existing backups with database rows that lack `title` and `body` must continue to validate.
- `All items` is a system view and must not be deletable.
- Relation values are JSON strings in `database_cells.value`; no new relation table is introduced.
- Use `withTransaction` for operations that create or update multiple rows.
- Run `rtk git diff --check` after each task group.
- Do not commit unless the user separately requests commits.

## Task 1: Add Failing Migration Tests

**Files:**
- Modify: `src-tauri/tests/migrations.rs`

- [ ] **Step 1: Add a helper that applies migrations through a version**

Add this helper below the existing `apply_migrations` function:

```rust
fn apply_migrations_through(connection: &Connection, version: i64) {
    for migration in aria_lib::migrations::get_migrations()
        .iter()
        .filter(|migration| migration.version <= version)
    {
        connection.execute_batch(migration.sql).unwrap();
    }
}
```

- [ ] **Step 2: Update the migration catalog expectation**

Change the expected version range in `sqlite_plugin_registration_exposes_the_ordered_migration_catalog` from `(1..=13)` to `(1..=19)`.

Expected assertion:

```rust
assert_eq!(versions, (1..=19).collect::<Vec<_>>());
```

- [ ] **Step 3: Add the pre-existing-row migration test**

Append this test to `src-tauri/tests/migrations.rs`:

```rust
#[test]
fn migration_v19_adds_record_fields_views_and_relation_columns() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations_through(&connection, 18);

    connection
        .execute(
            "INSERT INTO databases (id, name, icon) VALUES (1, 'Books', 'Book')",
            [],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO database_columns (id, database_id, name, column_type, config) VALUES (1, 1, 'Name', 'text', '{}')",
            [],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO database_rows (id, database_id) VALUES (1, 1)",
            [],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO database_cells (row_id, column_id, value) VALUES (1, 1, 'Dune')",
            [],
        )
        .unwrap();

    let migration = aria_lib::migrations::get_migrations()
        .iter()
        .find(|migration| migration.version == 19)
        .unwrap();
    connection.execute_batch(migration.sql).unwrap();

    let row_fields: Vec<String> = connection
        .prepare("PRAGMA table_info(database_rows)")
        .unwrap()
        .query_map([], |row| row.get::<_, String>(1))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert!(row_fields.contains(&"title".to_string()));
    assert!(row_fields.contains(&"body".to_string()));

    let (title, body): (String, String) = connection
        .query_row(
            "SELECT title, body FROM database_rows WHERE id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .unwrap();
    assert_eq!(title, "Dune");
    assert_eq!(body, "");

    connection
        .execute(
            "INSERT INTO database_columns (database_id, name, column_type, config) VALUES (1, 'Related', 'relation', '{\"targets\":[\"note\"]}')",
            [],
        )
        .unwrap();

    let (view_name, is_system, is_default): (String, i64, i64) = connection
        .query_row(
            "SELECT name, is_system, is_default FROM database_views WHERE database_id = 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .unwrap();
    assert_eq!(view_name, "All items");
    assert_eq!(is_system, 1);
    assert_eq!(is_default, 1);
}
```

- [ ] **Step 4: Add FTS coverage for title, body, and property updates**

Append this test:

```rust
#[test]
fn migration_v19_indexes_database_record_title_body_and_cells() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations(&connection);

    connection
        .execute("INSERT INTO databases (id, name) VALUES (1, 'Books')", [])
        .unwrap();
    connection
        .execute(
            "INSERT INTO database_columns (id, database_id, name, column_type) VALUES (1, 1, 'Status', 'text')",
            [],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO database_rows (id, database_id, title, body) VALUES (1, 1, 'Quiet reading', 'Rainy window notes')",
            [],
        )
        .unwrap();

    let body_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM search_index WHERE search_index MATCH 'Rainy' AND entity_type = 'database_row' AND entity_id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(body_count, 1);

    connection
        .execute(
            "UPDATE database_rows SET title = 'Deep reading', body = 'Morning notes' WHERE id = 1",
            [],
        )
        .unwrap();
    let title_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM search_index WHERE search_index MATCH 'Deep' AND entity_type = 'database_row' AND entity_id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(title_count, 1);
}
```

- [ ] **Step 5: Run the migration tests and verify they fail for the missing migration**

Run:

```bash
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations migration_v19
```

Expected result before implementation: compilation succeeds, then the test fails because migration 19 is not present or `database_views` is missing. Do not treat this failure as a completed task.

## Task 2: Implement Migration 19

**Files:**
- Modify: `src-tauri/src/migrations.rs`

- [ ] **Step 1: Append the migration 19 entry after migration 18**

Add a `Migration` entry with `version: 19`, description `database_workspace_foundation`, `kind: MigrationKind::Up`, and the following ordered SQL operations:

```sql
ALTER TABLE database_rows ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE database_rows ADD COLUMN body TEXT NOT NULL DEFAULT '';

UPDATE database_rows
SET title = COALESCE(
    (
        SELECT c.value
        FROM database_cells c
        JOIN database_columns col ON col.id = c.column_id
        WHERE c.row_id = database_rows.id
          AND col.column_type = 'text'
          AND c.value IS NOT NULL
          AND c.value != ''
        ORDER BY col.sort_order, col.created_at
        LIMIT 1
    ),
    'Row ' || database_rows.id
)
WHERE title = '';
```

- [ ] **Step 2: Rebuild the constrained column and cell tables to add `relation` safely**

The existing `database_columns.column_type` check constraint does not accept `relation`. Add the following SQL after the row backfill. The trigger drops must occur before renaming `database_cells`:

```sql
DROP TRIGGER IF EXISTS database_cells_ai;
DROP TRIGGER IF EXISTS database_cells_au;
DROP TRIGGER IF EXISTS database_cells_ad;
DROP TRIGGER IF EXISTS database_rows_ad;
-- database_rows_ai and database_rows_au are new in migration 19; the IF EXISTS
-- drops are harmless and keep this migration safe if a partially upgraded
-- development database already has either trigger.
DROP TRIGGER IF EXISTS database_rows_ai;
DROP TRIGGER IF EXISTS database_rows_au;

PRAGMA foreign_keys = OFF;

ALTER TABLE database_columns RENAME TO database_columns_v18;
ALTER TABLE database_cells RENAME TO database_cells_v18;

CREATE TABLE database_columns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    column_type TEXT NOT NULL CHECK(column_type IN ('text','number','date','select','multi_select','checkbox','url','currency','rating','relation')),
    config TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO database_columns (id, database_id, name, column_type, config, sort_order, created_at)
SELECT id, database_id, name, column_type, config, sort_order, created_at
FROM database_columns_v18;

CREATE TABLE database_cells (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    row_id INTEGER NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE,
    column_id INTEGER NOT NULL REFERENCES database_columns(id) ON DELETE CASCADE,
    value TEXT,
    UNIQUE(row_id, column_id)
);

INSERT INTO database_cells (id, row_id, column_id, value)
SELECT id, row_id, column_id, value
FROM database_cells_v18;

DROP TABLE database_cells_v18;
DROP TABLE database_columns_v18;

CREATE INDEX idx_database_columns_db ON database_columns(database_id, sort_order);
CREATE INDEX idx_database_rows_db ON database_rows(database_id, sort_order);
CREATE INDEX idx_database_cells_row ON database_cells(row_id);
CREATE INDEX idx_database_cells_col ON database_cells(column_id);

PRAGMA foreign_keys = ON;
```

Migration 18 created only `database_cells_ai`, `database_cells_au`, `database_cells_ad`, and `database_rows_ad`; the two row insert/update triggers above are new in migration 19. The migration must preserve every existing id and value. Do not use `CREATE TABLE IF NOT EXISTS` for the rebuilt tables because it would leave the old check constraint in place.

- [ ] **Step 3: Create the saved-view table and seed `All items`**

Add this SQL after the table rebuild:

```sql
CREATE TABLE database_views (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    view_type TEXT NOT NULL CHECK(view_type IN ('table', 'board')),
    config TEXT NOT NULL DEFAULT '{}',
    is_system INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_database_views_db ON database_views(database_id, sort_order);

INSERT INTO database_views (
    database_id, name, view_type, config, is_system, is_default, sort_order
)
SELECT d.id, 'All items', 'table', '{}', 1, 1, 0
FROM databases d
WHERE NOT EXISTS (
    SELECT 1 FROM database_views v WHERE v.database_id = d.id
);
```

- [ ] **Step 4: Recreate database-row FTS triggers with title/body support**

Use these trigger definitions in the same migration. Each trigger must replace the old migration 18 behavior, not coexist with duplicate trigger names:

```sql
CREATE TRIGGER database_rows_ai AFTER INSERT ON database_rows
BEGIN
    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
    SELECT
        'database_row',
        NEW.id,
        COALESCE(NULLIF(NEW.title, ''), 'Row ' || NEW.id),
        TRIM(
            COALESCE(NEW.title, '') || ' ' ||
            COALESCE(NEW.body, '') || ' ' ||
            COALESCE((
                SELECT GROUP_CONCAT(c.value, ' ')
                FROM database_cells c
                WHERE c.row_id = NEW.id AND c.value IS NOT NULL AND c.value != ''
            ), '')
        );
END;

CREATE TRIGGER database_rows_au AFTER UPDATE OF title, body ON database_rows
BEGIN
    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
    SELECT
        'database_row',
        NEW.id,
        COALESCE(NULLIF(NEW.title, ''), 'Row ' || NEW.id),
        TRIM(
            COALESCE(NEW.title, '') || ' ' ||
            COALESCE(NEW.body, '') || ' ' ||
            COALESCE((
                SELECT GROUP_CONCAT(c.value, ' ')
                FROM database_cells c
                WHERE c.row_id = NEW.id AND c.value IS NOT NULL AND c.value != ''
            ), '')
        );
END;

CREATE TRIGGER database_cells_ai AFTER INSERT ON database_cells
BEGIN
    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
    SELECT
        'database_row',
        r.id,
        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
        TRIM(
            COALESCE(r.title, '') || ' ' ||
            COALESCE(r.body, '') || ' ' ||
            COALESCE((
                SELECT GROUP_CONCAT(c.value, ' ')
                FROM database_cells c
                WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
            ), '')
        )
    FROM database_rows r
    WHERE r.id = NEW.row_id;
END;

CREATE TRIGGER database_cells_au AFTER UPDATE ON database_cells
BEGIN
    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
    SELECT
        'database_row',
        r.id,
        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
        TRIM(
            COALESCE(r.title, '') || ' ' ||
            COALESCE(r.body, '') || ' ' ||
            COALESCE((
                SELECT GROUP_CONCAT(c.value, ' ')
                FROM database_cells c
                WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
            ), '')
        )
    FROM database_rows r
    WHERE r.id = NEW.row_id;
END;

CREATE TRIGGER database_cells_ad AFTER DELETE ON database_cells
BEGIN
    DELETE FROM search_index
    WHERE entity_type = 'database_row' AND entity_id = OLD.row_id;

    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
    SELECT
        'database_row',
        r.id,
        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
        TRIM(
            COALESCE(r.title, '') || ' ' ||
            COALESCE(r.body, '') || ' ' ||
            COALESCE((
                SELECT GROUP_CONCAT(c.value, ' ')
                FROM database_cells c
                WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
            ), '')
        )
    FROM database_rows r
    WHERE r.id = OLD.row_id;
END;

CREATE TRIGGER database_rows_ad AFTER DELETE ON database_rows
BEGIN
    DELETE FROM search_index
    WHERE entity_type = 'database_row' AND entity_id = OLD.id;
END;

DELETE FROM search_index WHERE entity_type = 'database_row';

INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
SELECT
    'database_row',
    r.id,
    COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
    TRIM(
        COALESCE(r.title, '') || ' ' ||
        COALESCE(r.body, '') || ' ' ||
        COALESCE((
            SELECT GROUP_CONCAT(c.value, ' ')
            FROM database_cells c
            WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
        ), '')
    )
FROM database_rows r;
```

- [ ] **Step 5: Run the migration tests and the full Rust test suite**

Run:

```bash
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
rtk cargo test --manifest-path src-tauri/Cargo.toml
```

Expected output: both commands finish with `test result: ok`; the migration catalog contains exactly versions 1 through 19.

## Task 3: Add TypeScript Data Contracts and View Helpers

**Files:**
- Modify: `src/db/types.ts`
- Create: `src/lib/databaseViews.ts`
- Create: `src/lib/databaseViews.test.ts`

- [ ] **Step 1: Add the failing pure helper tests**

Create `src/lib/databaseViews.test.ts` with these behaviors:

```typescript
import { describe, expect, it } from "vitest";
import {
  applyDatabaseView,
  decodeRelationRefs,
  encodeRelationRefs,
  parseDatabaseViewConfig,
} from "./databaseViews";
import type { DatabaseCell, DatabaseColumn, DatabaseRow } from "../db/types";

const columns: DatabaseColumn[] = [
  {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "text",
    config: "{}",
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
  },
  {
    id: 2,
    database_id: 1,
    name: "Priority",
    column_type: "number",
    config: "{}",
    sort_order: 1,
    created_at: "2026-07-30T00:00:00Z",
  },
];

const rows: DatabaseRow[] = [
  { id: 1, database_id: 1, title: "Alpha", body: "", sort_order: 0, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" },
  { id: 2, database_id: 1, title: "Beta", body: "", sort_order: 1, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" },
];

const cells = new Map<number, DatabaseCell[]>([
  [1, [{ id: 1, row_id: 1, column_id: 1, value: "Done" }, { id: 2, row_id: 1, column_id: 2, value: "2" }]],
  [2, [{ id: 3, row_id: 2, column_id: 1, value: "Todo" }, { id: 4, row_id: 2, column_id: 2, value: "10" }]],
]);

describe("database view helpers", () => {
  it("normalizes invalid JSON to an empty view config", () => {
    expect(parseDatabaseViewConfig("not json", columns)).toEqual({
      visibleColumnIds: [1, 2],
      sort: [],
      filters: [],
      groupByColumnId: null,
    });
  });

  it("filters and sorts rows from a saved configuration", () => {
    const result = applyDatabaseView(rows, columns, cells, {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 2, dir: "DESC" }],
      filters: [{ columnId: 1, operator: "is", value: "Done" }],
      groupByColumnId: null,
    }, "");
    expect(result.rows.map((row) => row.id)).toEqual([1]);
    expect(result.visibleColumns.map((column) => column.id)).toEqual([1, 2]);
  });

  it("applies ephemeral search to title and body without changing saved filters", () => {
    const result = applyDatabaseView(rows, columns, cells, {
      visibleColumnIds: [1, 2],
      sort: [],
      filters: [],
      groupByColumnId: null,
    }, "beta");
    expect(result.rows.map((row) => row.id)).toEqual([2]);
  });

  it("round-trips relation references", () => {
    const refs = [{ entity_type: "note" as const, entity_id: 12 }];
    expect(decodeRelationRefs(encodeRelationRefs(refs))).toEqual(refs);
    expect(decodeRelationRefs("bad json")).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the helper tests and verify they fail because the module and types are missing**

Run:

```bash
rtk npm run test:run -- src/lib/databaseViews.test.ts
```

Expected result before implementation: FAIL with an import/module or type error for `./databaseViews` and the new `DatabaseRow` fields.

- [ ] **Step 3: Add the shared types to `src/db/types.ts`**

Update the database section with these exact contracts:

```typescript
export type ColumnType =
  | "text"
  | "number"
  | "date"
  | "select"
  | "multi_select"
  | "checkbox"
  | "url"
  | "currency"
  | "rating"
  | "relation";

export type RelationTargetType =
  | "note"
  | "task"
  | "project"
  | "goal"
  | "checkpoint"
  | "mission";

export interface RelationRef {
  entity_type: RelationTargetType;
  entity_id: number;
}

export interface DatabaseColumnConfig {
  options?: SelectOption[];
  symbol?: string;
  decimals?: number;
  max?: number;
  targets?: RelationTargetType[];
}

export type DatabaseViewType = "table" | "board";
export type DatabaseFilterOperator =
  | "is"
  | "is_not"
  | "contains"
  | "is_empty"
  | "is_not_empty"
  | "before"
  | "after";

export interface DatabaseFilterRule {
  columnId: number | "title";
  operator: DatabaseFilterOperator;
  value: string | null;
}

export interface DatabaseSortRule {
  columnId: number | "title";
  dir: "ASC" | "DESC";
}

export interface DatabaseViewConfig {
  visibleColumnIds: number[];
  sort: DatabaseSortRule[];
  filters: DatabaseFilterRule[];
  groupByColumnId: number | null;
}

export interface DatabaseView {
  id: number;
  database_id: number;
  name: string;
  view_type: DatabaseViewType;
  config: string;
  is_system: 0 | 1;
  is_default: 0 | 1;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DatabaseRow {
  id: number;
  database_id: number;
  title: string;
  body: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type DatabaseRowPatch = Partial<Pick<DatabaseRow, "title" | "body" | "sort_order">>;
export type DatabaseViewInput = Pick<DatabaseView, "database_id" | "name" | "view_type" | "config">;
export type DatabaseViewPatch = Partial<Pick<DatabaseView, "name" | "view_type" | "config" | "is_default" | "sort_order">>;
```

Keep the existing database, column, cell, input, and patch contracts unchanged except for the additions above. Insert `"database_views"` in `BackupTableName` immediately after `"databases"` and before `"database_columns"`; add `DatabaseView` to `BackupRowByTable`. Extend the allowed database-row backup fields with `title` and `body`, but do not make those two fields required for compatibility with old backups. The same databases → views → columns → rows → cells order must be used in `TABLES` and `INSERT_ORDER`.

- [ ] **Step 4: Implement `src/lib/databaseViews.ts`**

Implement these exported functions with no React imports:

```typescript
export function parseDatabaseViewConfig(
  raw: string,
  columns: DatabaseColumn[],
): DatabaseViewConfig;

export function applyDatabaseView(
  rows: DatabaseRow[],
  columns: DatabaseColumn[],
  cells: Map<number, DatabaseCell[]>,
  config: DatabaseViewConfig,
  query: string,
): { rows: DatabaseRow[]; visibleColumns: DatabaseColumn[] };

export function encodeRelationRefs(refs: RelationRef[]): string;
export function decodeRelationRefs(raw: string | null): RelationRef[];
```

Implementation rules:

- `parseDatabaseViewConfig` parses JSON and falls back to all current column ids, no sort, no filters, and `groupByColumnId: null`.
- Remove invalid custom column ids from `visibleColumnIds`, `sort`, and `filters`; preserve the `"title"` sentinel in sort/filter rules.
- If `visibleColumnIds` becomes empty, restore all current column ids.
- Apply every filter as an AND condition.
- `is` and `is_not` compare strings exactly; `contains` uses case-insensitive substring matching; empty operators check `null` or `""`; `before` and `after` compare ISO/date strings lexicographically.
- Search lowercases the query and checks row title, row body, and every loaded cell value. An empty query leaves saved filters unchanged.
- Sort the filtered rows by each configured sort rule in order. For `columnId: "title"`, read `row.title`; otherwise read the matching cell. Use `localeCompare` with `{ numeric: true, sensitivity: "base" }`; treat null/empty values as lower than non-empty values for ascending order.
- `decodeRelationRefs` returns only objects with an allowed `entity_type` and finite numeric `entity_id`.
- `encodeRelationRefs` uses `JSON.stringify` and preserves reference order.

- [ ] **Step 5: Run the helper suite**

Run:

```bash
rtk npm run test:run -- src/lib/databaseViews.test.ts
```

Expected output: all tests in `databaseViews.test.ts` pass.

## Task 4: Add Repository Contracts and Tests

**Files:**
- Modify: `src/db/repositories/databases.test.ts`
- Modify: `src/db/repositories/databases.ts`

- [ ] **Step 1: Add failing repository tests for row title/body updates**

Add this test inside the existing `describe("row CRUD")` block:

```typescript
it("updates a row title and body", async () => {
  mockExecute.mockResolvedValue({ changes: 1 });

  await updateRow(1, { title: "New title", body: "New body" });

  expect(mockExecute).toHaveBeenCalledWith(
    expect.stringContaining("UPDATE database_rows"),
    expect.arrayContaining([1, "New title", "New body"]),
  );
});

it("resolves a database id from a row id", async () => {
  mockSelect.mockResolvedValue([{ database_id: 42 }]);

  await expect(getDatabaseIdForRow(7)).resolves.toBe(42);
  expect(mockSelect).toHaveBeenCalledWith(
    "SELECT database_id FROM database_rows WHERE id = $1",
    [7],
  );
});
```

Import `updateRow` and `getDatabaseIdForRow` from `./databases` before running the test.

- [ ] **Step 2: Add failing saved-view repository tests**

Append this block to `src/db/repositories/databases.test.ts`:

```typescript
describe("saved views", () => {
  it("creates the system All items view when creating a database", async () => {
    mockExecute
      .mockResolvedValueOnce({ lastInsertId: 10 })
      .mockResolvedValue({ changes: 1 });

    await createDatabase({ name: "Books", icon: "Book" });

    expect(mockExecute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO database_views"),
      expect.arrayContaining([10, "All items", "table"]),
    );
  });

  it("lists views in sort order", async () => {
    mockSelect.mockResolvedValue([
      {
        id: 1,
        database_id: 1,
        name: "All items",
        view_type: "table",
        config: "{}",
        is_system: 1,
        is_default: 1,
        sort_order: 0,
        created_at: "2026-07-30T00:00:00Z",
        updated_at: "2026-07-30T00:00:00Z",
      },
    ]);

    await expect(getViews(1)).resolves.toHaveLength(1);
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("FROM database_views"),
      [1],
    );
  });

  it("does not delete the system view", async () => {
    mockSelect.mockResolvedValue([{ is_system: 1 }]);

    await expect(deleteView(1)).rejects.toThrow("system view");
    expect(mockExecute).not.toHaveBeenCalled();
  });
});
```

Import `getViews`, `deleteView`, and the other new repository functions before running the test.

- [ ] **Step 3: Run the repository tests and verify the new tests fail**

Run:

```bash
rtk npm run test:run -- src/db/repositories/databases.test.ts
```

Expected result before implementation: FAIL with missing exports or missing repository SQL.

- [ ] **Step 4: Implement row update and row lookup functions**

Add these functions to `src/db/repositories/databases.ts` after `createRow`:

```typescript
export async function updateRow(
  id: number,
  patch: DatabaseRowPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown) => {
    sets.push(`${column} = $${values.length + 2}`);
    values.push(value);
  };
  if (patch.title !== undefined) add("title", patch.title);
  if (patch.body !== undefined) add("body", patch.body);
  if (patch.sort_order !== undefined) add("sort_order", patch.sort_order);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  await (await getDb()).execute(
    `UPDATE database_rows SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function getDatabaseIdForRow(rowId: number): Promise<number | null> {
  const rows = await (await getDb()).select<{ database_id: number }[]>(
    "SELECT database_id FROM database_rows WHERE id = $1",
    [rowId],
  );
  return rows[0]?.database_id ?? null;
}
```

Import `DatabaseRowPatch` at the top of the file.

- [ ] **Step 5: Update row creation and duplication**

Change `createRow` to insert a usable default title and body:

```typescript
export async function createRow(databaseId: number): Promise<number> {
  const result = await (await getDb()).execute(
    "INSERT INTO database_rows (database_id, title, body) VALUES ($1, 'Untitled', '')",
    [databaseId],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}
```

In `duplicateRow`, call `createRow(source.database_id)`, then immediately call `updateRow` before copying cells. Use this exact title/body update:

```typescript
await updateRow(newId, {
  title: source.title === "Untitled" ? "Untitled" : `${source.title} (copy)`,
  body: source.body,
});
```

Then copy every cell. This prevents the default `Untitled` inserted by `createRow` from replacing the source record title.

- [ ] **Step 6: Make database creation seed the system view in one transaction**

Modify the existing `createDatabase` function at the top of `src/db/repositories/databases.ts` and import `withTransaction` from `../index`. Replace its single `getDb().execute` call with this implementation:

```typescript
export async function createDatabase(input: DatabaseInput): Promise<number> {
  return withTransaction(async (db) => {
    const result = await db.execute(
      "INSERT INTO databases (name, icon) VALUES ($1, $2)",
      [input.name, input.icon ?? "Database"],
    );
    const databaseId = (result as { lastInsertId: number }).lastInsertId;
    await db.execute(
      `INSERT INTO database_views
        (database_id, name, view_type, config, is_system, is_default, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [databaseId, "All items", "table", "{}", 1, 1, 0],
    );
    return databaseId;
  });
}
```

The repository test from Step 2 must observe both inserts and the transaction boundaries. Existing callers still receive only the numeric database id.

- [ ] **Step 7: Implement saved-view CRUD**

Add these functions after the database CRUD section:

```typescript
export async function getViews(databaseId: number): Promise<DatabaseView[]>;
export async function createView(input: DatabaseViewInput): Promise<number>;
export async function updateView(id: number, patch: DatabaseViewPatch): Promise<void>;
export async function deleteView(id: number): Promise<void>;
export async function duplicateView(id: number): Promise<number>;
export async function setDefaultView(databaseId: number, viewId: number): Promise<void>;
```

Implement them with these rules:

- `getViews` selects `database_views` by database id ordered by `sort_order, created_at`.
- `createView` inserts the supplied view. If it is the first view for the database, force `is_default = 1`; otherwise default to `0`.
- `updateView` supports name, view type, serialized config, default flag, and sort order. When setting a view default, use `withTransaction` to clear the database’s existing default first, then set the target.
- `deleteView` first selects `is_system` and `database_id`. Reject with `new Error("Cannot delete system view")` when `is_system === 1`. Delete the row otherwise. If it was the default, set the first remaining view as default in the same transaction.
- `duplicateView` copies name with ` (copy)` suffix, view type, config, and sort order after the source. The duplicate is not the default and is not a system view.
- Every update sets `updated_at = datetime('now')`.

Add imports for `DatabaseView`, `DatabaseViewInput`, and `DatabaseViewPatch`.

- [ ] **Step 8: Run repository tests**

Run:

```bash
rtk npm run test:run -- src/db/repositories/databases.test.ts
```

Expected output: all database repository tests pass, including the new row and saved-view tests.

## Task 5: Add Backup and Restore Support

**Files:**
- Modify: `src/lib/backupSchema.ts`
- Modify: `src/lib/dataExport.ts`
- Modify: `src/lib/backupSchema.test.ts`
- Modify: `src/lib/dataExport.test.ts`

- [ ] **Step 1: Add failing backup validation tests**

Append these tests to `src/lib/backupSchema.test.ts`:

```typescript
it("accepts new database row fields and saved views", () => {
  const result = validateBackup({
    version: 2,
    data: {
      databases: [{ id: 1, name: "Books" }],
      database_rows: [{ id: 2, database_id: 1, title: "Dune", body: "Notes" }],
      database_views: [
        {
          id: 3,
          database_id: 1,
          name: "All items",
          view_type: "table",
          config: "{}",
          is_system: 1,
          is_default: 1,
        },
      ],
    },
  });
  expect(result.data.database_rows?.[0].title).toBe("Dune");
  expect(result.data.database_views).toHaveLength(1);
});

it("accepts old database rows without title or body", () => {
  const result = validateBackup({
    version: 1,
    data: { database_rows: [{ id: 2, database_id: 1 }] },
  });
  expect(result.data.database_rows).toHaveLength(1);
});
```

- [ ] **Step 2: Run the backup tests and verify the new tests fail**

Run:

```bash
rtk npm run test:run -- src/lib/backupSchema.test.ts
```

Expected result before implementation: FAIL because `database_views` is not a recognized table.

- [ ] **Step 3: Update backup table declarations**

In `src/lib/backupSchema.ts`:

- Add `title` and `body` to `database_rows.allowed`.
- Leave `database_rows.required` as `['id', 'database_id']`.
- Add this `database_views` entry after `databases` and before `database_columns`:

```typescript
database_views: {
  allowed: [
    "id",
    "database_id",
    "name",
    "view_type",
    "config",
    "is_system",
    "is_default",
    "sort_order",
    "created_at",
    "updated_at",
  ],
  required: ["id", "database_id", "name", "view_type"],
},
```

Keep old backups valid by not requiring `config`, `is_system`, `is_default`, `sort_order`, or timestamps.

- [ ] **Step 4: Add `database_views` to export and import order**

In `src/lib/dataExport.ts`:

- Add `database_views` to `TABLES` after `databases` and before `database_columns`.
- Add `database_views` to `INSERT_ORDER` after `databases` and before `database_columns`.

This order ensures databases exist before views and views exist before child column/row/cell inserts. The reverse order already handles deletion during restore.

- [ ] **Step 5: Add restore coverage**

Append this test inside `describe("importAllData")` in `src/lib/dataExport.test.ts`:

```typescript
it("restores saved views before database columns", async () => {
  mocks.readTextFile.mockResolvedValue(
    JSON.stringify({
      version: 2,
      data: {
        databases: [{ id: 1, name: "Books" }],
        database_views: [
          {
            id: 2,
            database_id: 1,
            name: "Reading",
            view_type: "table",
            config: "{}",
            is_system: 0,
            is_default: 0,
          },
        ],
        database_columns: [
          { id: 3, database_id: 1, name: "Status", column_type: "text" },
        ],
      },
    }),
  );

  await expect(importAllData()).resolves.toBe(true);
  const statements = mockExecute.mock.calls.map((call) => String(call[0]));
  expect(statements.some((statement) => statement.includes("INSERT INTO database_views"))).toBe(true);
  expect(statements.findIndex((statement) => statement.includes("INSERT INTO database_views"))).toBeLessThan(
    statements.findIndex((statement) => statement.includes("INSERT INTO database_columns")),
  );
});
```

Add one more assertion after the ordering assertion:

```typescript
expect(statements.some((statement) => statement.includes("UPDATE database_rows SET title"))).toBe(true);
```

After the restore insert loop, `importAllData` must run a title backfill using the same first-text-column query as migration 19. This makes old backups with rows that omit `title` usable after their cells are restored.

Use this exact statement:

```typescript
await db.execute(`
  UPDATE database_rows
  SET title = COALESCE(
    (
      SELECT c.value
      FROM database_cells c
      JOIN database_columns col ON col.id = c.column_id
      WHERE c.row_id = database_rows.id
        AND col.column_type = 'text'
        AND c.value IS NOT NULL
        AND c.value != ''
      ORDER BY col.sort_order, col.created_at
      LIMIT 1
    ),
    'Row ' || database_rows.id
  )
  WHERE title IS NULL OR title = ''
`);
```

- [ ] **Step 6: Run backup and export tests**

Run:

```bash
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
```

Expected output: all tests pass, including version 1 compatibility and the new saved-view round trip.

## Task 6: Validate Plan 1 as a Complete Foundation

**Files:**
- No new files; validate all files changed in Tasks 1–5.

- [ ] **Step 1: Run the focused TypeScript suites**

```bash
rtk npm run test:run -- src/db/repositories/databases.test.ts src/lib/databaseViews.test.ts src/lib/backupSchema.test.ts src/lib/dataExport.test.ts
```

Expected output: all listed suites pass.

- [ ] **Step 2: Run TypeScript compilation**

```bash
rtk npm run build
```

Expected output: TypeScript compilation and Vite build complete without errors.

- [ ] **Step 3: Run Rust migration validation**

```bash
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected output: all migration tests pass and the catalog contains versions 1 through 19.

- [ ] **Step 4: Inspect the diff for scope and formatting**

```bash
rtk git diff --check
rtk git diff -- src-tauri/src/migrations.rs src/db/types.ts src/db/repositories/databases.ts src/lib/databaseViews.ts src/lib/backupSchema.ts src/lib/dataExport.ts
```

Expected output: no whitespace errors, no edits to UI files, and no migration versions other than the appended 19.

## Plan 1 Exit Criteria

Plan 1 is complete only when all of these are true:

- Migration 19 upgrades existing rows without losing ids or cells.
- Relation columns can be inserted and validated by SQLite.
- Every existing database has exactly one protected `All items` view after migration.
- New databases create their system view through the repository.
- Row title/body updates and row-to-database lookup are available.
- Saved-view CRUD enforces the system-view and default-view rules.
- FTS finds row title, body, and custom property values.
- Old and new backups validate and restore.
- Focused TypeScript and Rust tests pass.
