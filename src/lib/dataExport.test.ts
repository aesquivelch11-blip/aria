import "../test/mocks/tauri-sql";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute, mockSelect } from "../test/mocks/tauri-sql";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
  confirm: vi.fn(),
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
  save: mocks.save,
  confirm: mocks.confirm,
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: mocks.readTextFile,
  writeTextFile: mocks.writeTextFile,
}));

import { exportAllData, importAllData } from "./dataExport";

function validBackup(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    exportedAt: "2026-07-14T00:00:00Z",
    version: 1,
    data: {
      missions: [
        {
          id: 1,
          title: "Health",
          description: "",
          category: "Health",
          created_at: "2026-07-14T00:00:00Z",
        },
      ],
      tasks: [{ id: 7, title: "Run", completed: 0 }],
    },
    ...overrides,
  });
}

describe("importAllData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.open.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.confirm.mockResolvedValue(true);
    mocks.readTextFile.mockResolvedValue(validBackup());
    mockExecute.mockResolvedValue({ rowsAffected: 0 });
    mockSelect.mockResolvedValue([{ foreign_keys: 1 }]);
  });

  it("returns false when the file dialog is cancelled", async () => {
    mocks.open.mockResolvedValue(null);
    expect(await importAllData()).toBe(false);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("returns false when the user declines the confirmation", async () => {
    mocks.confirm.mockResolvedValue(false);
    expect(await importAllData()).toBe(false);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects version 3 backups", async () => {
    mocks.readTextFile.mockResolvedValue(validBackup({ version: 3 }));
    await expect(importAllData()).rejects.toThrow("Invalid Aria backup:");
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("accepts version 1 backups", async () => {
    expect(await importAllData()).toBe(true);
  });

  it("accepts version 2 backups", async () => {
    mocks.readTextFile.mockResolvedValue(validBackup({ version: 2 }));
    expect(await importAllData()).toBe(true);
  });

  it("does not call confirm or execute for invalid data", async () => {
    mocks.readTextFile.mockResolvedValue(
      JSON.stringify({ version: 1, data: { unknown_table: [] } }),
    );
    await expect(importAllData()).rejects.toThrow("Invalid Aria backup:");
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("wraps restore in BEGIN IMMEDIATE / COMMIT", async () => {
    expect(await importAllData()).toBe(true);

    const statements = mockExecute.mock.calls.map((call) => call[0] as string);
    expect(statements[0]).toBe("BEGIN IMMEDIATE");
    expect(statements[statements.length - 1]).toBe("COMMIT");
  });

  it("rolls back on insert failure and never commits", async () => {
    mockExecute
      .mockResolvedValueOnce({ rowsAffected: 0 }) // BEGIN IMMEDIATE
      .mockResolvedValueOnce({ rowsAffected: 0 }) // DELETE tasks
      .mockResolvedValueOnce({ rowsAffected: 0 }) // DELETE missions
      .mockRejectedValueOnce(new Error("insert failed")); // INSERT INTO missions fails

    await expect(importAllData()).rejects.toThrow("insert failed");
    expect(mockExecute).toHaveBeenCalledWith("ROLLBACK");
    expect(mockExecute.mock.calls.some((call) => call[0] === "COMMIT")).toBe(
      false,
    );
  });

  it("restores a valid note project link", async () => {
    mocks.readTextFile.mockResolvedValue(
      JSON.stringify({
        version: 2,
        data: {
          projects: [
            { id: 9, name: "Aria polish", description: "", goal_id: null },
          ],
          notes: [
            { id: 1, title: "Brief", content_markdown: "Body", project_id: 9 },
          ],
        },
      }),
    );

    await importAllData();

    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO notes (id, title, content_markdown, project_id) VALUES ($1, $2, $3, $4)",
      [1, "Brief", "Body", 9],
    );
  });

  it("imports a note with a nullified project when the project does not exist in the backup", async () => {
    mocks.readTextFile.mockResolvedValue(
      JSON.stringify({
        version: 2,
        data: {
          projects: [],
          notes: [
            {
              id: 1,
              title: "Orphaned",
              content_markdown: "Body",
              project_id: 999,
            },
          ],
        },
      }),
    );

    await importAllData();

    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO notes (id, title, content_markdown, project_id) VALUES ($1, $2, $3, $4)",
      [1, "Orphaned", "Body", null],
    );
  });

  it("restores saved views before database columns", async () => {
    mocks.readTextFile.mockResolvedValue(JSON.stringify({
      version: 2,
      data: {
        databases: [{ id: 1, name: "Books" }],
        database_views: [{ id: 2, database_id: 1, name: "Reading", view_type: "table", config: "{}", is_system: 0, is_default: 0 }],
        database_columns: [{ id: 3, database_id: 1, name: "Status", column_type: "text" }],
      },
    }));
    await expect(importAllData()).resolves.toBe(true);
    const statements = mockExecute.mock.calls.map((call: unknown[]) => String(call[0]));
    expect(statements.some((s: string) => s.includes("INSERT INTO database_views"))).toBe(true);
    expect(statements.findIndex((s: string) => s.includes("INSERT INTO database_views"))).toBeLessThan(
      statements.findIndex((s: string) => s.includes("INSERT INTO database_columns")),
    );
    expect(statements.some((s: string) => s.includes("UPDATE database_rows SET title"))).toBe(true);
  });
});

describe("exportAllData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.writeTextFile.mockResolvedValue(undefined);
    mockExecute.mockResolvedValue({ rowsAffected: 0 });
    mockSelect.mockResolvedValue([]);
  });

  it("returns null and touches no tables when the save dialog is cancelled", async () => {
    mocks.save.mockResolvedValue(null);
    expect(await exportAllData()).toBeNull();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).not.toHaveBeenCalled();
  });

  it("reads every table inside a serialized BEGIN IMMEDIATE / COMMIT transaction", async () => {
    const path = await exportAllData();

    expect(path).toBe("C:/backups/aria-backup.json");
    // Serialization proof: the reads run inside the shared write queue's
    // transaction, so a concurrent restore cannot interleave with them.
    expect(mockExecute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
    expect(mockExecute).toHaveBeenCalledWith("COMMIT");
    // And it actually read at least one known table.
    expect(mockSelect).toHaveBeenCalledWith("SELECT * FROM tasks");
    expect(mocks.writeTextFile).toHaveBeenCalledTimes(1);
  });
});
