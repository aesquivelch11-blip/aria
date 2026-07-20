# Plan 6 — Google Calendar Truthful Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep Aria’s existing read-only Google Calendar integration while making configuration, authentication expiry, live sync, cache fallback, empty-day sync, and last-sync state explicit and truthful.

**Architecture:** Preserve the existing native PKCE loopback OAuth flow, OS keyring refresh token, local-time day bounds, primary-calendar read-only request, and transactional event cache. Add migration 9 for per-day sync metadata, return a structured network/cache result from the provider, classify expired authentication separately from offline fallback, and render configuration, reconnect, refresh, last-sync, and cached/offline states in every calendar entry point.

**Tech Stack:** Tauri 2, Rust 2021, SQLite/rusqlite, React 18, TypeScript 5.5, Vitest 2, Testing Library, Google OAuth 2.0 PKCE, Google Calendar API v3

## Global Constraints

- This is Plan 6. Execute Plans 1–5 first; Plan 1 owns migration version 8 and Plan 5 owns the final motion contract.
- Migration 9 is reserved for `calendar_sync_state`; do not renumber or edit migrations 1–8.
- Google Calendar is the only provider in this plan. Do not add CalDAV, Outlook, Microsoft Graph, Gmail API, calendar writes, event creation, or multi-calendar selection.
- The connected Google account may be the user’s Gmail/Google account. Authentication remains standard Google OAuth.
- Access remains read-only and limited to the primary calendar.
- Preserve native loopback OAuth, PKCE, state validation, timeout behavior, OS keyring token storage, local timezone bounds, all-day events, max 50 events, and transactional per-day cache replacement.
- Never store a client secret. A desktop OAuth client ID is public configuration and belongs in `VITE_GOOGLE_CLIENT_ID`.
- Never store access or refresh tokens in SQLite, localStorage, `.env.local`, logs, test snapshots, or documentation.
- Cache fallback must remain available, but it must never make expired authentication or network failure look like a successful live sync.
- An empty live day is a successful sync and must update `calendar_sync_state.synced_at`.
- A failed network/authentication request must not overwrite cached events or the previous successful `synced_at`.
- Use stable user-facing error copy; never render raw exception text, access tokens, refresh tokens, authorization codes, or Google response bodies.
- The repository may already be dirty. Never run `git reset`, `git restore`, `git checkout`, or `git clean`.
- Before editing a dirty file, inspect its file-specific diff. Stage only the paths listed by the current task.
- Every shell command is prefixed with `rtk`. Prefix every segment separately if adding a chained command.

---

## File Map and Contracts

Files created:

- `src/components/onboarding/steps/CalendarStep.test.tsx` — configuration and stable-error onboarding tests.
- `.env.example` — safe example containing only the public desktop OAuth client ID variable.
- `docs/google-calendar-setup.md` — exact Google Cloud and local setup instructions.

Files modified:

- `src-tauri/src/migrations.rs` — migration 9.
- `src-tauri/tests/migrations.rs` — real-SQLite migration coverage.
- `src/db/types.ts` — `CalendarSyncState`.
- `src/db/repositories/calendar_events.ts` and `.test.ts` — atomic event plus sync-state writes and sync-state reads.
- `src/lib/calendar/calendarProvider.ts` — structured result contract.
- `src/lib/calendar/googleAuth.ts` and `.test.ts` — truthful configuration helper.
- `src/lib/calendar/googleCalendar.ts` and `.test.ts` — network/cache/auth-expiry result classification.
- `src/components/calendar/CalendarEventList.tsx` and `.test.tsx` — Refresh, last sync, cached/offline, reconnect.
- `src/components/calendar/CalendarConnect.tsx` and `.test.tsx` — explicit missing-configuration state.
- `src/views/CalendarView.tsx` and `.test.tsx` — configuration-aware connection check.
- `src/views/SettingsView.tsx` and `.test.tsx` — configuration-aware Settings state.
- `src/components/onboarding/steps/CalendarStep.tsx` — configuration-aware onboarding state and stable errors.
- `.gitignore` — ignores local environment overrides while keeping `.env.example` trackable.

The final TypeScript contracts are:

```ts
export type CalendarSyncSource = "network" | "cache";
export type CalendarSyncIssue = "offline" | "auth-expired" | null;

export interface CalendarDayResult {
  events: CalendarEvent[];
  source: CalendarSyncSource;
  syncedAt: string | null;
  issue: CalendarSyncIssue;
}

export interface CalendarProvider {
  isConfigured(): boolean;
  authenticate(): Promise<boolean>;
  isAuthenticated(): Promise<boolean>;
  getEventsForDate(date: string): Promise<CalendarDayResult>;
  signOut(): Promise<void>;
}
```

### Task 1: Persist successful per-day sync metadata atomically

**Files:**
- Modify: `src-tauri/src/migrations.rs`
- Modify: `src-tauri/tests/migrations.rs`
- Modify: `src/db/types.ts`
- Modify: `src/db/repositories/calendar_events.ts`
- Modify: `src/db/repositories/calendar_events.test.ts`
- Modify: `src/lib/calendar/googleCalendar.ts` only for the temporary third argument described below

**Interfaces:**
- Consumes: Plan 1 migration version 8 and existing `calendar_events_cache`.
- Produces: migration 9, `CalendarSyncState`, `getCalendarSyncStateForDate(date)`, and `replaceCacheForDate(date, events, syncedAt)`.

- [ ] **Step 1: Verify migration ordering and record the dirty baseline**

Run:

```powershell
rtk grep "version: 8" src-tauri/src/migrations.rs
rtk grep "link_notes_to_projects" src-tauri/src/migrations.rs
rtk git status --short
rtk git diff -- src-tauri/src/migrations.rs src-tauri/tests/migrations.rs src/db/types.ts src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/lib/calendar/googleCalendar.ts
```

Expected: both greps print one match. If migration 8 is absent, stop and execute Plan 1; do not use version 8 for calendar state.

- [ ] **Step 2: Add the failing real-SQLite migration test**

Append to `src-tauri/tests/migrations.rs`:

```rust
#[test]
fn calendar_sync_state_records_success_for_an_empty_day() {
    let connection = Connection::open_in_memory().unwrap();
    connection.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    apply_migrations(&connection);

    connection
        .execute(
            "INSERT INTO calendar_sync_state (date_key, synced_at) VALUES (?1, ?2)",
            params!["2026-07-16", "2026-07-16T14:30:00.000Z"],
        )
        .unwrap();

    let synced_at: String = connection
        .query_row(
            "SELECT synced_at FROM calendar_sync_state WHERE date_key = ?1",
            params!["2026-07-16"],
            |row| row.get(0),
        )
        .unwrap();

    assert_eq!(synced_at, "2026-07-16T14:30:00.000Z");
}
```

- [ ] **Step 3: Run the migration test and verify failure**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations calendar_sync_state_records_success_for_an_empty_day
```

Expected: FAIL with SQLite text containing `no such table: calendar_sync_state`.

- [ ] **Step 4: Add migration 9**

Insert after migration 8 in `src-tauri/src/migrations.rs`:

```rust
Migration {
    version: 9,
    description: "add_calendar_sync_state",
    sql: "
        CREATE TABLE IF NOT EXISTS calendar_sync_state (
            date_key TEXT PRIMARY KEY,
            synced_at TEXT NOT NULL
        );
    ",
    kind: MigrationKind::Up,
},
```

Do not add a provider column or global last-sync row; sync truth is per local date.

- [ ] **Step 5: Add the TypeScript row type**

In `src/db/types.ts`, immediately after `CalendarEventCache`, add:

```ts
export interface CalendarSyncState {
  date_key: string;
  synced_at: string;
}
```

- [ ] **Step 6: Write failing repository tests**

In `src/db/repositories/calendar_events.test.ts`:

1. Update the existing successful transaction call to pass a fixed timestamp:

```ts
await replaceCacheForDate(
  "2026-07-15",
  [
    {
      google_event_id: "e1",
      title: "Event 1",
      start_time: "2026-07-15T09:00:00Z",
      end_time: "2026-07-15T10:00:00Z",
      date_key: "2026-07-15",
      all_day: 0 as const,
    },
  ],
  "2026-07-15T14:00:00.000Z",
);
```

2. Replace its expected SQL call list with:

```ts
expect(mockDb.execute.mock.calls.map((call: unknown[]) => call[0])).toEqual([
  "BEGIN IMMEDIATE",
  "DELETE FROM calendar_events_cache WHERE date_key = $1",
  `INSERT INTO calendar_events_cache
          (google_event_id, title, start_time, end_time, date_key, all_day)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT(google_event_id) DO UPDATE SET
          title = $2, start_time = $3, end_time = $4, date_key = $5,
          all_day = $6, updated_at = datetime('now')`,
  `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
  "COMMIT",
]);
```

3. Add these tests:

```ts
it("records sync state and commits when a live day has zero events", async () => {
  const { replaceCacheForDate } = await import("./calendar_events");
  mockDb.execute.mockResolvedValue(undefined);

  await replaceCacheForDate(
    "2026-07-16",
    [],
    "2026-07-16T14:30:00.000Z",
  );

  expect(mockDb.execute).toHaveBeenNthCalledWith(1, "BEGIN IMMEDIATE");
  expect(mockDb.execute).toHaveBeenNthCalledWith(
    2,
    "DELETE FROM calendar_events_cache WHERE date_key = $1",
    ["2026-07-16"],
  );
  expect(mockDb.execute).toHaveBeenNthCalledWith(
    3,
    `INSERT INTO calendar_sync_state (date_key, synced_at)
         VALUES ($1, $2)
         ON CONFLICT(date_key) DO UPDATE SET synced_at = excluded.synced_at`,
    ["2026-07-16", "2026-07-16T14:30:00.000Z"],
  );
  expect(mockDb.execute).toHaveBeenNthCalledWith(4, "COMMIT");
});

it("reads sync state for one local date", async () => {
  const { getCalendarSyncStateForDate } = await import("./calendar_events");
  mockDb.select.mockResolvedValue([
    { date_key: "2026-07-16", synced_at: "2026-07-16T14:30:00.000Z" },
  ]);

  await expect(getCalendarSyncStateForDate("2026-07-16")).resolves.toEqual({
    date_key: "2026-07-16",
    synced_at: "2026-07-16T14:30:00.000Z",
  });
  expect(mockDb.select).toHaveBeenCalledWith(
    "SELECT date_key, synced_at FROM calendar_sync_state WHERE date_key = $1",
    ["2026-07-16"],
  );
});
```

4. Add the timestamp as the third argument in the rollback test:

```ts
"2026-07-15T14:00:00.000Z",
```

- [ ] **Step 7: Run repository tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/calendar_events.test.ts
```

Expected: FAIL because `getCalendarSyncStateForDate` does not exist and `replaceCacheForDate` does not write sync state.

- [ ] **Step 8: Replace the calendar cache repository implementation**

Replace `src/db/repositories/calendar_events.ts` with:

```ts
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
```

- [ ] **Step 9: Keep the existing Google Calendar caller compiling**

In `src/lib/calendar/googleCalendar.ts`, change the existing `replaceCacheForDate` call to pass a third argument:

```ts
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
  new Date().toISOString(),
);
```

Task 2 will refactor this timestamp into a named value returned to the UI.

- [ ] **Step 10: Verify migration, repository, and build**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
rtk npm run test:run -- src/db/repositories/calendar_events.test.ts
rtk npm run build
```

Expected: all migration tests pass, calendar repository tests pass, and the build exits 0.

- [ ] **Step 11: Commit**

Run:

```powershell
rtk git add src-tauri/src/migrations.rs src-tauri/tests/migrations.rs src/db/types.ts src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/lib/calendar/googleCalendar.ts
rtk git diff --cached --check
rtk git commit -m "feat: persist calendar sync state"
```

### Task 2: Return truthful network, cache, and auth-expiry results

**Files:**
- Modify: `src/lib/calendar/calendarProvider.ts`
- Modify: `src/lib/calendar/googleAuth.ts`
- Modify: `src/lib/calendar/googleAuth.test.ts`
- Modify: `src/lib/calendar/googleCalendar.ts`
- Modify: `src/lib/calendar/googleCalendar.test.ts`

**Interfaces:**
- Consumes: Task 1 repository functions.
- Produces: `CalendarDayResult`, `CalendarAuthenticationExpiredError`, `isGoogleCalendarConfigured()`, and structured provider results.

- [ ] **Step 1: Add the configuration test**

Add `isGoogleCalendarConfigured` to the import in `src/lib/calendar/googleAuth.test.ts`, then append:

```ts
it("reports whether the public desktop client ID is configured", () => {
  process.env.VITE_GOOGLE_CLIENT_ID = "";
  expect(isGoogleCalendarConfigured()).toBe(false);

  process.env.VITE_GOOGLE_CLIENT_ID = "desktop.apps.googleusercontent.com";
  expect(isGoogleCalendarConfigured()).toBe(true);
});
```

- [ ] **Step 2: Replace the provider test file with structured-result tests**

Replace `src/lib/calendar/googleCalendar.test.ts` with:

```ts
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
```

- [ ] **Step 3: Run tests and verify the red state**

Run:

```powershell
rtk npm run test:run -- src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts
```

Expected: FAIL because the configuration helper and structured results do not exist.

- [ ] **Step 4: Add the configuration helper**

In `src/lib/calendar/googleAuth.ts`, add immediately after `getClientId`:

```ts
export function isGoogleCalendarConfigured(): boolean {
  return getClientId().trim().length > 0;
}
```

Change the first line of `startAuthFlow` from the direct client-ID check to:

```ts
if (!isGoogleCalendarConfigured()) {
  throw new Error("Google Calendar client ID is not configured");
}
```

Do not change token storage, PKCE exchange, refresh, invalid-token deletion, or sign-out behavior.

- [ ] **Step 5: Replace the calendar provider contract**

Replace `src/lib/calendar/calendarProvider.ts` with:

```ts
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

export interface CalendarProvider {
  isConfigured(): boolean;
  authenticate(): Promise<boolean>;
  isAuthenticated(): Promise<boolean>;
  getEventsForDate(date: string): Promise<CalendarDayResult>;
  signOut(): Promise<void>;
}
```

- [ ] **Step 6: Replace the Google Calendar adapter**

Replace `src/lib/calendar/googleCalendar.ts` with:

```ts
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
```

- [ ] **Step 7: Verify and commit**

Run:

```powershell
rtk npm run test:run -- src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/db/repositories/calendar_events.test.ts
rtk npm run build
rtk git add src/lib/calendar/calendarProvider.ts src/lib/calendar/googleAuth.ts src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.ts src/lib/calendar/googleCalendar.test.ts
rtk git diff --cached --check
rtk git commit -m "feat: expose truthful calendar sync results"
```

Expected: all tests and build pass; the commit contains exactly the five listed files.

### Task 3: Render Refresh, last-sync, cached/offline, and reconnect states

**Files:**
- Modify: `src/components/calendar/CalendarEventList.tsx`
- Modify: `src/components/calendar/CalendarEventList.test.tsx`

**Interfaces:**
- Consumes: `CalendarDayResult` and provider methods from Task 2.
- Produces: a user-triggered Refresh action and truthful result-status UI.

- [ ] **Step 1: Replace event-list tests with the complete result contract**

Replace `src/components/calendar/CalendarEventList.test.tsx` with:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarEventList } from "./CalendarEventList";

const mocks = vi.hoisted(() => ({
  getEventsForDate: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("../../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    getEventsForDate: mocks.getEventsForDate,
    authenticate: mocks.authenticate,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authenticate.mockResolvedValue(true);
});

describe("CalendarEventList", () => {
  it("renders live events, all-day copy, last sync, and Refresh", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [
        {
          id: "holiday",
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

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("Holiday")).toBeInTheDocument();
    expect(screen.getByText("All day")).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
    expect(screen.queryByText(/Offline/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh calendar" }));
    await waitFor(() => expect(mocks.getEventsForDate).toHaveBeenCalledTimes(2));
  });

  it("labels cached fallback as offline without hiding cached events", async () => {
    mocks.getEventsForDate.mockResolvedValue({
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

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("Cached meeting")).toBeInTheDocument();
    expect(screen.getByText("Offline · showing cached events")).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
  });

  it("offers reconnect when authentication expired and refreshes after OAuth", async () => {
    mocks.getEventsForDate
      .mockResolvedValueOnce({
        events: [],
        source: "cache",
        syncedAt: "2026-07-16T13:00:00.000Z",
        issue: "auth-expired",
      })
      .mockResolvedValueOnce({
        events: [],
        source: "network",
        syncedAt: "2026-07-16T14:30:00.000Z",
        issue: null,
      });

    render(<CalendarEventList date="2026-07-16" />);

    fireEvent.click(await screen.findByRole("button", { name: "Reconnect Google Calendar" }));

    await waitFor(() => expect(mocks.authenticate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.getEventsForDate).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Google Calendar needs to be reconnected.")).not.toBeInTheDocument();
    expect(screen.getByText("No events today.")).toBeInTheDocument();
  });

  it("does not call an offline empty cache a live empty day", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [],
      source: "cache",
      syncedAt: null,
      issue: "offline",
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("No cached events for this date.")).toBeInTheDocument();
    expect(screen.queryByText("No events today.")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/calendar/CalendarEventList.test.tsx
```

Expected: FAIL because the component still expects an event array and has no Refresh/status/reconnect UI.

- [ ] **Step 3: Replace CalendarEventList**

Replace `src/components/calendar/CalendarEventList.tsx` with:

```tsx
import { useCallback, useEffect, useState } from "react";
import { Calendar, RefreshCw } from "lucide-react";
import { Button } from "../ui/Button";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { googleCalendarProvider } from "../../lib/calendar/googleCalendar";
import type { CalendarDayResult } from "../../lib/calendar/calendarProvider";

export function CalendarEventList({ date }: { date: string }) {
  const [result, setResult] = useState<CalendarDayResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await googleCalendarProvider.getEventsForDate(date));
    } catch {
      setError("Couldn't load calendar events or cached data.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    setResult(null);
    void load();
  }, [load]);

  const reconnect = async () => {
    setReconnecting(true);
    setError(null);
    try {
      const connected = await googleCalendarProvider.authenticate();
      if (connected) await load();
      else setError("Google Calendar authorization did not complete.");
    } catch {
      setError("Couldn't reconnect Google Calendar. Try again.");
    } finally {
      setReconnecting(false);
    }
  };

  const events = result?.events ?? [];
  const initialLoading = loading && result === null;

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <CardTitle>
          <span className="flex items-center gap-2">
            <Calendar size={18} strokeWidth={1.5} aria-hidden="true" />
            {new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </span>
        </CardTitle>
        <Button
          variant="ghost"
          aria-label="Refresh calendar"
          disabled={loading || reconnecting}
          onClick={() => void load()}
        >
          <RefreshCw aria-hidden="true" size={14} strokeWidth={1.5} />
          {loading && result !== null ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      {result && (
        <div aria-live="polite" className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          {result.issue === "offline" && (
            <span className="rounded-full bg-warning/10 px-2 py-1 text-warning">
              Offline · showing cached events
            </span>
          )}
          {result.syncedAt && (
            <span className="text-text-tertiary">
              Last synced {new Date(result.syncedAt).toLocaleString()}
            </span>
          )}
        </div>
      )}

      {result?.issue === "auth-expired" && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-button border border-warning/40 bg-warning/5 p-3">
          <p className="text-sm text-warning">Google Calendar needs to be reconnected.</p>
          <Button
            variant="secondary"
            disabled={reconnecting}
            onClick={() => void reconnect()}
          >
            {reconnecting ? "Reconnecting…" : "Reconnect Google Calendar"}
          </Button>
        </div>
      )}

      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}

      {initialLoading ? (
        <p role="status" className="text-sm text-text-tertiary">Loading calendar…</p>
      ) : result && events.length === 0 ? (
        <p className="text-sm text-text-tertiary">
          {result.source === "network" ? "No events today." : "No cached events for this date."}
        </p>
      ) : result ? (
        <div className="space-y-2">
          {events.map((event) => (
            <div key={event.id} className="flex items-center gap-3 rounded-button border border-border p-2">
              <span className="w-20 flex-shrink-0 text-xs text-text-tertiary">
                {event.allDay
                  ? "All day"
                  : new Date(event.startTime).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
              </span>
              <span className="min-w-0 flex-1 text-sm text-text">{event.title}</span>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
```

- [ ] **Step 4: Verify and commit**

Run:

```powershell
rtk npm run test:run -- src/components/calendar/CalendarEventList.test.tsx src/lib/calendar/googleCalendar.test.ts
rtk npm run build
rtk git add src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: show truthful calendar sync status"
```

Expected: tests and build pass; only the two event-list files are committed.

### Task 4: Make configuration state consistent in Calendar, Settings, and onboarding

**Files:**
- Modify: `src/components/calendar/CalendarConnect.tsx`
- Modify: `src/components/calendar/CalendarConnect.test.tsx`
- Modify: `src/views/CalendarView.tsx`
- Modify: `src/views/CalendarView.test.tsx`
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`
- Modify: `src/components/onboarding/steps/CalendarStep.tsx`
- Create: `src/components/onboarding/steps/CalendarStep.test.tsx`

**Interfaces:**
- Consumes: synchronous `googleCalendarProvider.isConfigured()`.
- Produces: no actionable Connect control when the build lacks `VITE_GOOGLE_CLIENT_ID`; stable reconnect errors everywhere.

- [ ] **Step 1: Extend CalendarConnect tests**

In `src/components/calendar/CalendarConnect.test.tsx`, add `isConfigured: vi.fn()` to the hoisted mocks and provider mock. In `beforeEach`, add:

```ts
mocks.isConfigured.mockReturnValue(true);
```

Append:

```tsx
it("explains when Google Calendar is not configured and hides Connect", () => {
  mocks.isConfigured.mockReturnValue(false);
  render(<CalendarConnect onConnected={vi.fn()} />);

  expect(screen.getByText("Google Calendar isn't configured in this build.")).toBeInTheDocument();
  expect(screen.getByText(/VITE_GOOGLE_CLIENT_ID/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Connect Calendar" })).not.toBeInTheDocument();
  expect(mocks.authenticate).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Extend CalendarView tests**

In `src/views/CalendarView.test.tsx`, add `isConfigured: vi.fn()` to the hoisted mocks and provider mock. In `beforeEach`, add:

```ts
mocks.isConfigured.mockReturnValue(true);
```

Append:

```tsx
it("shows setup state without checking keyring auth when the build is not configured", async () => {
  mocks.isConfigured.mockReturnValue(false);
  render(<CalendarView />);

  expect(await screen.findByText("Google Calendar isn't configured in this build.")).toBeInTheDocument();
  expect(mocks.isAuthenticated).not.toHaveBeenCalled();
});
```

- [ ] **Step 3: Extend Settings tests**

In `src/views/SettingsView.test.tsx`, add `isConfigured: vi.fn()` to the hoisted mocks and provider mock. In the main `beforeEach`, add:

```ts
mocks.isConfigured.mockReturnValue(true);
```

Also add the same default in the error-handling `beforeEach`.

Append to the main Settings describe block:

```tsx
it("shows Calendar as not configured without offering a broken Connect action", async () => {
  mocks.isConfigured.mockReturnValue(false);
  renderSettings();

  expect(await screen.findByText("Not configured in this build")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Connect Calendar" })).not.toBeInTheDocument();
  expect(mocks.isAuthenticated).not.toHaveBeenCalled();
});
```

- [ ] **Step 4: Create onboarding tests**

Create `src/components/onboarding/steps/CalendarStep.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarStep } from "./CalendarStep";

const mocks = vi.hoisted(() => ({
  isConfigured: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("../../../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    isConfigured: mocks.isConfigured,
    authenticate: mocks.authenticate,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isConfigured.mockReturnValue(true);
});

describe("CalendarStep", () => {
  it("shows a skippable setup message when the build is not configured", () => {
    mocks.isConfigured.mockReturnValue(false);
    render(<CalendarStep onNext={vi.fn()} />);

    expect(screen.getByText(/Google Calendar isn't configured in this build\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Calendar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeInTheDocument();
  });

  it("renders a stable error when OAuth throws", async () => {
    mocks.authenticate.mockRejectedValue(new Error("raw OAuth detail"));
    render(<CalendarStep onNext={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));

    expect(await screen.findByText("Couldn't connect Google Calendar. You can try again or skip for now.")).toBeInTheDocument();
    expect(screen.queryByText(/raw OAuth detail/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Error:/)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 5: Run all entry-point tests and verify failures**

Run:

```powershell
rtk npm run test:run -- src/components/calendar/CalendarConnect.test.tsx src/views/CalendarView.test.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/CalendarStep.test.tsx
```

Expected: FAIL because existing components do not consume `isConfigured` and onboarding still renders raw exception text.

- [ ] **Step 6: Replace CalendarConnect**

Replace `src/components/calendar/CalendarConnect.tsx` with:

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";
import { googleCalendarProvider } from "../../lib/calendar/googleCalendar";

export function CalendarConnect({ onConnected }: { onConnected: () => void }) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = googleCalendarProvider.isConfigured();

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const success = await googleCalendarProvider.authenticate();
      if (success) onConnected();
      else setError("Authorization did not complete. Please try again.");
    } catch {
      setError("Couldn't connect Google Calendar. Try again.");
    } finally {
      setConnecting(false);
    }
  };

  if (!configured) {
    return (
      <div className="mx-auto max-w-md text-center">
        <h2 className="mb-2 font-serif text-2xl text-text">
          Google Calendar isn't configured in this build.
        </h2>
        <p className="text-sm text-text-secondary">
          Add the public desktop OAuth client ID as VITE_GOOGLE_CLIENT_ID, then rebuild Aria.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md text-center">
      <h2 className="mb-2 font-serif text-2xl text-text">Connect Google Calendar</h2>
      <p className="mb-6 text-sm text-text-secondary">
        See your schedule alongside your tasks. Aria reads your primary calendar and never writes events.
      </p>
      {error && <p role="alert" className="mb-4 text-sm text-warning">{error}</p>}
      <Button onClick={() => void handleConnect()} disabled={connecting}>
        {connecting ? "Connecting…" : "Connect Calendar"}
      </Button>
    </div>
  );
}
```

- [ ] **Step 7: Make CalendarView configuration-aware**

In `src/views/CalendarView.tsx`, change the status type to:

```ts
const [status, setStatus] = useState<
  "loading" | "connected" | "disconnected" | "not-configured" | "error"
>("loading");
```

Replace `checkConnection` with:

```ts
const checkConnection = useCallback(async () => {
  setStatus("loading");
  if (!googleCalendarProvider.isConfigured()) {
    setStatus("not-configured");
    return;
  }
  try {
    setStatus(await googleCalendarProvider.isAuthenticated() ? "connected" : "disconnected");
  } catch {
    setStatus("error");
  }
}, []);
```

Change the disconnected branch to cover both non-connected states:

```tsx
if (status === "disconnected" || status === "not-configured") {
  return <CalendarConnect onConnected={() => setStatus("connected")} />;
}
```

Do not change the connected date picker or event list.

- [ ] **Step 8: Make Settings configuration-aware**

In `src/views/SettingsView.tsx`, add inside `SettingsView`, immediately after context hooks:

```ts
const calendarConfigured = googleCalendarProvider.isConfigured();
```

In `loadSettings`, replace the authentication assignment with:

```ts
setCalendarConnected(
  calendarConfigured && await googleCalendarProvider.isAuthenticated(),
);
```

Change the `useCallback` dependency list from `[]` to:

```ts
[calendarConfigured]
```

Replace only the action side of the Calendar settings row with:

```tsx
{!calendarConfigured ? (
  <span className="text-sm text-text-tertiary">Not configured in this build</span>
) : calendarConnected ? (
  <div className="flex flex-wrap items-center gap-3">
    <span className="text-sm text-success">Connected (read-only)</span>
    <Button variant="ghost" onClick={handleCalendarDisconnect}>Disconnect</Button>
  </div>
) : (
  <Button
    variant="secondary"
    onClick={async () => {
      setSettingsActionError(null);
      try {
        const success = await googleCalendarProvider.authenticate();
        if (success) setCalendarConnected(true);
        else setSettingsActionError("Google Calendar authorization did not complete.");
      } catch {
        setSettingsActionError("Couldn't connect Google Calendar.");
      }
    }}
  >
    Connect Calendar
  </Button>
)}
```

Do not change other Settings sections or handlers.

- [ ] **Step 9: Replace CalendarStep**

Replace `src/components/onboarding/steps/CalendarStep.tsx` with:

```tsx
import { useState } from "react";
import { Calendar, Check } from "lucide-react";
import { Button } from "../../ui/Button";
import { googleCalendarProvider } from "../../../lib/calendar/googleCalendar";

interface CalendarStepProps {
  onNext: () => void;
}

export function CalendarStep({ onNext }: CalendarStepProps) {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = googleCalendarProvider.isConfigured();

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const success = await googleCalendarProvider.authenticate();
      if (success) setConnected(true);
      else setError("Authorization did not complete. You can try again or skip for now.");
    } catch {
      setError("Couldn't connect Google Calendar. You can try again or skip for now.");
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="text-center">
      <Calendar size={32} strokeWidth={1.5} className="mx-auto mb-4 text-accent" />
      <h2 className="mb-2 font-serif text-2xl text-text">Connect Google Calendar</h2>
      {configured ? (
        <p className="mb-6 text-sm text-text-secondary">
          See your schedule alongside your tasks. Aria uses read-only access to your primary calendar.
        </p>
      ) : (
        <p className="mb-6 text-sm text-text-secondary">
          Google Calendar isn't configured in this build. You can skip and connect later after setup.
        </p>
      )}

      {connected ? (
        <div className="mb-6 flex items-center justify-center gap-2 text-success">
          <Check size={18} strokeWidth={2} /> Calendar connected!
        </div>
      ) : error ? (
        <p role="alert" className="mb-4 text-sm text-warning">{error}</p>
      ) : null}

      <div className="flex justify-center gap-2">
        <Button variant="ghost" onClick={onNext}>Skip for now</Button>
        {configured && !connected && (
          <Button onClick={() => void handleConnect()} disabled={connecting}>
            {connecting ? "Connecting…" : "Connect Calendar"}
          </Button>
        )}
        {connected && <Button onClick={onNext}>Continue</Button>}
      </div>
    </div>
  );
}
```

- [ ] **Step 10: Verify all entry points and commit**

Run:

```powershell
rtk npm run test:run -- src/components/calendar/CalendarConnect.test.tsx src/views/CalendarView.test.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/CalendarStep.test.tsx
rtk npm run build
rtk git add src/components/calendar/CalendarConnect.tsx src/components/calendar/CalendarConnect.test.tsx src/views/CalendarView.tsx src/views/CalendarView.test.tsx src/views/SettingsView.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/CalendarStep.tsx src/components/onboarding/steps/CalendarStep.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: clarify calendar configuration states"
```

Expected: all tests and build pass. The commit contains exactly the eight listed files.

### Task 5: Document safe Google Calendar setup

**Files:**
- Create: `.env.example`
- Modify: `.gitignore`
- Create: `docs/google-calendar-setup.md`

**Interfaces:**
- Consumes: `VITE_GOOGLE_CLIENT_ID` and the existing desktop PKCE flow.
- Produces: reproducible setup without a client secret.

- [ ] **Step 1: Add safe environment files**

Create `.env.example`:

```dotenv
# Public Google OAuth 2.0 Desktop app client ID. Never add a client secret.
VITE_GOOGLE_CLIENT_ID=replace-with-desktop-client-id.apps.googleusercontent.com
```

Append to `.gitignore`:

```gitignore
.env.local
.env.*.local
```

Keep the existing `.env` ignore. Do not add `.env.example` to `.gitignore`.

- [ ] **Step 2: Create the setup guide**

Create `docs/google-calendar-setup.md` with:

```markdown
# Google Calendar setup

Aria can connect to the primary calendar of a Google account, including a Gmail account. The integration is read-only: it can list events but cannot create, edit, or delete them.

## 1. Create Google Cloud configuration

1. Open Google Cloud Console and create or select a project.
2. Open **APIs & Services → Library**.
3. Enable **Google Calendar API**.
4. Open **APIs & Services → OAuth consent screen**.
5. Configure the app name and support email.
6. During development, use **Testing** status and add every Google account that will connect as a test user.
7. Add only the read-only Google Calendar scope used by Aria.

## 2. Create the correct OAuth client

1. Open **APIs & Services → Credentials**.
2. Select **Create credentials → OAuth client ID**.
3. Choose **Desktop app** as the application type.
4. Copy the generated client ID. It ends in `.apps.googleusercontent.com`.
5. Do not create, copy, or configure a client secret in Aria. Desktop PKCE does not use one.

Aria starts a temporary loopback listener on `127.0.0.1` and supplies the exact callback URI during authorization. Do not configure a fixed web callback or use a Web application OAuth client.

## 3. Configure the local build

From the repository root, copy `.env.example` to `.env.local` and replace the example value:

```dotenv
VITE_GOOGLE_CLIENT_ID=your-desktop-client-id.apps.googleusercontent.com
```

`.env.local` is ignored by Git. The client ID is public build configuration, but keeping machine-specific values out of commits prevents accidental environment coupling. Never put tokens or a client secret in this file.

Start the desktop app:

```powershell
rtk npm run tauri -- dev
```

Open Calendar, Settings, or the onboarding Calendar step and select **Connect Calendar**. Complete Google authorization in the browser. Aria stores the refresh token in the operating-system credential store, not in SQLite or localStorage.

## 4. Verify the connection

1. Calendar shows **Last synced** after a successful request, including an empty day.
2. Select **Refresh** to request the selected local date again.
3. Disconnect the network and refresh. Aria labels cached data **Offline · showing cached events**.
4. Revoke the app under the Google account’s third-party access settings, then refresh. Aria shows **Google Calendar needs to be reconnected**.
5. Select **Reconnect Google Calendar** and complete authorization again.

## Security and product limits

- Provider: Google Calendar only.
- Calendar: the connected account’s primary calendar only.
- Permission: read-only.
- Event limit: 50 events for the selected local date.
- Refresh token: operating-system credential store.
- Event cache and last successful per-day sync time: local SQLite database.
- Calendar writes, CalDAV, Outlook, multi-calendar selection, and background sync are outside the current scope.
```

- [ ] **Step 3: Verify secret hygiene and documentation**

Run:

```powershell
rtk grep "VITE_GOOGLE_CLIENT_ID" .env.example docs\google-calendar-setup.md src\lib\calendar\googleAuth.ts
rtk grep "client_secret" .env.example docs\google-calendar-setup.md src
rtk git status --short
```

Expected:

- The first grep shows the variable in the example, guide, and auth implementation.
- The second grep may show test assertions that verify `client_secret` is absent from requests; it must not show an actual secret or configured secret field.
- `.env.local` is not present in status if the developer created it.
- `.env.example` and `docs/google-calendar-setup.md` are untracked before staging.

- [ ] **Step 4: Commit documentation**

Run:

```powershell
rtk git add .env.example .gitignore docs/google-calendar-setup.md
rtk git diff --cached --check
rtk git commit -m "docs: add Google Calendar setup guide"
```

Expected: one documentation/configuration commit with exactly three paths.

### Task 6: Verify Plan 6 end to end

**Files:**
- Verify only. Make no empty commit.

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: automated and live OAuth evidence for truthful read-only sync.

- [ ] **Step 1: Run focused Rust and TypeScript tests**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
rtk npm run test:run -- src/db/repositories/calendar_events.test.ts src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/CalendarView.test.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/CalendarStep.test.tsx
```

Expected: every command exits 0. Migration output includes the version-9 test; all listed Vitest files pass.

- [ ] **Step 2: Run production checks**

Run:

```powershell
rtk npm run build
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run check:motion
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: every command exits 0 and the three design checkers print passing summaries.

- [ ] **Step 3: Verify the unconfigured build state**

Ensure `.env.local` is absent or temporarily move it outside the repository using File Explorer; do not delete a user-owned file. Run:

```powershell
rtk npm run tauri -- dev
```

Expected manual result:

```text
[ ] Calendar explains that Google Calendar is not configured and shows no Connect button.
[ ] Settings says Not configured in this build and shows no Connect button.
[ ] Onboarding explains the missing configuration, remains skippable, and shows no Connect button.
[ ] No raw exception, blank screen, or false Connected state appears.
```

Stop the dev process.

- [ ] **Step 4: Verify live OAuth with a configured test account**

Restore or create `.env.local` using the desktop client ID from the setup guide. Ensure the Google account is listed as an OAuth test user when the consent screen is in Testing status. Run:

```powershell
rtk npm run tauri -- dev
```

Complete this exact checklist:

```text
[ ] Connect Calendar opens the system browser and returns to Aria after consent.
[ ] The browser callback uses 127.0.0.1 and completes without asking for a client secret.
[ ] Calendar displays events from the connected Google account’s primary calendar only.
[ ] All-day events say All day; timed events use the operating-system locale.
[ ] Calendar shows Last synced after live data loads.
[ ] A live date with no events says No events today and still shows Last synced.
[ ] Refresh performs another request and remains disabled while refreshing.
[ ] Settings says Connected (read-only).
[ ] Disconnect removes the connection and does not delete cached events.
```

- [ ] **Step 5: Verify cached/offline and expired-auth states**

While the app is running:

```text
[ ] Visit a date with at least one event and note its Last synced value.
[ ] Disable the network, select Refresh, and verify Offline · showing cached events appears.
[ ] Cached events remain visible and Last synced does not advance.
[ ] Select a date never loaded before while offline and verify No cached events for this date, not No events today.
[ ] Restore the network.
[ ] Revoke Aria’s Google access in the Google account, then select Refresh.
[ ] Verify Google Calendar needs to be reconnected appears even if cached events remain visible.
[ ] Select Reconnect Google Calendar and complete OAuth; the warning clears after a successful live refresh.
```

Stop the dev process after verification.

- [ ] **Step 6: Inspect final repository state**

Run:

```powershell
rtk git diff --check
rtk git status --short
rtk git log -n 6 --oneline
```

Expected: no whitespace errors; `.env.local` is absent from status; unrelated pre-existing dirty entries remain; recent history shows the five Plan-6 commits. Do not make an empty verification commit.
