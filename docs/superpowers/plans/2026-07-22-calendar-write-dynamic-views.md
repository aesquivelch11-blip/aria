# Calendar Write + Dynamic Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local-first Google Calendar create/edit/delete with optional Meet and attendees, plus Today/Week/Month Calendar views.

**Architecture:** Keep OAuth and Google HTTP inside `src-tauri/src/oauth.rs`. Add `calendar_entries` as user data and retain `calendar_events_cache` as remote cache. A TypeScript calendar service writes local state first, syncs Google second, merges local overlays/tombstones over remote events, and feeds one bounded range result to the Calendar UI.

**Tech Stack:** Tauri v2/Rust, reqwest, SQLite migrations, React 18, TypeScript, Vitest, Testing Library, existing Tailwind/UI primitives.

---

## File map

| File | Responsibility |
| --- | --- |
| `src-tauri/src/migrations.rs` | Migration v13 for user entries, cache metadata, and exact range coverage. |
| `src-tauri/src/oauth.rs` | Google scope, range fetch, event create/patch/delete, Meet and attendee payloads. |
| `src-tauri/src/lib.rs` | Register new Tauri commands. |
| `src-tauri/tests/migrations.rs` | Migration schema/constraint checks. |
| `src/db/types.ts` | SQLite row/input/patch types. |
| `src/db/repositories/calendar_events.ts` | Remote cache range reads/replacement. |
| `src/db/repositories/calendar_entries.ts` | User-entry CRUD, overlays, sync status. |
| `src/db/repositories/*.test.ts` | Repository behavior and transaction tests. |
| `src/lib/backupSchema.ts` | Validate exported/imported calendar entries. |
| `src/lib/dataExport.ts` | Include user entries; continue excluding remote cache. |
| `src/lib/dateTime.ts` | Local visible ranges and event placement helpers. |
| `src/lib/calendar/googleCalendar.ts` | Renderer-side typed Tauri transport and remote range cache. |
| `src/lib/calendar/calendarService.ts` | Local-first mutation orchestration and local-over-remote merge. |
| `src/components/calendar/CalendarEntryForm.tsx` | Accessible create/edit form. |
| `src/components/calendar/AttendeeInput.tsx` | Focused native-email attendee chip control. |
| `src/components/calendar/AttendeeInput.test.tsx` | Attendee input type, validation, add/remove behavior. |
| `src/components/calendar/CalendarEntryForm.test.tsx` | Form validation, Meet, attendees, edit/delete controls. |
| `src/components/calendar/CalendarBoard.tsx` | Today agenda, Week grid, Month grid, event actions. |
| `src/components/calendar/CalendarBoard.test.tsx` | View rendering, navigation, placement, actions. |
| `src/components/calendar/CalendarEventList.tsx` | Preserve compact Home schedule; update event fields/links only. |
| `src/components/calendar/CalendarConnect.tsx` | Change read-only copy to read/write copy. |
| `src/views/CalendarView.tsx` | Auth state, view/date state, form/delete dialogs, refresh. |
| `src/views/CalendarView.test.tsx` | Integration of auth, view controls, form, mutations. |
| `src/lib/calendar/googleCalendar.test.ts` | Remote payload/result tests. |
| `src/lib/calendar/calendarService.test.ts` | Local-first/sync failure/retry/merge tests. |
| `src/lib/dateTime.test.ts` | Range and timezone boundary tests. |
| `src-tauri/src/oauth.rs` tests | Pure Google payload and response mapping tests. |

No new package dependency.

## Contract decisions

- **Cache model:** one remote-cache row per Google event, plus
  `calendar_sync_coverage(start_date_key, end_date_key, time_zone, synced_at,
  complete)` keyed by the exact visible range. No event-per-day duplication.
  Timed overlap uses UTC instants; all-day overlap uses local date strings with
  an exclusive end date.
- **All-day semantics:** `startDate` is inclusive and `endDate` is exclusive,
  matching Google Calendar. A one-day event is `[2026-07-15, 2026-07-16)`.
  Timed entries use one local date plus start/end time; all-day entries use
  `startDate`/`endDate` and no time conversion.
- **Tombstones:** normal active-entry reads exclude deleted rows; merge reads
  overlays including deleted rows. Imported deletion first snapshots/upserts a
  tombstone, then purges it only after Google confirms deletion. A Google 404
  on delete counts as already deleted and is safe to purge.
- **Mutation result:** every expected remote mutation outcome uses one
  discriminated result: `success`, `auth-expired`, or `request-failed` with
  status/reason/message. Renderer/network exceptions are normalized to the
  same failure shape by the transport layer.
- **Credentials:** existing renderer-supplied `clientId`/`clientSecret` remain
  command inputs because the desktop OAuth client secret is non-confidential.
  Rust keeps access/refresh tokens private. Every remote command uses this same
  input contract.
- **Conflicts:** v1 uses documented last-write-wins. Mutations do not send an
  ETag precondition; the latest successful Aria mutation overwrites a remote
  change, then refreshes the visible range.
- **Recurring imported events:** creation of recurrence is out of scope. With
  `singleEvents=true`, edit/delete targets the returned occurrence ID, so an
  imported recurring occurrence mutation affects that occurrence only.
- **Restore safety:** pending/failed/deleting rows are restored as data but are
  never auto-replayed on startup. They remain visible/hidden according to their
  state and require explicit Retry.

## Task 1: Add calendar user data and range cache seams

**Files:**

- Modify: `src-tauri/src/migrations.rs`
- Modify: `src-tauri/tests/migrations.rs`
- Modify: `src/db/types.ts`
- Create: `src/db/repositories/calendar_entries.ts`
- Create: `src/db/repositories/calendar_entries.test.ts`
- Modify: `src/db/repositories/calendar_events.ts`
- Modify: `src/db/repositories/calendar_events.test.ts`
- Modify: `src/db/repositories/calendar_events.transaction.test.ts`
- Modify: `src/lib/backupSchema.ts`
- Modify: `src/lib/dataExport.ts`

- [ ] **Step 1: Add failing migration assertions and fix catalog expectation.**

In `src-tauri/tests/migrations.rs`, update the ordered-version assertion from
the stale `1..=11` expectation to the actual catalog `1..=13` (including
existing v12). Add a migration-v13 test that applies the catalog to an
in-memory SQLite connection, reads `PRAGMA table_info(calendar_entries)`,
and asserts columns `google_event_id`, `title`, `notes`, `start_time`,
`end_time`, `date_key`, `all_day`, `attendees_json`, `meet_requested`,
`meet_url`, `sync_status`, `sync_error`, `created_at`, `updated_at`, and
`deleted_at`. Also assert `end_date_key` on both calendar tables,
`calendar_sync_coverage` columns, and the partial unique index on non-null
Google IDs.

Run:

```bash
rtk cargo test --manifest-path src-tauri/Cargo.toml migrations
```

Expected: FAIL because `calendar_entries` is absent.

- [ ] **Step 2: Add migration v13.**

Append this migration after v12 in `src-tauri/src/migrations.rs`:

```rust
Migration {
    version: 13,
    description: "add_calendar_user_entries",
    sql: r#"
        CREATE TABLE calendar_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            google_event_id TEXT,
            title TEXT NOT NULL,
            notes TEXT NOT NULL DEFAULT '',
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            date_key TEXT NOT NULL,
            end_date_key TEXT,
            all_day INTEGER NOT NULL DEFAULT 0,
            attendees_json TEXT NOT NULL DEFAULT '[]',
            meet_requested INTEGER NOT NULL DEFAULT 0,
            meet_url TEXT,
            sync_status TEXT NOT NULL DEFAULT 'pending',
            sync_error TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            deleted_at TEXT
        );
        CREATE UNIQUE INDEX idx_calendar_entries_google_id
          ON calendar_entries(google_event_id)
          WHERE google_event_id IS NOT NULL;
        CREATE INDEX idx_calendar_entries_range
          ON calendar_entries(start_time, end_time);
        CREATE INDEX idx_calendar_entries_date_key
          ON calendar_entries(date_key);
        ALTER TABLE calendar_events_cache ADD COLUMN notes TEXT NOT NULL DEFAULT '';
        ALTER TABLE calendar_events_cache ADD COLUMN attendees_json TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE calendar_events_cache ADD COLUMN meet_url TEXT;
        ALTER TABLE calendar_events_cache ADD COLUMN end_date_key TEXT;
        UPDATE calendar_events_cache
          SET end_date_key = end_time
          WHERE all_day = 1;
        CREATE TABLE calendar_sync_coverage (
            start_date_key TEXT NOT NULL,
            end_date_key TEXT NOT NULL,
            time_zone TEXT NOT NULL,
            synced_at TEXT NOT NULL,
            complete INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (start_date_key, end_date_key, time_zone)
        );
        CREATE INDEX idx_calendar_sync_coverage_synced
          ON calendar_sync_coverage(synced_at);
    "#,
    kind: MigrationKind::Up,
},
```

- [ ] **Step 3: Run migration tests.**

Run the same command. Expected: PASS, including existing migration tests.

- [ ] **Step 4: Define database types.**

In `src/db/types.ts`, add:

```ts
export type CalendarSyncStatus = "pending" | "synced" | "failed" | "deleting";

export interface CalendarEntry {
  id: number;
  google_event_id: string | null;
  title: string;
  notes: string;
  start_time: string;
  end_time: string;
  date_key: string;
  end_date_key: string | null;
  all_day: SqliteBoolean;
  attendees_json: string;
  meet_requested: SqliteBoolean;
  meet_url: string | null;
  sync_status: CalendarSyncStatus;
  sync_error: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type CalendarEntryInput = Omit<
  CalendarEntry,
  "id" | "created_at" | "updated_at"
>;

export type CalendarEntryPatch = Partial<
  Pick<
    CalendarEntry,
    | "title" | "notes" | "start_time" | "end_time" | "date_key" | "end_date_key"
    | "all_day" | "attendees_json" | "meet_requested" | "meet_url"
    | "google_event_id" | "sync_status" | "sync_error" | "deleted_at"
  >
>;
```

Extend `CalendarEventCache` with `notes`, `attendees_json`, `meet_url`, and
nullable `end_date_key`.

Add `CalendarSyncCoverage` with `start_date_key`, `end_date_key`, `time_zone`,
`synced_at`, and `complete`; keep existing `CalendarSyncState` date wrappers
for Home compatibility.

- [ ] **Step 5: Add failing repository tests.**

In `calendar_entries.test.ts`, mock `getDb` and assert these operations:

```ts
await insertCalendarEntry(input);
await getCalendarEntriesForRange({
  timeMin: "2026-07-15T00:00:00.000Z",
  timeMax: "2026-07-16T00:00:00.000Z",
  startDateKey: "2026-07-15",
  endDateKey: "2026-07-16",
});
await getCalendarOverlaysForRange({
  timeMin: "2026-07-15T00:00:00.000Z",
  timeMax: "2026-07-16T00:00:00.000Z",
  startDateKey: "2026-07-15",
  endDateKey: "2026-07-16",
  includeDeleted: true,
});
await updateCalendarEntry(1, { title: "Updated", sync_status: "pending" });
await upsertCalendarTombstone("g-1", {
  google_event_id: "g-1",
  title: "Imported event",
  notes: "",
  start_time: "2026-07-15T09:00:00.000Z",
  end_time: "2026-07-15T10:00:00.000Z",
  date_key: "2026-07-15",
  end_date_key: null,
  all_day: 0,
  attendees_json: "[]",
  meet_requested: 0,
  meet_url: null,
  sync_status: "deleting",
  sync_error: null,
  deleted_at: "2026-07-15T15:00:00.000Z",
});
await markCalendarEntrySync(1, { google_event_id: "g-1", meet_url: "https://meet.google.com/x" });
await markCalendarEntryFailed(1, "offline");
await markCalendarEntryDeleting(1);
await deleteCalendarEntry(1);
```

Assert parameterized SQL, exclusion of rows with `deleted_at IS NOT NULL` from
normal reads, inclusion of deleted overlays when requested, and Google-ID
overlay lookup. Add transaction rollback coverage for multi-statement overlay
updates and imported-event tombstone creation.

Run:

```bash
rtk vitest run src/db/repositories/calendar_entries.test.ts
```

Expected: FAIL because repository functions are absent.

- [ ] **Step 6: Implement the user-entry repository.**

Create `src/db/repositories/calendar_entries.ts` using existing `getDb`,
`withTransaction`, and parameterized `$1` SQL. Export:

```ts
getCalendarEntriesForRange(range: { timeMin: string; timeMax: string; startDateKey: string; endDateKey: string }): Promise<CalendarEntry[]>;
getCalendarOverlaysForRange(range: { timeMin: string; timeMax: string; startDateKey: string; endDateKey: string; includeDeleted: true }): Promise<CalendarEntry[]>;
getCalendarEntryByGoogleId(googleEventId: string): Promise<CalendarEntry | null>;
insertCalendarEntry(input: CalendarEntryInput): Promise<CalendarEntry>;
upsertCalendarTombstone(googleEventId: string, snapshot: CalendarEntryInput): Promise<CalendarEntry>;
updateCalendarEntry(id: number, patch: CalendarEntryPatch): Promise<CalendarEntry>;
markCalendarEntrySync(id: number, result: { google_event_id: string; meet_url: string | null }): Promise<CalendarEntry>;
markCalendarEntryFailed(id: number, error: string): Promise<CalendarEntry>;
markCalendarEntryDeleting(id: number): Promise<CalendarEntry>;
deleteCalendarEntry(id: number): Promise<void>;
```

Use the same timed/all-day overlap predicate as the cache, hide deleted rows
from `getCalendarEntriesForRange`, and include deleted rows only through
`getCalendarOverlaysForRange({ includeDeleted: true })`. `upsertCalendarTombstone`
must retain the remote event snapshot needed for merge suppression. Use one
transaction for each mutation. Never interpolate values into SQL.

- [ ] **Step 7: Add range cache repository methods.**

Extend `calendar_events.ts` with `getCachedEventsForRange`,
`getCalendarSyncStateForRange(range): Promise<CalendarSyncCoverage | null>`,
and `replaceCacheForRange`. Use one cache row
per event and this typed overlap predicate:

```sql
WHERE (all_day = 0 AND start_time < $2 AND end_time > $1)
   OR (all_day = 1 AND date_key < $4 AND end_date_key > $3)
```

`getCalendarSyncStateForRange` reads exact coverage key
`(startDateKey, endDateKey, timeZone)` and considers it fresh only when
`complete = 1` and its timestamp is within the existing freshness window.
`replaceCacheForRange` deletes overlapping cache rows, inserts returned events
with notes/attendees/Meet/end-date fields, and upserts exact coverage only
after every Google page is consumed. Failed/partial fetches leave old cache
rows and coverage unchanged. Preserve existing date wrappers for Home and
existing tests. Update transaction tests to assert delete/insert/coverage all
run inside one transaction.

- [ ] **Step 8: Include user entries in backup/export.**

Add `calendar_entries` to `BackupTableName`, `BackupData`, `BACKUP_TABLES`,
`TABLES`, and `INSERT_ORDER`. Validate date keys, timestamps, SQLite booleans,
sync status, nullable IDs/URLs, and `attendees_json` as a JSON array of email
strings. Do not add `calendar_events_cache` to export.

Add tests in `src/lib/backupSchema.test.ts` and
`src/lib/dataExport` coverage proving valid rows round-trip, including
`pending`, `failed`, and `deleting` entries with `deleted_at`, and malformed
attendees/status/date values fail. Restore tests must prove these rows are
inserted as data only; restore does not invoke Google or replay a mutation.

- [ ] **Step 9: Run Task 1 gates and commit.**

```bash
rtk vitest run src/db/repositories/calendar_entries.test.ts src/db/repositories/calendar_events.test.ts src/lib/backupSchema.test.ts
rtk cargo test --manifest-path src-tauri/Cargo.toml migrations
rtk git add src-tauri/src/migrations.rs src-tauri/tests/migrations.rs src/db/types.ts src/db/repositories/calendar_entries.ts src/db/repositories/calendar_entries.test.ts src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/backupSchema.ts src/lib/dataExport.ts
rtk git commit -m "feat: add calendar user entries and range cache"
```

Expected: all targeted tests PASS; one commit created.

## Task 2: Expand the Rust Google Calendar boundary

**Files:**

- Modify: `src-tauri/src/oauth.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: Rust tests in `src-tauri/src/oauth.rs`
- Modify: `src/lib/calendar/googleAuth.test.ts`

- [ ] **Step 1: Write failing pure payload tests.**

Add Rust tests for request builders that assert:

- timed event serializes `start.dateTime`/`end.dateTime` and time zone;
- all-day event serializes `start.date`/`end.date`;
- attendees serialize as `{ email }` entries;
- Meet toggle adds `conferenceData.createRequest` and
  `conferenceDataVersion=1`;
- edit uses PATCH identity; delete uses the same Google event ID.

Run:

```bash
rtk cargo test --manifest-path src-tauri/Cargo.toml oauth
```

Expected: FAIL because builders and write types are absent.

- [ ] **Step 2: Add write-capable Google types/builders.**

In `oauth.rs`, change `SCOPE` to
`https://www.googleapis.com/auth/calendar.events`. Extend `GoogleCalendarItem`
with description, attendees, conference data, and HTML link fields. Add typed
request/result structs for range fetch, create, patch, and delete. Keep
access/refresh tokens private to Rust; retain existing renderer-supplied
`client_id`/`client_secret` config inputs consistently on every command.

Implement pure builders with these contracts:

```rust
fn event_resource(request: &GoogleCalendarEventInput) -> serde_json::Value;
fn event_query(request: &GoogleCalendarEventRequest) -> Vec<(&'static str, String)>;
```

Use `sendUpdates=all` for attendee invitations. Use
`conferenceDataVersion=1` only when Meet is requested. Include recurring event
identity (`recurringEventId`) in returned items; mutation targets occurrence
IDs returned by `singleEvents=true`, giving one-occurrence edit/delete.

Use one mutation result shape for every command:

```rust
#[serde(tag = "kind", rename_all = "kebab-case")]
enum GoogleCalendarMutationResult {
    Success { event: Option<GoogleCalendarItem> },
    AuthExpired,
    RequestFailed { status: u16, reason: Option<String>, message: String },
}
```

For HTTP 403, parse Google's JSON error reason. Only `authError`,
`invalidCredentials`, and `insufficientPermissions` map to `AuthExpired`.
Quota/rate-limit/policy/permission reasons remain `RequestFailed` with
actionable reason/message.

- [ ] **Step 3: Implement range fetch.**

Replace the date-only request fields with bounded `time_min`, `time_max`, and
`time_zone` fields. Keep `singleEvents=true`, `orderBy=startTime`, and
`maxResults=2500`. Follow `nextPageToken` until exhausted in Rust before
returning the `Events` result; do not write cache or coverage from a partial
response. Extract page iteration into a small helper that accepts a test
fetcher, then add a unit test combining 50 + 51 events and a test proving an
interrupted page sequence returns failure without a complete result.

- [ ] **Step 4: Implement create, patch, delete commands.**

Add Tauri commands:

```rust
create_google_calendar_event(request: GoogleCalendarCreateRequest) -> Result<GoogleCalendarMutationResult, String>
update_google_calendar_event(request: GoogleCalendarUpdateRequest) -> Result<GoogleCalendarMutationResult, String>
delete_google_calendar_event(request: GoogleCalendarDeleteRequest) -> Result<GoogleCalendarMutationResult, String>
```

Each command refreshes the access token through the existing keyring path,
uses the primary-calendar endpoint, returns the shared mutation result, and
uses the same client config fields. A create retry with an existing stable ID
performs GET-by-ID before inserting again: 200 returns the existing event;
404 retries the insert with the same ID; 409 followed by 200 is treated as the
same event; 409 followed by 404 remains a surfaced conflict and never silently
creates a second local row.

- [ ] **Step 5: Register commands and update auth tests.**

Register all three commands in `src-tauri/src/lib.rs`. Update TypeScript auth
tests to assert the existing connect command remains unchanged while the
renderer-facing copy/API now expects write-capable authorization. Add a test
that an auth-expired mutation is surfaced as a typed error.

- [ ] **Step 6: Run Rust gates and commit.**

```bash
rtk cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk git add src-tauri/src/oauth.rs src-tauri/src/lib.rs src/lib/calendar/googleAuth.test.ts
rtk git commit -m "feat: add Google Calendar event mutations"
```

Expected: Rust format/tests PASS; one commit created.

## Task 3: Build typed renderer transport and local-first service

**Files:**

- Modify: `src/lib/calendar/googleCalendar.ts`
- Create: `src/lib/calendar/calendarService.ts`
- Create: `src/lib/calendar/calendarService.test.ts`
- Modify: `src/lib/calendar/googleCalendar.test.ts`
- Modify: `src/lib/dateTime.ts`
- Modify: `src/lib/dateTime.test.ts`

- [ ] **Step 1: Define shared renderer contracts in existing modules.**

Extend `CalendarEvent` with notes, attendee emails, Meet URL, Google link,
nullable `startDate`/exclusive `endDate` for all-day events, `syncStatus`, and
`syncError`. Define the shared mutation result:

```ts
export type CalendarMutationResult<T> =
  | { kind: "success"; data: T }
  | { kind: "auth-expired"; message: string }
  | { kind: "request-failed"; status: number | null; reason: string | null; message: string };
```

Define these renderer contracts:

```ts
export interface CalendarRange {
  mode: CalendarViewMode;
  startDate: string;
  endDate: string;
  timeMin: string;
  timeMax: string;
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
}
```

Add `CalendarRange` and
`CalendarRangeResult`. Define `CalendarViewMode` as
`"today" | "week" | "month"`, with `CalendarRange` fields
`mode`, `startDate`, `endDate`, `timeMin`, `timeMax`, and `timeZone`. Keep
`getEventsForDate` as a wrapper over a one-day range so Home behavior and
existing callers remain valid.

- [ ] **Step 2: Add failing range/mutation transport tests.**

In `googleCalendar.test.ts`, assert `invoke` receives:

```ts
invoke("get_google_calendar_events", { request: { clientId, clientSecret, timeMin, timeMax, timeZone } });
invoke("create_google_calendar_event", { request: expect.objectContaining({ clientId, clientSecret, title, attendees, addMeet }) });
invoke("update_google_calendar_event", { request: expect.objectContaining({ clientId, clientSecret, googleEventId }) });
invoke("delete_google_calendar_event", { request: { googleEventId, clientId, clientSecret } });
```

Assert every command receives the same renderer-supplied config fields, mapping
of notes, attendee emails, Meet URL, all-day start/end dates, and the shared
`success`/`auth-expired`/`request-failed` result behavior. Mock range cache
methods, not real SQL.

Run:

```bash
rtk vitest run src/lib/calendar/googleCalendar.test.ts
```

Expected: FAIL for missing transport functions/fields.

- [ ] **Step 3: Implement range transport and cache mapping.**

Implement `fetchAndCacheEventsForRange` and `getEventsForRange` in
`googleCalendar.ts`. Reuse the current timeout, abort, freshness, and in-flight
dedupe patterns, keyed by exact `startDateKey/endDateKey/timeZone`. Read exact
coverage; only use it when complete and fresh. Map Google results into the
renderer event shape and call `replaceCacheForRange` only after Rust returns
all pages. If exact coverage is absent and Google fails, return best-effort
overlapping cached rows with `source: "cache"`, `issue: "offline"`, and
`syncedAt: null`; never label partial coverage fresh. Keep date wrappers and
offline/auth-expired fallback behavior.

Implement:

```ts
createGoogleCalendarEvent(input: GoogleCalendarEventInput): Promise<CalendarMutationResult<CalendarEvent>>;
updateGoogleCalendarEvent(googleEventId: string, input: GoogleCalendarEventInput): Promise<CalendarMutationResult<CalendarEvent>>;
deleteGoogleCalendarEvent(googleEventId: string): Promise<CalendarMutationResult<void>>;
```

- [ ] **Step 4: Add range calculations and placement helpers.**

In `dateTime.ts`, add
`calendarRangeForView(anchorDate: string, mode: CalendarViewMode): CalendarRange`
with modes `today`, `week`, `month`. Use local dates and existing
`addLocalDays`; Week starts Sunday and ends exclusive after seven days. Month returns the complete
Sunday-start grid containing the month, including leading/trailing dates. Add
helpers for local event date intersection and timed-minute offsets.

In `dateTime.test.ts`, cover month/year boundaries, DST-safe local dates,
Sunday week boundaries, all-day events, and events crossing range edges.

- [ ] **Step 5: Write failing service tests.**

In `calendarService.test.ts`, cover:

1. create inserts pending local row before Google call and marks synced on success;
2. Google failure leaves local row visible with `failed` and error;
3. edit creates an overlay for an imported event and preserves it on failure;
4. imported delete creates a tombstone before Google, hides it after an offline
   refresh, and purges only after confirmed Google deletion;
5. successful delete and Google-404 delete both purge the overlay;
6. merge loads deleted overlays and suppresses matching remote events;
7. retry reuses the stable Google ID after timeout-after-create;
8. 409 + GET 200 resolves the existing event, while 409 + GET 404 remains a
   visible conflict;
9. one-day and multi-day all-day create/edit preserve exclusive `endDate`;
10. restored pending/deleting rows load without automatically invoking Google;
11. disconnected create persists, reloads from local storage, then explicit
    retry syncs it.

Run:

```bash
rtk vitest run src/lib/calendar/calendarService.test.ts
```

Expected: FAIL because service functions are absent.

- [ ] **Step 6: Implement `calendarService.ts`.**

Define `CalendarEntryFormData` here so both service and form import one
contract:

```ts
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
```

Export:

```ts
loadCalendarRange(range: CalendarRange): Promise<CalendarRangeResult>;
createCalendarEntry(input: CalendarEntryFormData): Promise<CalendarEvent>;
updateCalendarEntry(event: CalendarEvent, input: CalendarEntryFormData): Promise<CalendarEvent>;
deleteCalendarEntry(event: CalendarEvent): Promise<void>;
retryCalendarEntry(event: CalendarEvent): Promise<CalendarEvent | void>;
```

Generate and persist `aria` + 32 lowercase hexadecimal characters from
`crypto.randomUUID().replaceAll("-", "")` before the first network call. The
alphabet is Google-compliant (`a-v`/`0-9` subset), length is 36, and the
SQLite/Google ID uniqueness constraint plus GET-by-ID conflict handling is the
collision strategy. Serialize attendees once, save local state before remote
calls, and normalize every expected mutation result into the shared result
union. For all-day entries pass inclusive `date` and exclusive `endDate`
without UTC conversion; for timed entries pass UTC instants. Merge visible
remote events with `getCalendarOverlaysForRange({ includeDeleted: true })`;
pending/failed local overlays win and deleting/tombstoned overlays suppress
matching remote events.

Expected mutation rule: once the local insert/update/tombstone succeeds, the
form closes and the board refreshes immediately. A remote failure leaves the
local/overlay row visible with retry state; it never reopens the form or throws
away the local change.

- [ ] **Step 7: Run Task 3 gates and commit.**

```bash
rtk vitest run src/lib/dateTime.test.ts src/lib/calendar/googleCalendar.test.ts src/lib/calendar/calendarService.test.ts
rtk tsc --noEmit
rtk git add src/lib/calendar/googleCalendar.ts src/lib/calendar/googleCalendar.test.ts src/lib/calendar/calendarService.ts src/lib/calendar/calendarService.test.ts src/lib/dateTime.ts src/lib/dateTime.test.ts
rtk git commit -m "feat: add local-first calendar sync service"
```

Expected: targeted tests and TypeScript check PASS.

## Task 4: Add create/edit form and event actions

**Files:**

- Create: `src/components/calendar/CalendarEntryForm.tsx`
- Create: `src/components/calendar/CalendarEntryForm.test.tsx`
- Create: `src/components/calendar/AttendeeInput.tsx`
- Create: `src/components/calendar/AttendeeInput.test.tsx`
- Modify: `src/components/calendar/CalendarConnect.tsx`
- Modify: `src/components/calendar/CalendarEventList.tsx`

- [ ] **Step 1: Write failing form tests.**

In `AttendeeInput.test.tsx`, assert the editable control is `type="email"`,
invalid values are rejected, and valid Enter/comma values become removable
chips with accessible remove labels.

Render `CalendarEntryForm` and assert:

- create form has title/date/end-date/time/all-day/notes/attendees/Meet controls;
- blank title and invalid timed range cannot submit;
- all-day edit preserves one-day and multi-day exclusive end dates;
- Meet toggle reaches `onSave({ addMeet: true })`;
- edit form hydrates fields and exposes `Edit calendar entry` label;
- existing event exposes Edit/Delete actions;
- delete action invokes the callback only after `ConfirmDialog` confirmation.

Run:

```bash
rtk vitest run src/components/calendar/AttendeeInput.test.tsx src/components/calendar/CalendarEntryForm.test.tsx
```

Expected: FAIL because the form is absent.

- [ ] **Step 2: Implement the accessible form.**

Use existing `DialogSurface`, `InputField`, `TextInput`, `TextArea`, `Button`,
and `useDiscardConfirmation`. Create focused `AttendeeInput` instead of
extending generic `TagInput`: each entry uses native `type="email"`, is
validated before becoming a chip, and has an accessible remove button. Store
form date/end-date/time as local input values; convert timed values with
`localDateTimeToUtcIso` on save. For all-day events pass inclusive start and
exclusive end dates without time conversion. Import `CalendarEntryFormData` from
`src/lib/calendar/calendarService.ts`; do not define a second form-data type.

Label the attendee control `Attendees` and use email-specific hint/error copy.
`onDelete` belongs to edit mode only.

- [ ] **Step 3: Update connection and compact event copy.**

Change `CalendarConnect` text from “reads ... and never writes events” to
“reads and writes your primary calendar.” Add Meet link rendering and attendee
count/link rendering to `CalendarEventList` without changing its compact Home
heading, refresh, offline, or reconnect behavior. Add `variant?: "empty" |
"banner"`; keep the current centered layout as `empty` and use compact
non-blocking notice markup for `banner`. Test both connection variants.

- [ ] **Step 4: Run form/component tests and commit.**

```bash
rtk vitest run src/components/calendar/AttendeeInput.test.tsx src/components/calendar/CalendarEntryForm.test.tsx src/components/calendar/CalendarEventList.test.tsx src/components/calendar/CalendarConnect.test.tsx
rtk git add src/components/calendar/AttendeeInput.tsx src/components/calendar/AttendeeInput.test.tsx src/components/calendar/CalendarEntryForm.tsx src/components/calendar/CalendarEntryForm.test.tsx src/components/calendar/CalendarConnect.tsx src/components/calendar/CalendarEventList.tsx
rtk git commit -m "feat: add calendar entry form and event actions"
```

Expected: targeted tests PASS.

## Task 5: Implement Today/Week/Month Calendar board

**Files:**

- Create: `src/components/calendar/CalendarBoard.tsx`
- Create: `src/components/calendar/CalendarBoard.test.tsx`
- Modify: `src/views/CalendarView.tsx`
- Modify: `src/views/CalendarView.test.tsx`

- [ ] **Step 1: Write failing board tests.**

Mock `loadCalendarRange` and render each mode. Assert:

- Today shows all-day and timed agenda rows;
- Week renders seven accessible day columns and places an event in its local day/time;
- Month renders the complete month grid, including adjacent range days;
- multi-day events appear in every intersecting date;
- Meet URL is a link and attendee count is present;
- local failed event shows retry state;
- edit/delete callbacks receive the selected event;
- loading, offline, auth-expired, and empty states render correctly.

Run:

```bash
rtk vitest run src/components/calendar/CalendarBoard.test.tsx
```

Expected: FAIL because the board is absent.

- [ ] **Step 2: Implement `CalendarBoard`.**

Accept `mode`, `anchorDate`, `events`, `loading`, `issue`, `onEdit`,
`onDelete`, and `onRetry`. Use semantic `role="grid"`/day labels for Week and
Month. Keep Today as a simple ordered list. Use CSS grid/native CSS for the
calendar layout; no calendar package. Use `CalendarEvent` cards with compact
chips in Month and full rows in Today/Week. Keep event positioning bounded to
the visible range and clamp overlapping timed blocks to the day column. Use
the event's all-day `date`/exclusive `endDate` interval for all-day placement;
never derive all-day boundaries by parsing them as UTC timestamps.

- [ ] **Step 3: Wire CalendarView state and mutations.**

Replace the date-only state with the imported `CalendarViewMode` type:

```ts
const [mode, setMode] = useState<CalendarViewMode>("today");
const [anchorDate, setAnchorDate] = useState(formatLocalDateKey());
const [editing, setEditing] = useState<CalendarEvent | null>(null);
const [formOpen, setFormOpen] = useState(false);
const [deleting, setDeleting] = useState<CalendarEvent | null>(null);
```

Compute `calendarRangeForView(anchorDate, mode)`, load through
`loadCalendarRange`, and reload after create/edit/delete/retry. Preserve the
existing connection check, but always render the local board and Add Entry
action. When disconnected or not configured, render `CalendarConnect` as a
non-blocking banner above the board; it must not replace or disable local
calendar content. Expired auth uses the same banner plus retry state. Allow the
form to save locally while disconnected and show sync failure afterward.

Use existing `ConfirmDialog` for deletion. Disable duplicate submits while a
mutation is pending. Close the form immediately after local write succeeds;
remote failure leaves a retry state on the board. Do not auto-retry restored
pending/failed/deleting rows during initial load.

- [ ] **Step 4: Update CalendarView tests.**

Replace date-only mocks with service mocks and assert auth loading/error,
Today/Week/Month switching, previous/next/today navigation, Add entry, edit,
delete confirmation, local-save failure handling, and retry reload. Add
explicit cases for not-configured local create, expired-auth local create,
offline imported delete followed by refresh, and restart-like reload of a local
pending row followed by explicit retry.

- [ ] **Step 5: Run board/view gates and commit.**

```bash
rtk vitest run src/components/calendar/CalendarBoard.test.tsx src/views/CalendarView.test.tsx
rtk tsc --noEmit
rtk git add src/components/calendar/CalendarBoard.tsx src/components/calendar/CalendarBoard.test.tsx src/views/CalendarView.tsx src/views/CalendarView.test.tsx
rtk git commit -m "feat: add calendar Today Week Month views"
```

Expected: targeted tests and TypeScript check PASS.

## Task 6: Full verification and acceptance checks

**Files:**

- Modify only if verification exposes a defect: files from Tasks 1–5.

- [ ] **Step 1: Run frontend quality gates.**

```bash
rtk npm run build
rtk npm run test:run
rtk npm run check:design
```

Expected: build, all Vitest tests, and design checks PASS.

- [ ] **Step 2: Run Rust quality gates.**

```bash
rtk npm run rust:fmt
rtk npm run rust:clippy
rtk npm run rust:test
```

Expected: format, clippy with warnings denied, and Rust tests PASS.

- [ ] **Step 3: Run the app and verify OAuth/sync manually.**

Run:

```bash
rtk npm run tauri dev
```

With a configured Google OAuth client:

1. Reconnect Google Calendar and approve the expanded write scope.
   Verify an already-connected read-only token is explicitly reconnected and
   receives the write-capable scope; do not treat the existing keyring token as
   proof that write authorization exists.
2. Create a timed event with attendees and Meet; verify local row, Google
   event, invitations, and Meet URL.
3. Create an all-day event; verify Today, Week, and Month placement.
4. Edit and delete an imported Google event; verify Google reflects both.
5. Simulate offline/auth failure; verify local entry/overlay remains visible,
   failure state appears, retry works, and deleted tombstone does not resurrect.
6. Create/edit a multi-day all-day event and verify duration survives a
   round-trip through Google and Aria.
7. Navigate month/year boundaries and inspect multi-day events, DST boundaries,
   empty ranges, partial cached coverage, and a range with more than 50 events.

- [ ] **Step 4: Commit any verification-only fix and report final state.**

Use the smallest targeted fix, rerun the failed gate, then:

```bash
rtk git status
rtk git diff
```

Expected: only intended Calendar commits/files remain; unrelated pre-existing
worktree changes remain unstaged.
