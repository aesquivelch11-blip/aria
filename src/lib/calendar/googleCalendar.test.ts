import { beforeEach, describe, expect, it, vi } from "vitest";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import { localDateBoundsToUtcIso } from "../dateTime";
import {
  fetchAndCacheEventsForDate,
  getEventsForDate,
  getGoogleCalendarEventsForDate,
} from "./googleCalendar";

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
    expect(result).toEqual({
      events: [
        {
          id: "all-day",
          title: "Holiday",
          startTime: "2026-07-16",
          endTime: "2026-07-17",
          allDay: true,
        },
      ],
      source: "network",
      syncedAt: "2026-07-16T14:30:00.000Z",
      issue: null,
    });
    expect(calendarEventsRepo.replaceCacheForDate).toHaveBeenCalledWith(
      "2026-07-16",
      [
        {
          google_event_id: "all-day",
          title: "Holiday",
          start_time: "2026-07-16",
          end_time: "2026-07-17",
          date_key: "2026-07-16",
          all_day: 1,
          notes: "",
          attendees_json: "[]",
          meet_url: null,
          end_date_key: null,
        },
      ],
      "2026-07-16T14:30:00.000Z",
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
    expect(calendarEventsRepo.replaceCacheForDate).toHaveBeenCalledWith(
      "2026-07-16",
      [],
      "2026-07-16T15:00:00.000Z",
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
    vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue(
      {
        date_key: "2026-07-16",
        synced_at: "2026-07-16T13:00:00.000Z",
      },
    );
  });

  it("labels server/network failure as cached offline data", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "request-failed", status: 500 });

    await expect(getGoogleCalendarEventsForDate("2026-07-16")).resolves.toEqual(
      {
        events: [
          {
            id: "cached",
            title: "Cached meeting",
            startTime: "2026-07-16T09:00:00Z",
            endTime: "2026-07-16T10:00:00Z",
            allDay: false,
          },
        ],
        source: "cache",
        syncedAt: "2026-07-16T13:00:00.000Z",
        issue: "offline",
      },
    );
  });

  it("labels a missing refreshed access token as expired authentication", async () => {
    mockInvoke.mockResolvedValueOnce({ kind: "auth-expired" });

    const result = await getGoogleCalendarEventsForDate("2026-07-16");

    expect(result.source).toBe("cache");
    expect(result.issue).toBe("auth-expired");
    expect(result.syncedAt).toBe("2026-07-16T13:00:00.000Z");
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
    vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue(
      {
        date_key: "2026-07-16",
        synced_at: "2026-07-16T13:03:30.000Z",
      },
    );

    await getEventsForDate("2026-07-16");

    expect(mockInvoke).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
