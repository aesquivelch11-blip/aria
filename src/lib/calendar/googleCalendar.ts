import { invoke } from "@tauri-apps/api/core";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import { localDateBoundsToUtcIso } from "../dateTime";
import {
  getClientId,
  getClientSecret,
  isGoogleCalendarConfigured,
} from "./googleAuth";
export {
  isGoogleCalendarConfigured,
  isAuthenticated as isGoogleCalendarAuthenticated,
  startAuthFlow as authenticateGoogleCalendar,
  signOut as signOutGoogleCalendar,
} from "./googleAuth";

export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
}

export type CalendarSyncSource = "network" | "cache";
export type CalendarSyncIssue = "offline" | "auth-expired" | null;

export interface CalendarDayResult {
  events: CalendarEvent[];
  source: CalendarSyncSource;
  syncedAt: string | null;
  issue: CalendarSyncIssue;
}

interface GoogleCalendarItem {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

interface GoogleCalendarEventsResult {
  kind: "events" | "auth-expired" | "request-failed";
  items?: GoogleCalendarItem[];
  status?: number;
}

export class CalendarAuthenticationExpiredError extends Error {
  constructor() {
    super("Google Calendar authentication expired");
    this.name = "CalendarAuthenticationExpiredError";
  }
}

export async function fetchAndCacheEventsForDate(
  date: string,
  options: { signal?: AbortSignal } = {},
): Promise<CalendarDayResult> {
  const { timeMin, timeMax } = localDateBoundsToUtcIso(date);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  const result = await invoke<GoogleCalendarEventsResult>(
    "get_google_calendar_events",
    {
      request: { clientId, clientSecret, timeMin, timeMax, timeZone },
    },
  );

  if (result.kind === "auth-expired")
    throw new CalendarAuthenticationExpiredError();
  if (result.kind === "request-failed")
    throw new Error(`Google Calendar request failed: ${result.status}`);

  const items = result.items ?? [];
  const events: CalendarEvent[] = items.map((item) => {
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
      notes: "",
      attendees_json: "[]",
      meet_url: null,
      end_date_key: null,
    })),
    syncedAt,
  );

  return { events, source: "network", syncedAt, issue: null };
}

async function getCachedResultForDate(
  date: string,
): Promise<CalendarDayResult> {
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

export interface CalendarLoadOptions {
  signal?: AbortSignal;
  force?: boolean;
}

const DAY_FRESH_MS = 2 * 60_000;
const inFlightByDate = new Map<string, Promise<CalendarDayResult>>();

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(10_000);
  if (!signal) return timeout;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([signal, timeout]);
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  timeout.addEventListener("abort", () => controller.abort(), { once: true });
  return controller.signal;
}

async function loadDate(
  date: string,
  options: CalendarLoadOptions = {},
): Promise<CalendarDayResult> {
  const { signal, force = false } = options;
  const cached = await getCachedResultForDate(date);
  if (
    !force &&
    cached.syncedAt &&
    Date.now() - Date.parse(cached.syncedAt) < DAY_FRESH_MS
  ) {
    return { ...cached, issue: null };
  }
  const existing = inFlightByDate.get(date);
  if (existing) return existing;

  const promise = (async () => {
    try {
      return await fetchAndCacheEventsForDate(date, {
        signal: withTimeout(signal),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        throw error;
      const issue: CalendarSyncIssue =
        error instanceof CalendarAuthenticationExpiredError
          ? "auth-expired"
          : "offline";
      return {
        ...cached,
        issue,
      };
    }
  })();
  inFlightByDate.set(date, promise);
  try {
    return await promise;
  } finally {
    if (inFlightByDate.get(date) === promise) inFlightByDate.delete(date);
  }
}

export async function getEventsForDate(
  date: string,
  options?: CalendarLoadOptions,
): Promise<CalendarDayResult> {
  return loadDate(date, options);
}

export async function getGoogleCalendarEventsForDate(
  date: string,
): Promise<CalendarDayResult> {
  return loadDate(date);
}
