import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchAndCacheEventsForDate,
  googleCalendarProvider,
} from "./googleCalendar";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import { localDateBoundsToUtcIso } from "../dateTime";

const mockGetValidAccessToken = vi.fn();

vi.mock("./googleAuth", () => ({
  getValidAccessToken: (...args: unknown[]) => mockGetValidAccessToken(...args),
  isGoogleCalendarConfigured: vi.fn(() => true),
}));

vi.mock("../../db/repositories/calendar_events", () => ({
  replaceCacheForDate: vi.fn().mockResolvedValue(undefined),
  getCachedEventsForDate: vi.fn().mockResolvedValue([]),
  getCalendarSyncStateForDate: vi.fn().mockResolvedValue(null),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  globalThis.fetch = vi.fn();
  vi.mocked(calendarEventsRepo.replaceCacheForDate).mockResolvedValue(undefined);
  vi.mocked(calendarEventsRepo.getCachedEventsForDate).mockResolvedValue([]);
  vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue(null);
});

describe("Google Calendar network sync", () => {
  it("uses local day bounds, maps all-day events, and returns network metadata", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T14:30:00.000Z"));
    mockGetValidAccessToken.mockResolvedValue("token");
    let requestUrl = "";
    globalThis.fetch = vi.fn().mockImplementationOnce(async (url: string) => {
      requestUrl = url;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: [
            {
              id: "all-day",
              summary: "Holiday",
              start: { date: "2026-07-16" },
              end: { date: "2026-07-17" },
            },
          ],
        }),
      };
    });

    const result = await fetchAndCacheEventsForDate("2026-07-16");
    const parsed = new URL(requestUrl);
    const expectedBounds = localDateBoundsToUtcIso("2026-07-16");

    expect(parsed.searchParams.get("timeMin")).toBe(expectedBounds.timeMin);
    expect(parsed.searchParams.get("timeMax")).toBe(expectedBounds.timeMax);
    expect(parsed.searchParams.get("singleEvents")).toBe("true");
    expect(parsed.searchParams.get("orderBy")).toBe("startTime");
    expect(parsed.searchParams.get("timeZone")).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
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
        },
      ],
      "2026-07-16T14:30:00.000Z",
    );
  });

  it("records a successful live sync when the day is empty", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-16T15:00:00.000Z"));
    mockGetValidAccessToken.mockResolvedValue("token");
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    });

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
    updated_at: "2026-07-16T13:00:00Z",
  };

  beforeEach(() => {
    vi.mocked(calendarEventsRepo.getCachedEventsForDate).mockResolvedValue([cachedRow]);
    vi.mocked(calendarEventsRepo.getCalendarSyncStateForDate).mockResolvedValue({
      date_key: "2026-07-16",
      synced_at: "2026-07-16T13:00:00.000Z",
    });
  });

  it("labels server/network failure as cached offline data", async () => {
    mockGetValidAccessToken.mockResolvedValue("token");
    globalThis.fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 500 });

    await expect(googleCalendarProvider.getEventsForDate("2026-07-16")).resolves.toEqual({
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
    });
  });

  it("labels a missing refreshed access token as expired authentication", async () => {
    mockGetValidAccessToken.mockResolvedValue(null);

    const result = await googleCalendarProvider.getEventsForDate("2026-07-16");

    expect(result.source).toBe("cache");
    expect(result.issue).toBe("auth-expired");
    expect(result.syncedAt).toBe("2026-07-16T13:00:00.000Z");
    expect(result.events[0].title).toBe("Cached meeting");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
