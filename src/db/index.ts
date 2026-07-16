import Database from "@tauri-apps/plugin-sql";

let dbPromise: Promise<Database> | null = null;

async function initializeDb(): Promise<Database> {
  const database = await Database.load("sqlite:aria.db");
  await database.execute("PRAGMA foreign_keys = ON");
  const rows = await database.select<{ foreign_keys: number }[]>("PRAGMA foreign_keys");
  if (rows[0]?.foreign_keys !== 1) throw new Error("SQLite foreign keys are not enabled");
  return database;
}

export function getDb(): Promise<Database> {
  dbPromise ??= initializeDb().catch((error) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}
