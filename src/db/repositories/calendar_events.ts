import { getDb } from "../index";
import type { CalendarEventCache, CalendarSyncState } from "../types";

export async function getCachedEventsForDate(date: string): Promise<CalendarEventCache[]> {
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
  const db = await getDb();
  await db.execute("BEGIN IMMEDIATE");
  try {
    await db.execute("DELETE FROM calendar_events_cache WHERE date_key = $1", [date]);
    for (const event of events) {
      await db.execute(
        `INSERT INTO calendar_events_cache
          (google_event_id, title, start_time, end_time, date_key, all_day)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT(google_event_id) DO UPDATE SET
          title = $2, start_time = $3, end_time = $4, date_key = $5,
          all_day = $6, updated_at = datetime('now')`,
        [
          event.google_event_id,
          event.title,
          event.start_time,
          event.end_time,
          event.date_key,
          event.all_day,
        ],
      );
    }
    await db.execute(
      `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
      [date, syncedAt],
    );
    await db.execute("COMMIT");
  } catch (error) {
    await db.execute("ROLLBACK");
    throw error;
  }
}
