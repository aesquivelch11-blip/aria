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

describe("calendar_entries repository", () => {
  it("inserts a calendar entry with all fields", async () => {
    const { insertCalendarEntry } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([{
      id: 1,
      google_event_id: "g-1",
      title: "Test Event",
      notes: "Some notes",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: '["a@b.com"]',
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T10:00:00Z",
      deleted_at: null,
    }]);

    const result = await insertCalendarEntry({
      google_event_id: "g-1",
      title: "Test Event",
      notes: "Some notes",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: '["a@b.com"]',
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      deleted_at: null,
    });

    expect(mockDb.execute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
    expect(mockDb.execute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO calendar_entries"),
      expect.arrayContaining(["g-1", "Test Event"]),
    );
    expect(mockDb.execute).toHaveBeenCalledWith("COMMIT");
    expect(result.id).toBe(1);
  });

  it("reads entries for a timed range excluding deleted", async () => {
    const { getCalendarEntriesForRange } = await import("./calendar_entries");
    const mockRow = {
      id: 1,
      google_event_id: "g-1",
      title: "Event",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced" as const,
      sync_error: null,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T10:00:00Z",
      deleted_at: null,
    };
    mockDb.select.mockResolvedValue([mockRow]);

    const result = await getCalendarEntriesForRange({
      timeMin: "2026-07-22T00:00:00Z",
      timeMax: "2026-07-23T00:00:00Z",
      startDateKey: "2026-07-22",
      endDateKey: "2026-07-23",
    });

    expect(mockDb.select).toHaveBeenCalledWith(
      expect.stringContaining("WHERE deleted_at IS NULL"),
      expect.arrayContaining(["2026-07-22T00:00:00Z", "2026-07-23T00:00:00Z"]),
    );
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Event");
  });

  it("reads overlays including deleted when includeDeleted is true", async () => {
    const { getCalendarOverlaysForRange } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([]);

    await getCalendarOverlaysForRange({
      timeMin: "2026-07-22T00:00:00Z",
      timeMax: "2026-07-23T00:00:00Z",
      startDateKey: "2026-07-22",
      endDateKey: "2026-07-23",
      includeDeleted: true,
    });

    const sql = mockDb.select.mock.calls[0][0] as string;
    expect(sql).not.toContain("deleted_at IS NULL");
  });

  it("reads an entry by id", async () => {
    const { getCalendarEntryById } = await import("./calendar_entries");
    const row = { id: 7, title: "By id" };
    mockDb.select.mockResolvedValue([row]);

    const result = await getCalendarEntryById(7);

    expect(mockDb.select).toHaveBeenCalledWith(
      "SELECT * FROM calendar_entries WHERE id = $1",
      [7],
    );
    expect(result).toBe(row);
  });

  it("updates entry fields with a patch", async () => {
    const { updateCalendarEntry } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([{
      id: 1,
      google_event_id: null,
      title: "Updated",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T10:01:00Z",
      deleted_at: null,
    }]);

    const result = await updateCalendarEntry(1, {
      title: "Updated",
      sync_status: "pending",
    });

    expect(mockDb.execute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
    expect(mockDb.execute).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE calendar_entries"),
      expect.arrayContaining(["Updated", "pending"]),
    );
    expect(result.title).toBe("Updated");
  });

  it("upserts a tombstone with deleted_at set", async () => {
    const { upsertCalendarTombstone } = await import("./calendar_entries");
    const snapshot = {
      google_event_id: "g-1",
      title: "Deleted Event",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0 as const,
      attendees_json: "[]",
      meet_requested: 0 as const,
      meet_url: null,
      sync_status: "deleting" as const,
      sync_error: null,
      deleted_at: "2026-07-22T12:00:00Z",
    };
    mockDb.select.mockResolvedValue([{
      ...snapshot,
      id: 1,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T12:00:00Z",
    }]);

    const result = await upsertCalendarTombstone("g-1", snapshot);

    expect(mockDb.execute).toHaveBeenCalledWith(
      expect.stringContaining("ON CONFLICT"),
      expect.arrayContaining(["g-1"]),
    );
    expect(result.deleted_at).toBe("2026-07-22T12:00:00Z");
  });

  it("marks an entry as synced", async () => {
    const { markCalendarEntrySync } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([{
      id: 1,
      google_event_id: "g-1",
      title: "Event",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: "https://meet.google.com/x",
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T11:00:00Z",
      deleted_at: null,
    }]);

    await markCalendarEntrySync(1, {
      google_event_id: "g-1",
      meet_url: "https://meet.google.com/x",
    });

    // 1st call is BEGIN IMMEDIATE, 2nd is the UPDATE
    expect(mockDb.execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("UPDATE calendar_entries"),
      ["g-1", "https://meet.google.com/x", 1],
    );
  });

  it("marks an entry as failed", async () => {
    const { markCalendarEntryFailed } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([{
      id: 1,
      google_event_id: null,
      title: "Event",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "failed",
      sync_error: "offline",
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T10:05:00Z",
      deleted_at: null,
    }]);

    const result = await markCalendarEntryFailed(1, "offline");

    // 1st call is BEGIN IMMEDIATE, 2nd is the UPDATE
    expect(mockDb.execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("sync_status"),
      ["offline", 1],
    );
    expect(result.sync_status).toBe("failed");
  });

  it("marks an entry as deleting", async () => {
    const { markCalendarEntryDeleting } = await import("./calendar_entries");
    mockDb.select.mockResolvedValue([{
      id: 1,
      google_event_id: "g-1",
      title: "Event",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "deleting",
      sync_error: null,
      created_at: "2026-07-22T10:00:00Z",
      updated_at: "2026-07-22T11:00:00Z",
      deleted_at: null,
    }]);

    const result = await markCalendarEntryDeleting(1);

    expect(mockDb.execute).toHaveBeenCalledWith(
      "BEGIN IMMEDIATE",
    );
    expect(mockDb.execute).toHaveBeenCalledWith(
      "COMMIT",
    );
    expect(result.sync_status).toBe("deleting");
  });

  it("deletes an entry permanently", async () => {
    const { deleteCalendarEntry } = await import("./calendar_entries");
    mockDb.execute.mockResolvedValue(undefined);

    await deleteCalendarEntry(1);

    expect(mockDb.execute).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM calendar_entries"),
      [1],
    );
  });

  it("rolls back multi-statement overlay updates on failure", async () => {
    const { upsertCalendarTombstone } = await import("./calendar_entries");
    const snapshot = {
      google_event_id: "g-rollback",
      title: "Fail",
      notes: "",
      start_time: "2026-07-22T10:00:00Z",
      end_time: "2026-07-22T11:00:00Z",
      date_key: "2026-07-22",
      end_date_key: null,
      all_day: 0 as const,
      attendees_json: "[]",
      meet_requested: 0 as const,
      meet_url: null,
      sync_status: "deleting" as const,
      sync_error: null,
      deleted_at: "2026-07-22T12:00:00Z",
    };

    // Make the INSERT fail after DELETE succeeds
    mockDb.execute
      .mockResolvedValueOnce(undefined) // BEGIN
      .mockResolvedValueOnce(undefined) // DELETE
      .mockRejectedValueOnce(new Error("constraint violation")); // INSERT fails

    await expect(
      upsertCalendarTombstone("g-rollback", snapshot),
    ).rejects.toThrow("constraint violation");

    const rollbackCall = mockDb.execute.mock.calls.find(
      (c: unknown[]) => c[0] === "ROLLBACK",
    );
    expect(rollbackCall).toBeDefined();
  });
});
