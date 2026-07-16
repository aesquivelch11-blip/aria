import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { logDailyLevel, getTodayLog, getEngagedCountForDate } from "./daily_systems";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("daily_systems repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("logDailyLevel inserts or updates log for today", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await logDailyLevel(1, "2026-07-13", "A");
    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO daily_system_logs (daily_system_id, log_date, level_hit) VALUES ($1, $2, $3) ON CONFLICT(daily_system_id, log_date) DO UPDATE SET level_hit = $3",
      [1, "2026-07-13", "A"]
    );
  });

  it("getTodayLog returns log for today", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ id: 1, daily_system_id: 1, log_date: "2026-07-13", level_hit: "B", created_at: "2026-07-13" }]);
    const result = await getTodayLog(1);
    expect(result).not.toBeNull();
    expect(result!.level_hit).toBe("B");
  });

  it("getEngagedCountForDate returns count", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ count: 3 }]);
    const count = await getEngagedCountForDate("2026-07-13");
    expect(count).toBe(3);
  });
});
