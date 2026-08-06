import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const { DatabaseSync } = process.getBuiltinModule(
  "node:sqlite",
) as typeof import("node:sqlite");

const MIGRATIONS_PATH = resolve(process.cwd(), "src-tauri/src/migrations.rs");

// Extract each migration's SQL block (both r#"..."# and "..." forms), in order.
function migrationSqlBlocks(source: string): string[] {
  const pattern = /sql:\s*(?:r#"([\s\S]*?)"#|"([\s\S]*?)")/g;
  const blocks: string[] = [];
  let match: RegExpExecArray | null = pattern.exec(source);
  while (match !== null) {
    blocks.push(match[1] ?? match[2] ?? "");
    match = pattern.exec(source);
  }
  return blocks;
}

function replay(blocks: string[]) {
  const db = new DatabaseSync(":memory:");
  for (const block of blocks) db.exec(block);
  return db;
}

function indexedDatabases(db: InstanceType<typeof DatabaseSync>): string[] {
  const rows = db
    .prepare("SELECT title FROM search_index WHERE entity_type = 'database'")
    .all() as { title: string }[];
  return rows.map((r) => r.title);
}

describe("database name search index", () => {
  const blocks = migrationSqlBlocks(readFileSync(MIGRATIONS_PATH, "utf8"));

  it("indexes a database by name on insert", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      expect(indexedDatabases(db)).toEqual(["Books"]);
    } finally {
      db.close();
    }
  });

  it("removes the index row on delete", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      db.exec("DELETE FROM databases WHERE name = 'Books';");
      expect(indexedDatabases(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("re-indexes with the new name on update", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      db.exec("UPDATE databases SET name = 'Reading' WHERE name = 'Books';");
      expect(indexedDatabases(db)).toEqual(["Reading"]);
    } finally {
      db.close();
    }
  });

  it("backfills databases that existed before migration 20", () => {
    // Replay every migration EXCEPT the last (migration 20), insert a database
    // while no trigger exists (so it is NOT indexed), then run migration 20 and
    // confirm the backfill statement indexed it.
    const beforeLast = blocks.slice(0, -1);
    const lastBlock = blocks[blocks.length - 1];
    const db = replay(beforeLast);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Legacy', 'Book');");
      expect(indexedDatabases(db)).toEqual([]);
      db.exec(lastBlock);
      expect(indexedDatabases(db)).toEqual(["Legacy"]);
    } finally {
      db.close();
    }
  });
});
