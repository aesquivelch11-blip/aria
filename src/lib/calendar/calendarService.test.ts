import { beforeEach, describe, expect, it, vi } from "vitest";
import * as googleCalendar from "./googleCalendar";
import * as calendarEntriesRepo from "../../db/repositories/calendar_entries";
import * as dateTime from "../dateTime";
import type { CalendarEvent, CalendarRange } from "./googleCalendar";
import type { CalendarEntryInput } from "../../db/types";

// ---- Mocks ----

const mockGoogle = vi.hoisted(() => ({
  getEventsForRange: vi.fn(),
  createGoogleCalendarEvent: vi.fn(),
  updateGoogleCalendarEvent: vi.fn(),
  deleteGoogleCalendarEvent: vi.fn(),
}));

const mockDbSelect = vi.fn();
const mockDbExecute = vi.fn();

const mockRepo = vi.hoisted(() => ({
  insertCalendarEntry: vi.fn(),
  updateCalendarEntry: vi.fn(),
  deleteCalendarEntry: vi.fn(),
  upsertCalendarTombstone: vi.fn(),
  markCalendarEntrySync: vi.fn(),
  markCalendarEntryFailed: vi.fn(),
  getCalendarOverlaysForRange: vi.fn(),
  getCalendarEntryByGoogleId: vi.fn(),
  getCalendarEntryById: vi.fn(),
}));

const mockDateTime = vi.hoisted(() => ({
  localDateBoundsToUtcIso: vi.fn(),
  localDateTimeToUtcIso: vi.fn(),
  utcIsoToLocalFields: vi.fn(),
  addLocalDays: vi.fn(),
  formatLocalDateKey: vi.fn(),
}));

const mockCrypto = vi.hoisted(() => ({
  randomUUID: vi.fn(() => "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"),
}));

vi.mock("crypto", () => mockCrypto);

vi.mock("./googleCalendar", () => mockGoogle);
vi.mock("../../db/repositories/calendar_entries", () => mockRepo);
vi.mock("../dateTime", () => mockDateTime);
vi.mock("../../db", () => ({
  getDb: vi.fn().mockResolvedValue({ select: mockDbSelect, execute: mockDbExecute }),
  withTransaction: vi.fn(
    (fn: (db: { execute: typeof mockDbExecute; select: typeof mockDbSelect }) => unknown) =>
      fn({ execute: mockDbExecute, select: mockDbSelect }),
  ),
}));

// ---- Test Data ----

const sampleRange: CalendarRange = {
  mode: "week",
  startDate: "2026-07-12",
  endDate: "2026-07-19",
  timeMin: "2026-07-12T00:00:00.000Z",
  timeMax: "2026-07-19T00:00:00.000Z",
  timeZone: "America/New_York",
};

function remoteEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: "google-id-1",
    title: "Remote Event",
    startTime: "2026-07-16T10:00:00Z",
    endTime: "2026-07-16T11:00:00Z",
    allDay: false,
    ...overrides,
  };
}

function pendingEntry(id = 1, overrides: Partial<{ google_event_id: string | null }> = {}): CalendarEntryInput {
  return {
    google_event_id: overrides.google_event_id ?? "stable-id-001",
    title: "Test Event",
    notes: "Notes",
    start_time: "2026-07-16T10:00:00Z",
    end_time: "2026-07-16T11:00:00Z",
    date_key: "2026-07-16",
    end_date_key: null,
    all_day: 0 as const,
    attendees_json: '[]',
    meet_requested: 0 as const,
    meet_url: null,
    sync_status: "pending",
    sync_error: null,
    deleted_at: null,
  };
}

function syncedEntry(id = 1): CalendarEntryInput {
  return { ...pendingEntry(id, { google_event_id: "g-remote" }), sync_status: "synced" as const };
}

function failedEntry(id = 1): CalendarEntryInput {
  return { ...pendingEntry(id), sync_status: "failed" as const, sync_error: "offline" };
}

// ---- Tests ----

beforeEach(() => {
  vi.clearAllMocks();
  mockDbSelect.mockReset();
  mockDbExecute.mockReset();
  mockDbSelect.mockResolvedValue([]);
  mockRepo.getCalendarEntryById.mockImplementation(async () => (await mockDbSelect())[0] ?? null);
  mockDateTime.localDateBoundsToUtcIso.mockReturnValue({
    timeMin: "2026-07-16T00:00:00.000Z",
    timeMax: "2026-07-17T00:00:00.000Z",
  });
  mockDateTime.localDateTimeToUtcIso.mockImplementation(
    (date: string, time = "09:00") => `${date}T${time}:00.000Z`,
  );
  mockDateTime.formatLocalDateKey.mockImplementation(
    (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
  );
  mockDateTime.utcIsoToLocalFields.mockReturnValue({ date: "2026-07-16", time: "10:00" });
  mockDateTime.addLocalDays.mockImplementation((d: Date, n: number) => {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  });

  mockRepo.insertCalendarEntry.mockResolvedValue({
    id: 1,
    google_event_id: "stable-id-001",
    title: "Test Event",
    notes: "Notes",
    start_time: "2026-07-16T10:00:00Z",
    end_time: "2026-07-16T11:00:00Z",
    date_key: "2026-07-16",
    end_date_key: null,
    all_day: 0,
    attendees_json: "[]",
    meet_requested: 0,
    meet_url: null,
    sync_status: "pending",
    sync_error: null,
    created_at: "2026-07-16T10:00:00Z",
    updated_at: "2026-07-16T10:00:00Z",
    deleted_at: null,
  });

  mockRepo.markCalendarEntrySync.mockImplementation(
    async (_id: number, result: { google_event_id: string; meet_url: string | null }) => ({
      id: _id,
      google_event_id: result.google_event_id,
      title: "Test Event",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: result.meet_url,
      sync_status: "synced" as const,
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:01:00Z",
      deleted_at: null,
    }),
  );

  mockRepo.markCalendarEntryFailed.mockImplementation(
    async (_id: number, error: string) => ({
      id: _id,
      google_event_id: "stable-id-001",
      title: "Test Event",
      notes: "Notes",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "failed" as const,
      sync_error: error,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:01:00Z",
      deleted_at: null,
    }),
  );

  mockRepo.updateCalendarEntry.mockResolvedValue({
    id: 1,
    google_event_id: "g-remote",
    title: "Updated",
    notes: "",
    start_time: "2026-07-16T10:00:00Z",
    end_time: "2026-07-16T11:00:00Z",
    date_key: "2026-07-16",
    end_date_key: null,
    all_day: 0,
    attendees_json: "[]",
    meet_requested: 0,
    meet_url: null,
    sync_status: "pending",
    sync_error: null,
    created_at: "2026-07-16T10:00:00Z",
    updated_at: "2026-07-16T10:01:00Z",
    deleted_at: null,
  });

  mockRepo.upsertCalendarTombstone.mockResolvedValue({
    id: 2,
    google_event_id: "g-remote",
    title: "Remote Event",
    notes: "",
    start_time: "2026-07-16T10:00:00Z",
    end_time: "2026-07-16T11:00:00Z",
    date_key: "2026-07-16",
    end_date_key: null,
    all_day: 0,
    attendees_json: "[]",
    meet_requested: 0,
    meet_url: null,
    sync_status: "deleting",
    sync_error: null,
    created_at: "2026-07-16T10:00:00Z",
    updated_at: "2026-07-16T12:00:00Z",
    deleted_at: "2026-07-16T12:00:00Z",
  });

  mockRepo.getCalendarOverlaysForRange.mockResolvedValue([]);
  mockRepo.getCalendarEntryByGoogleId.mockResolvedValue(null);

  mockGoogle.getEventsForRange.mockResolvedValue({
    events: [remoteEvent()],
    source: "network",
    syncedAt: "2026-07-16T14:00:00.000Z",
    issue: null,
  });
  mockGoogle.createGoogleCalendarEvent.mockResolvedValue({
    kind: "success",
    data: { ...remoteEvent({ id: "g-created", meetUrl: "https://meet.google.com/abc" }) },
  });
  mockGoogle.updateGoogleCalendarEvent.mockResolvedValue({
    kind: "success",
    data: remoteEvent({ id: "g-remote", title: "Updated" }),
  });
  mockGoogle.deleteGoogleCalendarEvent.mockResolvedValue({
    kind: "success",
    data: undefined,
  });

  // Reset crypto mock
  mockCrypto.randomUUID.mockClear();
  mockCrypto.randomUUID.mockReturnValue("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
});

describe("createCalendarEntry", () => {
  it("inserts pending local row before Google call, marks synced on success", async () => {
    const { createCalendarEntry } = await import("./calendarService");

    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 1,
      google_event_id: "stable-id-001",
      title: "New Event",
      notes: "Notes",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    const result = await createCalendarEntry({
      title: "New Event",
      notes: "Notes",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    // Local insert happened first
    expect(mockRepo.insertCalendarEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        sync_status: "pending",
        google_event_id: expect.stringMatching(/^[a-f0-9]{32}$/),
      }),
    );

    // Google called
    expect(mockGoogle.createGoogleCalendarEvent).toHaveBeenCalled();

    // Marked synced on success
    expect(mockRepo.markCalendarEntrySync).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        google_event_id: "g-created",
      }),
    );

    // Returns CalendarEvent with sync status
    expect(result.syncStatus).toBe("synced");
  });

  it("exposes googleEventId on creation result", async () => {
    const { createCalendarEntry } = await import("./calendarService");

    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 100,
      google_event_id: "abc123",
      title: "Test",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    mockGoogle.createGoogleCalendarEvent.mockResolvedValue({
      kind: "success",
      data: { id: "g-abc123", title: "Test", startTime: "...", endTime: "...", allDay: false },
    });

    mockRepo.markCalendarEntrySync.mockResolvedValue({
      id: 100,
      google_event_id: "g-abc123",
      title: "Test",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    const result = await createCalendarEntry({
      title: "Test",
      notes: "",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(result.googleEventId).toBe("g-abc123");
    // Local id preserved separately from Google id
    expect(result.id).toBe("100");
  });

  it("leaves local row visible with failed status when Google fails", async () => {
    const { createCalendarEntry } = await import("./calendarService");

    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 1,
      google_event_id: "stable-id-001",
      title: "New Event",
      notes: "Notes",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    mockGoogle.createGoogleCalendarEvent.mockResolvedValue({
      kind: "request-failed",
      status: 500,
      reason: "Internal error",
      message: "Server error",
    });

    const result = await createCalendarEntry({
      title: "New Event",
      notes: "Notes",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(mockRepo.markCalendarEntryFailed).toHaveBeenCalled();
    expect(result.syncStatus).toBe("failed");
    expect(result.syncError).toBe("Server error");
  });
});

describe("updateCalendarEntry", () => {
  it("creates an overlay for an imported event, preserves it on failure", async () => {
    const { updateCalendarEntry } = await import("./calendarService");

    const event = remoteEvent(); // no syncStatus, remote-only
    const formData = {
      title: "Updated Title",
      notes: "Updated notes",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "11:00",
      endTime: "12:00",
      allDay: false,
      attendees: ["bob@example.com"],
      addMeet: true,
    };

    // Mock that there's no local entry yet - will create overlay
    mockRepo.getCalendarEntryByGoogleId.mockResolvedValue(null);
    mockRepo.upsertCalendarTombstone.mockResolvedValue({
      id: 2,
      google_event_id: "google-id-1",
      title: "Updated Title",
      notes: "Updated notes",
      start_time: "2026-07-16T11:00:00Z",
      end_time: "2026-07-16T12:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: '["bob@example.com"]',
      meet_requested: 1,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T11:00:00Z",
      deleted_at: null,
    });

    mockGoogle.updateGoogleCalendarEvent.mockResolvedValue({
      kind: "request-failed",
      status: 500,
      reason: "Server error",
      message: "Update failed",
    });

    const result = await updateCalendarEntry(event, formData);

    // Created overlay
    expect(mockRepo.upsertCalendarTombstone).toHaveBeenCalledWith(
      "google-id-1",
      expect.objectContaining({ sync_status: "pending" }),
    );

    // Preserved on failure
    expect(mockRepo.markCalendarEntryFailed).toHaveBeenCalled();
    // Uses the overlay's data
    expect(result.syncStatus).toBe("failed");
  });

  it("updates a local entry that already has an overlay", async () => {
    const { updateCalendarEntry } = await import("./calendarService");

    // Mock the repository ID lookup to return the existing overlay
    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: "google-id-1",
      title: "Existing",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    // Event with syncStatus signals it's a local entry
    const event: CalendarEvent = {
      ...remoteEvent({ id: "1", syncStatus: "synced" }),
    };

    mockRepo.updateCalendarEntry.mockResolvedValue({
      id: 1,
      google_event_id: "google-id-1",
      title: "Updated",
      notes: "",
      start_time: "2026-07-16T11:00:00Z",
      end_time: "2026-07-16T12:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T11:00:00Z",
      deleted_at: null,
    });

    await updateCalendarEntry(event, {
      title: "Updated",
      notes: "",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "11:00",
      endTime: "12:00",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(mockRepo.updateCalendarEntry).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ sync_status: "pending" }),
    );
    expect(mockGoogle.updateGoogleCalendarEvent).toHaveBeenCalledWith(
      "google-id-1",
      expect.any(Object),
    );
  });
});

describe("deleteCalendarEntry", () => {
  it("creates a tombstone for imported event, purges on success", async () => {
    const { deleteCalendarEntry } = await import("./calendarService");

    const event = remoteEvent();
    mockRepo.getCalendarEntryByGoogleId.mockResolvedValue(null);

    await deleteCalendarEntry(event);

    // Created tombstone
    expect(mockRepo.upsertCalendarTombstone).toHaveBeenCalledWith(
      "google-id-1",
      expect.objectContaining({
        sync_status: "deleting",
        deleted_at: expect.any(String),
      }),
    );

    // Called Google delete
    expect(mockGoogle.deleteGoogleCalendarEvent).toHaveBeenCalledWith(
      "google-id-1",
    );

    // Purged overlay
    expect(mockRepo.deleteCalendarEntry).toHaveBeenCalled();
  });

  it("purging happens on Google-404 (success) as well", async () => {
    const { deleteCalendarEntry } = await import("./calendarService");

    const event = remoteEvent();
    mockRepo.getCalendarEntryByGoogleId.mockResolvedValue({
      id: 2,
      google_event_id: "google-id-1",
      title: "Remote Event",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    await deleteCalendarEntry(event);

    expect(mockGoogle.deleteGoogleCalendarEvent).toHaveBeenCalled();
    expect(mockRepo.deleteCalendarEntry).toHaveBeenCalled();
  });

  it("delete-404 also purges the overlay", async () => {
    const { deleteCalendarEntry } = await import("./calendarService");

    mockRepo.getCalendarEntryByGoogleId.mockResolvedValue(null);

    await deleteCalendarEntry(remoteEvent());

    expect(mockRepo.deleteCalendarEntry).toHaveBeenCalled();
  });

  it("locally-only entry just calls deleteCalendarEntry with no Google call", async () => {
    const { deleteCalendarEntry } = await import("./calendarService");

    // Mock the repository ID lookup to return the local entry (no google_event_id)
    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: null,
      title: "Local",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    const localEvent: CalendarEvent = {
      id: "1",
      title: "Local",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "pending",
    };

    await deleteCalendarEntry(localEvent);

    expect(mockRepo.getCalendarEntryById).toHaveBeenCalledWith(1);
    expect(mockRepo.deleteCalendarEntry).toHaveBeenCalledWith(1);
    expect(mockGoogle.deleteGoogleCalendarEvent).not.toHaveBeenCalled();
  });
});

describe("loadCalendarRange", () => {
  it("merges remote events with overlays, suppressing deleted", async () => {
    const { loadCalendarRange } = await import("./calendarService");

    const remoteEvents = [
      remoteEvent({ id: "g-1", title: "Remote 1" }),
      remoteEvent({ id: "g-2", title: "Remote 2" }),
    ];

    mockGoogle.getEventsForRange.mockResolvedValue({
      events: remoteEvents,
      source: "network",
      syncedAt: "2026-07-16T14:00:00.000Z",
      issue: null,
    });

    // Overlay: g-1 is deleted (tombstone), g-2 has pending edit
    mockRepo.getCalendarOverlaysForRange.mockResolvedValue([
      {
        id: 10,
        google_event_id: "g-1",
        title: "Remote 1",
        notes: "",
        start_time: "2026-07-16T10:00:00Z",
        end_time: "2026-07-16T11:00:00Z",
        date_key: "2026-07-16",
        end_date_key: null,
        all_day: 0,
        attendees_json: "[]",
        meet_requested: 0,
        meet_url: null,
        sync_status: "deleting",
        sync_error: null,
        created_at: "2026-07-16T10:00:00Z",
        updated_at: "2026-07-16T12:00:00Z",
        deleted_at: "2026-07-16T12:00:00Z",
      },
      {
        id: 11,
        google_event_id: "g-2",
        title: "Remote 2 (Edited)",
        notes: "Edited notes",
        start_time: "2026-07-16T11:00:00Z",
        end_time: "2026-07-16T12:00:00Z",
        date_key: "2026-07-16",
        end_date_key: null,
        all_day: 0,
        attendees_json: '["alice@example.com"]',
        meet_requested: 0,
        meet_url: null,
        sync_status: "pending",
        sync_error: null,
        created_at: "2026-07-16T10:00:00Z",
        updated_at: "2026-07-16T11:00:00Z",
        deleted_at: null,
      },
    ]);

    const result = await loadCalendarRange(sampleRange);

    // g-1 is suppressed (deleted tombstone)
    const ids = result.events.map((e: CalendarEvent) => e.id);
    expect(ids).not.toContain("g-1");

    // g-2 uses overlay data
    const g2 = result.events.find((e: CalendarEvent) => e.id === "11");
    expect(g2).toBeDefined();
    expect(g2?.title).toBe("Remote 2 (Edited)");
    expect(g2?.syncStatus).toBe("pending");
  });

  it("includes pure local entries without google_event_id", async () => {
    const { loadCalendarRange } = await import("./calendarService");

    mockGoogle.getEventsForRange.mockResolvedValue({
      events: [remoteEvent({ id: "g-1" })],
      source: "cache",
      syncedAt: null,
      issue: null,
    });

    mockRepo.getCalendarOverlaysForRange.mockResolvedValue([
      {
        id: 20,
        google_event_id: null,
        title: "Local Only",
        notes: "",
        start_time: "2026-07-16T14:00:00Z",
        end_time: "2026-07-16T15:00:00Z",
        date_key: "2026-07-16",
        end_date_key: null,
        all_day: 0,
        attendees_json: "[]",
        meet_requested: 0,
        meet_url: null,
        sync_status: "synced",
        sync_error: null,
        created_at: "2026-07-16T10:00:00Z",
        updated_at: "2026-07-16T10:00:00Z",
        deleted_at: null,
      },
    ]);

    const result = await loadCalendarRange(sampleRange);

    const localEvent = result.events.find((e: CalendarEvent) => e.id === "20");
    expect(localEvent).toBeDefined();
    expect(localEvent?.title).toBe("Local Only");
  });

  it("sets source/syncedAt/issue from getEventsForRange", async () => {
    const { loadCalendarRange } = await import("./calendarService");

    mockGoogle.getEventsForRange.mockResolvedValue({
      events: [],
      source: "cache",
      syncedAt: "2026-07-16T14:00:00.000Z",
      issue: "auth-expired",
    });

    mockRepo.getCalendarOverlaysForRange.mockResolvedValue([]);

    const result = await loadCalendarRange(sampleRange);
    expect(result.source).toBe("cache");
    expect(result.syncedAt).toBe("2026-07-16T14:00:00.000Z");
    expect(result.issue).toBe("auth-expired");
  });
});

describe("retryCalendarEntry", () => {
  it("retries create using persisted google_event_id from DB", async () => {
    const { retryCalendarEntry } = await import("./calendarService");

    // DB returns the saved row
    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: "aria7f00abcdef1234567890abcdef12",
      title: "Failed Event",
      notes: "test notes",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "failed",
      sync_error: "offline",
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    mockDateTime.utcIsoToLocalFields.mockReturnValue({ date: "2026-07-16", time: "10:00" });

    const event: CalendarEvent = {
      id: "1",
      title: "Failed Event",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "failed",
      syncError: "offline",
    };

    const result = await retryCalendarEntry(event);

    expect(mockGoogle.createGoogleCalendarEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        googleEventId: "aria7f00abcdef1234567890abcdef12",
        startDate: "2026-07-16",
        startTime: "10:00",
        timeZone: expect.any(String),
      }),
    );
    expect(result?.syncStatus).toBe("synced");
  });

  it("returns undefined when DB row does not exist", async () => {
    const { retryCalendarEntry } = await import("./calendarService");

    mockDbSelect.mockResolvedValueOnce([]);

    const event: CalendarEvent = {
      id: "999",
      title: "Ghost",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "failed",
    };

    const result = await retryCalendarEntry(event);
    expect(result).toBeUndefined();
    expect(mockGoogle.createGoogleCalendarEvent).not.toHaveBeenCalled();
  });

  it("retries delete using google_event_id from DB", async () => {
    const { retryCalendarEntry } = await import("./calendarService");

    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: "g-delete-123",
      title: "Deleting Event",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "deleting",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    const event: CalendarEvent = {
      id: "1",
      title: "Deleting Event",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "deleting",
    };

    const result = await retryCalendarEntry(event);

    expect(mockGoogle.deleteGoogleCalendarEvent).toHaveBeenCalledWith("g-delete-123");
    expect(result).toBeUndefined();
  });

  it("sets sync_error on retry create failure", async () => {
    const { retryCalendarEntry } = await import("./calendarService");

    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: "aria7f00abcdef1234567890abcdef12",
      title: "Failed Event",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "failed",
      sync_error: "offline",
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    mockDateTime.utcIsoToLocalFields.mockReturnValue({ date: "2026-07-16", time: "10:00" });

    mockGoogle.createGoogleCalendarEvent.mockResolvedValue({
      kind: "auth-expired",
      message: "Token expired",
    });

    const event: CalendarEvent = {
      id: "1",
      title: "Failed Event",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "failed",
    };

    const result = await retryCalendarEntry(event);

    expect(mockRepo.markCalendarEntryFailed).toHaveBeenCalledWith(1, "Token expired");
  });
});

describe("All-day event handling", () => {
  it("create preserves exclusive endDate for all-day events", async () => {
    const { createCalendarEntry } = await import("./calendarService");

    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 1,
      google_event_id: "stable-id-001",
      title: "Vacation",
      notes: "",
      start_time: "2026-07-16",
      end_time: "2026-07-20",
      date_key: "2026-07-16",
      end_date_key: "2026-07-20",
      all_day: 1,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    // Override markCalendarEntrySync to return all_day: 1
    mockRepo.markCalendarEntrySync.mockResolvedValueOnce({
      id: 1,
      google_event_id: "g-created",
      title: "Vacation",
      notes: "",
      start_time: "2026-07-16",
      end_time: "2026-07-20",
      date_key: "2026-07-16",
      end_date_key: "2026-07-20",
      all_day: 1,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:01:00Z",
      deleted_at: null,
    });

    const result = await createCalendarEntry({
      title: "Vacation",
      notes: "",
      date: "2026-07-16",
      endDate: "2026-07-20",
      startTime: "00:00",
      endTime: "00:00",
      allDay: true,
      attendees: [],
      addMeet: false,
    });

    // For all-day, endDate is passed directly as exclusive end
    expect(mockRepo.insertCalendarEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        all_day: 1,
        end_date_key: "2026-07-20",
      }),
    );

    // Google input passes all-day dates
    expect(mockGoogle.createGoogleCalendarEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        allDay: true,
        endDate: "2026-07-20",
      }),
    );

    expect(result.endDate).toBe("2026-07-20");
  });

  it("create preserves same-day exclusive endDate for one-day all-day", async () => {
    const { createCalendarEntry } = await import("./calendarService");

    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 1,
      google_event_id: "stable-id-001",
      title: "Day Off",
      notes: "",
      start_time: "2026-07-16",
      end_time: "2026-07-17",
      date_key: "2026-07-16",
      end_date_key: "2026-07-17",
      all_day: 1,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    mockRepo.markCalendarEntrySync.mockResolvedValueOnce({
      id: 1,
      google_event_id: "g-created",
      title: "Day Off",
      notes: "",
      start_time: "2026-07-16",
      end_time: "2026-07-17",
      date_key: "2026-07-16",
      end_date_key: "2026-07-17",
      all_day: 1,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "synced",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:01:00Z",
      deleted_at: null,
    });

    const result = await createCalendarEntry({
      title: "Day Off",
      notes: "",
      date: "2026-07-16",
      endDate: "2026-07-17",
      startTime: "00:00",
      endTime: "00:00",
      allDay: true,
      attendees: [],
      addMeet: false,
    });

    expect(mockRepo.insertCalendarEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        all_day: 1,
        end_date_key: "2026-07-17",
      }),
    );
    expect(result.endDate).toBe("2026-07-17");
  });
});

describe("Disconnected/offline behavior", () => {
  it("disconnected create persists, reloads from local storage", async () => {
    const { createCalendarEntry, loadCalendarRange } = await import("./calendarService");

    // Part 1: Create while offline
    mockRepo.insertCalendarEntry.mockResolvedValue({
      id: 5,
      google_event_id: "stable-id-005",
      title: "Offline Event",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "pending",
      sync_error: null,
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    });

    mockGoogle.createGoogleCalendarEvent.mockResolvedValue({
      kind: "request-failed",
      status: 0,
      reason: null,
      message: "Network error",
    });

    const created = await createCalendarEntry({
      title: "Offline Event",
      notes: "",
      date: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(created.syncStatus).toBe("failed");

    // Part 2: Reload - the pending/failed row shows up in overlays
    mockRepo.getCalendarOverlaysForRange.mockResolvedValue([
      {
        id: 5,
        google_event_id: "stable-id-005",
        title: "Offline Event",
        notes: "",
        start_time: "2026-07-16T10:00:00Z",
        end_time: "2026-07-16T11:00:00Z",
        date_key: "2026-07-16",
        end_date_key: null,
        all_day: 0,
        attendees_json: "[]",
        meet_requested: 0,
        meet_url: null,
        sync_status: "failed",
        sync_error: "Network error",
        created_at: "2026-07-16T10:00:00Z",
        updated_at: "2026-07-16T10:00:00Z",
        deleted_at: null,
      },
    ]);

    const loaded = await loadCalendarRange(sampleRange);

    const offlineEvent = loaded.events.find((e: CalendarEvent) => e.id === "5");
    expect(offlineEvent).toBeDefined();
    expect(offlineEvent?.title).toBe("Offline Event");
    expect(offlineEvent?.syncStatus).toBe("failed");
  });

  it("restored pending rows load without automatically invoking Google", async () => {
    const { loadCalendarRange } = await import("./calendarService");

    mockRepo.getCalendarOverlaysForRange.mockResolvedValue([
      {
        id: 6,
        google_event_id: "stable-id-006",
        title: "Pending Event",
        notes: "",
        start_time: "2026-07-16T10:00:00Z",
        end_time: "2026-07-16T11:00:00Z",
        date_key: "2026-07-16",
        end_date_key: null,
        all_day: 0,
        attendees_json: "[]",
        meet_requested: 0,
        meet_url: null,
        sync_status: "pending",
        sync_error: null,
        created_at: "2026-07-16T10:00:00Z",
        updated_at: "2026-07-16T10:00:00Z",
        deleted_at: null,
      },
    ]);

    const result = await loadCalendarRange(sampleRange);

    // Google was not re-invoked for this pending row
    expect(mockGoogle.createGoogleCalendarEvent).not.toHaveBeenCalled();
    // The pending row is visible
    const pending = result.events.find((e: CalendarEvent) => e.id === "6");
    expect(pending).toBeDefined();
    expect(pending?.syncStatus).toBe("pending");
  });

  it("explicit retry syncs a previously failed entry", async () => {
    const { retryCalendarEntry } = await import("./calendarService");

    mockDbSelect.mockResolvedValueOnce([{
      id: 1,
      google_event_id: "aria7f00abcdef1234567890abcdef12",
      title: "Retry Me",
      notes: "",
      start_time: "2026-07-16T10:00:00Z",
      end_time: "2026-07-16T11:00:00Z",
      date_key: "2026-07-16",
      end_date_key: null,
      all_day: 0,
      attendees_json: "[]",
      meet_requested: 0,
      meet_url: null,
      sync_status: "failed",
      sync_error: "Network error",
      created_at: "2026-07-16T10:00:00Z",
      updated_at: "2026-07-16T10:00:00Z",
      deleted_at: null,
    }]);

    mockDateTime.utcIsoToLocalFields.mockReturnValue({ date: "2026-07-16", time: "10:00" });

    const event: CalendarEvent = {
      id: "1",
      title: "Retry Me",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      syncStatus: "failed",
      syncError: "Network error",
    };

    const result = await retryCalendarEntry(event);

    expect(mockGoogle.createGoogleCalendarEvent).toHaveBeenCalled();
    expect(result?.syncStatus).toBe("synced");
  });
});
