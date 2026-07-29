# Databases Plan 5: Search Integration & Backup

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate database rows into Aria's global search (FTS5) and backup/restore system.

**Architecture:** Add SQLite triggers to keep the FTS5 `search_index` in sync with `database_cells` changes. Add a new result type in `SearchPalette` for database rows. Add the 4 new database tables to the backup export/import system.

**Tech Stack:** SQLite FTS5, TypeScript, React 18

## Global Constraints

- Prefix all terminal commands with `rtk`
- Run `npm run check` before merging
- FTS5 triggers follow the exact pattern used for tasks, notes, projects, etc. (see existing migration 3)
- Backup follows the pattern in `src/lib/dataExport.ts` and `src/lib/backupSchema.ts`
- Sentence case for all UI copy, no exclamation points

---

## File Structure

| File | Action | Purpose |
|---|---|---|
| `src-tauri/src/migrations.rs` | Modify | Add migration 18: FTS5 triggers for database_cells |
| `src/components/search/SearchPalette.tsx` | Modify | Add database_row result type and navigation |
| `src/lib/dataExport.ts` | Modify | Add database tables to export |
| `src/lib/backupSchema.ts` | Modify | Add database tables to import/restore |
| `src/lib/dataExport.test.ts` | Modify | Add tests for database export |
| `src/lib/backupSchema.test.ts` | Modify | Add tests for database import |
| `src/db/repositories/search.ts` | Modify | Add database_row entity type support |

---

### Task 1: Add FTS5 triggers for database rows (migration 18)

**Files:**
- Modify: `src-tauri/src/migrations.rs`

**Interfaces:**
- Produces: FTS5 triggers that sync database_cells to search_index

- [ ] **Step 1: Read the existing FTS5 triggers pattern**

Read `src-tauri/src/migrations.rs` and find migration 3 (`create_fts5_search_index`) to understand the trigger pattern. The existing triggers INSERT/UPDATE/DELETE on the `search_index` FTS5 table when source tables change.

- [ ] **Step 2: Add migration 18**

Add a new migration entry at version 18:

```rust
Migration {
    version: 18,
    description: "add_database_fts5_triggers",
    sql: "
        -- Helper: get the first text column value for a row
        -- Triggers fire on database_cells changes

        -- When a cell is inserted, update the search index for that row
        CREATE TRIGGER IF NOT EXISTS database_cells_ai AFTER INSERT ON database_cells
        BEGIN
            INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
            SELECT
                'database_row',
                NEW.row_id,
                COALESCE(
                    (SELECT c.value FROM database_cells c
                     JOIN database_columns col ON c.column_id = col.id
                     WHERE c.row_id = NEW.row_id AND col.column_type = 'text'
                     ORDER BY col.sort_order LIMIT 1),
                    'Row ' || NEW.row_id
                ),
                (SELECT GROUP_CONCAT(c.value, ' ')
                 FROM database_cells c
                 WHERE c.row_id = NEW.row_id AND c.value IS NOT NULL AND c.value != ''
                );
        END;

        -- When a cell is updated, update the search index for that row
        CREATE TRIGGER IF NOT EXISTS database_cells_au AFTER UPDATE ON database_cells
        BEGIN
            INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
            SELECT
                'database_row',
                NEW.row_id,
                COALESCE(
                    (SELECT c.value FROM database_cells c
                     JOIN database_columns col ON c.column_id = col.id
                     WHERE c.row_id = NEW.row_id AND col.column_type = 'text'
                     ORDER BY col.sort_order LIMIT 1),
                    'Row ' || NEW.row_id
                ),
                (SELECT GROUP_CONCAT(c.value, ' ')
                 FROM database_cells c
                 WHERE c.row_id = NEW.row_id AND c.value IS NOT NULL AND c.value != ''
                );
        END;

        -- When a cell is deleted, update the search index for that row
        CREATE TRIGGER IF NOT EXISTS database_cells_ad AFTER DELETE ON database_cells
        BEGIN
            DELETE FROM search_index
            WHERE entity_type = 'database_row' AND entity_id = OLD.row_id;

            -- Re-index if the row still exists
            INSERT INTO search_index (entity_type, entity_id, title, content)
            SELECT
                'database_row',
                OLD.row_id,
                COALESCE(
                    (SELECT c.value FROM database_cells c
                     JOIN database_columns col ON c.column_id = col.id
                     WHERE c.row_id = OLD.row_id AND col.column_type = 'text'
                     ORDER BY col.sort_order LIMIT 1),
                    'Row ' || OLD.row_id
                ),
                (SELECT GROUP_CONCAT(c.value, ' ')
                 FROM database_cells c
                 WHERE c.row_id = OLD.row_id AND c.value IS NOT NULL AND c.value != ''
                )
            WHERE EXISTS (SELECT 1 FROM database_rows WHERE id = OLD.row_id);
        END;

        -- When a row is deleted, clean up search index
        CREATE TRIGGER IF NOT EXISTS database_rows_ad AFTER DELETE ON database_rows
        BEGIN
            DELETE FROM search_index
            WHERE entity_type = 'database_row' AND entity_id = OLD.id;
        END;

        -- Backfill existing data
        INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
        SELECT
            'database_row',
            r.id,
            COALESCE(
                (SELECT c.value FROM database_cells c
                 JOIN database_columns col ON c.column_id = col.id
                 WHERE c.row_id = r.id AND col.column_type = 'text'
                 ORDER BY col.sort_order LIMIT 1),
                'Row ' || r.id
            ),
            (SELECT GROUP_CONCAT(c.value, ' ')
             FROM database_cells c
             WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
            )
        FROM database_rows r;
    ",
    kind: MigrationKind::Up,
},
```

- [ ] **Step 3: Verify Rust compiles**

Run: `rtk cargo build --manifest-path src-tauri/Cargo.toml`
Expected: Build succeeds.

- [ ] **Step 4: Commit**

```bash
rtk git add src-tauri/src/migrations.rs
rtk git commit -m "feat(db): add migration 18 — FTS5 triggers for database rows"
```

---

### Task 2: Add database_row support to search repository

**Files:**
- Modify: `src/db/repositories/search.ts`

**Interfaces:**
- Consumes: `getDb` from `src/db/index.ts`
- Produces: `SearchResult` type now includes `"database_row"` as `entity_type`

- [ ] **Step 1: Read the current search repository**

Read `src/db/repositories/search.ts` to understand the `SearchResult` interface and how search works.

- [ ] **Step 2: Update SearchResult type**

If the `entity_type` field is a string union, add `"database_row"` to it:

```typescript
entity_type: "task" | "note" | "project" | "goal" | "checkpoint" | "mission" | "habit" | "database_row";
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors (the SearchPalette will need updating in the next task).

- [ ] **Step 4: Commit**

```bash
rtk git add src/db/repositories/search.ts
rtk git commit -m "feat(search): add database_row entity type"
```

---

### Task 3: Add database_row navigation to SearchPalette

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/search/SearchPalette.tsx`

**Interfaces:**
- Consumes: `SearchResult` from `src/db/repositories/search.ts`
- Produces: Navigation to databases view when a database_row result is clicked

- [ ] **Step 1: Add pendingDatabaseId state to App.tsx**

In `App.tsx`, add a new state variable after the existing pending states:

```typescript
const [pendingDatabaseId, setPendingDatabaseId] = useState<number | null>(null);
```

- [ ] **Step 2: Add onOpenDatabase callback**

Add a callback after the existing `onOpenGoal`:

```typescript
const onOpenDatabase = useCallback((databaseId: number) => {
  setPendingDatabaseId(databaseId);
  setActiveView("databases");
}, []);
```

- [ ] **Step 3: Pass props to DatabasesView**

Update the DatabasesView entry in the `views` Record to pass the pending database ID:

```typescript
databases: (
  <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
    <DatabasesView
      initialDatabaseId={pendingDatabaseId}
      onInitialDatabaseHandled={() => setPendingDatabaseId(null)}
    />
  </Suspense>
),
```

- [ ] **Step 4: Add database_row handling to SearchPalette onNavigate**

In the `onNavigate` handler inside `SearchPalette`, add a new case:

```typescript
} else if (result.entity_type === "database_row") {
  // We need to find which database this row belongs to
  // The entity_id is the row id, but we need the database id
  // For now, navigate to databases view — the row will be highlighted
  setPendingDatabaseId(result.entity_id);
  setActiveView("databases");
}
```

- [ ] **Step 5: Update DatabasesView to accept initialDatabaseId**

Modify `src/views/DatabasesView.tsx` to accept the new props:

```typescript
interface DatabasesViewProps {
  initialDatabaseId?: number | null;
  onInitialDatabaseHandled?: () => void;
}

export function DatabasesView({
  initialDatabaseId,
  onInitialDatabaseHandled,
}: DatabasesViewProps) {
```

Add a useEffect to handle the initial database ID:

```typescript
useEffect(() => {
  if (initialDatabaseId != null) {
    setSelectedDatabaseId(initialDatabaseId);
    onInitialDatabaseHandled?.();
  }
}, [initialDatabaseId, onInitialDatabaseHandled]);
```

- [ ] **Step 6: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 7: Commit**

```bash
rtk git add src/App.tsx src/components/search/SearchPalette.tsx src/views/DatabasesView.tsx
rtk git commit -m "feat(search): add database_row navigation from search"
```

---

### Task 4: Add database tables to backup export

**Files:**
- Modify: `src/lib/dataExport.ts`

**Interfaces:**
- Consumes: Repository functions from `src/db/repositories/databases.ts`
- Produces: Database tables included in JSON backup export

- [ ] **Step 1: Read the current dataExport.ts**

Read `src/lib/dataExport.ts` to understand the export pattern. Each table is exported by selecting all rows and adding them to a `BackupData` object.

- [ ] **Step 2: Add database table exports**

Add imports for the database repository functions and add the 4 new tables to the export:

```typescript
import {
  getAllDatabases,
  getColumns,
  getRows,
  getCells,
} from "../db/repositories/databases";
```

In the export function, add these calls (follow the existing pattern):

```typescript
// Database tables
const allDatabases = await db.select<Record<string, unknown>[]>(
  "SELECT * FROM databases ORDER BY id",
);
const allDatabaseColumns = await db.select<Record<string, unknown>[]>(
  "SELECT * FROM database_columns ORDER BY id",
);
const allDatabaseRows = await db.select<Record<string, unknown>[]>(
  "SELECT * FROM database_rows ORDER BY id",
);
const allDatabaseCells = await db.select<Record<string, unknown>[]>(
  "SELECT * FROM database_cells ORDER BY id",
);

data.databases = allDatabases;
data.database_columns = allDatabaseColumns;
data.database_rows = allDatabaseRows;
data.database_cells = allDatabaseCells;
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
rtk git add src/lib/dataExport.ts
rtk git commit -m "feat(backup): add database tables to export"
```

---

### Task 5: Add database tables to backup import

**Files:**
- Modify: `src/lib/backupSchema.ts`

**Interfaces:**
- Consumes: `BackupData` from `src/db/types.ts`
- Produces: Database tables restored during import

- [ ] **Step 1: Read the current backupSchema.ts**

Read `src/lib/backupSchema.ts` to understand the import pattern. Each table is restored by inserting rows from the backup data.

- [ ] **Step 2: Add database table imports**

In the restore function, add the database tables (follow the existing pattern for other tables):

```typescript
// Restore database tables (order matters for foreign keys)
if (data.databases) {
  await db.execute("DELETE FROM database_cells");
  await db.execute("DELETE FROM database_rows");
  await db.execute("DELETE FROM database_columns");
  await db.execute("DELETE FROM databases");

  for (const row of data.databases) {
    await db.execute(
      "INSERT INTO databases (id, name, icon, sort_order, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)",
      [row.id, row.name, row.icon, row.sort_order, row.created_at, row.updated_at],
    );
  }
}

if (data.database_columns) {
  for (const row of data.database_columns) {
    await db.execute(
      "INSERT INTO database_columns (id, database_id, name, column_type, config, sort_order, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [row.id, row.database_id, row.name, row.column_type, row.config, row.sort_order, row.created_at],
    );
  }
}

if (data.database_rows) {
  for (const row of data.database_rows) {
    await db.execute(
      "INSERT INTO database_rows (id, database_id, sort_order, created_at, updated_at) VALUES ($1, $2, $3, $4, $5)",
      [row.id, row.database_id, row.sort_order, row.created_at, row.updated_at],
    );
  }
}

if (data.database_cells) {
  for (const row of data.database_cells) {
    await db.execute(
      "INSERT INTO database_cells (id, row_id, column_id, value) VALUES ($1, $2, $3, $4)",
      [row.id, row.row_id, row.column_id, row.value],
    );
  }
}
```

- [ ] **Step 3: Update BackupTableName if needed**

Verify that `BackupTableName` in `src/db/types.ts` already includes the database tables (it should from Plan 1). If not, add them.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
rtk git add src/lib/backupSchema.ts
rtk git commit -m "feat(backup): add database tables to import"
```

---

### Task 6: Add tests for database backup

**Files:**
- Modify: `src/lib/dataExport.test.ts`
- Modify: `src/lib/backupSchema.test.ts`

**Interfaces:**
- Tests verify database tables are included in export and correctly restored on import

- [ ] **Step 1: Read the existing test files**

Read both test files to understand the testing pattern.

- [ ] **Step 2: Add export test for database tables**

In `dataExport.test.ts`, add a test that verifies database tables are included in the export output:

```typescript
it("exports database tables", async () => {
  // Arrange: mock database with database data
  mockSelect
    .mockResolvedValueOnce([{ id: 1, name: "Books", icon: "Book", sort_order: 0, created_at: "2026-07-29", updated_at: "2026-07-29" }])
    .mockResolvedValueOnce([{ id: 1, database_id: 1, name: "Title", column_type: "text", config: "{}", sort_order: 0, created_at: "2026-07-29" }])
    .mockResolvedValueOnce([{ id: 1, database_id: 1, sort_order: 0, created_at: "2026-07-29", updated_at: "2026-07-29" }])
    .mockResolvedValueOnce([{ id: 1, row_id: 1, column_id: 1, value: "The Great Gatsby" }]);

  // Act
  const result = await exportData();

  // Assert
  expect(result.databases).toHaveLength(1);
  expect(result.databases[0].name).toBe("Books");
  expect(result.database_columns).toHaveLength(1);
  expect(result.database_rows).toHaveLength(1);
  expect(result.database_cells).toHaveLength(1);
});
```

- [ ] **Step 3: Add import test for database tables**

In `backupSchema.test.ts`, add a test that verifies database tables are correctly restored:

```typescript
it("imports database tables", async () => {
  const backup = {
    databases: [{ id: 1, name: "Books", icon: "Book", sort_order: 0, created_at: "2026-07-29", updated_at: "2026-07-29" }],
    database_columns: [{ id: 1, database_id: 1, name: "Title", column_type: "text", config: "{}", sort_order: 0, created_at: "2026-07-29" }],
    database_rows: [{ id: 1, database_id: 1, sort_order: 0, created_at: "2026-07-29", updated_at: "2026-07-29" }],
    database_cells: [{ id: 1, row_id: 1, column_id: 1, value: "The Great Gatsby" }],
  };

  await importData(backup);

  expect(mockExecute).toHaveBeenCalledWith(
    expect.stringContaining("INSERT INTO databases"),
    expect.arrayContaining([1, "Books", "Book"]),
  );
});
```

- [ ] **Step 4: Run the tests**

Run: `rtk vitest run src/lib/dataExport.test.ts src/lib/backupSchema.test.ts`
Expected: All tests pass.

- [ ] **Step 5: Run the full test suite**

Run: `rtk vitest run`
Expected: All tests pass.

- [ ] **Step 6: Run the design checks**

Run: `rtk npm run check:design`
Expected: All checks pass.

- [ ] **Step 7: Commit**

```bash
rtk git add src/lib/dataExport.test.ts src/lib/backupSchema.test.ts
rtk git commit -m "test(backup): add database export/import tests"
```

---

## Verification

After completing all tasks:

1. Run `rtk tsc` — no TypeScript errors
2. Run `rtk vitest run` — all tests pass
3. Run `rtk cargo build --manifest-path src-tauri/Cargo.toml` — Rust compiles
4. Run `rtk npm run check:design` — design contract passes
5. Search (Ctrl+F) finds database row content
6. Clicking a search result navigates to the database and highlights the row
7. Export includes database tables in the JSON
8. Import correctly restores database tables
9. Full round-trip: create database → add rows → export → delete database → import → data restored
