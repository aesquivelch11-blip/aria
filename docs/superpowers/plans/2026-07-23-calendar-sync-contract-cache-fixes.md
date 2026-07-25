# Calendar Sync Contract and Cache Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Google Calendar reads and writes preserve the Rust/TypeScript contract, local timezone, stable event identity, retry behavior, and exact range-cache semantics.

**Architecture:** Keep Google HTTP and OAuth in Rust, but model the Rust JSON wire shape explicitly in src/lib/calendar/googleCalendar.ts before mapping it to the renderer CalendarEvent. Keep local SQLite IDs separate from Google IDs, and make all range cache replacement/deletion use the same timed/all-day overlap predicate. The existing local-first service remains the owner of persistence-before-network ordering.

**Tech Stack:** Tauri v2/Rust, reqwest, SQLite, React 18, TypeScript, Vitest, Testing Library.

## Global Constraints

- Do not add a dependency.
- Keep renderer-supplied clientId and clientSecret on every Google command.
- Timed entries are local wall-clock values paired with the browser timezone; all-day entries use inclusive startDate and exclusive endDate with no UTC conversion.
- A local row may have both a numeric SQLite id and a stable Google event ID; never use one as the other.
- A failed/partial remote fetch must not delete cache rows or mark coverage complete.
- 403 maps to auth-expired only for authError, invalidCredentials, or insufficientPermissions; quota/rate-limit/policy errors remain request-failed.
- Run every command from C:\Users\aesqu\projects\Life-tracker and prefix commands with rtk.

---

### Task 1: Lock the Rust Google wire contract

Files:
- Modify: src-tauri/src/oauth.rs
- Test: Rust unit tests in src-tauri/src/oauth.rs

Interfaces:
- Produces Rust JSON with kind: "success" and an optional event object.
- Produces Google item fields serialized as description, conferenceData, htmlLink, and recurringEventId.
- Accepts timeZone on create/update event requests.

- [ ] Step 1: Add failing Rust tests for the exact wire shape and timezone.

Add these tests to the existing test module:

    #[test]
    fn mutation_success_serializes_event_field() {
        let result = GoogleCalendarMutationResult::Success {
            event: Some(make_item("g-1", "Event")),
        };
        let json = serde_json::to_value(result).unwrap();
        assert_eq!(json["kind"], "success");
        assert_eq!(json["event"]["id"], "g-1");
    }

    #[test]
    fn timed_resource_uses_requested_timezone() {
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "Local meeting".into(),
            notes: String::new(),
            start_date: "2026-07-23".into(),
            end_date: "2026-07-23".into(),
            start_time: "10:00".into(),
            end_time: "11:00".into(),
            time_zone: "America/New_York".into(),
            all_day: false,
            attendees: vec![],
            add_meet: false,
        };
        let body = event_resource(&input);
        assert_eq!(body["start"]["dateTime"], "2026-07-23T10:00:00");
        assert_eq!(body["start"]["timeZone"], "America/New_York");
    }

    #[test]
    fn quota_403_is_not_auth_expired() {
        let body = r#"{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}"#;
        assert_eq!(parse_error_reason(body).as_deref(), Some("rateLimitExceeded"));
        assert!(!reason_is_auth_expired("rateLimitExceeded"));
    }

Add this pure helper signature for the test:

    fn reason_is_auth_expired(reason: &str) -> bool;

- [ ] Step 2: Run the focused Rust tests and verify they fail for the intended reasons.

Run:

    rtk cargo test --manifest-path src-tauri\Cargo.toml oauth::tests::mutation_success_serializes_event_field
    rtk cargo test --manifest-path src-tauri\Cargo.toml oauth::tests::timed_resource_uses_requested_timezone
    rtk cargo test --manifest-path src-tauri\Cargo.toml oauth::tests::quota_403_is_not_auth_expired

Expected: compilation fails because time_zone and reason_is_auth_expired do not exist, or assertions fail because the resource hard-codes UTC.

- [ ] Step 3: Add time_zone to Rust event inputs and request structs.

In GoogleCalendarEventInput, GoogleCalendarCreateRequest, and GoogleCalendarUpdateRequest, add:

    pub time_zone: String,

Because each request has serde rename_all = "camelCase", the renderer field is timeZone. Copy request.time_zone when constructing GoogleCalendarEventInput inside create/update commands.

For timed events, event_resource must emit:

    "start": {
        "dateTime": format!("{}T{}:00", request.start_date, request.start_time),
        "timeZone": request.time_zone,
    }

Use the same timezone for end. For all-day events send only date for start and end; do not add a fake UTC conversion.

- [ ] Step 4: Add precise 403 classification without changing the public result shape.

Implement:

    fn reason_is_auth_expired(reason: &str) -> bool {
        matches!(
            reason,
            "authError" | "invalidCredentials" | "insufficientPermissions"
        )
    }

In fetch_all_pages, read the response body before returning an error. Return an internal error containing status, reason, and message. Classify as auth-expired only when status is 401 or reason_is_auth_expired(reason) is true. A 403 with rateLimitExceeded, dailyLimitExceeded, or forbidden must become GoogleCalendarEventsResult::RequestFailed { status }.

Keep mutation error classification using the same helper. Do not classify every 403 as auth-expired.

- [ ] Step 5: Use the requested page size.

Change the range query maxResults value from 50 to 2500. Pagination must still follow nextPageToken until no token remains.

- [ ] Step 6: Run Rust formatting and all Rust tests.

    rtk cargo fmt --manifest-path src-tauri\Cargo.toml -- --check
    rtk cargo test --manifest-path src-tauri\Cargo.toml

Expected: format check passes and all Rust tests pass.

- [ ] Step 7: Commit the Rust boundary fix.

    rtk git add src-tauri\src\oauth.rs
    rtk git commit -m "fix: align Google Calendar wire contract and timezone"

---

### Task 2: Map Rust wire data into renderer events

Files:
- Modify: src/lib/calendar/googleCalendar.ts
- Modify: src/lib/calendar/googleCalendar.test.ts

Interfaces:
- CalendarEvent gains googleEventId?: string | null.
- GoogleCalendarEventInput gains timeZone: string.
- Raw Tauri responses are represented separately from renderer events.

- [ ] Step 1: Add failing transport tests using the actual Rust JSON field names.

Mock invoke with a Rust-shaped payload:

    const rustEvent = {
      id: "g-1",
      summary: "Planning",
      description: "Agenda",
      start: { dateTime: "2026-07-23T10:00:00-04:00" },
      end: { dateTime: "2026-07-23T11:00:00-04:00" },
      attendees: [{ email: "a@example.com" }],
      conferenceData: { entryPoints: [{ uri: "https://meet.google.com/abc" }] },
      htmlLink: "https://calendar.google.com/event?eid=g-1",
    };

    vi.mocked(invoke).mockResolvedValueOnce({
      kind: "success",
      event: rustEvent,
    });

Call createGoogleCalendarEvent with a timeZone field and assert:

    expect(result).toEqual(expect.objectContaining({ kind: "success" }));
    if (result.kind === "success") {
      expect(result.data.notes).toBe("Agenda");
      expect(result.data.meetUrl).toBe("https://meet.google.com/abc");
      expect(result.data.googleLink).toContain("calendar.google.com");
      expect(result.data.startTime).toBe("2026-07-23T14:00:00.000Z");
    }
    expect(invoke).toHaveBeenCalledWith(
      "create_google_calendar_event",
      expect.objectContaining({
        request: expect.objectContaining({ timeZone: "America/New_York" }),
      }),
    );

Add a test that a success without event becomes request-failed with a non-empty message for create/update. Add tests proving auth-expired and request-failed are preserved.

- [ ] Step 2: Run the transport tests and verify the current mapper fails.

    rtk vitest run src/lib/calendar/googleCalendar.test.ts

Expected: the new test fails because current code reads data and expects notes/meetUrl directly from the Rust item.

- [ ] Step 3: Define raw wire types and map them explicitly.

Use these raw types:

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

    interface GoogleCalendarMutationResultWire {
      kind: "success" | "auth-expired" | "request-failed";
      event?: GoogleCalendarItemWire;
      status?: number | null;
      reason?: string | null;
      message?: string;
    }

Map description to notes, htmlLink to googleLink, and the first video/Google Meet entry point to meetUrl. Normalize timed values with new Date(value).toISOString(); keep all-day date strings unchanged. Set googleEventId: item.id on remote events.

- [ ] Step 4: Send the browser timezone on create/update.

Add timeZone: string to GoogleCalendarEventInput. In createGoogleCalendarEvent and updateGoogleCalendarEvent, include timeZone in the Tauri request. Do not convert local form times to UTC before Rust sends them; Rust sends the wall-clock value with that timezone.

- [ ] Step 5: Use the same mapper for network, mutation, and cache results.

Remove duplicate field mappings that omit notes, attendees, Meet URLs, or links. If a Rust success mutation has no event, return:

    {
      kind: "request-failed",
      status: null,
      reason: "missing-event",
      message: "Google Calendar returned success without an event.",
    }

- [ ] Step 6: Run transport tests and TypeScript.

    rtk vitest run src/lib/calendar/googleCalendar.test.ts
    rtk tsc --noEmit

Expected: all transport tests pass and TypeScript reports no errors.

- [ ] Step 7: Commit the transport fix.

    rtk git add src/lib/calendar/googleCalendar.ts src/lib/calendar/googleCalendar.test.ts
    rtk git commit -m "fix: map Google Calendar wire responses explicitly"

---

### Task 3: Preserve Google IDs and retry data in the local-first service

Files:
- Modify: src/lib/calendar/googleCalendar.ts
- Modify: src/lib/calendar/calendarService.ts
- Modify: src/lib/calendar/calendarService.test.ts

Interfaces:
- Local events retain id as the SQLite-row identifier and expose googleEventId separately.
- retryCalendarEntry uses the persisted CalendarEntry row as the source of truth.
- Form data remains unchanged.

- [ ] Step 1: Add failing tests for stable identity and retry payloads.

Add a local-event assertion:

    expect(localEvent.id).toBe("7");
    expect(localEvent.googleEventId).toBe("aria7f00abcdef1234567890abcdef12");

Add a retry assertion:

    await retryCalendarEntry(localEvent);
    expect(createGoogleCalendarEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        googleEventId: "aria7f00abcdef1234567890abcdef12",
        startDate: "2026-07-23",
        startTime: "10:00",
        endTime: "11:00",
        timeZone: expect.any(String),
      }),
    );

Add a deleting-row test proving deleteGoogleCalendarEvent receives event.googleEventId, not event.id. Add a successful-create test proving result.data.id is stored and returned.

- [ ] Step 2: Run the service tests and verify retry fails.

    rtk vitest run src/lib/calendar/calendarService.test.ts

Expected: retry currently passes the numeric event.id and loses the original local times.

- [ ] Step 3: Add googleEventId to CalendarEvent and populate it.

In googleCalendar.ts add googleEventId?: string | null. In entryToCalendarEvent set googleEventId to entry.google_event_id. In mapGoogleItemToEvent set googleEventId to item.id.

- [ ] Step 4: Build retry input from the database row.

Add this helper in calendarService.ts:

    function nextLocalDateKey(dateKey: string): string {
      const [year, month, day] = dateKey.split("-").map(Number);
      return formatLocalDateKey(
        addLocalDays(new Date(year, month - 1, day, 12), 1),
      );
    }

    function entryToGoogleInput(entry: CalendarEntry): GoogleCalendarEventInput {
      if (entry.all_day === 1) {
        const endDate = entry.end_date_key ?? nextLocalDateKey(entry.date_key);
        return {
          googleEventId: entry.google_event_id ?? undefined,
          title: entry.title,
          notes: entry.notes,
          startDate: entry.date_key,
          endDate,
          startTime: "00:00",
          endTime: "00:00",
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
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
        notes: entry.notes,
        startDate: start.date,
        endDate: end.date,
        startTime: start.time,
        endTime: end.time,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        allDay: false,
        attendees: JSON.parse(entry.attendees_json || "[]"),
        addMeet: entry.meet_requested === 1,
      };
    }

Import utcIsoToLocalFields, addLocalDays, and formatLocalDateKey. Add nextLocalDateKey using the existing local-date helpers. In retryCalendarEntry, load the row by Number(event.id), and return undefined without a network call if the row does not exist. Also use nextLocalDateKey in entryToCalendarEvent when entry.end_date_key is null so a one-day all-day local event remains visible.

    Update formDataToEventInput and the manual GoogleCalendarEventInput object in updateCalendarEntry so both create and edit requests include:

        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,

Update the create/edit service test fixtures to include the same field. All-day requests still carry the timezone field for a uniform transport shape, but Rust ignores it for date-only start/end values.

- [ ] Step 5: Use googleEventId for all remote mutations.

Use this target selection everywhere:

    const googleId = entry.google_event_id ?? event.googleEventId ?? null;

Never pass a numeric SQLite ID to a Google command. When deletion fails, keep sync_status: "deleting" and set sync_error to the returned message so retry explains the failure.

- [ ] Step 6: Run service tests and TypeScript.

    rtk vitest run src/lib/calendar/calendarService.test.ts
    rtk tsc --noEmit

Expected: all service tests pass and TypeScript reports no errors.

- [ ] Step 7: Commit the service identity fix.

    rtk git add src/lib/calendar/googleCalendar.ts src/lib/calendar/calendarService.ts src/lib/calendar/calendarService.test.ts
    rtk git commit -m "fix: preserve Google IDs across local calendar retries"

---

### Task 4: Make range cache replacement and date helpers correct

Files:
- Modify: src/db/repositories/calendar_events.ts
- Modify: src/db/repositories/calendar_events.test.ts
- Modify: src/db/repositories/calendar_events.transaction.test.ts
- Modify: src/lib/calendar/googleCalendar.ts
- Modify: src/lib/dateTime.ts
- Modify: src/lib/dateTime.test.ts

Interfaces:
- replaceCacheForRange removes rows using the same overlap predicate as reads.
- fetchAndCacheEventsForDate delegates to the range path.
- Missing all-day endDate means exactly one local day.

- [ ] Step 1: Add failing cache tests for cross-boundary deletion.

Assert replaceCacheForRange executes a delete containing:

    (all_day = 0 AND start_time < $2 AND end_time > $1)

and passes timeMin, timeMax, startDateKey, and endDateKey. Add a transaction test proving delete, insert, and coverage upsert share one withTransaction database handle.

- [ ] Step 2: Add failing date helper tests.

Add:

    expect(eventIntersectsDate({
      id: "1",
      title: "One day",
      startTime: "2026-07-23",
      endTime: "2026-07-24",
      allDay: true,
      startDate: "2026-07-23",
      endDate: null,
    }, "2026-07-23")).toBe(true);

    expect(eventIntersectsDate({
      id: "2",
      title: "Offset event",
      startTime: "2026-07-23T23:00:00-04:00",
      endTime: "2026-07-24T01:00:00-04:00",
      allDay: false,
    }, "2026-07-24")).toBe(true);

- [ ] Step 3: Run focused tests and verify current implementation fails.

    rtk vitest run src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/dateTime.test.ts

Expected: cache deletion is date-only and a missing all-day end returns false.

- [ ] Step 4: Replace date-only cache deletion with the overlap predicate.

Change replaceCacheForRange deletion to:

    DELETE FROM calendar_events_cache
    WHERE (all_day = 0 AND start_time < $2 AND end_time > $1)
       OR (all_day = 1 AND date_key < $4 AND COALESCE(end_date_key, date_key) > $3)

Extend the replaceCacheForRange range argument with timeMin and timeMax and pass [timeMin, timeMax, startDateKey, endDateKey]. Update every caller and test.

- [ ] Step 5: Use one mapping/cache path for date and range loads.

Make fetchAndCacheEventsForDate construct a one-day CalendarRange and call fetchAndCacheEventsForRange. Return the range result as the legacy CalendarDayResult; if the range result has issue request-failed, map that one legacy issue to offline because CalendarDayResult predates the request-failed union. Remove the separate date-specific network mapper and replaceCacheForDate call so Home receives notes, attendees, Meet, and links from the same path.

- [ ] Step 6: Normalize all-day and timed values.

In eventIntersectsDate, when an all-day event has no endDate, use the next local date after startDate. Keep date-string comparisons for all-day events. Normalize timed Google values with new Date(value).toISOString() before storing or comparing. Never lexically compare offset-bearing date strings.

- [ ] Step 7: Run focused tests and TypeScript.

    rtk vitest run src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/dateTime.test.ts src/lib/calendar/googleCalendar.test.ts
    rtk tsc --noEmit

Expected: all listed tests pass and TypeScript reports no errors.

- [ ] Step 8: Commit cache/date correctness.

    rtk git add src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts src/lib/calendar/googleCalendar.ts src/lib/dateTime.ts src/lib/dateTime.test.ts
    rtk git commit -m "fix: make calendar range cache and date overlap exact"

---

### Task 5: Run Plan 1 acceptance gates

- [ ] Step 1: Run all Calendar-focused tests.

    rtk vitest run src/lib/calendar/googleCalendar.test.ts src/lib/calendar/calendarService.test.ts src/lib/dateTime.test.ts src/db/repositories/calendar_events.test.ts src/db/repositories/calendar_events.transaction.test.ts

Expected: every listed test passes.

- [ ] Step 2: Run TypeScript and Rust gates.

    rtk tsc --noEmit
    rtk cargo fmt --manifest-path src-tauri\Cargo.toml -- --check
    rtk cargo test --manifest-path src-tauri\Cargo.toml

Expected: TypeScript has no errors, Rust formatting is clean, and Rust tests pass.

- [ ] Step 3: Confirm the wire fixture manually through tests.

The passing test output must show:

    notes = "Agenda"
    meetUrl = "https://meet.google.com/abc"
    googleLink contains "calendar.google.com"
    startTime = "2026-07-23T14:00:00.000Z"

If any field is undefined, stop and fix Task 2 before starting the UI plan.
