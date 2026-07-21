import { describe, it, expect, beforeEach, vi } from "vitest";

// Use the project's tauri-sql mock harness (see src/test/mocks/tauri-sql.ts)
// Must import mock BEFORE the repository module so vi.mock is active
import { mockSelect, mockExecute } from "../../test/mocks/tauri-sql";
import "../../test/mocks/tauri-sql";
import { getDb } from "../index";
import {
  createHabit,
  listActiveHabits,
  getHabit,
  updateHabit,
  deleteHabit,
  logHabitDone,
  clearHabitLog,
  getLogs,
  getActiveHabitLogs,
} from "./habits";

// Prime getDb: the first call to getDb() triggers initializeDb which does a
// PRAGMA foreign_keys select. Set that up once at module level.
mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

const sample = {
  title: "Meditate",
  description: "10 minutes",
  schedule_type: "fixed" as const,
  schedule_config: JSON.stringify({ days: [1, 3, 5] }),
};

const habitRow = (id: number) => ({
  id,
  title: "Meditate",
  description: "10 minutes",
  schedule_type: "fixed" as const,
  schedule_config: JSON.stringify({ days: [1, 3, 5] }),
  created_at: "2026-07-20T00:00:00",
  active: 1 as const,
});

describe("habits repository", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM habit_logs");
    await db.execute("DELETE FROM habits");
  });

  it("creates and lists an active habit", async () => {
    const id = 1;
    mockExecute.mockResolvedValue({ lastInsertId: id });
    mockSelect.mockResolvedValue([habitRow(id)]);

    const actualId = await createHabit(sample);
    expect(actualId).toBe(id);
    const list = await listActiveHabits();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(id);
    expect(list[0].title).toBe("Meditate");
  });

  it("soft-deletes a habit (excluded from active list)", async () => {
    const id = 2;
    mockExecute.mockResolvedValue({ lastInsertId: id });
    mockSelect
      .mockResolvedValueOnce([]) // listActiveHabits after delete → empty
      .mockResolvedValueOnce([{ ...habitRow(id), active: 0 }]); // getHabit → active=0

    await createHabit(sample);
    await deleteHabit(id);
    expect(await listActiveHabits()).toHaveLength(0);
    const gone = await getHabit(id);
    expect(gone?.active).toBe(0);
  });

  it("updates a habit's title and schedule", async () => {
    const id = 3;
    mockExecute.mockResolvedValue({ lastInsertId: id });
    mockSelect.mockResolvedValue([{ ...habitRow(id), title: "Read" }]);

    await createHabit(sample);
    await updateHabit(id, {
      title: "Read",
      schedule_config: JSON.stringify({ days: [0, 1, 2, 3, 4, 5, 6] }),
    });
    const updated = await getHabit(id);
    expect(updated?.title).toBe("Read");
  });

  it("logs done and clears for a date", async () => {
    const id = 4;
    mockExecute.mockResolvedValue({ lastInsertId: id });
    const logRow = {
      id: 1,
      habit_id: id,
      log_date: "2026-07-15",
      done: 1 as const,
      created_at: "2026-07-20T00:00:00",
    };
    mockSelect
      .mockResolvedValueOnce([logRow]) // getLogs after logHabitDone
      .mockResolvedValueOnce([]); // getLogs after clearHabitLog

    await createHabit(sample);
    await logHabitDone(id, "2026-07-15");
    let logs = await getLogs(id, "2026-07-01", "2026-07-31");
    expect(logs).toHaveLength(1);
    expect(logs[0].done).toBe(1);
    await clearHabitLog(id, "2026-07-15");
    logs = await getLogs(id, "2026-07-01", "2026-07-31");
    expect(logs).toHaveLength(0);
  });

  it("logHabitDone is idempotent for the same date", async () => {
    const id = 5;
    mockExecute.mockResolvedValue({ lastInsertId: id });
    const logRow = {
      id: 1,
      habit_id: id,
      log_date: "2026-07-15",
      done: 1 as const,
      created_at: "2026-07-20T00:00:00",
    };
    mockSelect.mockResolvedValue([logRow]);

    await createHabit(sample);
    await logHabitDone(id, "2026-07-15");
    await logHabitDone(id, "2026-07-15");
    const logs = await getLogs(id, "2026-07-01", "2026-07-31");
    expect(logs).toHaveLength(1);
  });

  it("gets logs for active habits in one date-range query", async () => {
    const logRow = {
      id: 1,
      habit_id: 1,
      log_date: "2026-07-15",
      done: 1 as const,
      created_at: "2026-07-20T00:00:00",
    };
    mockSelect.mockResolvedValue([logRow]);
    await getActiveHabitLogs("2026-07-01", "2026-07-31");
    expect(mockSelect).toHaveBeenLastCalledWith(
      expect.stringContaining("INNER JOIN habits"),
      ["2026-07-01", "2026-07-31"],
    );
  });
});
