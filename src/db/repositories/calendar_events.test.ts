import { beforeEach, describe, expect, it, vi } from "vitest";

const mockDb = {
  execute: vi.fn(),
  select: vi.fn(),
};

vi.mock("../index", () => ({
  getDb: vi.fn().mockResolvedValue(mockDb),
  withTransaction: vi.fn(
    async (work: (db: typeof mockDb) => Promise<unknown>) => {
      await mockDb.execute("BEGIN IMMEDIATE");
      try {
        const result = await work(mockDb);
        await mockDb.execute("COMMIT");
        return result;
      } catch (error) {
        await mockDb.execute("ROLLBACK");
        throw error;
      }
    },
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("calendar_events repository", () => {
  it("executes BEGIN IMMEDIATE, DELETE, upsert, COMMIT in order", async () => {
    const { replaceCacheForDate } = await import("./calendar_events");
    mockDb.execute.mockResolvedValue(undefined);

    await replaceCacheForDate(
      "2026-07-15",
      [
        {
          google_event_id: "e1",
          title: "Event 1",
          start_time: "2026-07-15T09:00:00Z",
          end_time: "2026-07-15T10:00:00Z",
          date_key: "2026-07-15",
          all_day: 0 as const,
          notes: "",
          attendees_json: "[]",
          meet_url: null,
          end_date_key: null,
        },
      ],
      "2026-07-15T14:00:00.000Z",
    );

    expect(mockDb.execute.mock.calls.map((call: unknown[]) => call[0])).toEqual(
      [
        "BEGIN IMMEDIATE",
        "DELETE FROM calendar_events_cache WHERE date_key = $1",
        `INSERT INTO calendar_events_cache
          (google_event_id, title, start_time, end_time, date_key, all_day,
           notes, attendees_json, meet_url, end_date_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT(google_event_id, date_key) DO UPDATE SET
          title = $2, start_time = $3, end_time = $4, date_key = $5,
          all_day = $6, notes = $7, attendees_json = $8, meet_url = $9,
          end_date_key = $10, updated_at = datetime('now')`,
        `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
        "COMMIT",
      ],
    );
  });

  it("rolls back on upsert failure", async () => {
    const { replaceCacheForDate } = await import("./calendar_events");
    mockDb.execute
      .mockResolvedValueOnce(undefined) // BEGIN
      .mockResolvedValueOnce(undefined) // DELETE
      .mockRejectedValueOnce(new Error("constraint violation")); // INSERT fails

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
            all_day: 0 as const,
            notes: "",
            attendees_json: "[]",
            meet_url: null,
            end_date_key: null,
          },
        ],
        "2026-07-15T14:00:00.000Z",
      ),
    ).rejects.toThrow("constraint violation");

    // ROLLBACK should be called after the failure
    const rollbackCall = mockDb.execute.mock.calls.find(
      (c: unknown[]) => c[0] === "ROLLBACK",
    );
    expect(rollbackCall).toBeDefined();
  });

  it("records sync state and commits when a live day has zero events", async () => {
    const { replaceCacheForDate } = await import("./calendar_events");
    mockDb.execute.mockResolvedValue(undefined);

    await replaceCacheForDate("2026-07-16", [], "2026-07-16T14:30:00.000Z");

    expect(mockDb.execute).toHaveBeenNthCalledWith(1, "BEGIN IMMEDIATE");
    expect(mockDb.execute).toHaveBeenNthCalledWith(
      2,
      "DELETE FROM calendar_events_cache WHERE date_key = $1",
      ["2026-07-16"],
    );
    expect(mockDb.execute).toHaveBeenNthCalledWith(
      3,
      `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
      ["2026-07-16", "2026-07-16T14:30:00.000Z"],
    );
    expect(mockDb.execute).toHaveBeenNthCalledWith(4, "COMMIT");
  });

  it("reads sync state for one local date", async () => {
    const { getCalendarSyncStateForDate } = await import("./calendar_events");
    mockDb.select.mockResolvedValue([
      { date_key: "2026-07-16", synced_at: "2026-07-16T14:30:00.000Z" },
    ]);

    await expect(getCalendarSyncStateForDate("2026-07-16")).resolves.toEqual({
      date_key: "2026-07-16",
      synced_at: "2026-07-16T14:30:00.000Z",
    });
    expect(mockDb.select).toHaveBeenCalledWith(
      "SELECT date_key, synced_at FROM calendar_sync_state WHERE date_key = $1",
      ["2026-07-16"],
    );
  });

  it("wraps range cache delete/insert/coverage in a single transaction", async () => {
    const { replaceCacheForRange } = await import("./calendar_events");
    mockDb.execute.mockResolvedValue(undefined);

    await replaceCacheForRange(
      {
        startDateKey: "2026-07-20",
        endDateKey: "2026-07-23",
        timeMin: "2026-07-20T00:00:00Z",
        timeMax: "2026-07-23T00:00:00Z",
        timeZone: "America/New_York",
      },
      [
        {
          google_event_id: "r1",
          title: "Range Event",
          start_time: "2026-07-21T10:00:00Z",
          end_time: "2026-07-21T11:00:00Z",
          date_key: "2026-07-21",
          all_day: 0 as const,
          notes: "",
          attendees_json: "[]",
          meet_url: null,
          end_date_key: null,
        },
      ],
      "2026-07-23T12:00:00.000Z",
      true,
    );

    expect(mockDb.execute.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      "BEGIN IMMEDIATE",
      `DELETE FROM calendar_events_cache
WHERE (all_day = 0 AND start_time < $2 AND end_time > $1)
   OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3)`,
      expect.stringContaining("INSERT INTO calendar_events_cache"),
      expect.stringContaining("INSERT INTO calendar_sync_coverage"),
      "COMMIT",
    ]);
  });
});
