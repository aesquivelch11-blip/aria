import { getDb, withTransaction } from "../index";
import type {
  CalendarEntry,
  CalendarEntryInput,
  CalendarEntryPatch,
} from "../types";

export async function getCalendarEntriesForRange(range: {
  timeMin: string;
  timeMax: string;
  startDateKey: string;
  endDateKey: string;
}): Promise<CalendarEntry[]> {
  const db = await getDb();
  return db.select<CalendarEntry[]>(
    `SELECT * FROM calendar_entries
     WHERE deleted_at IS NULL
       AND ((all_day = 0 AND start_time < $2 AND end_time > $1)
         OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3))
     ORDER BY start_time`,
    [range.timeMin, range.timeMax, range.startDateKey, range.endDateKey],
  );
}

export async function getCalendarOverlaysForRange(range: {
  timeMin: string;
  timeMax: string;
  startDateKey: string;
  endDateKey: string;
  includeDeleted: true;
}): Promise<CalendarEntry[]> {
  const db = await getDb();
  const whereDeleted = range.includeDeleted ? "" : " AND deleted_at IS NULL";
  return db.select<CalendarEntry[]>(
    `SELECT * FROM calendar_entries
     WHERE 1=1${whereDeleted}
       AND ((all_day = 0 AND start_time < $2 AND end_time > $1)
         OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3))
     ORDER BY start_time`,
    [range.timeMin, range.timeMax, range.startDateKey, range.endDateKey],
  );
}

export async function getCalendarEntryByGoogleId(
  googleEventId: string,
): Promise<CalendarEntry | null> {
  const db = await getDb();
  const rows = await db.select<CalendarEntry[]>(
    "SELECT * FROM calendar_entries WHERE google_event_id = $1",
    [googleEventId],
  );
  return rows[0] ?? null;
}

export async function getCalendarEntryById(
  id: number,
): Promise<CalendarEntry | null> {
  const db = await getDb();
  const rows = await db.select<CalendarEntry[]>(
    "SELECT * FROM calendar_entries WHERE id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function insertCalendarEntry(
  input: CalendarEntryInput,
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    await db.execute(
      `INSERT INTO calendar_entries
        (google_event_id, title, notes, start_time, end_time, date_key,
         end_date_key, all_day, attendees_json, meet_requested, meet_url,
         sync_status, sync_error, deleted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        input.google_event_id,
        input.title,
        input.notes,
        input.start_time,
        input.end_time,
        input.date_key,
        input.end_date_key,
        input.all_day,
        input.attendees_json,
        input.meet_requested,
        input.meet_url,
        input.sync_status,
        input.sync_error,
        input.deleted_at,
      ],
    );
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE id = last_insert_rowid()",
    );
    return rows[0];
  });
}

export async function upsertCalendarTombstone(
  googleEventId: string,
  snapshot: CalendarEntryInput,
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    await db.execute(
      `INSERT INTO calendar_entries
        (google_event_id, title, notes, start_time, end_time, date_key,
         end_date_key, all_day, attendees_json, meet_requested, meet_url,
         sync_status, sync_error, deleted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT(google_event_id) WHERE google_event_id IS NOT NULL
       DO UPDATE SET
         title = excluded.title, notes = excluded.notes,
         start_time = excluded.start_time, end_time = excluded.end_time,
         date_key = excluded.date_key, end_date_key = excluded.end_date_key,
         all_day = excluded.all_day, attendees_json = excluded.attendees_json,
         meet_requested = excluded.meet_requested, meet_url = excluded.meet_url,
         sync_status = excluded.sync_status, sync_error = excluded.sync_error,
         deleted_at = excluded.deleted_at,
         updated_at = datetime('now')`,
      [
        snapshot.google_event_id,
        snapshot.title,
        snapshot.notes,
        snapshot.start_time,
        snapshot.end_time,
        snapshot.date_key,
        snapshot.end_date_key,
        snapshot.all_day,
        snapshot.attendees_json,
        snapshot.meet_requested,
        snapshot.meet_url,
        snapshot.sync_status,
        snapshot.sync_error,
        snapshot.deleted_at,
      ],
    );
    // Use a separate lookup so the returned row reflects the upsert
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE google_event_id = $1",
      [googleEventId],
    );
    return rows[0];
  });
}

export async function updateCalendarEntry(
  id: number,
  patch: CalendarEntryPatch,
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    const setClauses: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    for (const [key, value] of Object.entries(patch)) {
      setClauses.push(`${key} = $${idx++}`);
      values.push(value);
    }
    setClauses.push(`updated_at = datetime('now')`);
    values.push(id);

    await db.execute(
      `UPDATE calendar_entries SET ${setClauses.join(", ")} WHERE id = $${idx}`,
      values,
    );
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE id = $1",
      [id],
    );
    return rows[0];
  });
}

export async function markCalendarEntrySync(
  id: number,
  result: { google_event_id: string; meet_url: string | null },
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    await db.execute(
      `UPDATE calendar_entries
        SET google_event_id = $1, meet_url = $2, sync_status = 'synced',
            sync_error = NULL, updated_at = datetime('now')
        WHERE id = $3`,
      [result.google_event_id, result.meet_url, id],
    );
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE id = $1",
      [id],
    );
    return rows[0];
  });
}

export async function markCalendarEntryFailed(
  id: number,
  error: string,
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    await db.execute(
      `UPDATE calendar_entries
        SET sync_status = 'failed', sync_error = $1, updated_at = datetime('now')
        WHERE id = $2`,
      [error, id],
    );
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE id = $1",
      [id],
    );
    return rows[0];
  });
}

export async function markCalendarEntryDeleting(
  id: number,
): Promise<CalendarEntry> {
  return withTransaction(async (db) => {
    await db.execute(
      `UPDATE calendar_entries
        SET sync_status = 'deleting', updated_at = datetime('now')
        WHERE id = $1`,
      [id],
    );
    const rows = await db.select<CalendarEntry[]>(
      "SELECT * FROM calendar_entries WHERE id = $1",
      [id],
    );
    return rows[0];
  });
}

export async function deleteCalendarEntry(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM calendar_entries WHERE id = $1", [id]);
}
