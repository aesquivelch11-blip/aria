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
    expect(mockSelect).toHaveBeenCalledWith("PRAGMA foreign_keys");
  });

  it("rejects when foreign keys are not enabled", async () => {
    mockSelect.mockResolvedValue([{ foreign_keys: 0 }]);

    const { getDb } = await import("./index");

    await expect(getDb()).rejects.toThrow("SQLite foreign keys are not enabled");
  });
});
