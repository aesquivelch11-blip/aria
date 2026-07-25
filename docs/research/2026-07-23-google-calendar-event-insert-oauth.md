# Google Calendar event creation from a desktop OAuth app

**Date:** 2026-07-23  
**Scope:** Google-owned Calendar API and Google Identity documentation only.

## Findings

- Create with [`events.insert`](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert): `POST /calendar/v3/calendars/{calendarId}/events`, an Event resource body, and an OAuth bearer token. A successful request returns the created Event resource, including its server-assigned `id` and (when available) `htmlLink`.
- `calendarId` selects the destination calendar. Use the returned/selected calendar's actual ID for a specific calendar; the documented `primary` value targets the authenticated user's primary calendar. It is not a generic alias for another account or a locally stored calendar row. [Calendar identifiers](https://developers.google.com/workspace/calendar/api/concepts/events-calendars#calendar_id)
- For a desktop app that creates normal events, request the least broad applicable scope: `https://www.googleapis.com/auth/calendar.events` (view and edit events on calendars the user can access). `calendar` is broader. `calendar.app.created` and `calendar.events.owned` are narrower alternatives only when their ownership restrictions match the product behavior. [Calendar scopes](https://developers.google.com/identity/protocols/oauth2/scopes#calendar)
- Use Google's installed-app OAuth flow with the system browser and a loopback redirect on `127.0.0.1`; do not embed a browser or use the retired out-of-band flow. Request offline access if later writes must work after the first access token expires. [OAuth for installed apps](https://developers.google.com/identity/protocols/oauth2/native-app)
- Persist the refresh token securely and refresh an expired access token at Google's token endpoint using `grant_type=refresh_token`. A refresh response can omit a new refresh token, so retain the old one unless Google explicitly supplies a replacement. If refresh returns `invalid_grant`, the user must authorize again. [Refreshing an access token](https://developers.google.com/identity/protocols/oauth2/web-server#offline)
- Treat the Calendar API's structured error `reason` as meaningful. In particular, `401 invalidCredentials` indicates invalid/expired authentication, while `403 rateLimitExceeded`, `userRateLimitExceeded`, or `calendarUsageLimitsExceeded` are quota/usage failures—not a reason to discard credentials. Apply the documented exponential backoff to retryable rate-limit errors. [Calendar API errors](https://developers.google.com/workspace/calendar/api/guides/errors)
- Do not regard a local write as proof of remote sync. Store the returned Google event `id`, then verify with [`events.get`](https://developers.google.com/workspace/calendar/api/v3/reference/events/get) using the same `calendarId` and event ID. The returned event (or its `htmlLink`) is the authoritative confirmation of the destination calendar.

## Minimal diagnostic sequence

1. Record the target `calendarId`, granted scopes, and HTTP status/error reason (never tokens).
2. On insert success, persist the returned Google event ID separately from any local database ID.
3. Issue `events.get(targetCalendarId, returnedEventId)`. A successful read proves the event exists in that Google calendar; a failure isolates calendar selection, token/scope, or write-path handling.

## Source set

- [Events: insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)
- [Events: get](https://developers.google.com/workspace/calendar/api/v3/reference/events/get)
- [Calendar API errors](https://developers.google.com/workspace/calendar/api/guides/errors)
- [OAuth 2.0 for installed applications](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Using OAuth 2.0 for web server applications: refresh tokens](https://developers.google.com/identity/protocols/oauth2/web-server#offline)
