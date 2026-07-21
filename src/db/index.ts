import Database from "@tauri-apps/plugin-sql";
import { classifyOperationError, recordOperation } from "../lib/operationLog";

const DATABASE_URL = "sqlite:aria.db";

export interface DatabaseClient {
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
}

export type DatabaseLoader = () => Promise<DatabaseClient>;
export type DatabaseOperation = "initialize" | "query" | "transaction";
export type DatabaseWork<T> = (database: DatabaseClient) => Promise<T>;

export class DatabaseError extends Error {
  readonly operation: DatabaseOperation;
  readonly cause: unknown;

  constructor(operation: DatabaseOperation, cause: unknown) {
    const message = cause instanceof Error ? cause.message : String(cause);
    super(`Database ${operation} failed: ${message}`);
    this.name = "DatabaseError";
    this.operation = operation;
    this.cause = cause;
  }
}

function mapDatabaseError(
  error: unknown,
  operation: DatabaseOperation,
): DatabaseError {
  void recordOperation({
    at: new Date().toISOString(),
    operation: "database",
    outcome: "error",
    code: classifyOperationError(error),
    durationBucketMs: 0,
  });
  return new DatabaseError(operation, error);
}

function createDatabaseClient(database: DatabaseClient): DatabaseClient {
  return {
    async execute(query: string, bindValues?: unknown[]) {
      try {
        return bindValues === undefined
          ? await database.execute(query)
          : await database.execute(query, bindValues);
      } catch (error) {
        throw mapDatabaseError(error, "query");
      }
    },
    async select<T>(query: string, bindValues?: unknown[]) {
      try {
        return bindValues === undefined
          ? await database.select<T>(query)
          : await database.select<T>(query, bindValues);
      } catch (error) {
        throw mapDatabaseError(error, "query");
      }
    },
  };
}

async function initializeDb(load: DatabaseLoader): Promise<DatabaseClient> {
  try {
    const database = await load();
    await database.execute("PRAGMA foreign_keys = ON");
    await database.execute("PRAGMA busy_timeout = 5000");
    const rows = await database.select<{ foreign_keys: number }[]>(
      "PRAGMA foreign_keys",
    );
    if (rows[0]?.foreign_keys !== 1) {
      throw new Error("SQLite foreign keys are not enabled");
    }
    return createDatabaseClient(database);
  } catch (error) {
    throw mapDatabaseError(error, "initialize");
  }
}

export function createDatabaseContext(load: DatabaseLoader) {
  let dbPromise: Promise<DatabaseClient> | null = null;

  function getDb(): Promise<DatabaseClient> {
    dbPromise ??= initializeDb(load).catch((error) => {
      dbPromise = null;
      throw error;
    });
    return dbPromise;
  }

  let writeTail: Promise<void> = Promise.resolve();
  function serialize<T>(work: DatabaseWork<T>): Promise<T> {
    const result = writeTail.then(() => withTransactionNow(work));
    writeTail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function withTransactionNow<T>(work: DatabaseWork<T>): Promise<T> {
    const database = await getDb();
    let began = false;
    try {
      await database.execute("BEGIN IMMEDIATE");
      began = true;
      const result = await work(database);
      await database.execute("COMMIT");
      return result;
    } catch (error) {
      if (began) {
        try {
          await database.execute("ROLLBACK");
        } catch {
          /* retain the causal error */
        }
      }
      throw mapDatabaseError(error, "transaction");
    }
  }

  const withTransaction = serialize;
  // ponytail: alias, not a true exclusive gate. It serializes callers that opt
  // into the queue, but repository writes that call getDb() directly still run
  // outside it during a restore. Upgrade path if that races: a reader/writer
  // lock every getDb() consumer respects. Kept as the named seam for that work.
  const withRestoreExclusive = serialize;

  return { getDb, withTransaction, withRestoreExclusive };
}

const defaultContext = createDatabaseContext(() => Database.load(DATABASE_URL));

export const getDb = defaultContext.getDb;
export const withTransaction = defaultContext.withTransaction;
export const withRestoreExclusive = defaultContext.withRestoreExclusive;
