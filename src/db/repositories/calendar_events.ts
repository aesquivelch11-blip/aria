import { getDb, withTransaction } from "../index";
import type {
  CalendarEventCache,
  CalendarSyncCoverage,
  CalendarSyncState,
} from "../types";

export async function getCachedEventsForDate(
  date: string,
): Promise<CalendarEventCache[]> {
  const db = await getDb();
  return db.select<CalendarEventCache[]>(
    "SELECT * FROM calendar_events_cache WHERE date_key = $1 ORDER BY start_time",
    [date],
  );
}

export async function getCalendarSyncStateForDate(
  date: string,
): Promise<CalendarSyncState | null> {
  const db = await getDb();
  const rows = await db.select<CalendarSyncState[]>(
    "SELECT date_key, synced_at FROM calendar_sync_state WHERE date_key = $1",
    [date],
  );
  return rows[0] ?? null;
}

export async function replaceCacheForDate(
  date: string,
  events: Omit<CalendarEventCache, "id" | "updated_at">[],
  syncedAt: string,
): Promise<void> {
  await withTransaction(async (db) => {
    await db.execute("DELETE FROM calendar_events_cache WHERE date_key = $1", [
      date,
    ]);
    for (const event of events) {
      await db.execute(
        `INSERT INTO calendar_events_cache
          (google_event_id, title, start_time, end_time, date_key, all_day,
           notes, attendees_json, meet_url, end_date_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT(google_event_id, date_key) DO UPDATE SET
          title = $2, start_time = $3, end_time = $4, date_key = $5,
          all_day = $6, notes = $7, attendees_json = $8, meet_url = $9,
          end_date_key = $10, updated_at = datetime('now')`,
        [
          event.google_event_id,
          event.title,
          event.start_time,
          event.end_time,
          event.date_key,
          event.all_day,
          event.notes,
          event.attendees_json,
          event.meet_url,
          event.end_date_key,
        ],
      );
    }
    await db.execute(
      `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
      [date, syncedAt],
    );
  });
}

export async function getCachedEventsForRange(range: {
  timeMin: string;
  timeMax: string;
  startDateKey: string;
  endDateKey: string;
}): Promise<CalendarEventCache[]> {
  const db = await getDb();
  return db.select<CalendarEventCache[]>(
    `SELECT * FROM calendar_events_cache
     WHERE (all_day = 0 AND start_time < $2 AND end_time > $1)
        OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3)
     ORDER BY start_time`,
    [range.timeMin, range.timeMax, range.startDateKey, range.endDateKey],
  );
}

export async function getCalendarSyncStateForRange(range: {
  startDateKey: string;
  endDateKey: string;
  timeZone: string;
}): Promise<CalendarSyncCoverage | null> {
  const db = await getDb();
  const rows = await db.select<CalendarSyncCoverage[]>(
    `SELECT * FROM calendar_sync_coverage
     WHERE start_date_key = $1 AND end_date_key = $2 AND time_zone = $3`,
    [range.startDateKey, range.endDateKey, range.timeZone],
  );
  return rows[0] ?? null;
}

export async function replaceCacheForRange(
  range: {
    startDateKey: string;
    endDateKey: string;
    timeMin: string;
    timeMax: string;
    timeZone: string;
  },
  events: Omit<CalendarEventCache, "id" | "updated_at">[],
  syncedAt: string,
  complete: boolean,
): Promise<void> {
  await withTransaction(async (db) => {
    // Delete overlapping cache rows using same overlap predicate as getCachedEventsForRange
    await db.execute(
      `DELETE FROM calendar_events_cache
WHERE (all_day = 0 AND start_time < $2 AND end_time > $1)
   OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3)`,
      [range.timeMin, range.timeMax, range.startDateKey, range.endDateKey],
    );
    for (const event of events) {
      await db.execute(
        `INSERT INTO calendar_events_cache
          (google_event_id, title, start_time, end_time, date_key, all_day,
           notes, attendees_json, meet_url, end_date_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT(google_event_id, date_key) DO UPDATE SET
          title = $2, start_time = $3, end_time = $4, date_key = $5,
          all_day = $6, notes = $7, attendees_json = $8, meet_url = $9,
          end_date_key = $10, updated_at = datetime('now')`,
        [
          event.google_event_id,
          event.title,
          event.start_time,
          event.end_time,
          event.date_key,
          event.all_day,
          event.notes,
          event.attendees_json,
          event.meet_url,
          event.end_date_key,
        ],
      );
    }
    // Upsert coverage
    await db.execute(
      `INSERT INTO calendar_sync_coverage (start_date_key, end_date_key, time_zone, synced_at, complete)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT(start_date_key, end_date_key, time_zone)
       DO UPDATE SET synced_at = excluded.synced_at, complete = excluded.complete`,
      [range.startDateKey, range.endDateKey, range.timeZone, syncedAt, complete ? 1 : 0],
    );
  });
}
