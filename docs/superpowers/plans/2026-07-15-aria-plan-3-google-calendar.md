# Plan 3 — Aria Google Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace manual Google authorization with a protected desktop flow and make Calendar timezone-correct, cache-safe, failure-aware, and accurate for all-day events.

**Architecture:** Rust owns the loopback listener, PKCE verifier, state validation, and browser launch; TypeScript exchanges the returned authorization code and keeps the refresh token in the existing OS keyring. Calendar fetches use local-day UTC bounds, replace only one cached day inside a transaction, and preserve an explicit `allDay` value through storage and rendering.

**Tech Stack:** Tauri 2 commands, Rust TCP listener, OAuth 2.0 Authorization Code + PKCE, React, TypeScript, Vitest, SQLite migrations, Google Calendar API.

---

## Execution order, references, and safety

- This is **Plan 3 of 6**. Execute it after Plans 1 and 2.
- Required prerequisites: `src/lib/dateTime.ts`, migration version 6, and foreign-key initialization in `src/db/index.ts`.
- Work from `C:\Users\aesqu\projects\Life-tracker` and obey `GUARDRAILS.md`.
- Prefix every command with `rtk`. Stop if `rtk` is unavailable.
- Preserve pre-existing changes; never reset or stage unrelated files.
- Use a Google OAuth client whose application type is **Desktop app**. Keep only `VITE_GOOGLE_CLIENT_ID`; remove `VITE_GOOGLE_CLIENT_SECRET` from code and local configuration.
- Reference: `https://developers.google.com/identity/protocols/oauth2/native-app`. The manual copy/paste flow is unsupported. Windows desktop apps may use a loopback IP listener; PKCE is strongly recommended.
- Never print authorization codes, PKCE verifiers, access tokens, or refresh tokens.

### Task 1: Add local-day API bounds

**Files:**
- Modify: `src/lib/dateTime.ts`
- Modify: `src/lib/dateTime.test.ts`

- [ ] **Step 1: Verify prerequisites**

```powershell
rtk grep 'formatLocalDateKey' src/lib/dateTime.ts
rtk grep 'version: 6' src-tauri/src/migrations.rs
rtk git status --short
```

Expected: both prerequisite searches match.

- [ ] **Step 2: Write failing bounds tests**

Add:

```ts
it("returns an inclusive local-day start and exclusive next-day UTC bound", () => {
  const bounds = localDateBoundsToUtcIso("2026-07-15");
  const start = new Date(bounds.timeMin);
  const end = new Date(bounds.timeMax);
  expect(start.getFullYear()).toBe(2026);
  expect(start.getMonth()).toBe(6);
  expect(start.getDate()).toBe(15);
  expect(start.getHours()).toBe(0);
  expect(end.getFullYear()).toBe(2026);
  expect(end.getMonth()).toBe(6);
  expect(end.getDate()).toBe(16);
  expect(end.getHours()).toBe(0);
});
```

Import `localDateBoundsToUtcIso` in the test.

- [ ] **Step 3: Run and verify failure**

```powershell
rtk npm run test:run -- src/lib/dateTime.test.ts
```

Expected: FAIL because `localDateBoundsToUtcIso` is missing.

- [ ] **Step 4: Implement the exact helper**

Add to `dateTime.ts`:

```ts
export function localDateBoundsToUtcIso(dateKey: string): { timeMin: string; timeMax: string } {
  const match = DATE_KEY.exec(dateKey);
  if (!match) throw new Error("Invalid local date");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    start.getFullYear() !== year ||
    start.getMonth() !== month - 1 ||
    start.getDate() !== day
  ) throw new Error("Invalid local date");
  const end = addLocalDays(start, 1);
  return { timeMin: start.toISOString(), timeMax: end.toISOString() };
}
```

- [ ] **Step 5: Run tests and commit**

```powershell
rtk npm run test:run -- src/lib/dateTime.test.ts
rtk git add src/lib/dateTime.ts src/lib/dateTime.test.ts
rtk git commit -m "feat: add local calendar day API bounds"
```

Expected: PASS.

### Task 2: Implement Rust loopback authorization with PKCE and state

**Files:**
- Create: `src-tauri/src/oauth.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/Cargo.lock`

- [ ] **Step 1: Add required Rust dependencies**

Add under `[dependencies]`:

```toml
base64 = "0.22"
rand = "0.8"
sha2 = "0.10"
url = "2"
```

Keep existing dependencies and Plan 2's `[dev-dependencies]` unchanged.

- [ ] **Step 2: Create the OAuth module with pure parser tests**

Create `src-tauri/src/oauth.rs`:

```rust
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::{distributions::Alphanumeric, Rng};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    io::{ErrorKind, Read, Write},
    net::TcpListener,
    thread,
    time::{Duration, Instant},
};
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
use url::Url;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const SCOPE: &str = "https://www.googleapis.com/auth/calendar.readonly";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthAuthorization {
    pub code: String,
    pub redirect_uri: String,
    pub code_verifier: String,
}

fn random_value(length: usize) -> String {
    rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(length)
        .map(char::from)
        .collect()
}

fn parse_callback_request(request: &str, expected_state: &str) -> Result<String, String> {
    let target = request
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .ok_or_else(|| "Malformed OAuth callback".to_string())?;
    let callback = Url::parse(&format!("http://127.0.0.1{target}"))
        .map_err(|_| "Malformed OAuth callback URL".to_string())?;
    let params: std::collections::HashMap<_, _> = callback.query_pairs().into_owned().collect();
    if params.get("state").map(String::as_str) != Some(expected_state) {
        return Err("OAuth state mismatch".to_string());
    }
    if let Some(error) = params.get("error") {
        return Err(format!("Google authorization failed: {error}"));
    }
    params.get("code").cloned().ok_or_else(|| "OAuth code missing".to_string())
}

fn write_browser_response(stream: &mut std::net::TcpStream, success: bool) {
    let body = if success {
        "<html><body><h1>Calendar connected</h1><p>You can close this window and return to Aria.</p></body></html>"
    } else {
        "<html><body><h1>Calendar connection failed</h1><p>Return to Aria and try again.</p></body></html>"
    };
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(), body
    );
    let _ = stream.write_all(response.as_bytes());
}

#[tauri::command]
pub async fn start_google_oauth(app: AppHandle, client_id: String) -> Result<OAuthAuthorization, String> {
    if client_id.trim().is_empty() {
        return Err("Google Calendar client ID is not configured".to_string());
    }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    listener.set_nonblocking(true).map_err(|error| error.to_string())?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");
    let state = random_value(48);
    let verifier = random_value(64);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));

    let mut auth_url = Url::parse(AUTH_URL).map_err(|error| error.to_string())?;
    auth_url.query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPE)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("state", &state)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256");
    app.shell().open(auth_url.as_str(), None).map_err(|error| error.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        loop {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let mut buffer = [0_u8; 8192];
                    let count = stream.read(&mut buffer).map_err(|error| error.to_string())?;
                    let request = String::from_utf8_lossy(&buffer[..count]);
                    let code = parse_callback_request(&request, &state);
                    write_browser_response(&mut stream, code.is_ok());
                    return code.map(|code| OAuthAuthorization {
                        code,
                        redirect_uri,
                        code_verifier: verifier,
                    });
                }
                Err(error) if error.kind() == ErrorKind::WouldBlock => {
                    if Instant::now() >= deadline {
                        return Err("Google authorization timed out".to_string());
                    }
                    thread::sleep(Duration::from_millis(100));
                }
                Err(error) => return Err(error.to_string()),
            }
        }
    }).await.map_err(|error| error.to_string())?
}

#[cfg(test)]
mod tests {
    use super::parse_callback_request;

    #[test]
    fn accepts_matching_state_and_code() {
        let request = "GET /callback?code=abc&state=expected HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_callback_request(request, "expected").unwrap(), "abc");
    }

    #[test]
    fn rejects_state_mismatch() {
        let request = "GET /callback?code=abc&state=wrong HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_callback_request(request, "expected").unwrap_err(), "OAuth state mismatch");
    }
}
```

- [ ] **Step 3: Register the command**

In `src-tauri/src/lib.rs`, add:

```rust
mod oauth;
```

and add `oauth::start_google_oauth` to `tauri::generate_handler![...]`.

- [ ] **Step 4: Compile and run Rust tests**

```powershell
rtk cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
rtk cargo test --manifest-path src-tauri/Cargo.toml oauth
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: both OAuth parser tests pass and Cargo check exits 0. If the formatter check fails, run `rtk cargo fmt --manifest-path src-tauri/Cargo.toml`, inspect the diff, then rerun the check.

- [ ] **Step 5: Commit the native OAuth listener**

```powershell
rtk git add src-tauri/src/oauth.rs src-tauri/src/lib.rs src-tauri/Cargo.toml src-tauri/Cargo.lock
rtk git commit -m "feat: add protected desktop OAuth callback"
```

### Task 3: Replace frontend manual authorization

**Files:**
- Modify: `src/lib/calendar/googleAuth.ts`
- Create: `src/lib/calendar/googleAuth.test.ts`

- [ ] **Step 1: Write failing OAuth exchange tests**

Mock `invoke`, global `fetch`, and credential commands. Test:

1. Empty client ID rejects before invoking Rust.
2. `startAuthFlow` invokes `start_google_oauth` with the client ID.
3. Token exchange includes `code_verifier` and excludes `client_secret`.
4. A returned refresh token is sent to `store_oauth_token`.
5. Non-2xx exchange throws a stable `Google token exchange failed` error.
6. Refresh uses client ID and refresh token, without client secret.
7. A 400 refresh response deletes the invalid keyring token and returns null.

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/lib/calendar/googleAuth.test.ts
```

Expected: FAIL because current code uses `window.prompt`, shell open, and a client secret.

- [ ] **Step 3: Replace `googleAuth.ts` with the new contract**

Use this shape:

```ts
import { invoke } from "@tauri-apps/api/core";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
let cachedAccessToken: string | null = null;
let cachedExpiry = 0;

interface OAuthAuthorization {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

async function readTokenResponse(response: Response): Promise<TokenResponse> {
  if (!response.ok) throw new Error("Google token exchange failed");
  return response.json() as Promise<TokenResponse>;
}

function cacheAccessToken(data: TokenResponse): string | null {
  if (!data.access_token || !data.expires_in) return null;
  cachedAccessToken = data.access_token;
  cachedExpiry = Date.now() + Math.max(0, data.expires_in - 60) * 1000;
  return cachedAccessToken;
}

export async function startAuthFlow(): Promise<boolean> {
  if (!CLIENT_ID) throw new Error("Google Calendar client ID is not configured");
  const authorization = await invoke<OAuthAuthorization>("start_google_oauth", { clientId: CLIENT_ID });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: authorization.code,
      client_id: CLIENT_ID,
      redirect_uri: authorization.redirectUri,
      grant_type: "authorization_code",
      code_verifier: authorization.codeVerifier,
    }),
  });
  const data = await readTokenResponse(response);
  if (!data.refresh_token || !cacheAccessToken(data)) return false;
  await invoke("store_oauth_token", { token: data.refresh_token });
  return true;
}

export async function getValidAccessToken(): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedExpiry) return cachedAccessToken;
  const refreshToken = await invoke<string | null>("get_oauth_token");
  if (!refreshToken || !CLIENT_ID) return null;
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: CLIENT_ID,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) await invoke("delete_oauth_token");
    return null;
  }
  return cacheAccessToken(await response.json() as TokenResponse);
}

export async function isAuthenticated(): Promise<boolean> {
  return (await invoke<string | null>("get_oauth_token")) !== null;
}

export async function signOut(): Promise<void> {
  await invoke("delete_oauth_token");
  cachedAccessToken = null;
  cachedExpiry = 0;
}
```

Remove the shell import, `CLIENT_SECRET`, `REDIRECT_URI`, `AUTH_URL`, and every `window.prompt` call.

- [ ] **Step 4: Run tests and prove secret/manual flow removal**

```powershell
rtk npm run test:run -- src/lib/calendar/googleAuth.test.ts
rtk grep 'VITE_GOOGLE_CLIENT_SECRET|window\.prompt|client_secret' src src-tauri
```

Expected: tests PASS; grep returns no production match. A no-match grep may exit 1; that is the expected result for this specific command.

- [ ] **Step 5: Commit frontend OAuth**

```powershell
rtk git add src/lib/calendar/googleAuth.ts src/lib/calendar/googleAuth.test.ts
rtk git commit -m "fix: use PKCE Google Calendar authorization"
```

### Task 4: Make Calendar events timezone- and cache-correct

**Files:**
- Modify: `src-tauri/src/migrations.rs`
- Modify: `src/db/types.ts:104-111`
- Modify: `src/lib/calendar/calendarProvider.ts`
- Modify: `src/db/repositories/calendar_events.ts`
- Create: `src/db/repositories/calendar_events.test.ts`
- Modify: `src/lib/calendar/googleCalendar.ts`
- Create: `src/lib/calendar/googleCalendar.test.ts`

- [ ] **Step 1: Add migration version 7**

Append after version 6:

```rust
Migration {
    version: 7,
    description: "add_calendar_day_and_all_day",
    sql: "
        ALTER TABLE calendar_events_cache ADD COLUMN date_key TEXT;
        ALTER TABLE calendar_events_cache ADD COLUMN all_day INTEGER NOT NULL DEFAULT 0;
        UPDATE calendar_events_cache SET date_key = substr(start_time, 1, 10) WHERE date_key IS NULL;
        CREATE INDEX IF NOT EXISTS idx_calendar_events_date_key ON calendar_events_cache(date_key);
    ",
    kind: MigrationKind::Up,
},
```

- [ ] **Step 2: Extend event types**

Add `allDay: boolean` to `CalendarEvent`. Add `date_key: string` and `all_day: 0 | 1` to `CalendarEventCache`.

- [ ] **Step 3: Write failing URL, all-day, error, and cache tests**

In `googleCalendar.test.ts`, mock a local timezone day and assert the requested URL's `timeMin` and `timeMax` equal `localDateBoundsToUtcIso(date)`, `timeMax` is next-day midnight, and `timeZone` equals `Intl.DateTimeFormat().resolvedOptions().timeZone`.

Mock one timed item and one all-day item:

```ts
items: [
  { id: "timed", summary: "Call", start: { dateTime: "2026-07-15T09:00:00-04:00" }, end: { dateTime: "2026-07-15T10:00:00-04:00" } },
  { id: "all-day", summary: "Holiday", start: { date: "2026-07-15" }, end: { date: "2026-07-16" } },
]
```

Assert `allDay` is false/true respectively. Assert non-2xx responses throw and cause provider cache fallback.

In `calendar_events.test.ts`, assert replacement executes:

1. `BEGIN IMMEDIATE`
2. `DELETE FROM calendar_events_cache WHERE date_key = $1`
3. one upsert per event containing `date_key` and `all_day`
4. `COMMIT`

Make one upsert fail and assert `ROLLBACK`.

- [ ] **Step 4: Run and verify failures**

```powershell
rtk npm run test:run -- src/lib/calendar/googleCalendar.test.ts src/db/repositories/calendar_events.test.ts
```

Expected: FAIL because current URL uses UTC midnight, cache is global, and `allDay` is absent.

- [ ] **Step 5: Replace global cache clearing with transactional day replacement**

Replace `clearCache` with:

```ts
export async function replaceCacheForDate(
  date: string,
  events: Omit<CalendarEventCache, "id" | "updated_at">[],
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
        [event.google_event_id, event.title, event.start_time, event.end_time, event.date_key, event.all_day],
      );
    }
    await db.execute("COMMIT");
  } catch (error) {
    await db.execute("ROLLBACK");
    throw error;
  }
}
```

Change the cached-date query to `WHERE date_key = $1`.

- [ ] **Step 6: Implement local bounds and typed event mapping**

In `googleCalendar.ts`, import `localDateBoundsToUtcIso`. Build the URL with `URL`/`searchParams`:

```ts
const { timeMin, timeMax } = localDateBoundsToUtcIso(date);
const url = new URL(CALENDAR_API);
url.searchParams.set("timeMin", timeMin);
url.searchParams.set("timeMax", timeMax);
url.searchParams.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
url.searchParams.set("singleEvents", "true");
url.searchParams.set("orderBy", "startTime");
url.searchParams.set("maxResults", "50");
```

If no token, throw `new Error("Calendar authentication expired")`. If response is not OK, throw `new Error(`Google Calendar request failed: ${response.status}`)`.

Use a local API type instead of `any`, and map:

```ts
const allDay = Boolean(item.start?.date);
return {
  id: item.id,
  title: item.summary ?? "Untitled",
  startTime: item.start?.dateTime ?? item.start?.date ?? date,
  endTime: item.end?.dateTime ?? item.end?.date ?? date,
  allDay,
};
```

Call `replaceCacheForDate(date, mappedEvents)` once. Map `all_day` back to boolean when reading cache.

- [ ] **Step 7: Run tests and commit**

```powershell
rtk npm run test:run -- src/lib/calendar/googleCalendar.test.ts src/db/repositories/calendar_events.test.ts
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
rtk git add src-tauri/src/migrations.rs src/db/types.ts src/lib/calendar/calendarProvider.ts src/db/repositories/calendar_events.ts src/db/repositories/calendar_events.test.ts src/lib/calendar/googleCalendar.ts src/lib/calendar/googleCalendar.test.ts
rtk git commit -m "fix: make Calendar timezone and cache safe"
```

Expected: all focused tests pass, including migration tests through version 7.

### Task 5: Present accurate Calendar states and all-day events

**Files:**
- Modify: `src/components/calendar/CalendarConnect.tsx`
- Create: `src/components/calendar/CalendarConnect.test.tsx`
- Modify: `src/components/calendar/CalendarEventList.tsx`
- Create: `src/components/calendar/CalendarEventList.test.tsx`
- Modify: `src/views/CalendarView.tsx`
- Create: `src/views/CalendarView.test.tsx`

- [ ] **Step 1: Write failing UI-state tests**

Test that:

1. CalendarView initially renders a loading status while authentication is checked.
2. Authentication rejection renders `Couldn't check Calendar connection.` with Retry.
3. Retry can reach connected state.
4. CalendarConnect renders a stable, user-facing error without prefixing `Error:` or exposing raw exception text.
5. An all-day event renders `All day`, never `12:00 AM`.
6. A timed event uses the user's locale via `toLocaleTimeString(undefined, ...)`, not hard-coded `en-US`.

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/CalendarView.test.tsx
```

Expected: FAIL because CalendarView has no loading/error state and all-day values are formatted as times.

- [ ] **Step 3: Implement CalendarView authentication states**

Use:

```ts
const [status, setStatus] = useState<"loading" | "connected" | "disconnected" | "error">("loading");
const [today, setToday] = useState(formatLocalDateKey);

const checkConnection = useCallback(async () => {
  setStatus("loading");
  try {
    setStatus(await googleCalendarProvider.isAuthenticated() ? "connected" : "disconnected");
  } catch {
    setStatus("error");
  }
}, []);
```

Render:

- `role="status"` and `Checking Calendar connection…` for loading.
- `LoadErrorNotice` with `Couldn't check Calendar connection.` and Retry for error.
- CalendarConnect for disconnected.
- Existing date picker/list for connected.

- [ ] **Step 4: Normalize connection errors and event time labels**

In CalendarConnect, use `finally` and set only `Couldn't connect Google Calendar. Try again.` on caught errors.

In CalendarEventList, type state as `CalendarEvent[]` and render:

```tsx
<span className="w-16 text-xs text-text-tertiary">
  {event.allDay
    ? "All day"
    : new Date(event.startTime).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
</span>
```

Mark the decorative Calendar icon `aria-hidden="true"`.

- [ ] **Step 5: Run tests and commit**

```powershell
rtk npm run test:run -- src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/CalendarView.test.tsx
rtk git add src/components/calendar/CalendarConnect.tsx src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx src/views/CalendarView.tsx src/views/CalendarView.test.tsx
rtk git commit -m "fix: show accurate Calendar states"
```

Expected: PASS.

### Task 6: Verify Plan 3 end to end

**Files:**
- No production changes expected

- [ ] **Step 1: Run all automated checks**

```powershell
rtk npm run test:run
rtk npm run build
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: all commands exit 0.

- [ ] **Step 2: Verify removed flow and configuration**

```powershell
rtk grep 'window\.prompt|VITE_GOOGLE_CLIENT_SECRET|client_secret' src src-tauri
rtk git status --short
```

Expected: no production-code matches for the removed flow. Existing documentation may describe the old flow; update only docs explicitly assigned by the user, otherwise report stale docs without changing them.

- [ ] **Step 3: Run the packaged OAuth/calendar smoke test**

Set `VITE_GOOGLE_CLIENT_ID` to a Desktop-app OAuth client ID, then run:

```powershell
rtk npm run tauri dev
```

Expected manual sequence:

1. Connect Calendar opens the system browser.
2. No code-paste prompt appears.
3. Consent returns to a loopback success page within 180 seconds.
4. Aria switches to connected state and loads events.
5. Refreshing Aria remains connected via the keyring refresh token.
6. An all-day event says `All day`.
7. Events near local midnight appear on the correct day.
8. Disable network after one successful fetch; the cached day still renders.
9. Select a second date and reconnect network; the first date's cache remains intact.
10. Sign out removes the keyring token and returns to disconnected state.

If any result differs, stop and report the step number, visible UI, console/Rust error, and HTTP status without exposing credentials. Do not proceed to Plan 4.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute Plan 3 only after Plans 1–2 pass. Do not start Plan 4 until every Plan 3 manual and automated check passes.
