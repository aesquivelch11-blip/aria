import { localDateBoundsToUtcIso } from "../dateTime";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import {
  getValidAccessToken,
  isGoogleCalendarConfigured,
} from "./googleAuth";
import type {
  CalendarDayResult,
  CalendarEvent,
  CalendarProvider,
} from "./calendarProvider";

const CALENDAR_API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

interface GoogleCalendarItem {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

interface GoogleCalendarResponse {
  items?: GoogleCalendarItem[];
}

export class CalendarAuthenticationExpiredError extends Error {
  constructor() {
    super("Google Calendar authentication expired");
    this.name = "CalendarAuthenticationExpiredError";
  }
}

export async function fetchAndCacheEventsForDate(
  date: string,
): Promise<CalendarDayResult> {
  const token = await getValidAccessToken();
  if (!token) throw new CalendarAuthenticationExpiredError();

  const { timeMin, timeMax } = localDateBoundsToUtcIso(date);
  const url = new URL(CALENDAR_API);
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "50");

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 401 || response.status === 403) {
    throw new CalendarAuthenticationExpiredError();
  }
  if (!response.ok) {
    throw new Error(`Google Calendar request failed: ${response.status}`);
  }

  const data = await response.json() as GoogleCalendarResponse;
  const events: CalendarEvent[] = (data.items ?? []).map((item) => {
    const allDay = Boolean(item.start?.date);
    return {
      id: item.id,
      title: item.summary ?? "Untitled",
      startTime: item.start?.dateTime ?? item.start?.date ?? date,
      endTime: item.end?.dateTime ?? item.end?.date ?? date,
      allDay,
    };
  });
  const syncedAt = new Date().toISOString();

  await calendarEventsRepo.replaceCacheForDate(
    date,
    events.map((event) => ({
      google_event_id: event.id,
      title: event.title,
      start_time: event.startTime,
      end_time: event.endTime,
      date_key: date,
      all_day: event.allDay ? 1 : 0,
    })),
    syncedAt,
  );

  return { events, source: "network", syncedAt, issue: null };
}

async function getCachedResultForDate(date: string): Promise<CalendarDayResult> {
  const [rows, syncState] = await Promise.all([
    calendarEventsRepo.getCachedEventsForDate(date),
    calendarEventsRepo.getCalendarSyncStateForDate(date),
  ]);
  return {
    events: rows.map((row) => ({
      id: row.google_event_id,
      title: row.title,
      startTime: row.start_time,
      endTime: row.end_time,
      allDay: row.all_day === 1,
    })),
    source: "cache",
    syncedAt: syncState?.synced_at ?? null,
    issue: null,
  };
}

export const googleCalendarProvider: CalendarProvider = {
  isConfigured() {
    return isGoogleCalendarConfigured();
  },
  async authenticate() {
    const { startAuthFlow } = await import("./googleAuth");
    return startAuthFlow();
  },
  async isAuthenticated() {
    const { isAuthenticated } = await import("./googleAuth");
    return isAuthenticated();
  },
  async getEventsForDate(date: string) {
    try {
      return await fetchAndCacheEventsForDate(date);
    } catch (error) {
      const cached = await getCachedResultForDate(date);
      return {
        ...cached,
        issue: error instanceof CalendarAuthenticationExpiredError
          ? "auth-expired"
          : "offline",
      };
    }
  },
  async signOut() {
    const { signOut } = await import("./googleAuth");
    return signOut();
  },
};
