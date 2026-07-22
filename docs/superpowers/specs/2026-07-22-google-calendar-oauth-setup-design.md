# Google Calendar OAuth setup — design

## Problem

Google Calendar integration (PKCE loopback OAuth in `src-tauri/src/oauth.rs`, refresh
token in OS keychain via `keyring`, read-only sync in `src/lib/calendar/`) was fully
built in an earlier plan series but was never wired to a real Google OAuth client.
`CalendarConnect` renders "isn't configured in this build" because
`VITE_GOOGLE_CLIENT_ID` is unset — no `.env` exists in the repo.

## Options considered

1. **Register own Google Cloud OAuth client (Desktop app type), set env var.** Free,
   no code changes — existing PKCE flow already matches the Desktop app client
   requirements (no client secret). Direct device-to-Google, no third party sees
   calendar data.
2. Same as (1) plus swap hand-rolled OAuth/HTTP (`oauth.rs`) for the `oauth2` and
   `google-calendar3` crates. Code-quality improvement, not required for
   functionality — deferred, not requested.
3. Route through a third-party hosted proxy (e.g. Nylas) already registered with
   Google. Skips Google Cloud Console but puts a vendor between the app and the
   user's calendar. Rejected — conflicts with Aria's read-only, no-third-party
   trust posture stated in `CalendarConnect` copy ("Aria reads your primary
   calendar and never writes events").

## Decision

Option 1. No code changes. Config only:

- `.env` (gitignored) gets `VITE_GOOGLE_CLIENT_ID=<desktop OAuth client id>`.
- `.env.example` added, checked into git, documents the variable with a placeholder
  so the requirement isn't a mystery to the next person setting up the repo.

## Verification

Manual only — real OAuth can't be unit tested. Existing mocked tests
(`googleAuth.test.ts`, `googleCalendar.test.ts`, `oauth.rs` unit tests) already
cover the logic and are unaffected.

1. `npm run tauri dev`, open Settings or onboarding Calendar step.
2. Click Connect Calendar — browser opens Google consent screen.
3. Approve — loopback server on `127.0.0.1:<port>/callback` receives the code,
   exchanges it, stores refresh token in OS keychain.
4. Calendar events for today render on Home/Calendar view.
5. Disconnect clears the keychain entry; reconnect works again.
