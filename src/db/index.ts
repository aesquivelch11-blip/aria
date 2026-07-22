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
  let rawPromise: Promise<DatabaseClient> | null = null;

  function getRawDb(): Promise<DatabaseClient> {
    rawPromise ??= initializeDb(load).catch((error) => {
      rawPromise = null;
      throw error;
    });
    return rawPromise;
  }

  // Single global gate. Every getDb() consumer — reads AND writes — and every
  // transaction runs through it, so tauri-plugin-sql's connection pool only ever
  // checks out one connection at a time and reuses it. That is the invariant a
  // multi-statement transaction depends on: a raw `BEGIN IMMEDIATE`/`COMMIT`
  // pair is only correct when every statement lands on the same pooled
  // connection. Without this gate a raw BEGIN leaked the SQLite write lock onto
  // an idle pooled connection (sqlx never rolls back raw transactions on
  // release — its ping is a no-op and transaction_depth stays 0), which locked
  // out every subsequent write app-wide with "database is locked".
  // ponytail: full exclusive gate, reads included. Upgrade path if read
  // concurrency ever matters: a reader/writer lock where transactions take the
  // exclusive side and standalone statements share.
  let tail: Promise<unknown> = Promise.resolve();
  function runExclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  let lockedClient: DatabaseClient | null = null;
  async function getDb(): Promise<DatabaseClient> {
    const raw = await getRawDb();
    lockedClient ??= {
      execute: (query: string, bindValues?: unknown[]) =>
        runExclusive(() => raw.execute(query, bindValues)),
      select: <T>(query: string, bindValues?: unknown[]) =>
        runExclusive(() => raw.select<T>(query, bindValues)),
    };
    return lockedClient;
  }

  async function withTransactionNow<T>(work: DatabaseWork<T>): Promise<T> {
    // Uses the raw client, not the gated one: the caller already holds the gate
    // for the whole transaction, so the inner statements must not re-enter it.
    const database = await getRawDb();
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

  function withTransaction<T>(work: DatabaseWork<T>): Promise<T> {
    return runExclusive(() => withTransactionNow(work));
  }
  const withRestoreExclusive = withTransaction;

  return { getDb, withTransaction, withRestoreExclusive };
}

const defaultContext = createDatabaseContext(() => Database.load(DATABASE_URL));

export const getDb = defaultContext.getDb;
export const withTransaction = defaultContext.withTransaction;
export const withRestoreExclusive = defaultContext.withRestoreExclusive;
