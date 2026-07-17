import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { createTask, getTaskById, getAllTasks, getTodaysTasks, getOverdueTasks, updateTask, completeTask, deleteTask, getTasksByProject, getTasksByGoal, normalizeLegacyReminderTimestamps, createNextOccurrence, updateTaskOrder } from "./tasks";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);
import type { Task, TaskInput } from "../types";

describe("tasks repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("createTask inserts and returns id", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue({ lastInsertId: 42 });
    const input: TaskInput = {
      title: "Buy groceries", notes: "", due_date: "2026-07-14",
      due_time: null, project_id: null, goal_id: null,
      reminder_at: null, recurrence_rule: null, tags: "[]",
    };
    const id = await createTask(input);
    expect(id).toBe(42);
    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      ["Buy groceries", "", "2026-07-14", null, null, null, null, null, "[]"]
    );
  });

  it("getTodaysTasks returns incomplete tasks with due_date = today", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ id: 1, title: "Task 1", completed: 0 }]);
    const result = await getTodaysTasks();
    expect(result).toHaveLength(1);
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("WHERE due_date = $1 AND completed = 0"),
      expect.any(Array)
    );
  });

  it("completeTask sets completed=1 and completed_at", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await completeTask(5);
    expect(mockExecute).toHaveBeenCalledWith(
      "UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1",
      [5]
    );
  });

  it("deleteTask removes by id", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await deleteTask(3);
    expect(mockExecute).toHaveBeenCalledWith("DELETE FROM tasks WHERE id = $1", [3]);
  });

  it("createNextOccurrence uses INSERT OR IGNORE and sets recurrence_source_task_id", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue({ lastInsertId: 99 });

    const source: Task = {
      id: 10,
      title: "Weekly standup",
      notes: "",
      due_date: "2026-07-13",
      due_time: null,
      completed: 0,
      completed_at: null,
      created_at: "2026-07-13T08:00:00",
      project_id: null,
      goal_id: null,
      reminder_at: null,
      reminder_sent: 0,
      recurrence_rule: '{"type":"weekly","interval":1}',
      tags: "[]",
      sort_order: 0,
      kanban_status: "todo",
      recurrence_source_task_id: null,
    };

    await createNextOccurrence(source, "2026-07-20");

    const sql = mockExecute.mock.calls[0][0] as string;
    expect(sql).toContain("INSERT OR IGNORE");
    expect(sql).toContain("recurrence_source_task_id");
    expect(mockExecute.mock.calls[0][1]).toContain(10);
  });

  it("normalizeLegacyReminderTimestamps updates offset-free values and leaves Z values untouched", async () => {
    const { mockSelect, mockExecute } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      { id: 1, reminder_at: "2026-07-15T09:30:00" },
      { id: 2, reminder_at: "2026-07-15T09:30:00.000Z" },
      { id: 3, reminder_at: "2026-07-15T09:30:00+05:00" },
    ]);
    mockExecute.mockResolvedValue(undefined);

    await normalizeLegacyReminderTimestamps();

    // Only the offset-free value (id 1) should be updated
    const updateCalls = mockExecute.mock.calls.filter(
      (call: unknown[]) => typeof call[0] === "string" && (call[0] as string).startsWith("UPDATE"),
    );
    expect(updateCalls).toHaveLength(1);
    expect(updateCalls[0][1][0]).toBe(new Date("2026-07-15T09:30:00").toISOString());
    expect(updateCalls[0][1][1]).toBe(1);
  });

  describe("local date handling", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 6, 15, 23, 30));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("getTodaysTasks uses local date key at evening local time", async () => {
      const { mockSelect } = await import("../../test/mocks/tauri-sql");
      mockSelect.mockResolvedValue([{ id: 1, title: "Task 1", completed: 0 }]);
      const result = await getTodaysTasks();
      expect(result).toHaveLength(1);
      expect(mockSelect).toHaveBeenCalledWith(
        expect.stringContaining("WHERE due_date = $1 AND completed = 0"),
        ["2026-07-15"],
      );
    });
  });

  it("persists a complete task order in one SQL statement", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);

    await updateTaskOrder([30, 10, 20]);

    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith(
      "UPDATE tasks SET sort_order = CASE id WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 ELSE sort_order END WHERE id IN ($1, $3, $5)",
      [30, 0, 10, 1, 20, 2],
    );
  });

  it("does not issue SQL for an empty task order", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    await updateTaskOrder([]);
    expect(mockExecute).not.toHaveBeenCalled();
  });
});
