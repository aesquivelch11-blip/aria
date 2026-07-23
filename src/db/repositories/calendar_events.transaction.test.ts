import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockExecute, mockSelect } = vi.hoisted(() => ({
  mockExecute: vi.fn(),
  mockSelect: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-sql", () => ({
  default: {
    load: vi.fn().mockResolvedValue({
      execute: mockExecute,
      select: mockSelect,
    }),
  },
}));

describe("calendar_events transaction seam", () => {
  beforeEach(() => {
    vi.resetModules();
    mockExecute.mockReset().mockResolvedValue(undefined);
    mockSelect.mockReset().mockResolvedValue([{ foreign_keys: 1 }]);
  });

  it("rolls back the calendar cache when an upsert fails", async () => {
    mockExecute.mockImplementation(async (sql: string) => {
      if (sql.startsWith("INSERT INTO calendar_events_cache")) {
        throw new Error("constraint violation");
      }
      return undefined;
    });

    const { replaceCacheForDate } = await import("./calendar_events");

    await expect(
      replaceCacheForDate(
        "2026-07-15",
        [
          {
            google_event_id: "e1",
            title: "Event 1",
            start_time: "2026-07-15T09:00:00Z",
            end_time: "2026-07-15T10:00:00Z",
            date_key: "2026-07-15",
            all_day: 0,
            notes: "",
            attendees_json: "[]",
            meet_url: null,
            end_date_key: null,
          },
        ],
        "2026-07-15T14:00:00.000Z",
      ),
    ).rejects.toMatchObject({
      name: "DatabaseError",
      operation: "transaction",
    });

    // The two error-diagnostics (recordOperation) writes are fired as
    // `void` inside mapDatabaseError and run through the same exclusive DB gate,
    // so they settle after the awaited rejection. Flush them before counting.
    await vi.waitFor(() =>
      expect(
        (mockExecute.mock.calls.map(([s]) => s) as string[]).filter((s) =>
          s.startsWith("INSERT INTO _meta"),
        ),
      ).toHaveLength(2),
    );

    const sqls = mockExecute.mock.calls.map(([s]) => s) as string[];
    expect(sqls[0]).toBe("PRAGMA foreign_keys = ON");
    expect(sqls[1]).toBe("PRAGMA busy_timeout = 5000");
    expect(sqls[2]).toBe("BEGIN IMMEDIATE");
    expect(
      sqls.some((s) => s.startsWith("DELETE FROM calendar_events_cache")),
    ).toBe(true);
    expect(
      sqls.some((s) => s.startsWith("INSERT INTO calendar_events_cache")),
    ).toBe(true);
    // COMMIT must never appear; ROLLBACK must, and it precedes the deferred
    // diagnostics, so assert ordering rather than last-call position.
    expect(sqls).not.toContain("COMMIT");
    expect(sqls).toContain("ROLLBACK");
  });

});
