import { getDb, withTransaction } from "../index";
import { getMeta, setMeta } from "./meta";
import type {
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseColumnInput,
  DatabaseColumnPatch,
  DatabaseInput,
  DatabasePatch,
  DatabaseRow,
  DatabaseRowPatch,
  DatabaseView,
  DatabaseViewInput,
  DatabaseViewPatch,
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
  // Remap a sort/filter rule's columnId. The `in` guard narrows the access
  // (TS checks it) instead of an unchecked inline cast.
  const remapRuleColumnId = (rule: unknown): unknown => {
    if (rule && typeof rule === "object" && "columnId" in rule) {
      return { ...rule, columnId: mapId(rule.columnId) };
    }
    return rule;
  };
  const result: Record<string, unknown> = { ...parsed };
  if (Array.isArray(parsed.visibleColumnIds)) {
    result.visibleColumnIds = parsed.visibleColumnIds.map(mapId);
  }
  if (Array.isArray(parsed.cardPropertyIds)) {
    result.cardPropertyIds = parsed.cardPropertyIds.map(mapId);
  }
  if (Array.isArray(parsed.sort)) {
    result.sort = parsed.sort.map(remapRuleColumnId);
  }
  if (Array.isArray(parsed.filters)) {
    result.filters = parsed.filters.map(remapRuleColumnId);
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

// Mirrors createDatabase (auto "All items" view included) so a duplicate
// never leaves an orphaned copy behind: the whole copy runs in one
// transaction. Helper calls are inlined because they re-enter the gated
// getDb(), which would queue behind this transaction and deadlock.
export async function duplicateDatabase(id: number): Promise<number> {
  return withTransaction(async (db) => {
    const sourceRows = await db.select<Database[]>(
      "SELECT * FROM databases WHERE id = $1",
      [id],
    );
    const source = sourceRows[0];
    if (!source) throw new Error(`Database ${id} not found`);

    const created = await db.execute(
      "INSERT INTO databases (name, icon) VALUES ($1, $2)",
      [`${source.name} (copy)`, source.icon ?? "Database"],
    );
    const newId = (created as { lastInsertId: number }).lastInsertId;

    // Columns — build an old-id -> new-id map for cells and view configs.
    const columns = await db.select<DatabaseColumn[]>(
      "SELECT * FROM database_columns WHERE database_id = $1 ORDER BY sort_order, created_at",
      [id],
    );
    const columnIdMap = new Map<number, number>();
    for (const col of columns) {
      const colResult = await db.execute(
        "INSERT INTO database_columns (database_id, name, column_type, config) VALUES ($1, $2, $3, $4)",
        [newId, col.name, col.column_type, col.config ?? "{}"],
      );
      const newColId = (colResult as { lastInsertId: number }).lastInsertId;
      columnIdMap.set(col.id, newColId);
      await db.execute(
        "UPDATE database_columns SET sort_order = $1 WHERE id = $2",
        [col.sort_order, newColId],
      );
    }

    // Rows + cells.
    const rows = await db.select<DatabaseRow[]>(
      "SELECT * FROM database_rows WHERE database_id = $1 ORDER BY sort_order ASC",
      [id],
    );
    const rowIdMap = new Map<number, number>();
    for (const row of rows) {
      const rowResult = await db.execute(
        "INSERT INTO database_rows (database_id, title, body) VALUES ($1, $2, $3)",
        [newId, row.title, row.body],
      );
      const newRowId = (rowResult as { lastInsertId: number }).lastInsertId;
      rowIdMap.set(row.id, newRowId);
      await db.execute(
        "UPDATE database_rows SET sort_order = $1 WHERE id = $2",
        [row.sort_order, newRowId],
      );
    }
    if (rows.length > 0) {
      const rowIds = rows.map((r) => r.id);
      const placeholders = rowIds.map((_, i) => `$${i + 1}`).join(", ");
      const cells = await db.select<DatabaseCell[]>(
        `SELECT * FROM database_cells WHERE row_id IN (${placeholders})`,
        rowIds,
      );
      for (const cell of cells) {
        const newRowId = rowIdMap.get(cell.row_id);
        const newColId = columnIdMap.get(cell.column_id);
        if (newRowId === undefined || newColId === undefined) continue;
        await db.execute(
          `INSERT INTO database_cells (row_id, column_id, value)
           VALUES ($1, $2, $3)
           ON CONFLICT(row_id, column_id) DO UPDATE SET value = $3`,
          [newRowId, newColId, cell.value],
        );
      }
    }

    // Views — replace the auto-created "All items" with copies of the source
    // views, remapping column-id references inside each config.
    await db.execute("DELETE FROM database_views WHERE database_id = $1", [newId]);
    const sourceViews = await db.select<DatabaseView[]>(
      "SELECT * FROM database_views WHERE database_id = $1 ORDER BY sort_order, created_at",
      [id],
    );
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

    // The auto-created "All items" view mirrors createDatabase; copy it too
    // when the source has no views at all, so the duplicate is never view-less.
    if (sourceViews.length === 0) {
      await db.execute(
        `INSERT INTO database_views
          (database_id, name, view_type, config, is_system, is_default, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [newId, "All items", "table", "{}", 1, 1, 0],
      );
    }

    return newId;
  });
}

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
  await withTransaction(async (db) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.execute(
        "UPDATE database_columns SET sort_order = $1 WHERE id = $2 AND database_id = $3",
        [i, orderedIds[i], databaseId],
      );
    }
  });
}

// ── Rows ─────────────────────────────────────────────────────────────────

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

export async function createRow(databaseId: number): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO database_rows (database_id, title, body) VALUES ($1, 'Untitled', '')",
    [databaseId],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function updateRow(id: number, patch: DatabaseRowPatch): Promise<void> {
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
  const db = await getDb();
  await db.execute(
    `UPDATE database_rows SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function getDatabaseIdForRow(rowId: number): Promise<number | null> {
  const db = await getDb();
  const rows = await db.select<{ database_id: number }[]>(
    "SELECT database_id FROM database_rows WHERE id = $1",
    [rowId],
  );
  return rows[0]?.database_id ?? null;
}

export async function getRow(id: number): Promise<DatabaseRow | null> {
  const db = await getDb();
  const rows = await db.select<DatabaseRow[]>(
    "SELECT * FROM database_rows WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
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
  await updateRow(newId, {
    title: source.title === "Untitled" ? "Untitled" : `${source.title} (copy)`,
    body: source.body,
  });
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
  await withTransaction(async (db) => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.execute(
        "UPDATE database_rows SET sort_order = $1 WHERE id = $2 AND database_id = $3",
        [i, orderedIds[i], databaseId],
      );
    }
  });
}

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

// ── Saved views ─────────────────────────────────────────────────────────

export async function getViews(databaseId: number): Promise<DatabaseView[]> {
  const db = await getDb();
  return db.select<DatabaseView[]>(
    "SELECT * FROM database_views WHERE database_id = $1 ORDER BY sort_order, created_at",
    [databaseId],
  );
}

export async function createView(input: DatabaseViewInput): Promise<number> {
  const db = await getDb();
  const existing = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM database_views WHERE database_id = $1",
    [input.database_id],
  );
  const isDefault = existing[0]?.count === 0 ? 1 : 0;
  const result = await db.execute(
    `INSERT INTO database_views (database_id, name, view_type, config, is_system, is_default, sort_order)
     VALUES ($1, $2, $3, $4, 0, $5, COALESCE((SELECT MAX(sort_order) + 1 FROM database_views WHERE database_id = $1), 0))`,
    [input.database_id, input.name, input.view_type, input.config, isDefault],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function updateView(id: number, patch: DatabaseViewPatch): Promise<void> {
  const db = await getDb();
  // ponytail: default swap handled separately before field update
  if (patch.is_default === 1) {
    const view = await db.select<{ database_id: number }[]>(
      "SELECT database_id FROM database_views WHERE id = $1", [id]
    );
    if (view.length > 0) {
      await withTransaction(async (tx) => {
        await tx.execute(
          "UPDATE database_views SET is_default = 0 WHERE database_id = $1 AND is_default = 1",
          [view[0].database_id],
        );
        await tx.execute(
          "UPDATE database_views SET is_default = 1, updated_at = datetime('now') WHERE id = $1",
          [id],
        );
      });
    }
  }
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (column: string, value: unknown) => {
    sets.push(`${column} = $${values.length + 2}`);
    values.push(value);
  };
  if (patch.name !== undefined) add("name", patch.name);
  if (patch.view_type !== undefined) add("view_type", patch.view_type);
  if (patch.config !== undefined) add("config", patch.config);
  if (patch.sort_order !== undefined) add("sort_order", patch.sort_order);
  if (patch.is_default !== undefined && patch.is_default !== 1) add("is_default", patch.is_default);
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  await db.execute(
    `UPDATE database_views SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function deleteView(id: number): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ is_system: number; database_id: number }[]>(
    "SELECT is_system, database_id FROM database_views WHERE id = $1",
    [id],
  );
  if (rows.length === 0) return;
  if (rows[0].is_system === 1) throw new Error("Cannot delete system view");
  const databaseId = rows[0].database_id;
  await db.execute("DELETE FROM database_views WHERE id = $1", [id]);
  const remaining = await db.select<{ id: number }[]>(
    "SELECT id FROM database_views WHERE database_id = $1 ORDER BY sort_order, created_at LIMIT 1",
    [databaseId],
  );
  if (remaining.length > 0) {
    const wasDefault = await db.select<{ count: number }[]>(
      "SELECT COUNT(*) as count FROM database_views WHERE database_id = $1 AND is_default = 1",
      [databaseId],
    );
    if (wasDefault[0]?.count === 0) {
      await db.execute(
        "UPDATE database_views SET is_default = 1 WHERE id = $1",
        [remaining[0].id],
      );
    }
  }
}

export async function duplicateView(id: number): Promise<number> {
  const db = await getDb();
  const source = await db.select<DatabaseView[]>(
    "SELECT * FROM database_views WHERE id = $1", [id]
  );
  if (source.length === 0) throw new Error("View not found");
  const s = source[0];
  const result = await db.execute(
    `INSERT INTO database_views (database_id, name, view_type, config, is_system, is_default, sort_order)
     VALUES ($1, $2, $3, $4, 0, 0, COALESCE((SELECT MAX(sort_order) + 1 FROM database_views WHERE database_id = $1), 0))`,
    [s.database_id, `${s.name} (copy)`, s.view_type, s.config],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function setDefaultView(databaseId: number, viewId: number): Promise<void> {
  return withTransaction(async (tx) => {
    await tx.execute(
      "UPDATE database_views SET is_default = 0 WHERE database_id = $1 AND is_default = 1",
      [databaseId],
    );
    await tx.execute(
      "UPDATE database_views SET is_default = 1, updated_at = datetime('now') WHERE id = $1",
      [viewId],
    );
  });
}

// ── Last active view memory ───────────────────────────────────────────────

function lastViewKey(databaseId: number): string {
  return `db:${databaseId}:lastView`;
}

export async function getLastActiveViewId(
  databaseId: number,
): Promise<number | null> {
  const raw = await getMeta(lastViewKey(databaseId));
  if (raw === null) return null;
  // Number("") is 0 — an empty value must not masquerade as a view id.
  const value = Number(raw);
  return raw !== "" && Number.isInteger(value) ? value : null;
}

export async function setLastActiveViewId(
  databaseId: number,
  viewId: number,
): Promise<void> {
  await setMeta(lastViewKey(databaseId), String(viewId));
}
