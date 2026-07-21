import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockExecute, mockSelect } = vi.hoisted(() => {
  const execute = vi.fn();
  const select = vi.fn();
  return { mockExecute: execute, mockSelect: select };
});

vi.mock("@tauri-apps/plugin-sql", () => ({
  default: {
    load: vi.fn().mockResolvedValue({
      execute: mockExecute,
      select: mockSelect,
    }),
  },
}));

describe("getDb", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  it("loads the database once and enables foreign keys", async () => {
    mockSelect.mockResolvedValue([{ foreign_keys: 1 }]);

    const { getDb } = await import("./index");
    const [db1, db2] = await Promise.all([getDb(), getDb()]);

    const { default: Database } = await import("@tauri-apps/plugin-sql");
    expect(Database.load).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith("PRAGMA foreign_keys = ON");
    expect(mockExecute).toHaveBeenCalledWith("PRAGMA busy_timeout = 5000");
    expect(mockSelect).toHaveBeenCalledWith("PRAGMA foreign_keys");
  });

  it("rejects when foreign keys are not enabled", async () => {
    mockSelect.mockResolvedValue([{ foreign_keys: 0 }]);

    const { getDb } = await import("./index");

    await expect(getDb()).rejects.toThrow(
      "SQLite foreign keys are not enabled",
    );
  });

  it("caches one initialized connection in an injectable database context", async () => {
    const { createDatabaseContext } = await import("./index");
    const execute = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockResolvedValue([{ foreign_keys: 1 }]);
    const load = vi.fn().mockResolvedValue({ execute, select });
    const context = createDatabaseContext(load);

    const [first, second] = await Promise.all([
      context.getDb(),
      context.getDb(),
    ]);

    expect(first).toBe(second);
    expect(load).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith("PRAGMA foreign_keys = ON");
    expect(select).toHaveBeenCalledWith("PRAGMA foreign_keys");
  });

  it("maps initialization failures and retries after a failed load", async () => {
    const { createDatabaseContext } = await import("./index");
    const execute = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockResolvedValue([{ foreign_keys: 0 }]);
    const load = vi.fn().mockResolvedValue({ execute, select });
    const context = createDatabaseContext(load);

    await expect(context.getDb()).rejects.toMatchObject({
      name: "DatabaseError",
      operation: "initialize",
    });
    await expect(context.getDb()).rejects.toMatchObject({
      name: "DatabaseError",
      operation: "initialize",
    });

    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not start a calendar transaction while restore-exclusive work is pending", async () => {
    const { createDatabaseContext } = await import("./index");
    const execute = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockResolvedValue([{ foreign_keys: 1 }]);
    const load = vi.fn().mockResolvedValue({ execute, select });
    const context = createDatabaseContext(load);

    let release!: () => void;
    const restore = context.withRestoreExclusive(
      async () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    // flush microtask so the restore work begins (serialize is always async)
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const calendar = context.withTransaction(async () => undefined);
    expect(execute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
    release();
    await restore;
    await calendar;
    expect(
      execute.mock.calls.filter(([sql]) => sql === "BEGIN IMMEDIATE"),
    ).toHaveLength(2);
  });

  it("rolls back a transaction and maps the original failure", async () => {
    const { createDatabaseContext } = await import("./index");
    const execute = vi.fn().mockResolvedValue(undefined);
    const select = vi.fn().mockResolvedValue([{ foreign_keys: 1 }]);
    const load = vi.fn().mockResolvedValue({ execute, select });
    const context = createDatabaseContext(load);
    const failure = new Error("constraint violation");

    await expect(
      context.withTransaction(async () => {
        throw failure;
      }),
    ).rejects.toMatchObject({
      name: "DatabaseError",
      operation: "transaction",
      cause: failure,
    });

    expect(execute).toHaveBeenNthCalledWith(3, "BEGIN IMMEDIATE");
    expect(execute).toHaveBeenNthCalledWith(4, "ROLLBACK");
  });
});
