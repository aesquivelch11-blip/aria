import { describe, expect, it } from "vitest";
import { validateBackup } from "./backupSchema";

describe("validateBackup", () => {
  it("accepts version 1", () => {
    const result = validateBackup({
      version: 1,
      data: { _meta: [{ key: "schema", value: "1" }] },
    });
    expect(result.version).toBe(1);
  });

  it("accepts version 2", () => {
    const result = validateBackup({
      version: 2,
      data: { _meta: [{ key: "schema", value: "1" }] },
    });
    expect(result.version).toBe(2);
  });

  it("rejects unknown table names", () => {
    expect(() =>
      validateBackup({ version: 1, data: { unknown_table: [] } }),
    ).toThrow("Invalid Aria backup:");
  });

  it("rejects non-array table values", () => {
    expect(() =>
      validateBackup({ version: 1, data: { missions: "not-an-array" } }),
    ).toThrow("Invalid Aria backup:");
  });

  it("rejects non-object rows", () => {
    expect(() =>
      validateBackup({ version: 1, data: { missions: ["string"] } }),
    ).toThrow("Invalid Aria backup:");
  });

  it("rejects unknown columns", () => {
    expect(() =>
      validateBackup({
        version: 1,
        data: { missions: [{ id: 1, title: "M", unknown_col: true }] },
      }),
    ).toThrow("Invalid Aria backup:");
  });

  it("requires all required columns for each present table", () => {
    expect(() =>
      validateBackup({ version: 1, data: { missions: [{ id: 1 }] } }),
    ).toThrow("Invalid Aria backup:");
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
        projects: [{ id: 8, name: "Project" }],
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

  describe("habts + habit_logs", () => {
    it("accepts a valid backup with habits and habit_logs", () => {
      const result = validateBackup({
        version: 2,
        data: {
          habits: [
            {
              id: 1,
              title: "Meditate",
              schedule_type: "fixed",
              schedule_config: JSON.stringify({ days: [1, 3, 5] }),
              active: 1,
            },
          ],
          habit_logs: [
            { id: 10, habit_id: 1, log_date: "2026-07-15", done: 1 },
          ],
        },
      });
      expect(result.data.habits).toHaveLength(1);
      expect(result.data.habit_logs).toHaveLength(1);
    });

    it("rejects habit_logs referencing a missing habits id", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            habit_logs: [{ id: 10, habit_id: 99, log_date: "2026-07-15" }],
          },
        }),
      ).toThrow("references missing habits id");
    });
  });

  describe("semantic type validation", () => {
    it("rejects tasks with completed that is not 0 or 1", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            tasks: [{ id: 1, title: "T", completed: "yes" }],
          },
        }),
      ).toThrow("completed must be 0 or 1");
    });

    it("rejects tasks with boolean completed", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            tasks: [{ id: 1, title: "T", completed: true }],
          },
        }),
      ).toThrow("completed must be 0 or 1");
    });

    it("rejects tasks with unknown kanban_status", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            tasks: [
              { id: 1, title: "T", completed: 0, kanban_status: "backlog" },
            ],
          },
        }),
      ).toThrow("kanban_status must be one of");
    });

    it("passes tasks with valid kanban_status values", () => {
      const result = validateBackup({
        version: 2,
        data: {
          tasks: [
            { id: 1, title: "T", completed: 0, kanban_status: "todo" },
            { id: 2, title: "T2", completed: 1, kanban_status: "in_progress" },
            { id: 3, title: "T3", completed: 0, kanban_status: "done" },
          ],
        },
      });
      expect(result.data.tasks).toHaveLength(3);
    });

    it("nullifies a notes project_id that does not appear in the projects table", () => {
      const result = validateBackup({
        version: 2,
        data: {
          projects: [{ id: 1, name: "Real" }],
          notes: [
            { id: 10, title: "N", content_markdown: "Body", project_id: 99 },
          ],
        },
      });
      expect(result.data.notes?.[0].project_id).toBeNull();
    });

    it("passes when a note's project_id matches a project in the backup", () => {
      const result = validateBackup({
        version: 2,
        data: {
          projects: [{ id: 1, name: "Real" }],
          notes: [
            { id: 10, title: "N", content_markdown: "Body", project_id: 1 },
          ],
        },
      });
      expect(result.data.notes?.[0].project_id).toBe(1);
    });

    it("passes when a task's project_id matches a project in the backup", () => {
      const result = validateBackup({
        version: 2,
        data: {
          projects: [{ id: 1, name: "Real" }],
          tasks: [{ id: 100, title: "T", completed: 0, project_id: 1 }],
        },
      });
      expect(result.data.tasks?.[0].project_id).toBe(1);
    });

    it("nullifies a task's project_id that does not exist in the projects table", () => {
      const result = validateBackup({
        version: 2,
        data: {
          projects: [{ id: 1, name: "Real" }],
          tasks: [{ id: 100, title: "T", completed: 0, project_id: 7 }],
        },
      });
      expect(result.data.tasks?.[0].project_id).toBeNull();
    });

    it("allows null project_id in notes and tasks", () => {
      const result = validateBackup({
        version: 2,
        data: {
          notes: [
            { id: 1, title: "N", content_markdown: "Body", project_id: null },
          ],
          tasks: [{ id: 2, title: "T", completed: 0, project_id: null }],
        },
      });
      expect(result.data.notes).toHaveLength(1);
      expect(result.data.tasks).toHaveLength(1);
    });
  });
});
