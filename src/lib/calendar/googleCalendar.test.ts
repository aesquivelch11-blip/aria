import { beforeEach, describe, expect, it, vi } from "vitest";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import { localDateBoundsToUtcIso } from "../dateTime";
import {
  fetchAndCacheEventsForDate,
  fetchAndCacheEventsForRange,
  getEventsForDate,
  getEventsForRange,
  getGoogleCalendarEventsForDate,
  createGoogleCalendarEvent,
  updateGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
} from "./googleCalendar";
import type { CalendarRange } from "./googleCalendar";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

vi.mock("./googleAuth", () => ({
  getClientId: vi.fn(() => "test-client-id"),
  getClientSecret: vi.fn(() => "test-client-secret"),
  isGoogleCalendarConfigured: vi.fn(() => true),
  startAuthFlow: vi.fn(),
  isAuthenticated: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("../../db/repositories/calendar_events", () => ({
  replaceCacheForDate: vi.fn().mockResolvedValue(undefined),
  getCachedEventsForDate: vi.fn().mockResolvedValue([]),
  getCalendarSyncStateForDate: vi.fn().mockResolvedValue(null),
  replaceCacheForRange: vi.fn().mockResolvedValue(undefined),
  getCachedEventsForRange: vi.fn().mockResolvedValue([]),
  getCalendarSyncStateForRange: vi.fn().mockResolvedValue(null),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.mocked(calendarEventsRepo.replaceCacheForDate).mockResolvedValue(
    undefined,
  );
  vi.mocked(calendarEventsRepo.getCachedEventsForDate).mockResolvedValue([]);
  vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue(
    null,
  );
  vi.mocked(calendarEventsRepo.replaceCacheForRange).mockResolvedValue(
    undefined,
  );
  vi.mocked(calendarEventsRepo.getCachedEventsForRange).mockResolvedValue([]);
  vi.mocked(calendarEventsRepo.getCalendarSyncStateForRange).mockResolvedValue(
    null,
  );
});

describe("Google Calendar direct exports", () => {
  it("exports a direct date loader rather than a provider object", async () => {
    await expect(
      getGoogleCalendarEventsForDate("2026-07-16"),
    ).resolves.toMatchObject({ source: "cache" });
  });
});

describe("Google Calendar network sync", () => {
  it("uses local day bounds, maps all-day events, and returns network metadata", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockInvoke.mockResolvedValueOnce({
      kind: "events",
      items: [
        {
          id: "all-day",
          summary: "Holiday",
          start: { date: "2026-07-16" },
          end: { date: "2026-07-17" },
        },
      ],
    });

    const result = await fetchAndCacheEventsForDate("2026-07-16");
    const expectedBounds = localDateBoundsToUtcIso("2026-07-16");
    expect(mockInvoke).toHaveBeenCalledWith("get_google_calendar_events", {
      request: {
        clientId: "test-client-id",
        clientSecret: "test-client-secret",
        timeMin: expectedBounds.timeMin,
        timeMax: expectedBounds.timeMax,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    });
    expect(result).toMatchObject({
      events: [
        {
          id: "all-day",
          title: "Holiday",
          startTime: "2026-07-16",
          endTime: "2026-07-17",
          allDay: true,
          startDate: "2026-07-16",
          endDate: "2026-07-17",
        },
      ],
      source: "network",
      syncedAt: "2026-07-16T14:30:00.000Z",
      issue: null,
    });
    expect(calendarEventsRepo.replaceCacheForRange).toHaveBeenCalledWith(
      {
        startDateKey: "2026-07-16",
        endDateKey: "2026-07-17",
        timeMin: expectedBounds.timeMin,
        timeMax: expectedBounds.timeMax,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      expect.any(Array),
      "2026-07-16T14:30:00.000Z",
      true,
    );
  });

  it("records a successful live sync when the day is empty", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T15:00:00.000Z"));
    mockInvoke.mockResolvedValueOnce({ kind: "events", items: [] });

    await expect(fetchAndCacheEventsForDate("2026-07-16")).resolves.toEqual({
      events: [],
      source: "network",
      syncedAt: "2026-07-16T15:00:00.000Z",
      issue: null,
    });
    expect(calendarEventsRepo.replaceCacheForRange).toHaveBeenCalledWith(
      {
        startDateKey: "2026-07-16",
        endDateKey: "2026-07-17",
        timeMin: expect.any(String),
        timeMax: expect.any(String),
        timeZone: expect.any(String),
      },
      [],
      "2026-07-16T15:00:00.000Z",
      true,
    );
  });
});

describe("Google Calendar fallback", () => {
  const cachedRow = {
    id: 1,
    google_event_id: "cached",
    title: "Cached meeting",
    start_time: "2026-07-16T09:00:00Z",
    end_time: "2026-07-16T10:00:00Z",
    date_key: "2026-07-16",
    all_day: 0 as const,
    notes: "",
    attendees_json: "[]",
    meet_url: null,
    end_date_key: null,
    updated_at: "2026-07-16T13:00:00Z",
  };

  beforeEach(() => {
    vi.mocked(calendarEventsRepo.getCachedEventsForDate).mockResolvedValue([
      cachedRow,
    ]);
    vi.mocked(calendarEventsRepo.getCachedEventsForRange).mockResolvedValue([
      cachedRow,
    ]);
    vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue(
      {
        date_key: "2026-07-16",
        synced_at: "2026-07-16T13:00:00.000Z",
      },
    );
  });

  it("labels server/network failure as cached offline data", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "request-failed", status: 500 });

    const result = await getGoogleCalendarEventsForDate("2026-07-16");
    expect(result.source).toBe("cache");
    expect(result.issue).toBe("offline");
    // Range fallback path returns null syncedAt (no sync coverage lookup)
    expect(result.syncedAt).toBeNull();
    expect(result.events[0].title).toBe("Cached meeting");
    expect(result.events[0].attendees).toEqual([]);
    expect(result.events[0].meetUrl).toBeNull();
  });

  it("labels a missing refreshed access token as expired authentication", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "auth-expired" });

    const result = await getGoogleCalendarEventsForDate("2026-07-16");

    expect(result.source).toBe("cache");
    expect(result.issue).toBe("auth-expired");
    // Range fallback path returns null syncedAt (no sync coverage lookup)
    expect(result.syncedAt).toBeNull();
    expect(result.events[0].title).toBe("Cached meeting");
  });

  it("shares one network request for concurrent loads of the same stale date", async () => {
    mockInvoke.mockResolvedValue({ kind: "events", items: [] });

    await Promise.all([
      getEventsForDate("2026-07-18"),
      getEventsForDate("2026-07-18"),
    ]);

    const networkCalls = mockInvoke.mock.calls.filter(
      ([cmd]) => cmd === "get_google_calendar_events",
    );
    expect(networkCalls).toHaveLength(1);
  });

  it("avoids the network when the cached day is fresh", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T13:04:00.000Z"));
    // ponytail: loadDate now delegates to getEventsForRange, which reads
    // calendar_sync_coverage for freshness
    vi.mocked(calendarEventsRepo.getCalendarSyncStateForRange).mockResolvedValue(
      {
        start_date_key: "2026-07-16",
        end_date_key: "2026-07-17",
        time_zone: "America/New_York",
        synced_at: "2026-07-16T13:03:30.000Z",
        complete: 1,
      },
    );
    vi.mocked(calendarEventsRepo.getCachedEventsForRange).mockResolvedValue([]);

    await getEventsForDate("2026-07-16");

    expect(mockInvoke).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe("Google Calendar range transport", () => {
  const sampleRange: CalendarRange = {
    mode: "week",
    startDate: "2026-07-12",
    endDate: "2026-07-19",
    timeMin: "2026-07-12T00:00:00.000Z",
    timeMax: "2026-07-19T00:00:00.000Z",
    timeZone: "America/New_York",
  };

  it("calls invoke with client config and range bounds", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockInvoke.mockResolvedValueOnce({ kind: "events", items: [] });

    await fetchAndCacheEventsForRange(sampleRange);

    expect(mockInvoke).toHaveBeenCalledWith("get_google_calendar_events", {
      request: {
        clientId: "test-client-id",
        clientSecret: "test-client-secret",
        timeMin: sampleRange.timeMin,
        timeMax: sampleRange.timeMax,
        timeZone: sampleRange.timeZone,
      },
    });
  });

  it("maps items to extended CalendarEvent shape", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockInvoke.mockResolvedValueOnce({
      kind: "events",
      items: [
        {
          id: "g-1",
          summary: "Meeting",
          start: { dateTime: "2026-07-16T14:00:00Z" },
          end: { dateTime: "2026-07-16T15:00:00Z" },
          description: "Bring notes",
          attendees: [{ email: "alice@example.com" }],
          conferenceData: {
            entryPoints: [{ uri: "https://meet.google.com/abc" }],
          },
        },
      ],
    });

    const result = await fetchAndCacheEventsForRange(sampleRange);

    expect(result.events[0]).toMatchObject({
      id: "g-1",
      title: "Meeting",
      startTime: "2026-07-16T14:00:00.000Z",
      endTime: "2026-07-16T15:00:00.000Z",
      allDay: false,
      notes: "Bring notes",
      attendees: ["alice@example.com"],
      meetUrl: "https://meet.google.com/abc",
    });
  });

  it("passes all-day start/end dates through", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockInvoke.mockResolvedValueOnce({
      kind: "events",
      items: [
        {
          id: "g-all",
          summary: "All-day event",
          start: { date: "2026-07-16" },
          end: { date: "2026-07-17" },
        },
      ],
    });

    const result = await fetchAndCacheEventsForRange(sampleRange);

    expect(result.events[0]).toMatchObject({
      id: "g-all",
      title: "All-day event",
      allDay: true,
      startDate: "2026-07-16",
      endDate: "2026-07-17",
    });
  });

  it("returns auth-expired cache fallback on auth error", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "auth-expired" });
    vi.mocked(calendarEventsRepo.getCachedEventsForRange).mockResolvedValue([
      {
        id: 1,
        google_event_id: "cached-1",
        title: "Cached",
        start_time: "2026-07-16T10:00:00Z",
        end_time: "2026-07-16T11:00:00Z",
        date_key: "2026-07-16",
        all_day: 0,
        notes: "",
        attendees_json: "[]",
        meet_url: null,
        end_date_key: null,
        updated_at: "2026-07-16T13:00:00Z",
      },
    ]);

    const result = await fetchAndCacheEventsForRange(sampleRange);

    expect(result.source).toBe("cache");
    expect(result.issue).toBe("auth-expired");
    expect(result.events).toHaveLength(1);
  });

  it("returns offline cache fallback on network error", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "request-failed", status: 500 });

    const result = await fetchAndCacheEventsForRange(sampleRange);

    expect(result.source).toBe("cache");
    expect(result.issue).toBe("offline");
  });

  it("calls replaceCacheForRange with mapped rows", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockInvoke.mockResolvedValueOnce({
      kind: "events",
      items: [
        {
          id: "g-1",
          summary: "Test",
          start: { dateTime: "2026-07-16T10:00:00Z" },
          end: { dateTime: "2026-07-16T11:00:00Z" },
        },
      ],
    });

    await fetchAndCacheEventsForRange(sampleRange);

    expect(calendarEventsRepo.replaceCacheForRange).toHaveBeenCalledWith(
      {
        startDateKey: sampleRange.startDate,
        endDateKey: sampleRange.endDate,
        timeMin: sampleRange.timeMin,
        timeMax: sampleRange.timeMax,
        timeZone: sampleRange.timeZone,
      },
      expect.any(Array),
      expect.any(String),
      true,
    );
  });

  it("skips network when exact range coverage is complete and fresh", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:31:00.000Z"));
    vi.mocked(
      calendarEventsRepo.getCalendarSyncStateForRange,
    ).mockResolvedValue({
      start_date_key: "2026-07-12",
      end_date_key: "2026-07-19",
      time_zone: "America/New_York",
      synced_at: "2026-07-16T14:30:00.000Z",
      complete: 1,
    });

    await getEventsForRange(sampleRange);

    expect(mockInvoke).not.toHaveBeenCalled();
  });
});

describe("Google Calendar mutation transport", () => {
  it("create passes clientId, clientSecret, title, attendees, addMeet", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "success",
      event: {
        id: "g-new",
        summary: "New",
        start: { dateTime: "2026-07-16T10:00:00Z" },
        end: { dateTime: "2026-07-16T11:00:00Z" },
      },
    });

    await createGoogleCalendarEvent({
      googleEventId: "stable-id-001",
      title: "New Event",
      notes: "Some notes",
      startDate: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: ["alice@example.com"],
      addMeet: true,
      timeZone: "UTC",
    });

    expect(mockInvoke).toHaveBeenCalledWith(
      "create_google_calendar_event",
      {
        request: {
          clientId: "test-client-id",
          clientSecret: "test-client-secret",
          googleEventId: "stable-id-001",
          title: "New Event",
          notes: "Some notes",
          startDate: "2026-07-16",
          endDate: "2026-07-16",
          startTime: "10:00",
          endTime: "11:00",
          allDay: false,
          attendees: ["alice@example.com"],
          addMeet: true,
          timeZone: "UTC",
        },
      },
    );
  });

  it("create returns typed success result", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "success",
      event: {
        id: "g-new",
        summary: "New Event",
        start: { dateTime: "2026-07-16T10:00:00Z" },
        end: { dateTime: "2026-07-16T11:00:00Z" },
        conferenceData: {
          entryPoints: [{ uri: "https://meet.google.com/abc" }],
        },
      },
    });

    const result = await createGoogleCalendarEvent({
      title: "New Event",
      notes: "",
      startDate: "2026-07-16",
      endDate: "2026-07-16",
      startTime: "10:00",
      endTime: "11:00",
      allDay: false,
      attendees: [],
      addMeet: false,
      timeZone: "UTC",
    });

    expect(result.kind).toBe("success");
    if (result.kind === "success") {
      expect(result.data.title).toBe("New Event");
      expect(result.data.meetUrl).toBe("https://meet.google.com/abc");
    }
  });

  it("create returns auth-expired result", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "auth-expired",
      message: "Token expired",
    });

    const result = await createGoogleCalendarEvent({
      title: "X", notes: "", startDate: "2026-07-16", endDate: "2026-07-16",
      startTime: "10:00", endTime: "11:00", allDay: false,
      attendees: [], addMeet: false, timeZone: "UTC",
    });

    expect(result.kind).toBe("auth-expired");
  });

  it("update passes clientId, clientSecret, googleEventId", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "success",
      event: {
        id: "g-u",
        summary: "Updated",
        start: { dateTime: "2026-07-16T11:00:00Z" },
        end: { dateTime: "2026-07-16T12:00:00Z" },
      },
    });

    await updateGoogleCalendarEvent("g-u", {
      title: "Updated", notes: "", startDate: "2026-07-16", endDate: "2026-07-16",
      startTime: "11:00", endTime: "12:00", allDay: false,
      attendees: [], addMeet: false, timeZone: "UTC",
    });

    expect(mockInvoke).toHaveBeenCalledWith("update_google_calendar_event", {
      request: expect.objectContaining({
        clientId: "test-client-id",
        clientSecret: "test-client-secret",
        googleEventId: "g-u",
      }),
    });
  });

  it("delete passes clientId, clientSecret, googleEventId", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "success" });

    await deleteGoogleCalendarEvent("g-del");

    expect(mockInvoke).toHaveBeenCalledWith("delete_google_calendar_event", {
      request: {
        googleEventId: "g-del",
        clientId: "test-client-id",
        clientSecret: "test-client-secret",
      },
    });
  });

  it("delete returns success result on 404 from Google", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "success" });

    const result = await deleteGoogleCalendarEvent("g-gone");

    expect(result.kind).toBe("success");
  });

  it("create returns request-failed result", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "request-failed",
      status: 500,
      reason: "Internal error",
    });

    const result = await createGoogleCalendarEvent({
      title: "X", notes: "", startDate: "2026-07-16", endDate: "2026-07-16",
      startTime: "10:00", endTime: "11:00", allDay: false,
      attendees: [], addMeet: false, timeZone: "UTC",
    });

    expect(result.kind).toBe("request-failed");
    if (result.kind === "request-failed") {
      expect(result.status).toBe(500);
    }
  });
});

describe("Google Calendar wire contract mapping", () => {
  it("maps Rust success with event to typed result with description/meet/link", async () => {
    const rustEvent = {
      id: "g-1",
      summary: "Planning",
      description: "Agenda",
      start: { dateTime: "2026-07-23T10:00:00-04:00" },
      end: { dateTime: "2026-07-23T11:00:00-04:00" },
      attendees: [{ email: "a@example.com" }],
      conferenceData: {
        entryPoints: [{ uri: "https://meet.google.com/abc" }],
      },
      htmlLink: "https://calendar.google.com/event?eid=g-1",
    };

    mockInvoke.mockResolvedValueOnce({
      kind: "success",
      event: rustEvent,
    });

    const result = await createGoogleCalendarEvent({
      googleEventId: "g-1",
      title: "Planning",
      notes: "Agenda",
      startDate: "2026-07-23",
      endDate: "2026-07-23",
      startTime: "10:00",
      endTime: "11:00",
      timeZone: "America/New_York",
      allDay: false,
      attendees: ["a@example.com"],
      addMeet: false,
    });

    expect(result).toEqual(expect.objectContaining({ kind: "success" }));
    if (result.kind === "success") {
      expect(result.data.notes).toBe("Agenda");
      expect(result.data.meetUrl).toBe("https://meet.google.com/abc");
      expect(result.data.googleLink).toContain("calendar.google.com");
      expect(result.data.googleEventId).toBe("g-1");
    }
    expect(mockInvoke).toHaveBeenCalledWith(
      "create_google_calendar_event",
      expect.objectContaining({
        request: expect.objectContaining({ timeZone: "America/New_York" }),
      }),
    );
  });

  it("maps mutation success without event to request-failed", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "success",
    });

    const result = await createGoogleCalendarEvent({
      title: "Test",
      notes: "",
      startDate: "2026-07-23",
      endDate: "2026-07-23",
      startTime: "10:00",
      endTime: "11:00",
      timeZone: "UTC",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(result.kind).toBe("request-failed");
    if (result.kind === "request-failed") {
      expect(result.reason).toBe("missing-event");
      expect(result.message).toBeTruthy();
    }
  });

  it("preserves auth-expired from mutations", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "auth-expired" });

    const result = await updateGoogleCalendarEvent("g-1", {
      title: "Test",
      notes: "",
      startDate: "2026-07-23",
      endDate: "2026-07-23",
      startTime: "10:00",
      endTime: "11:00",
      timeZone: "UTC",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(result.kind).toBe("auth-expired");
  });

  it("preserves request-failed from mutations with reason/message", async () => {
    mockInvoke.mockResolvedValueOnce({
      kind: "request-failed",
      status: 403,
      reason: "rateLimitExceeded",
      message: "Quota exceeded",
    });

    const result = await updateGoogleCalendarEvent("g-1", {
      title: "Test",
      notes: "",
      startDate: "2026-07-23",
      endDate: "2026-07-23",
      startTime: "10:00",
      endTime: "11:00",
      timeZone: "UTC",
      allDay: false,
      attendees: [],
      addMeet: false,
    });

    expect(result.kind).toBe("request-failed");
    if (result.kind === "request-failed") {
      expect(result.reason).toBe("rateLimitExceeded");
    }
  });
});
