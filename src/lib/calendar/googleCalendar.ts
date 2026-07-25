import { invoke } from "@tauri-apps/api/core";
import * as calendarEventsRepo from "../../db/repositories/calendar_events";
import { calendarRangeForView } from "../dateTime";
import {
  getClientId,
  getClientSecret,
  isGoogleCalendarConfigured,
} from "./googleAuth";
import type { CalendarSyncStatus } from "../../db/types";
export {
  isGoogleCalendarConfigured,
  isAuthenticated as isGoogleCalendarAuthenticated,
  startAuthFlow as authenticateGoogleCalendar,
  signOut as signOutGoogleCalendar,
} from "./googleAuth";

export interface CalendarEvent {
  id: string;
  googleEventId?: string | null;
  title: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  notes?: string;
  attendees?: string[];
  meetUrl?: string | null;
  googleLink?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  syncStatus?: CalendarSyncStatus;
  syncError?: string | null;
}

export type CalendarSyncSource = "network" | "cache";
export type CalendarSyncIssue = "offline" | "auth-expired" | null;

export interface CalendarDayResult {
  events: CalendarEvent[];
  source: CalendarSyncSource;
  syncedAt: string | null;
  issue: CalendarSyncIssue;
}

export type CalendarMutationResult<T> =
  | { kind: "success"; data: T }
  | { kind: "auth-expired"; message: string }
  | { kind: "request-failed"; status: number | null; reason: string | null; message: string };

export type CalendarViewMode = "today" | "week" | "month";

export interface CalendarRange {
  mode: CalendarViewMode;
  startDate: string;       // YYYY-MM-DD inclusive
  endDate: string;         // YYYY-MM-DD exclusive
  timeMin: string;         // ISO 8601 UTC
  timeMax: string;         // ISO 8601 UTC
  timeZone: string;
}

export interface CalendarRangeResult {
  events: CalendarEvent[];
  source: "network" | "cache";
  syncedAt: string | null;
  issue: "offline" | "auth-expired" | "request-failed" | null;
}

export interface GoogleCalendarEventInput {
  googleEventId?: string;
  title: string;
  notes: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  attendees: string[];
  addMeet: boolean;
  timeZone: string;
}

// ---- Raw wire types matching Rust serde output ----

interface GoogleCalendarItemWire {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  description?: string;
  attendees?: Array<{ email: string }>;
  conferenceData?: {
    entryPoints?: Array<{ uri?: string; entryPointType?: string }>;
  };
  htmlLink?: string;
  recurringEventId?: string;
}

interface GoogleCalendarEventsResultWire {
  kind: "events" | "auth-expired" | "request-failed";
  items?: GoogleCalendarItemWire[];
  status?: number;
}

interface GoogleCalendarMutationResultWire {
  kind: "success" | "auth-expired" | "request-failed";
  event?: GoogleCalendarItemWire;
  status?: number | null;
  reason?: string | null;
  message?: string;
}

function mapGoogleItemToEvent(item: GoogleCalendarItemWire): CalendarEvent {
  const allDay = Boolean(item.start?.date);
  const meetUrl =
    item.conferenceData?.entryPoints
      ?.find(
        (ep) =>
          ep.entryPointType === "video" || ep.uri?.includes("meet.google.com"),
      )
      ?.uri ?? null;

  return {
    id: item.id,
    googleEventId: item.id,
    title: item.summary ?? "Untitled",
    startTime: allDay
      ? (item.start?.date ?? "")
      : item.start?.dateTime ? new Date(item.start.dateTime).toISOString() : "",
    endTime: allDay
      ? (item.end?.date ?? "")
      : item.end?.dateTime ? new Date(item.end.dateTime).toISOString() : "",
    allDay,
    notes: item.description,
    attendees: item.attendees?.map((a) => a.email) ?? [],
    meetUrl,
    googleLink: item.htmlLink ?? null,
    startDate: allDay ? (item.start?.date ?? null) : null,
    endDate: allDay ? (item.end?.date ?? null) : null,
  };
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
  const range = calendarRangeForView(date, "today");
  const rangeResult = await fetchAndCacheEventsForRange(range, options);

  return {
    events: rangeResult.events,
    source: rangeResult.source,
    syncedAt: rangeResult.syncedAt,
    // Map range issue types to legacy CalendarDayResult issue types
    issue: rangeResult.issue === "request-failed" ? "offline" : rangeResult.issue,
  };
}

// ---- Range transport ----

export async function fetchAndCacheEventsForRange(
  range: CalendarRange,
  options: { signal?: AbortSignal } = {},
): Promise<CalendarRangeResult> {
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  const result = await invoke<GoogleCalendarEventsResultWire>(
    "get_google_calendar_events",
    {
      request: {
        clientId,
        clientSecret,
        timeMin: range.timeMin,
        timeMax: range.timeMax,
        timeZone: range.timeZone,
      },
    },
  );

  const syncedAt = new Date().toISOString();

  if (result.kind === "auth-expired") {
    // Return best-effort cached rows
    const cached = await calendarEventsRepo.getCachedEventsForRange({
      timeMin: range.timeMin,
      timeMax: range.timeMax,
      startDateKey: range.startDate,
      endDateKey: range.endDate,
    });
    return {
      events: cached.map((row) => ({
        id: row.google_event_id,
        googleEventId: row.google_event_id,
        title: row.title,
        startTime: row.start_time,
        endTime: row.end_time,
        allDay: row.all_day === 1,
        notes: row.notes,
        attendees: JSON.parse(row.attendees_json || "[]"),
        meetUrl: row.meet_url,
        googleLink: (row as { google_link?: string | null }).google_link ?? null,
        startDate: row.all_day ? row.date_key : null,
        endDate: row.end_date_key,
      })),
      source: "cache",
      syncedAt: null,
      issue: "auth-expired",
    };
  }

  if (result.kind === "request-failed") {
    const cached = await calendarEventsRepo.getCachedEventsForRange({
      timeMin: range.timeMin,
      timeMax: range.timeMax,
      startDateKey: range.startDate,
      endDateKey: range.endDate,
    });
    return {
      events: cached.map((row) => ({
        id: row.google_event_id,
        googleEventId: row.google_event_id,
        title: row.title,
        startTime: row.start_time,
        endTime: row.end_time,
        allDay: row.all_day === 1,
        notes: row.notes,
        attendees: JSON.parse(row.attendees_json || "[]"),
        meetUrl: row.meet_url,
        googleLink: (row as { google_link?: string | null }).google_link ?? null,
        startDate: row.all_day ? row.date_key : null,
        endDate: row.end_date_key,
      })),
      source: "cache",
      syncedAt: null,
      issue: "offline",
    };
  }

  const items = result.items ?? [];
  const events: CalendarEvent[] = items.map((item) =>
    mapGoogleItemToEvent(item)
  );
  const cacheRows = events.map((event) => ({
    google_event_id: event.id,
    title: event.title,
    start_time: event.startTime,
    end_time: event.endTime,
    date_key: event.startDate ?? event.startTime.slice(0, 10),
    all_day: (event.allDay ? 1 : 0) as 0 | 1,
    notes: event.notes ?? "",
    attendees_json: JSON.stringify(event.attendees ?? []),
    meet_url: event.meetUrl ?? null,
    end_date_key: event.endDate ?? null,
  }));

  await calendarEventsRepo.replaceCacheForRange({
    startDateKey: range.startDate,
    endDateKey: range.endDate,
    timeMin: range.timeMin,
    timeMax: range.timeMax,
    timeZone: range.timeZone,
  }, cacheRows, syncedAt, true);

  return { events, source: "network", syncedAt, issue: null };
}

// ---- Range fetch with dedupe/freshness ----

const RANGE_FRESH_MS = 2 * 60_000;
const inFlightByRange = new Map<string, Promise<CalendarRangeResult>>();

function rangeKey(r: CalendarRange): string {
  return `${r.startDate}|${r.endDate}|${r.timeZone}`;
}

export async function getEventsForRange(
  range: CalendarRange,
  options: CalendarLoadOptions = {},
): Promise<CalendarRangeResult> {
  const { signal, force = false } = options;

  // Check freshness from exact coverage
  const coverage = await calendarEventsRepo.getCalendarSyncStateForRange({
    startDateKey: range.startDate,
    endDateKey: range.endDate,
    timeZone: range.timeZone,
  });

  if (
    !force &&
    coverage &&
    coverage.complete === 1 &&
    Date.now() - Date.parse(coverage.synced_at) < RANGE_FRESH_MS
  ) {
    const cached = await calendarEventsRepo.getCachedEventsForRange({
      timeMin: range.timeMin,
      timeMax: range.timeMax,
      startDateKey: range.startDate,
      endDateKey: range.endDate,
    });
    return {
      events: cached.map((row) => ({
        id: row.google_event_id,
        googleEventId: row.google_event_id,
        title: row.title,
        startTime: row.start_time,
        endTime: row.end_time,
        allDay: row.all_day === 1,
        notes: row.notes,
        attendees: JSON.parse(row.attendees_json || "[]"),
        meetUrl: row.meet_url,
        googleLink: (row as { google_link?: string | null }).google_link ?? null,
        startDate: row.all_day ? row.date_key : null,
        endDate: row.end_date_key,
      })),
      source: "cache",
      syncedAt: coverage.synced_at,
      issue: null,
    };
  }

  // Dedupe in-flight by exact range key
  const key = rangeKey(range);
  const existing = inFlightByRange.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      return await fetchAndCacheEventsForRange(range, {
        signal: withTimeout(signal),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        throw error;
      // Best-effort cache fallback
      const cached = await calendarEventsRepo.getCachedEventsForRange({
        timeMin: range.timeMin,
        timeMax: range.timeMax,
        startDateKey: range.startDate,
        endDateKey: range.endDate,
      });
      const issue: "offline" | "auth-expired" | null =
        error instanceof CalendarAuthenticationExpiredError
          ? "auth-expired"
          : "offline";
      return {
        events: cached.map((row) => ({
          id: row.google_event_id,
          googleEventId: row.google_event_id,
          title: row.title,
          startTime: row.start_time,
          endTime: row.end_time,
          allDay: row.all_day === 1,
          notes: row.notes,
          attendees: JSON.parse(row.attendees_json || "[]"),
          meetUrl: row.meet_url,
          googleLink: (row as { google_link?: string | null }).google_link ?? null,
          startDate: row.all_day ? row.date_key : null,
          endDate: row.end_date_key,
        })),
        source: "cache" as const,
        syncedAt: null,
        issue,
      };
    }
  })();
  inFlightByRange.set(key, promise);
  try {
    return await promise;
  } finally {
    if (inFlightByRange.get(key) === promise) inFlightByRange.delete(key);
  }
}

// ---- Mutation transport ----

export async function createGoogleCalendarEvent(
  input: GoogleCalendarEventInput,
): Promise<CalendarMutationResult<CalendarEvent>> {
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  console.log("[calendar-sync] invoking create_google_calendar_event with:", {
    clientIdLength: clientId.length,
    googleEventId: input.googleEventId,
    title: input.title,
    allDay: input.allDay,
    timeZone: input.timeZone,
    startDate: input.startDate,
    endDate: input.endDate,
    startTime: input.startTime,
    endTime: input.endTime,
    attendeesCount: input.attendees?.length ?? 0,
    addMeet: input.addMeet,
  });

  let result: GoogleCalendarMutationResultWire;
  try {
    result = await invoke<GoogleCalendarMutationResultWire>(
      "create_google_calendar_event",
      {
        request: {
          clientId,
          clientSecret,
          googleEventId: input.googleEventId,
          title: input.title,
          notes: input.notes,
          startDate: input.startDate,
          endDate: input.endDate,
          startTime: input.startTime,
          endTime: input.endTime,
          allDay: input.allDay,
          attendees: input.attendees,
          addMeet: input.addMeet,
          timeZone: input.timeZone,
        },
      },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.log("[calendar-sync] invoke error:", msg);
    return {
      kind: "request-failed",
      status: null,
      reason: "invoke-error",
      message: msg,
    } as CalendarMutationResult<CalendarEvent>;
  }

  console.log("[calendar-sync] raw wire result:", result.kind, result.message);

  return mapMutationResult(result);
}

export async function updateGoogleCalendarEvent(
  googleEventId: string,
  input: GoogleCalendarEventInput,
): Promise<CalendarMutationResult<CalendarEvent>> {
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  let result: GoogleCalendarMutationResultWire;
  try {
    result = await invoke<GoogleCalendarMutationResultWire>(
      "update_google_calendar_event",
      {
        request: {
          clientId,
          clientSecret,
          googleEventId,
          title: input.title,
          notes: input.notes,
          startDate: input.startDate,
          endDate: input.endDate,
          startTime: input.startTime,
          endTime: input.endTime,
          allDay: input.allDay,
          attendees: input.attendees,
          addMeet: input.addMeet,
          timeZone: input.timeZone,
        },
      },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.log("[calendar-sync] invoke error:", msg);
    return {
      kind: "request-failed",
      status: null,
      reason: "invoke-error",
      message: msg,
    } as CalendarMutationResult<CalendarEvent>;
  }

  return mapMutationResult(result);
}

export async function deleteGoogleCalendarEvent(
  googleEventId: string,
): Promise<CalendarMutationResult<void>> {
  const clientId = getClientId();
  const clientSecret = getClientSecret();

  let result: GoogleCalendarMutationResultWire;
  try {
    result = await invoke<GoogleCalendarMutationResultWire>(
      "delete_google_calendar_event",
      {
        request: { googleEventId, clientId, clientSecret },
      },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.log("[calendar-sync] invoke error:", msg);
    return {
      kind: "request-failed",
      status: null,
      reason: "invoke-error",
      message: msg,
    } as CalendarMutationResult<void>;
  }

  if (result.kind === "success") return { kind: "success", data: undefined };
  return {
    kind: result.kind,
    message: result.message ?? "",
    ...(result.kind === "request-failed"
      ? { status: result.status ?? null, reason: result.reason ?? null }
      : {}),
  } as CalendarMutationResult<void>;
}

function mapMutationResult(
  result: GoogleCalendarMutationResultWire,
): CalendarMutationResult<CalendarEvent> {
  if (result.kind === "success") {
    if (!result.event) {
      return {
        kind: "request-failed",
        status: null,
        reason: "missing-event",
        message: "Google Calendar returned success without an event.",
      };
    }
    return {
      kind: "success",
      data: mapGoogleItemToEvent(result.event),
    };
  }
  return {
    kind: result.kind,
    message: result.message ?? "",
    ...(result.kind === "request-failed"
      ? { status: result.status ?? null, reason: result.reason ?? null }
      : {}),
  } as CalendarMutationResult<CalendarEvent>;
}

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

export interface CalendarLoadOptions {
  signal?: AbortSignal;
  force?: boolean;
}

async function loadDate(
  date: string,
  options: CalendarLoadOptions = {},
): Promise<CalendarDayResult> {
  // ponytail: delegate to range; reuses getEventsForRange's coverage-based freshness
  const range = calendarRangeForView(date, "today");
  const result = await getEventsForRange(range, options);
  return {
    events: result.events,
    source: result.source,
    syncedAt: result.syncedAt,
    issue: result.issue === "request-failed" ? "offline" : result.issue,
  };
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
