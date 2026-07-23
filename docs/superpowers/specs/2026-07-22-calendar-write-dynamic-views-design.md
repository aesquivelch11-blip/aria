# Calendar write + dynamic views — design

## Goal

Extend Aria Calendar from read-only, single-date display to:

- create entries in Aria and the primary Google Calendar;
- optionally request a Google Meet link;
- invite attendees by email;
- edit and delete every event shown, including imported Google events;
- show Today, Week, and Month views.

The app remains local-first. A Google failure never discards a local change.

## Existing context

`src-tauri/src/oauth.rs` owns OAuth, refresh-token access, and Google Calendar
HTTP calls. The renderer calls it through Tauri commands. `CalendarView` and
`CalendarEventList` currently load one date. `calendar_events_cache` is a
re-fetchable remote cache and is excluded from user-data export, so it cannot
become the write store.

The worktree has unrelated existing changes. Implementation must preserve them.

## Options

1. **Expand the existing native boundary — selected.** Add Calendar commands in
   Rust, a user-data table/repository in SQLite, and range-aware React views.
   Reuses the current OAuth/API boundary and adds no dependency.
2. **Call Google from the renderer.** Requires exposing access tokens and moves
   credential-sensitive API behavior into TypeScript. Rejected for the current
   trust boundary.
3. **Add a Google Calendar Rust client crate.** Could improve generated API
   types, but adds dependency and integration cost for a small surface. Deferred.

## UX

### Navigation

Calendar header contains:

- segmented `Today`, `Week`, and `Month` controls;
- previous/next navigation;
- `Today` jump action;
- `Add entry` action.

Today renders an agenda with an all-day row. Week renders a seven-column grid
with timed events positioned by time. Month renders a seven-column date grid
with compact event chips and an overflow count.

### Entry form

Fields:

- required title and date;
- all-day toggle;
- start/end time for timed entries;
- optional notes;
- attendee email chips;
- optional `Add Google Meet` toggle.

Google is always the primary-calendar destination. Attendees are sent Google
invitations. Google generates the Meet URL; Aria stores and displays it.

Form validation rejects missing title/date, invalid attendee emails, and timed
entries whose end is not after their start.

### Event actions

Every displayed event supports `Edit` and `Delete`. Delete requires
confirmation. Meet URLs are links. Event cards expose sync failure state and a
retry action.

## Data model

Add migration table `calendar_entries`, separate from the remote cache:

- identity: local `id`, nullable `google_event_id`;
- content: `title`, `notes`, `start_time`, `end_time`, `date_key`, `all_day`;
- collaboration: `attendees_json`;
- Meet: `meet_requested`, nullable `meet_url`;
- sync: `sync_status` (`pending`, `synced`, `failed`, `deleting`), nullable
  `sync_error`;
- timestamps: `created_at`, `updated_at`, nullable `deleted_at`.

The table is user data and must be included in backup/export. Attendees are
validated email strings encoded as JSON, matching the project's existing
SQLite/JSON pattern.

Aria-created entries are inserted locally before their Google request. For an
imported event, the first edit/delete creates a local overlay keyed by its
Google ID. Overlays win during merge, allowing local edits and deletion
tombstones to survive an offline or failed Google mutation.

The existing cache remains the remote read projection. Range repository methods
must query event overlap (`start < rangeEnd AND end > rangeStart`) so multi-day
events appear in every relevant view. Range replacement removes stale
overlapping cache rows before inserting the fresh Google result.

## Data flow

### Create

1. Validate form.
2. Insert `calendar_entries` row with a stable client-generated Google event
   identity and `pending` status.
3. Call native `create_google_calendar_event` for primary calendar, passing
   event fields, attendees, `sendUpdates=all`, and Meet conference request when
   toggled.
4. On success, save Google ID and returned Meet URL; mark `synced`; refresh the
   visible range.
5. On failure, retain row as `failed`, show local event, and allow retry.

Stable identity makes retry safe if Google accepted the request but the
response was lost. Retry treats an already-existing event with that identity as
the same operation and fetches its current representation.

### Edit

1. Update local row/overlay first and mark `pending`.
2. Call native Google event patch when a Google ID exists.
3. Save returned Meet data if present; mark `synced` or `failed`.
4. Refresh visible range after success.

### Delete

1. Hide event immediately and mark local row/overlay `deleting`.
2. Call native Google event delete when a Google ID exists.
3. On success, remove the local row and refresh cache. On failure, retain a
   hidden tombstone with retry state so a later remote fetch cannot resurrect it.
4. Local-only unsynced entries can be removed without a Google request.

## Native/API boundary

Change OAuth scope from `calendar.readonly` to
`https://www.googleapis.com/auth/calendar.events`. Existing tokens require a
one-time reconnect after this scope change.

Add/extend commands for:

- fetching a bounded arbitrary range;
- creating an event with attendees and optional Meet conference data;
- patching an event;
- deleting an event.

Commands return typed success/auth-expired/request-failed results. No access or
refresh token crosses into the renderer.

## View loading and merge

Each view computes a local-time visible range, converts it through existing date
helpers, and makes one bounded range load. The loader joins duplicate in-flight
requests, uses cached range data when fresh, and falls back to cached data when
offline. It merges:

1. local entries/overlays, including failed and pending changes;
2. remote cache events not shadowed by a local Google ID or tombstone.

Events are grouped by local calendar date for Month and positioned by local
time for Today/Week. All-day and multi-day events remain visible across their
covered dates.

## Error handling

- Missing Google config/auth: save local change, mark sync failed, explain
  reconnect/config requirement.
- 401/403: expose reconnect action; preserve local state.
- Timeout/network failure: preserve local state and show retry.
- Invalid Google response: surface failure without deleting local data.
- Partial attendee/Meet response: event remains valid; display available data.

## Testing and acceptance

Unit/integration coverage:

- migration creates/export includes `calendar_entries`;
- repository CRUD, overlays, tombstones, and overlap queries;
- Rust request payloads for create/edit/delete, attendees, Meet, and invites;
- OAuth scope/reconnect behavior;
- local-first success/failure/retry flows;
- duplicate-safe create retry;
- Today/Week/Month range calculations, month boundaries, all-day and multi-day
  placement;
- view switching and responsive overflow labels.

Acceptance:

1. User creates local + Google event with optional Meet and attendees.
2. Local entry remains available when Google is unavailable.
3. Any shown event can be edited/deleted from Aria and Google reflects it after
   sync.
4. Today, Week, and Month show correct local-time placement and navigation.
5. Existing read-only cache/offline behavior remains intact.

## Non-goals

No calendar picker, secondary calendars, recurrence, location, reminders,
attendee response tracking, or third-party Google integration in v1.
