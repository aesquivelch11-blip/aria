import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKUP_TABLES } from "./backupSchema";
import { INSERT_ORDER, TABLES } from "./dataExport";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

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

const MIGRATIONS_PATH = resolve(process.cwd(), "src-tauri/src/migrations.rs");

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
      schema.set(name, columns.map((column) => column.name));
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
