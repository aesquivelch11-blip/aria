# Databases Refinement — Plan 2: Repository Layer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add/fix the storage functions the UI plans depend on: database drag-reorder, full-fidelity database duplication (rows + cells + views), removal of the silent 500-row cap, and per-database last-active-view memory.

**Architecture:** All changes live in `src/db/repositories/databases.ts` (plus `_meta` helpers reused from `src/db/repositories/meta.ts`). Tests use the existing SQL mock harness: `mockSelect`/`mockExecute` from `src/test/mocks/tauri-sql`. Tests assert the SQL text and bind parameters passed to the mock, and/or drive functions with mocked return values.

**Tech Stack:** TypeScript, `@tauri-apps/plugin-sql` (mocked in tests), Vitest.

## Global Constraints

- Node 22; TypeScript strict; Vitest 2; Biome format/lint.
- Repository functions get a client via `const db = await getDb();` then call `db.execute(sql, params)` (writes) or `db.select<T>(sql, params)` (reads). Multi-statement atomic writes use `await withTransaction(async (db) => { ... })`, which emits `BEGIN` + your statements + `COMMIT` — so a transaction with N inner `execute` calls results in **N + 2** total `mockExecute` calls.
- SQL placeholders are `$1`, `$2`, … (1-indexed).
- `_meta` is a key/value table; use `getMeta(key)` / `setMeta(key, value)` from `./meta` (do not write raw `_meta` SQL in `databases.ts`).
- Run one test file: `npx vitest run src/db/repositories/databases.test.ts`. Run one test: add `-t "<name>"`.
- Do not run project-wide lint/format; commit only files the task changed.

## File Structure

- `src/db/repositories/databases.ts` — MODIFY: add `reorderDatabases`, rewrite `duplicateDatabase`, change `getRows`, add `getLastActiveViewId` / `setLastActiveViewId`, add a private `remapViewConfigColumnIds` helper.
- `src/db/repositories/databases.test.ts` — MODIFY: add tests for each of the above.

The existing test file already imports `mockSelect`, `mockExecute`, and the repo functions, and has a `beforeEach` that clears the mocks. Add new `it(...)` tests and extend the import list as noted per task.

---

### Task 1: `reorderDatabases`

**Files:**
- Modify: `src/db/repositories/databases.ts` (add function after `duplicateDatabase`, before the `// ── Columns ──` comment at line 109)
- Modify: `src/db/repositories/databases.test.ts` (add test; add `reorderDatabases` to the import block at lines 6-33)

**Interfaces:**
- Consumes: `withTransaction` (already imported at line 1).
- Produces: `export async function reorderDatabases(orderedIds: number[]): Promise<void>` — writes `sort_order = arrayIndex` for each database id, in one transaction. The Directory UI plan calls this after a drag.

- [x] **Step 1: Write the failing test**

Add `reorderDatabases` to the import list from `"./databases"` (lines 6-33). Then add this test inside `describe("database CRUD", ...)` (after the "duplicates a database" test, before that describe's closing `});`):

```ts
    it("reorders databases in one transaction", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderDatabases([3, 1, 2]);

      // BEGIN + 3 UPDATEs + COMMIT = 5
      expect(mockExecute).toHaveBeenCalledTimes(5);
      expect(mockExecute).toHaveBeenCalledWith(
        "UPDATE databases SET sort_order = $1 WHERE id = $2",
        [0, 3],
      );
      expect(mockExecute).toHaveBeenCalledWith(
        "UPDATE databases SET sort_order = $1 WHERE id = $2",
        [2, 2],
      );
    });
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "reorders databases in one transaction"`
Expected: FAIL — `reorderDatabases is not a function` (or import error).

- [x] **Step 3: Implement `reorderDatabases`**

In `src/db/repositories/databases.ts`, add after `duplicateDatabase` (i.e. after line 107's closing `}`), before `// ── Columns ──`:

```ts
export async function reorderDatabases(orderedIds: number[]): Promise<void> {
  await withTransaction(async (db) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.execute(
        "UPDATE databases SET sort_order = $1 WHERE id = $2",
        [i, orderedIds[i]],
      );
    }
  });
}
```

- [x] **Step 4: Run the test and verify it passes**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "reorders databases in one transaction"`
Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/db/repositories/databases.ts src/db/repositories/databases.test.ts
git commit -m "feat(db): add reorderDatabases"
```

---

### Task 2: `getRows` loads all rows when no limit is given

**Files:**
- Modify: `src/db/repositories/databases.ts:170-188` (the `getRows` function)
- Modify: `src/db/repositories/databases.test.ts` (add tests)

**Interfaces:**
- Consumes: nothing new.
- Produces: `getRows(databaseId)` (no `limit`) issues **no** `LIMIT`/`OFFSET` clause and returns every row. `getRows(databaseId, { limit, offset })` keeps the bounded behavior. Signature unchanged; only the default changes (the `limit` default of 500 is removed).

- [x] **Step 1: Write the failing tests**

Add these tests inside a new `describe` block (place it after the existing `describe("column CRUD", ...)` block, still inside the top-level `describe("databases repository", ...)`):

```ts
  describe("row loading", () => {
    it("loads every row (no LIMIT) when no limit option is given", async () => {
      mockSelect.mockResolvedValue([]);

      await getRows(1);

      expect(mockSelect).toHaveBeenCalledWith(
        "SELECT * FROM database_rows WHERE database_id = $1 ORDER BY sort_order ASC",
        [1],
      );
    });

    it("applies LIMIT/OFFSET only when a limit option is given", async () => {
      mockSelect.mockResolvedValue([]);

      await getRows(1, { limit: 10, offset: 5 });

      expect(mockSelect).toHaveBeenCalledWith(
        "SELECT * FROM database_rows WHERE database_id = $1 ORDER BY sort_order ASC LIMIT $2 OFFSET $3",
        [1, 10, 5],
      );
    });
  });
```

`getRows` is already imported in the existing import block (line 18). No import change needed.

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "row loading"`
Expected: FAIL — the "no LIMIT" test fails because the current code always appends `LIMIT $2 OFFSET $3`.

- [x] **Step 3: Rewrite `getRows`**

Replace the entire current `getRows` body (lines 170-188) with:

```ts
export async function getRows(
  databaseId: number,
  options?: {
    orderBy?: "sort_order" | "created_at" | "updated_at";
    orderDir?: "ASC" | "DESC";
    offset?: number;
    limit?: number;
  },
): Promise<DatabaseRow[]> {
  const db = await getDb();
  const orderBy = options?.orderBy ?? "sort_order";
  const orderDir = options?.orderDir ?? "ASC";
  const base = `SELECT * FROM database_rows WHERE database_id = $1 ORDER BY ${orderBy} ${orderDir}`;
  if (options?.limit === undefined) {
    return db.select<DatabaseRow[]>(base, [databaseId]);
  }
  const offset = options.offset ?? 0;
  return db.select<DatabaseRow[]>(
    `${base} LIMIT $2 OFFSET $3`,
    [databaseId, options.limit, offset],
  );
}
```

- [x] **Step 4: Run the tests and verify they pass**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "row loading"`
Expected: PASS (2 passed).

- [x] **Step 5: Run the whole repository test file (no regressions)**

Run: `npx vitest run src/db/repositories/databases.test.ts`
Expected: PASS (all tests, including pre-existing ones).

- [x] **Step 6: Commit**

```bash
git add src/db/repositories/databases.ts src/db/repositories/databases.test.ts
git commit -m "fix(db): remove silent 500-row cap in getRows"
```

---

### Task 3: Last-active-view memory helpers

**Files:**
- Modify: `src/db/repositories/databases.ts` (add import from `./meta`; add two functions near the end, after `setDefaultView`)
- Modify: `src/db/repositories/databases.test.ts` (add tests; add the two functions to the import block)

**Interfaces:**
- Consumes: `getMeta`, `setMeta` from `./meta`.
- Produces:
  - `getLastActiveViewId(databaseId: number): Promise<number | null>` — reads meta key `db:<id>:lastView`, returns the integer view id or `null`.
  - `setLastActiveViewId(databaseId: number, viewId: number): Promise<void>` — writes that meta key.
  The Views/Directory UI plan uses these to remember and restore the active view.

- [x] **Step 1: Write the failing tests**

Add `getLastActiveViewId` and `setLastActiveViewId` to the import block from `"./databases"`. Add this `describe` block after the views tests (before the top-level `describe`'s closing `});`):

```ts
  describe("last active view memory", () => {
    it("returns the stored view id as a number", async () => {
      mockSelect.mockResolvedValue([{ value: "5" }]);
      expect(await getLastActiveViewId(1)).toBe(5);
    });

    it("returns null when no view is remembered", async () => {
      mockSelect.mockResolvedValue([]);
      expect(await getLastActiveViewId(1)).toBeNull();
    });

    it("returns null when the stored value is not an integer", async () => {
      mockSelect.mockResolvedValue([{ value: "abc" }]);
      expect(await getLastActiveViewId(1)).toBeNull();
    });

    it("writes the view id under the per-database meta key", async () => {
      mockExecute.mockResolvedValue({});
      await setLastActiveViewId(3, 9);
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INTO _meta"),
        ["db:3:lastView", "9"],
      );
    });
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "last active view memory"`
Expected: FAIL — functions not exported.

- [x] **Step 3: Implement the helpers**

At the top of `src/db/repositories/databases.ts`, add this import directly below the existing `import { getDb, withTransaction } from "../index";` (line 1):

```ts
import { getMeta, setMeta } from "./meta";
```

Then add these functions at the very end of the file (after `setDefaultView`, line 453):

```ts
// ── Last active view memory ───────────────────────────────────────────────

function lastViewKey(databaseId: number): string {
  return `db:${databaseId}:lastView`;
}

export async function getLastActiveViewId(
  databaseId: number,
): Promise<number | null> {
  const raw = await getMeta(lastViewKey(databaseId));
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

export async function setLastActiveViewId(
  databaseId: number,
  viewId: number,
): Promise<void> {
  await setMeta(lastViewKey(databaseId), String(viewId));
}
```

- [x] **Step 4: Run the tests and verify they pass**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "last active view memory"`
Expected: PASS (4 passed).

- [x] **Step 5: Commit**

```bash
git add src/db/repositories/databases.ts src/db/repositories/databases.test.ts
git commit -m "feat(db): remember last active view per database"
```

---

### Task 4: `duplicateDatabase` copies rows, cells, and views

**Files:**
- Modify: `src/db/repositories/databases.ts:86-107` (rewrite `duplicateDatabase`) and add a private `remapViewConfigColumnIds` helper directly above it.
- Modify: `src/db/repositories/databases.test.ts` (replace the old "duplicates a database with columns but no rows" test with a full-copy test)

**Interfaces:**
- Consumes: `getDatabase`, `createDatabase`, `getColumns`, `createColumn`, `updateColumn`, `getRows`, `createRow`, `updateRow`, `getCellsForRows`, `upsertCell`, `getViews` (all in this file); `getDb`.
- Produces: `duplicateDatabase(id)` returns the new database id, having copied all columns (with order), all rows (title/body/order), all cells (remapped to the new column ids), and all views (with column-id references inside each view's `config` JSON remapped to the new column ids). Column order is preserved via `updateColumn(newColId, { sort_order })`.

- [x] **Step 1: Write the failing test**

Replace the existing test `it("duplicates a database with columns but no rows", ...)` (lines 126-134) with:

```ts
    it("duplicates a database with its columns, rows, cells, and views", async () => {
      const srcDb = {
        id: 1,
        name: "Books",
        icon: "Book",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };
      const srcColumn = {
        id: 10,
        database_id: 1,
        name: "Status",
        column_type: "select",
        config: "{}",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
      };
      const srcRow = {
        id: 20,
        database_id: 1,
        title: "Dune",
        body: "notes",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };
      const srcCell = { id: 30, row_id: 20, column_id: 10, value: "reading" };
      const srcView = {
        id: 40,
        database_id: 1,
        name: "All items",
        view_type: "table",
        config: JSON.stringify({ visibleColumnIds: [10], sort: [], filters: [], groupByColumnId: null }),
        is_system: 1,
        is_default: 1,
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };

      mockSelect.mockImplementation((sql: string) => {
        if (sql.includes("FROM databases WHERE id")) return Promise.resolve([srcDb]);
        if (sql.includes("FROM database_columns")) return Promise.resolve([srcColumn]);
        if (sql.includes("FROM database_rows WHERE database_id")) return Promise.resolve([srcRow]);
        if (sql.includes("FROM database_cells WHERE row_id IN")) return Promise.resolve([srcCell]);
        if (sql.includes("FROM database_views")) return Promise.resolve([srcView]);
        return Promise.resolve([]);
      });
      mockExecute.mockResolvedValue({ lastInsertId: 2 });

      const newId = await duplicateDatabase(1);
      expect(newId).toBe(2);

      const executedSql = mockExecute.mock.calls.map((call) => call[0] as string);
      expect(executedSql.some((s) => s.includes("INSERT INTO database_rows"))).toBe(true);
      expect(executedSql.some((s) => s.includes("INSERT INTO database_cells"))).toBe(true);
      // The auto "All items" view (from createDatabase) is wiped, then source views inserted.
      expect(executedSql.some((s) => s.includes("DELETE FROM database_views WHERE database_id"))).toBe(true);
      expect(
        executedSql.filter((s) => s.includes("INSERT INTO database_views")).length,
      ).toBeGreaterThanOrEqual(2);
    });
```

Ensure `updateColumn` is in the import block (it is — line 15). `createRow`, `updateRow`, `getCellsForRows`, `upsertCell`, `getViews` are already imported.

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "duplicates a database with its columns, rows, cells, and views"`
Expected: FAIL — the current `duplicateDatabase` copies only columns, so no `INSERT INTO database_rows` / `database_cells` / `DELETE FROM database_views` calls occur.

- [x] **Step 3: Rewrite `duplicateDatabase` and add the config-remap helper**

Replace the current `duplicateDatabase` (lines 86-107) with the following (this adds the private helper directly above it):

```ts
// Remap column-id references inside a view's config JSON to new column ids.
// String references (like "title") and unknown ids are left unchanged.
function remapViewConfigColumnIds(
  configJson: string,
  idMap: Map<number, number>,
): string {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(configJson);
  } catch {
    return configJson;
  }
  const mapId = (id: unknown): unknown =>
    typeof id === "number" && idMap.has(id) ? idMap.get(id) : id;
  const result: Record<string, unknown> = { ...parsed };
  if (Array.isArray(parsed.visibleColumnIds)) {
    result.visibleColumnIds = parsed.visibleColumnIds.map(mapId);
  }
  if (Array.isArray(parsed.cardPropertyIds)) {
    result.cardPropertyIds = parsed.cardPropertyIds.map(mapId);
  }
  if (Array.isArray(parsed.sort)) {
    result.sort = parsed.sort.map((rule) =>
      rule && typeof rule === "object"
        ? { ...rule, columnId: mapId((rule as { columnId: unknown }).columnId) }
        : rule,
    );
  }
  if (Array.isArray(parsed.filters)) {
    result.filters = parsed.filters.map((rule) =>
      rule && typeof rule === "object"
        ? { ...rule, columnId: mapId((rule as { columnId: unknown }).columnId) }
        : rule,
    );
  }
  if (parsed.groupByColumnId != null) {
    result.groupByColumnId = mapId(parsed.groupByColumnId);
  }
  if (parsed.columnWidths && typeof parsed.columnWidths === "object") {
    const widths: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(
      parsed.columnWidths as Record<string, unknown>,
    )) {
      const numKey = Number(key);
      const newKey =
        Number.isInteger(numKey) && idMap.has(numKey)
          ? String(idMap.get(numKey))
          : key;
      widths[newKey] = value;
    }
    result.columnWidths = widths;
  }
  return JSON.stringify(result);
}

export async function duplicateDatabase(id: number): Promise<number> {
  const source = await getDatabase(id);
  if (!source) throw new Error(`Database ${id} not found`);

  const newId = await createDatabase({
    name: `${source.name} (copy)`,
    icon: source.icon,
  });

  // Columns — build an old-id -> new-id map for cells and view configs.
  const columns = await getColumns(id);
  const columnIdMap = new Map<number, number>();
  for (const col of columns) {
    const newColId = await createColumn({
      database_id: newId,
      name: col.name,
      column_type: col.column_type,
      config: col.config,
    });
    columnIdMap.set(col.id, newColId);
    await updateColumn(newColId, { sort_order: col.sort_order });
  }

  // Rows + cells.
  const rows = await getRows(id);
  const cellsByRow = await getCellsForRows(rows.map((r) => r.id));
  for (const row of rows) {
    const newRowId = await createRow(newId);
    await updateRow(newRowId, {
      title: row.title,
      body: row.body,
      sort_order: row.sort_order,
    });
    for (const cell of cellsByRow.get(row.id) ?? []) {
      const newColId = columnIdMap.get(cell.column_id);
      if (newColId !== undefined) {
        await upsertCell(newRowId, newColId, cell.value);
      }
    }
  }

  // Views — replace the auto-created "All items" with copies of the source
  // views, remapping column-id references inside each config.
  const db = await getDb();
  await db.execute("DELETE FROM database_views WHERE database_id = $1", [newId]);
  const sourceViews = await getViews(id);
  for (const view of sourceViews) {
    await db.execute(
      `INSERT INTO database_views
        (database_id, name, view_type, config, is_system, is_default, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        newId,
        view.name,
        view.view_type,
        remapViewConfigColumnIds(view.config, columnIdMap),
        view.is_system,
        view.is_default,
        view.sort_order,
      ],
    );
  }

  return newId;
}
```

- [x] **Step 4: Run the test and verify it passes**

Run: `npx vitest run src/db/repositories/databases.test.ts -t "duplicates a database with its columns, rows, cells, and views"`
Expected: PASS.

- [x] **Step 5: Run the whole repository test file (no regressions)**

Run: `npx vitest run src/db/repositories/databases.test.ts`
Expected: PASS.

- [x] **Step 6: Commit**

```bash
git add src/db/repositories/databases.ts src/db/repositories/databases.test.ts
git commit -m "fix(db): duplicate database copies rows, cells, and views"
```

---

## Self-Review

- **Spec coverage:** reorderDatabases → story 43; getRows uncapped → story 32; last-active view helpers → stories 35-36 (consumed by the UI plan); duplicate full copy → story 46.
- **Placeholder scan:** none — every step has verbatim code.
- **Type consistency:** `getLastActiveViewId`/`setLastActiveViewId` names are reused verbatim by Plan 6. `remapViewConfigColumnIds` is private (not exported); it handles `cardPropertyIds` defensively so it stays correct after Plan 3 adds that field.
- **Dependency note:** Depends on Plan 1 only for migration ordering (this plan adds no migration). Blocks Plan 6 (Directory drag-reorder + view memory). No UI here.
