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

  it("accepts a habit row carrying paused_until", () => {
    expect(() =>
      validateBackup({
        version: 2,
        data: {
          habits: [
            {
              id: 1,
              title: "Read",
              description: "",
              schedule_type: "fixed",
              schedule_config: '{"days":[1,2,3,4,5]}',
              created_at: "2026-07-01T09:00:00.000Z",
              active: 1,
              paused_until: "2026-08-15",
            },
          ],
        },
      }),
    ).not.toThrow();
  });

  const habitFixture = {
    id: 3,
    title: "Read",
    schedule_type: "fixed",
    schedule_config: '{"days":[1]}',
  };

  it("accepts habit_skips rows that reference a habit in the backup", () => {
    expect(() =>
      validateBackup({
        version: 2,
        data: {
          habits: [habitFixture],
          habit_skips: [
            {
              habit_id: 3,
              skip_date: "2026-07-04",
              created_at: "2026-07-04T08:00:00.000Z",
            },
          ],
        },
      }),
    ).not.toThrow();
  });

  it("rejects a habit_skip that references a missing habit", () => {
    expect(() =>
      validateBackup({
        version: 2,
        data: {
          habits: [habitFixture],
          habit_skips: [{ habit_id: 99, skip_date: "2026-07-04" }],
        },
      }),
    ).toThrow(/habit_skips\[0\]\.habit_id references missing habits id 99/);
  });

  it("rejects a habit_skip with a malformed skip_date", () => {
    expect(() =>
      validateBackup({
        version: 2,
        data: {
          habits: [habitFixture],
          habit_skips: [{ habit_id: 3, skip_date: "04-07-2026" }],
        },
      }),
    ).toThrow(/habit_skips\[0\]\.skip_date must be YYYY-MM-DD/);
  });

  it("rejects duplicate habit skip pairs", () => {
    expect(() =>
      validateBackup({
        version: 2,
        data: {
          habits: [habitFixture],
          habit_skips: [
            { habit_id: 3, skip_date: "2026-07-04" },
            { habit_id: 3, skip_date: "2026-07-04" },
          ],
        },
      }),
    ).toThrow(/habit_skips\[1\].*used more than once/);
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

  describe("calendar_entries", () => {
    it("accepts a valid calendar entry with all fields", () => {
      const result = validateBackup({
        version: 2,
        data: {
          calendar_entries: [
            {
              id: 1,
              google_event_id: "g-1",
              title: "Team standup",
              notes: "Daily sync",
              start_time: "2026-07-22T09:00:00Z",
              end_time: "2026-07-22T09:30:00Z",
              date_key: "2026-07-22",
              end_date_key: null,
              all_day: 0,
              attendees_json: '["alice@example.com"]',
              meet_requested: 0,
              meet_url: null,
              sync_status: "pending",
              sync_error: null,
              created_at: "2026-07-22T08:00:00Z",
              updated_at: "2026-07-22T08:00:00Z",
              deleted_at: null,
            },
          ],
        },
      });
      expect(result.data.calendar_entries).toHaveLength(1);
    });

    it("accepts pending/failed/deleting entries with deleted_at", () => {
      const result = validateBackup({
        version: 2,
        data: {
          calendar_entries: [
            {
              id: 1,
              title: "Pending",
              start_time: "2026-07-22T09:00:00Z",
              end_time: "2026-07-22T09:30:00Z",
              date_key: "2026-07-22",
              sync_status: "pending",
              deleted_at: null,
            },
            {
              id: 2,
              title: "Failed",
              start_time: "2026-07-22T10:00:00Z",
              end_time: "2026-07-22T11:00:00Z",
              date_key: "2026-07-22",
              sync_status: "failed",
              sync_error: "offline",
              deleted_at: null,
            },
            {
              id: 3,
              title: "Deleting",
              start_time: "2026-07-22T12:00:00Z",
              end_time: "2026-07-22T13:00:00Z",
              date_key: "2026-07-22",
              sync_status: "deleting",
              deleted_at: "2026-07-22T14:00:00Z",
            },
          ],
        },
      });
      expect(result.data.calendar_entries).toHaveLength(3);
    });

    it("rejects invalid sync_status", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            calendar_entries: [
              {
                id: 1,
                title: "Bad",
                start_time: "2026-07-22T09:00:00Z",
                end_time: "2026-07-22T09:30:00Z",
                date_key: "2026-07-22",
                sync_status: "unknown",
              },
            ],
          },
        }),
      ).toThrow("sync_status must be one of");
    });

    it("rejects malformed attendees_json", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            calendar_entries: [
              {
                id: 1,
                title: "Bad attendees",
                start_time: "2026-07-22T09:00:00Z",
                end_time: "2026-07-22T09:30:00Z",
                date_key: "2026-07-22",
                attendees_json: "not-json",
              },
            ],
          },
        }),
      ).toThrow("attendees_json must be a valid JSON string");
    });

    it("rejects attendees_json that is not an array of strings", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            calendar_entries: [
              {
                id: 1,
                title: "Bad attendees",
                start_time: "2026-07-22T09:00:00Z",
                end_time: "2026-07-22T09:30:00Z",
                date_key: "2026-07-22",
                attendees_json: JSON.stringify([42]),
              },
            ],
          },
        }),
      ).toThrow("attendees_json");
    });

    it("rejects invalid date_key", () => {
      expect(() =>
        validateBackup({
          version: 2,
          data: {
            calendar_entries: [
              {
                id: 1,
                title: "Bad date",
                start_time: "2026-07-22T09:00:00Z",
                end_time: "2026-07-22T09:30:00Z",
                date_key: "2026/07/22",
              },
            ],
          },
        }),
      ).toThrow("must be YYYY-MM-DD");
    });
  });

  it("accepts new database row fields and saved views", () => {
    const result = validateBackup({
      version: 2,
      data: {
        databases: [{ id: 1, name: "Books" }],
        database_rows: [{ id: 2, database_id: 1, title: "Dune", body: "Notes" }],
        database_views: [{ id: 3, database_id: 1, name: "All items", view_type: "table", config: "{}", is_system: 1, is_default: 1 }],
      },
    });
    expect(result.data.database_rows?.[0].title).toBe("Dune");
    expect(result.data.database_views).toHaveLength(1);
  });

  it("accepts old database rows without title or body", () => {
    const result = validateBackup({ version: 1, data: { database_rows: [{ id: 2, database_id: 1 }] } });
    expect(result.data.database_rows).toHaveLength(1);
  });
});
