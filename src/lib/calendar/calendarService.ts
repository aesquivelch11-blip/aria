import type { CalendarEvent, CalendarRange, CalendarRangeResult, CalendarMutationResult, GoogleCalendarEventInput } from "./googleCalendar";
import { getEventsForRange, createGoogleCalendarEvent, updateGoogleCalendarEvent, deleteGoogleCalendarEvent } from "./googleCalendar";
import * as calendarEntriesRepo from "../../db/repositories/calendar_entries";
import type { CalendarEntry, CalendarEntryInput, CalendarSyncStatus } from "../../db/types";
import { localDateBoundsToUtcIso, localDateTimeToUtcIso, utcIsoToLocalFields, addLocalDays, formatLocalDateKey } from "../dateTime";
import { getDb } from "../../db";

// ---- Public contract ----

export interface CalendarEntryFormData {
  title: string;
  notes: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  attendees: string[];
  addMeet: boolean;
}

// ---- ID generation ----
// ponytail: stable 32-char hex used before first network call

function generateGoogleEventId(): string {
  // ponytail: split/join avoids replaceAll lib target issue
  return crypto.randomUUID().split("-").join("");
}

// ---- Internal helpers ----

function nextLocalDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return formatLocalDateKey(
    addLocalDays(new Date(year, month - 1, day, 12), 1),
  );
}

function entryToGoogleInput(entry: CalendarEntry): GoogleCalendarEventInput {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  
  if (entry.all_day === 1) {
    const endDate = entry.end_date_key ?? nextLocalDateKey(entry.date_key);
    return {
      googleEventId: entry.google_event_id ?? undefined,
      title: entry.title,
      notes: entry.notes ?? "",
      startDate: entry.date_key,
      endDate,
      startTime: "00:00",
      endTime: "00:00",
      timeZone,
      allDay: true,
      attendees: JSON.parse(entry.attendees_json || "[]"),
      addMeet: entry.meet_requested === 1,
    };
  }
  const start = utcIsoToLocalFields(entry.start_time);
  const end = utcIsoToLocalFields(entry.end_time);
  return {
    googleEventId: entry.google_event_id ?? undefined,
    title: entry.title,
    notes: entry.notes ?? "",
    startDate: start.date,
    endDate: end.date,
    startTime: start.time,
    endTime: end.time,
    timeZone,
    allDay: false,
    attendees: JSON.parse(entry.attendees_json || "[]"),
    addMeet: entry.meet_requested === 1,
  };
}

function entryToCalendarEvent(entry: CalendarEntry): CalendarEvent {
  let startDate: string | null = null;
  let endDate: string | null = null;
  if (entry.all_day) {
    startDate = entry.date_key;
    endDate = entry.end_date_key ?? nextLocalDateKey(entry.date_key);
  }
  return {
    // Use numeric id as string for local entries, fallback to google_event_id
    googleEventId: entry.google_event_id ?? null,
    id: entry.id.toString(),
    title: entry.title,
    startTime: entry.start_time,
    endTime: entry.end_time,
    allDay: entry.all_day === 1,
    notes: entry.notes || undefined,
    attendees: entry.attendees_json ? JSON.parse(entry.attendees_json) : [],
    meetUrl: entry.meet_url ?? null,
    googleLink: null,
    startDate,
    endDate,
    syncStatus: entry.sync_status,
    syncError: entry.sync_error,
  };
}

async function getEntryById(id: number): Promise<CalendarEntry | null> {
  const db = await getDb();
  const rows = await db.select<CalendarEntry[]>(
    "SELECT * FROM calendar_entries WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
}

function formDataToEventInput(data: CalendarEntryFormData, googleEventId: string): { entryInput: CalendarEntryInput; googleInput: GoogleCalendarEventInput } {
  const attendeesJson = JSON.stringify(data.attendees);

  if (data.allDay) {
    return {
      entryInput: {
        google_event_id: googleEventId,
        title: data.title,
        notes: data.notes,
        start_time: data.date,
        end_time: data.endDate,
        date_key: data.date,
        end_date_key: data.endDate,
        all_day: 1 as const,
        attendees_json: attendeesJson,
        meet_requested: (data.addMeet ? 1 : 0) as 0 | 1,
        meet_url: null,
        sync_status: "pending" as CalendarSyncStatus,
        sync_error: null,
        deleted_at: null,
      },
      googleInput: {
        googleEventId,
        title: data.title,
        notes: data.notes,
        startDate: data.date,
        endDate: data.endDate,
        startTime: data.startTime,
        endTime: data.endTime,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        allDay: true,
        attendees: data.attendees,
        addMeet: data.addMeet,
      },
    };
  }

  const startIso = localDateTimeToUtcIso(data.date, data.startTime);
  const endIso = localDateTimeToUtcIso(data.endDate || data.date, data.endTime);

  return {
    entryInput: {
      google_event_id: googleEventId,
      title: data.title,
      notes: data.notes,
      start_time: startIso,
      end_time: endIso,
      date_key: data.date,
      end_date_key: data.endDate !== data.date ? data.endDate : null,
      all_day: 0 as const,
      attendees_json: attendeesJson,
      meet_requested: (data.addMeet ? 1 : 0) as 0 | 1,
      meet_url: null,
      sync_status: "pending" as CalendarSyncStatus,
      sync_error: null,
      deleted_at: null,
    },
    googleInput: {
      googleEventId,
      title: data.title,
      notes: data.notes,
      startDate: data.date,
      endDate: data.endDate,
      startTime: data.startTime,
      endTime: data.endTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      allDay: false,
      attendees: data.attendees,
      addMeet: data.addMeet,
    },
  };
}

// ---- Public API ----

export async function loadCalendarRange(range: CalendarRange): Promise<CalendarRangeResult> {
  // 1. Get remote cache
  const remote = await getEventsForRange(range);

  // 2. Get local overlays (including deleted)
  const bounds = localDateBoundsToUtcIso(range.startDate);
  const endBounds = localDateBoundsToUtcIso(range.endDate);
  const overlays = await calendarEntriesRepo.getCalendarOverlaysForRange({
    timeMin: bounds.timeMin,
    timeMax: endBounds.timeMin, // use timeMin of endDate to get up to that midnight
    startDateKey: range.startDate,
    endDateKey: range.endDate,
    includeDeleted: true,
  });

  // 3. Build lookup by google_event_id
  const overlayByGoogleId = new Map<string, CalendarEntry>();
  const pureLocals: CalendarEvent[] = [];

  for (const overlay of overlays) {
    if (overlay.google_event_id) {
      overlayByGoogleId.set(overlay.google_event_id, overlay);
    } else {
      // Pure local entry (no google_event_id)
      pureLocals.push(entryToCalendarEvent(overlay));
    }
  }

  // 4. Merge: for each remote event, check overlay
  const merged: CalendarEvent[] = [];

  for (const remoteEvent of remote.events) {
    const overlay = overlayByGoogleId.get(remoteEvent.id);
    if (overlay) {
      // Tombstone — suppress
      if (overlay.deleted_at) continue;
      // Edits — use overlay data
      merged.push(entryToCalendarEvent(overlay));
      overlayByGoogleId.delete(remoteEvent.id);
    } else {
      merged.push(remoteEvent);
    }
  }

  // 5. Add remaining overlays that were not matched to remote events
  for (const [, overlay] of overlayByGoogleId) {
    if (!overlay.deleted_at) {
      merged.push(entryToCalendarEvent(overlay));
    }
  }

  // 6. Add pure locals (no google_event_id)
  merged.push(...pureLocals);

  // 7. Sort by startTime
  merged.sort((a, b) => a.startTime.localeCompare(b.startTime));

  return {
    events: merged,
    source: remote.source,
    syncedAt: remote.syncedAt,
    issue: remote.issue,
  };
}

export async function createCalendarEntry(input: CalendarEntryFormData): Promise<CalendarEvent> {
  // 1. Generate stable Google ID
  const googleEventId = generateGoogleEventId();
  console.log("[calendar-sync] generateGoogleEventId:", googleEventId);

  // 2. Convert form data
  const { entryInput, googleInput } = formDataToEventInput(input, googleEventId);
  console.log("[calendar-sync] formDataToEventInput googleInput:", JSON.stringify(googleInput));

  // 3. Insert local row with pending status
  const entry = await calendarEntriesRepo.insertCalendarEntry(entryInput);

  // 4. Call Google
  const result = await createGoogleCalendarEvent(googleInput);
  console.log("[calendar-sync] createGoogleCalendarEvent result:", result.kind, result.kind === "success" ? JSON.stringify(result.data) : result.message);

  // 5. Handle result
  if (result.kind === "success") {
    const synced = await calendarEntriesRepo.markCalendarEntrySync(entry.id, {
      google_event_id: result.data.id,
      meet_url: result.data.meetUrl ?? null,
    });
    return entryToCalendarEvent(synced);
  }

  // Failure — markCalendarEntryFailed returns the updated entry directly
  const message = result.kind === "auth-expired"
    ? result.message
    : result.message || "Request failed";
  const failedEntry = await calendarEntriesRepo.markCalendarEntryFailed(entry.id, message);
  return entryToCalendarEvent(failedEntry);
}

export async function updateCalendarEntry(event: CalendarEvent, input: CalendarEntryFormData): Promise<CalendarEvent> {
  // 1. Find local entry
  let entry: CalendarEntry | null = null;
  let isRemoteOnly = false;

  if (event.syncStatus) {
    // Has a local entry — id is the numeric entry id as string
    entry = await getEntryById(Number(event.id));
  }

  if (!entry && event.id) {
    // Try looking up by google_event_id
    entry = await calendarEntriesRepo.getCalendarEntryByGoogleId(event.id);
  }

  if (!entry) {
    // Remote-only — create overlay
    isRemoteOnly = true;
    const { entryInput } = formDataToEventInput(input, event.id);
    entry = await calendarEntriesRepo.upsertCalendarTombstone(event.id, {
      ...entryInput,
      sync_status: "pending",
      deleted_at: null,
    });
  } else {
    // Update the existing entry/overlay
    const { entryInput } = formDataToEventInput(input, entry.google_event_id ?? generateGoogleEventId());
    entry = await calendarEntriesRepo.updateCalendarEntry(entry.id, {
      title: input.title,
      notes: input.notes,
      start_time: entryInput.start_time,
      end_time: entryInput.end_time,
      date_key: input.date,
      end_date_key: entryInput.end_date_key,
      all_day: entryInput.all_day,
      attendees_json: entryInput.attendees_json,
      meet_requested: entryInput.meet_requested,
      sync_status: "pending",
      sync_error: null,
    });
  }

  // 2. If event has google_event_id, sync with Google
  const googleId = entry.google_event_id ?? event.id;
  if (googleId) {
    const googleInput: GoogleCalendarEventInput = {
      googleEventId: googleId,
      title: input.title,
      notes: input.notes,
      startDate: input.date,
      endDate: input.endDate,
      startTime: input.startTime,
      endTime: input.endTime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      allDay: input.allDay,
      attendees: input.attendees,
      addMeet: input.addMeet,
    };

    const result = await updateGoogleCalendarEvent(googleId, googleInput);

    if (result.kind === "success") {
      const synced = await calendarEntriesRepo.markCalendarEntrySync(entry.id, {
        google_event_id: result.data.id,
        meet_url: result.data.meetUrl ?? null,
      });
      return entryToCalendarEvent(synced);
    }

    // Failure
    const message = result.kind === "auth-expired"
      ? result.message
      : result.message || "Update failed";
    const failed = await calendarEntriesRepo.markCalendarEntryFailed(entry.id, message);
    return entryToCalendarEvent(failed);
  }

  // No google_event_id (local-only) — just return updated entry
  const updated = await getEntryById(entry.id);
  return entryToCalendarEvent(updated ?? entry);
}

export async function deleteCalendarEntry(event: CalendarEvent): Promise<void> {
  const googleId = event.googleEventId ?? event.id; // For remote events, id is the google_event_id

  // Check if there's a local entry
  let entry: CalendarEntry | null = null;

  if (event.syncStatus) {
    // Local entry — id is numeric
    entry = await getEntryById(Number(event.id));
  }

  if (!entry && event.id) {
    entry = await calendarEntriesRepo.getCalendarEntryByGoogleId(event.id);
  }

  if (!entry) {
    // Remote-only: create tombstone, try Google delete, purge on success
    const now = new Date().toISOString();
    const snapshot: CalendarEntryInput = {
      google_event_id: googleId,
      title: event.title,
      notes: event.notes ?? "",
      start_time: event.startTime,
      end_time: event.endTime,
      date_key: event.startDate ?? event.startTime.slice(0, 10),
      end_date_key: event.endDate ?? null,
      all_day: (event.allDay ? 1 : 0) as 0 | 1,
      attendees_json: JSON.stringify(event.attendees ?? []),
      meet_requested: 0 as 0 | 1,
      meet_url: event.meetUrl ?? null,
      sync_status: "deleting",
      sync_error: null,
      deleted_at: now,
    };
    const tombstone = await calendarEntriesRepo.upsertCalendarTombstone(googleId, snapshot);

    const result = await deleteGoogleCalendarEvent(googleId);
    if (result.kind === "success") {
      await calendarEntriesRepo.deleteCalendarEntry(tombstone.id);
    } else {
      const message = result.message || "Delete failed";
      await calendarEntriesRepo.markCalendarEntryFailed(tombstone.id, message);
    }
    return;
  }

  // Has a local entry
  if (!entry.google_event_id) {
    // Local-only — no Google sync needed
    await calendarEntriesRepo.deleteCalendarEntry(entry.id);
    return;
  }

  // Local entry with google_event_id that hasn't synced yet
  if (entry.sync_status === "pending" || entry.sync_status === "failed") {
    // Mark as deleting, try Google delete, purge on success
    const now = new Date().toISOString();
    const updated = await calendarEntriesRepo.updateCalendarEntry(entry.id, {
      sync_status: "deleting",
      deleted_at: now,
    });

    const result = await deleteGoogleCalendarEvent(entry.google_event_id);
    if (result.kind === "success") {
      await calendarEntriesRepo.deleteCalendarEntry(updated.id);
    } else {
      const message = result.message || "Delete failed";
      await calendarEntriesRepo.markCalendarEntryFailed(entry.id, message);
    }
    return;
  }

  // Synced entry — create tombstone, try Google delete, purge on success
  const now = new Date().toISOString();
  const snapshot: CalendarEntryInput = {
    google_event_id: entry.google_event_id,
    title: entry.title,
    notes: entry.notes,
    start_time: entry.start_time,
    end_time: entry.end_time,
    date_key: entry.date_key,
    end_date_key: entry.end_date_key,
    all_day: entry.all_day,
    attendees_json: entry.attendees_json,
    meet_requested: entry.meet_requested,
    meet_url: entry.meet_url,
    sync_status: "deleting",
    sync_error: null,
    deleted_at: now,
  };
  const tombstone = await calendarEntriesRepo.upsertCalendarTombstone(entry.google_event_id, snapshot);

  const result = await deleteGoogleCalendarEvent(entry.google_event_id);
  if (result.kind === "success") {
    await calendarEntriesRepo.deleteCalendarEntry(tombstone.id);
  } else {
    const message = result.message || "Delete failed";
    await calendarEntriesRepo.markCalendarEntryFailed(tombstone.id, message);
  }
}

export async function retryCalendarEntry(event: CalendarEvent): Promise<CalendarEvent | undefined> {
  const status = event.syncStatus;
  if (!status) return;

  const entry = await getEntryById(Number(event.id));
  if (!entry) return undefined;

  if (status === "pending" || status === "failed") {
    const googleInput = entryToGoogleInput(entry);
    const result = await createGoogleCalendarEvent(googleInput);

    if (result.kind === "success") {
      const synced = await calendarEntriesRepo.markCalendarEntrySync(entry.id, {
        google_event_id: result.data.id,
        meet_url: result.data.meetUrl ?? null,
      });
      return entryToCalendarEvent(synced);
    }

    const message = result.kind === "auth-expired"
      ? result.message
      : result.message || "Retry failed";
    const failed = await calendarEntriesRepo.markCalendarEntryFailed(entry.id, message);
    return entryToCalendarEvent(failed);
  }

  if (status === "deleting") {
    const googleId = entry.google_event_id;
    if (googleId) {
      const result = await deleteGoogleCalendarEvent(googleId);
      if (result.kind === "success") {
        await calendarEntriesRepo.deleteCalendarEntry(entry.id);
      } else {
        const message = result.kind === "auth-expired"
          ? result.message
          : result.message || "Delete retry failed";
        await calendarEntriesRepo.markCalendarEntryFailed(entry.id, message);
      }
    }
    return;
  }
}
