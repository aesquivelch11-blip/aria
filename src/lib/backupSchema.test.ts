import { describe, expect, it } from "vitest";
import { validateBackup } from "./backupSchema";

describe("validateBackup", () => {
  it("accepts version 1", () => {
    const result = validateBackup({ version: 1, data: { _meta: [{ key: "schema", value: "1" }] } });
    expect(result.version).toBe(1);
  });

  it("accepts version 2", () => {
    const result = validateBackup({ version: 2, data: { _meta: [{ key: "schema", value: "1" }] } });
    expect(result.version).toBe(2);
  });

  it("rejects unknown table names", () => {
    expect(() => validateBackup({ version: 1, data: { unknown_table: [] } }))
      .toThrow("Invalid Aria backup:");
  });

  it("rejects non-array table values", () => {
    expect(() => validateBackup({ version: 1, data: { missions: "not-an-array" } }))
      .toThrow("Invalid Aria backup:");
  });

  it("rejects non-object rows", () => {
    expect(() => validateBackup({ version: 1, data: { missions: ["string"] } }))
      .toThrow("Invalid Aria backup:");
  });

  it("rejects unknown columns", () => {
    expect(() => validateBackup({ version: 1, data: { missions: [{ id: 1, title: "M", unknown_col: true }] } }))
      .toThrow("Invalid Aria backup:");
  });

  it("requires all required columns for each present table", () => {
    expect(() => validateBackup({ version: 1, data: { missions: [{ id: 1 }] } }))
      .toThrow("Invalid Aria backup:");
  });

  it("allows recurrence_source_task_id to be absent for version-1 compatibility", () => {
    const result = validateBackup({
      version: 1,
      data: { tasks: [{ id: 1, title: "T", completed: 0 }] },
    });
    expect(result.data.tasks).toHaveLength(1);
  });

  it("accepts a version-2 note project link", () => {
    const result = validateBackup({
      version: 2,
      data: {
        notes: [
          {
            id: 1,
            title: "Brief",
            content_markdown: "Body",
            project_id: 8,
          },
        ],
      },
    });

    expect(result.data.notes?.[0].project_id).toBe(8);
  });

  it("keeps project_id optional for old note backups", () => {
    const result = validateBackup({
      version: 1,
      data: {
        notes: [{ id: 1, title: "Old", content_markdown: "Body" }],
      },
    });

    expect(result.data.notes).toHaveLength(1);
  });
});
