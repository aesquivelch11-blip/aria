import { confirm, open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { withRestoreExclusive, withTransaction } from "../db";
import { BACKUP_TABLES, validateBackup } from "./backupSchema";
import { formatLocalDateKey } from "./dateTime";

// ponytail: calendar_events_cache is excluded — it's a re-fetchable cache, not user data
export const TABLES = [
  "_meta",
  "tasks",
  "projects",
  "missions",
  "big_goals",
  "checkpoint_goals",
  "daily_systems",
  "daily_system_logs",
  "anti_goals",
  "notes",
  "check_ins",
  "habits",
  "habit_logs",
  "habit_skips",
  "calendar_entries",
  "databases",
  "database_views",
  "database_columns",
  "database_rows",
  "database_cells",
] as const;

/** Returns the written path, or null if the user cancelled the dialog. */
export async function exportAllData(): Promise<string | null> {
  const path = await save({
    defaultPath: `aria-backup-${formatLocalDateKey()}.json`,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path) return null;

  const data: Record<string, unknown[]> = {};
  // Route reads through the shared write queue so a concurrent restore
  // (withRestoreExclusive) cannot interleave and produce a torn backup.
  await withTransaction(async (db) => {
    for (const table of TABLES) {
      data[table] = await db.select(`SELECT * FROM ${table}`);
    }
  });

  await writeTextFile(
    path,
    JSON.stringify(
      { exportedAt: new Date().toISOString(), version: 2, data },
      null,
      2,
    ),
  );
  return path;
}

// Parents before children so foreign keys resolve on insert; deletes run in reverse.
// ponytail: note_tags is omitted — the table has no writers and never holds data.
export const INSERT_ORDER = [
  "_meta",
  "missions",
  "big_goals",
  "checkpoint_goals",
  "daily_systems",
  "daily_system_logs",
  "anti_goals",
  "projects",
  "notes",
  "check_ins",
  "habits",
  "habit_logs",
  "habit_skips",
  "calendar_entries",
  "databases",
  "database_views",
  "database_columns",
  "database_rows",
  "database_cells",
  "tasks",
] as const;

/**
 * Restores a backup written by exportAllData. Returns true when data was
 * restored, false when the user cancelled either dialog. Throws on invalid
 * files or DB errors. Replaces ALL existing data.
 */
export async function importAllData(): Promise<boolean> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path || typeof path !== "string") return false;

  const raw = JSON.parse(await readTextFile(path));
  const parsed = validateBackup(raw);

  const confirmed = await confirm(
    "Restoring this backup replaces ALL current data in Aria. This cannot be undone. Continue?",
    { title: "Restore backup", kind: "warning" },
  );
  if (!confirmed) return false;

  await withRestoreExclusive(async (db) => {
    // Children first so no row ever references an already-deleted parent.
    // The FTS5 triggers clean up and repopulate search_index automatically.
    for (const table of [...INSERT_ORDER].reverse()) {
      await db.execute(`DELETE FROM ${table}`);
    }
    for (const table of INSERT_ORDER) {
      const rows = parsed.data[table] ?? [];
      const allowed = new Set<string>(
        BACKUP_TABLES[table].allowed as readonly string[],
      );
      for (const row of rows) {
        const columns = Object.keys(row).filter((column) =>
          allowed.has(column),
        );
        const placeholders = columns
          .map((_, index) => `$${index + 1}`)
          .join(", ");
        await db.execute(
          `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
          columns.map((column) => (row as Record<string, unknown>)[column]),
        );
      }
    }
    // Backfill titles for pre-title backups: first text cell wins, else "Row <id>".
    await db.execute(`UPDATE database_rows SET title = COALESCE((SELECT c.value FROM database_cells c JOIN database_columns col ON col.id = c.column_id WHERE c.row_id = database_rows.id AND col.column_type = 'text' AND c.value IS NOT NULL AND c.value != '' ORDER BY col.sort_order, col.created_at LIMIT 1), 'Row ' || database_rows.id) WHERE title IS NULL OR title = ''`);
  });
  return true;
}
