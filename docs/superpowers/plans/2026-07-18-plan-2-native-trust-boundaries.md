# Plan 2: Native Trust Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move security-sensitive authority and persistence boundaries to native code while making renderer-side data ingestion, mutation, and calendar contracts explicit and testable.

**Architecture:** Tauri commands remain the narrow boundary between the React renderer and native Rust/SQLite/keyring capabilities. TypeScript keeps UI state, serialization, and pure validation close to callers; Rust owns OAuth secrets and Google-authenticated network requests. Database mutations use explicit entity patch types and one transaction coordinator so restore operations can exclude competing writers.

**Tech Stack:** React 18, TypeScript, Vite, Tauri 2, Rust, SQLite, Vitest, Tiptap, marked.

## Global Constraints

- `DESIGN.md` and `GUARDRAILS.md` are authoritative; read both before changing implementation behavior.
- Keep React 18, TypeScript, Vite, Tauri 2, Rust, SQLite, and Vitest; do not introduce a generic service layer.
- Plan 1 owns the `completeTask`, calendar-cache, and backup contracts; preserve and consume its published shapes.
- Plan 3 consumes calendar abort/cache behavior and Plan 4 consumes the trust-boundary gates defined here; do not duplicate those contracts.
- Keep OAuth loopback PKCE and state validation in Rust; never expose client secrets, refresh tokens, access tokens, or keyring values to the renderer.
- Use explicit per-entity patch allowlists. Do not use `Partial<Entity>`, dynamic property assignment, or `as any` to apply user-controlled changes.
- Treat stored/imported Markdown as untrusted until it has passed the documented sanitizer and URL policy.
- Every implementation task is test-first, has a focused red/green command, and ends with the stated commit.

---

## File Map

- `src-tauri/src/capture.rs` — parameterized native persistence for the capture window only.
- `src-tauri/src/lib.rs` and `src-tauri/Cargo.toml` — register the capture command and make `rusqlite` available at runtime.
- `src-tauri/capabilities/capture.json` — remove renderer SQL access from the packaged capture capability.
- `src/capture/CaptureApp.tsx` and `src/capture/CaptureApp.test.tsx` — invoke the narrow command instead of importing repositories.
- `scripts/check-capture-capability.mjs` — package-time assertion that capture cannot obtain SQL permissions.

### Task 1: Make Quick Capture a Native-Only Write Capability

**Files:**
- Create: `src-tauri/src/capture.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/capture.json`, `src/capture/CaptureApp.tsx`, `src/capture/CaptureApp.test.tsx`, `package.json`
- Create: `scripts/check-capture-capability.mjs`

**Interfaces:**
- Produces the only capture persistence command: `capture_save(app: AppHandle, request: CaptureSaveRequest) -> Result<(), String>`.
- `CaptureSaveRequest` serializes from TypeScript as `{ kind: "task" | "note" | "reminder"; title: string; localDate: string }`.
- The capture renderer invokes `invoke<void>("capture_save", { request })`; it must not import `src/db/repositories/tasks` or `src/db/repositories/notes`.

- [ ] **Step 1: Write the failing renderer and packaged-capability tests**

```ts
// src/capture/CaptureApp.test.tsx
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";

it("saves a reminder through the native capture command", async () => {
  vi.mocked(invoke).mockResolvedValue(undefined);
  render(<CaptureApp />);
  const input = screen.getByLabelText("Quick capture");
  fireEvent.change(input, { target: { value: "r: Call Mom" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("capture_save", {
    request: { kind: "reminder", title: "Call Mom", localDate: formatLocalDateKey() },
  }));
});
```

```js
// scripts/check-capture-capability.mjs
import { readFile } from "node:fs/promises";
const capability = JSON.parse(await readFile("src-tauri/capabilities/capture.json", "utf8"));
const permissions = capability.permissions ?? [];
if (permissions.some((permission) => permission.startsWith("sql:"))) {
  throw new Error("capture capability must not grant any sql:* permission");
}
if (!permissions.includes("core:window:allow-hide")) {
  throw new Error("capture capability must retain core:window:allow-hide");
}
```

- [ ] **Step 2: Run the tests to verify red**

Run: `rtk vitest run src/capture/CaptureApp.test.tsx`

Expected: FAIL because `CaptureApp` still calls `tasksRepo.createTask`/`notesRepo.createNote`.

Run: `rtk proxy node scripts/check-capture-capability.mjs`

Expected: FAIL with `capture capability must not grant any sql:* permission` after the test file exists and before the capability is changed.

- [ ] **Step 3: Implement the narrow Rust command and capability**

```rust
// src-tauri/src/capture.rs
use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum CaptureKind { Task, Note, Reminder }

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureSaveRequest { kind: CaptureKind, title: String, local_date: String }

#[tauri::command]
pub fn capture_save(app: AppHandle, request: CaptureSaveRequest) -> Result<(), String> {
    let title = request.title.trim();
    if title.is_empty() || !request.local_date.chars().all(|c| c.is_ascii_digit() || c == '-') {
        return Err("Quick capture needs a title and YYYY-MM-DD local date".into());
    }
    let path = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("aria.db");
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection.busy_timeout(std::time::Duration::from_secs(5)).map_err(|e| e.to_string())?;
    save(&connection, request, title).map_err(|e| e.to_string())
}
fn save(connection: &Connection, request: CaptureSaveRequest, title: &str) -> rusqlite::Result<()> {
    match request.kind {
        CaptureKind::Note => { connection.execute("INSERT INTO notes (title, content_markdown) VALUES (?1, ?1)", params![title])?; }
        CaptureKind::Task => { connection.execute("INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES (?1, '', ?2, NULL, NULL, NULL, NULL, NULL, '[]')", params![title, request.local_date])?; }
        CaptureKind::Reminder => { connection.execute("INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES (?1, '', ?2, NULL, NULL, NULL, ?3, NULL, '[]')", params![title, request.local_date, format!("{}T09:00:00", request.local_date)])?; }
    }
    Ok(())
}
```

```rust
// src-tauri/src/lib.rs
mod capture;
// In generate_handler![...], add capture::capture_save after get_capture_shortcut.
```

```toml
# src-tauri/Cargo.toml — move this dependency out of [dev-dependencies]
rusqlite = { version = "0.32", features = ["bundled"] }
```

```json
// src-tauri/capabilities/capture.json — complete permissions array
"permissions": ["core:window:allow-hide"]
```

```ts
// src/capture/CaptureApp.tsx — replace both repository branches with one request
await invoke<void>("capture_save", {
  request: { kind: type, title: text, localDate: formatLocalDateKey() },
});
```

Add `"check:capture-capability": "node scripts/check-capture-capability.mjs"` and append `&& npm run check:capture-capability` to `check` in `package.json`.

- [ ] **Step 4: Add native behavior tests and run green**

```rust
// src-tauri/src/capture.rs tests
#[test]
fn reminder_is_parameterized_and_uses_the_default_local_time() {
    let connection = Connection::open_in_memory().unwrap();
    connection.execute_batch("CREATE TABLE tasks (title TEXT, notes TEXT, due_date TEXT, due_time TEXT, project_id INTEGER, goal_id INTEGER, reminder_at TEXT, recurrence_rule TEXT, tags TEXT);").unwrap();
    save(&connection, CaptureSaveRequest { kind: CaptureKind::Reminder, title: "a'); DROP TABLE tasks; --".into(), local_date: "2026-07-18".into() }, "a'); DROP TABLE tasks; --").unwrap();
    assert_eq!(connection.query_row("SELECT reminder_at FROM tasks", [], |row| row.get::<_, String>(0)).unwrap(), "2026-07-18T09:00:00");
}
```

Run: `rtk vitest run src/capture/CaptureApp.test.tsx`

Expected: PASS.

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml capture`

Expected: PASS with `reminder_is_parameterized_and_uses_the_default_local_time`.

Run: `rtk proxy node scripts/check-capture-capability.mjs`

Expected: exit 0. Then run `rtk npm run check` and expect exit 0.

- [ ] **Step 5: Commit**

```bash
rtk git add src-tauri/src/capture.rs src-tauri/src/lib.rs src-tauri/Cargo.toml src-tauri/capabilities/capture.json src/capture/CaptureApp.tsx src/capture/CaptureApp.test.tsx scripts/check-capture-capability.mjs package.json
rtk git commit -m "feat: constrain quick capture to native writes"
```

### Task 2: Keep Google OAuth Tokens and Authenticated Requests in Rust

**Files:**
- Modify: `src-tauri/src/oauth.rs`, `src-tauri/src/credentials.rs`, `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src/lib/calendar/googleAuth.ts`, `src/lib/calendar/googleCalendar.ts`, `src/lib/calendar/googleAuth.test.ts`, `src/lib/calendar/googleCalendar.test.ts`

**Interfaces:**
- Renderer-to-native commands are exactly:

```ts
type GoogleCalendarEventsRequest = { clientId: string; timeMin: string; timeMax: string; timeZone: string };
type GoogleCalendarItem = { id: string; summary?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string } };
type GoogleCalendarEventsResult =
  | { kind: "events"; items: GoogleCalendarItem[] }
  | { kind: "auth-expired" }
  | { kind: "request-failed"; status: number };
```

- `connect_google_calendar(app, client_id) -> Result<bool, String>` performs loopback state/PKCE, code exchange, and keyring write; `get_google_calendar_events(request)` refreshes internally and never returns a bearer/refresh token; `google_calendar_authenticated()` and `disconnect_google_calendar()` return only boolean/void.

- [ ] **Step 1: Replace renderer token tests with command-boundary tests**

```ts
// src/lib/calendar/googleAuth.test.ts
it("never exchanges OAuth tokens in the renderer", async () => {
  mockInvoke.mockResolvedValue(true);
  globalThis.fetch = vi.fn();
  await expect(startAuthFlow()).resolves.toBe(true);
  expect(mockInvoke).toHaveBeenCalledWith("connect_google_calendar", { clientId: "test-client-id" });
  expect(globalThis.fetch).not.toHaveBeenCalled();
});

// src/lib/calendar/googleCalendar.test.ts
it("maps a native auth-expired result to cached auth-expired data", async () => {
  mockInvoke.mockResolvedValue({ kind: "auth-expired" });
  await expect(getGoogleCalendarEventsForDate("2026-07-16")).resolves.toMatchObject({ source: "cache", issue: "auth-expired" });
});
```

- [ ] **Step 2: Run red**

Run: `rtk vitest run src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts`

Expected: FAIL because `startAuthFlow` calls browser `fetch` and the event request still sends `Authorization` from TypeScript.

- [ ] **Step 3: Move exchange, refresh, keyring, and API authorization behind Rust DTOs**

```rust
// src-tauri/src/oauth.rs — keep `parse_callback_request`, but make the loopback function private.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarEventsRequest { pub client_id: String, pub time_min: String, pub time_max: String, pub time_zone: String }

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum GoogleCalendarEventsResult {
    Events { items: Vec<GoogleCalendarItem> }, AuthExpired, RequestFailed { status: u16 },
}

#[tauri::command]
pub async fn connect_google_calendar(app: AppHandle, client_id: String) -> Result<bool, String> {
    let authorization = await wait_for_google_authorization(app, &client_id)?;
    let token = exchange_code(&client_id, &authorization).await?;
    let refresh = token.refresh_token.ok_or("Google did not return a refresh token")?;
    credentials::store_refresh_token(&refresh)?;
    Ok(true)
}

#[tauri::command]
pub fn google_calendar_authenticated() -> Result<bool, String> { Ok(credentials::get_refresh_token()?.is_some()) }

#[tauri::command]
pub fn disconnect_google_calendar() -> Result<(), String> { credentials::delete_refresh_token() }

#[tauri::command]
pub async fn get_google_calendar_events(request: GoogleCalendarEventsRequest) -> Result<GoogleCalendarEventsResult, String> {
    let Some(access_token) = refresh_access_token(&request.client_id).await? else { return Ok(GoogleCalendarEventsResult::AuthExpired); };
    let response = reqwest::Client::new().get(CALENDAR_API).bearer_auth(access_token)
        .query(&[("timeMin", request.time_min), ("timeMax", request.time_max), ("timeZone", request.time_zone), ("singleEvents", "true".into()), ("orderBy", "startTime".into()), ("maxResults", "50".into())])
        .send().await.map_err(|error| error.to_string())?;
    if response.status().as_u16() == 401 || response.status().as_u16() == 403 { return Ok(GoogleCalendarEventsResult::AuthExpired); }
    if !response.status().is_success() { return Ok(GoogleCalendarEventsResult::RequestFailed { status: response.status().as_u16() }); }
    Ok(GoogleCalendarEventsResult::Events { items: response.json::<GoogleCalendarApiResponse>().await.map_err(|e| e.to_string())?.items.unwrap_or_default() })
}
```

```rust
// src-tauri/src/credentials.rs — private helpers, not Tauri commands.
pub(crate) fn store_refresh_token(token: &str) -> Result<(), String> { Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?.set_password(token).map_err(|e| e.to_string()) }
pub(crate) fn get_refresh_token() -> Result<Option<String>, String> { let entry = Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?; match entry.get_password() { Ok(value) => Ok(Some(value)), Err(keyring::Error::NoEntry) => Ok(None), Err(e) => Err(e.to_string()) } }
pub(crate) fn delete_refresh_token() -> Result<(), String> { let entry = Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?; match entry.delete_credential() { Ok(()) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(e.to_string()) } }
```

```toml
# src-tauri/Cargo.toml
reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls"] }
```

Register only `connect_google_calendar`, `google_calendar_authenticated`, `disconnect_google_calendar`, and `get_google_calendar_events` in `lib.rs`; remove the three credential commands and `start_google_oauth` from `generate_handler!`.

```ts
// src/lib/calendar/googleAuth.ts — no token types, cache, or fetch.
export async function startAuthFlow(): Promise<boolean> { return invoke<boolean>("connect_google_calendar", { clientId: getClientId() }); }
export async function isAuthenticated(): Promise<boolean> { return invoke<boolean>("google_calendar_authenticated"); }
export async function signOut(): Promise<void> { await invoke("disconnect_google_calendar"); }
```

`googleCalendar.ts` constructs date bounds, invokes `get_google_calendar_events`, maps `items` to `CalendarEvent`, and writes the cache. It maps `kind === "auth-expired"` to `CalendarAuthenticationExpiredError`, `kind === "request-failed"` to `Error(\`Google Calendar request failed: ${result.status}\`)`, and never calls `fetch`.

- [ ] **Step 4: Verify green and secret non-leakage**

Run: `rtk vitest run src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts`

Expected: PASS; all renderer fetch mocks remain uncalled.

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml oauth`

Expected: PASS, including existing callback state-mismatch tests and new tests that assert the refresh form contains `refresh_token` and `client_id` but no client secret.

Run: `rtk proxy rg -n "get_oauth_token|store_oauth_token|delete_oauth_token|Authorization:|TOKEN_URL" src`

Expected: no matches.

- [ ] **Step 5: Commit**

```bash
rtk git add src-tauri/src/oauth.rs src-tauri/src/credentials.rs src-tauri/src/lib.rs src-tauri/Cargo.toml src/lib/calendar/googleAuth.ts src/lib/calendar/googleCalendar.ts src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts
rtk git commit -m "feat: move Google calendar authority to native code"
```

### Task 3: Sanitize Every Markdown-to-Tiptap Ingress

**Files:**
- Modify: `src/lib/markdown.ts`, `src/components/notes/NoteEditor.tsx`, `src-tauri/tauri.conf.json`
- Create: `src/lib/markdown.test.ts`
- Modify: `src/components/notes/NoteEditor.test.tsx`, `package.json`

**Interfaces:**
- `sanitizeNoteHtml(html: string): string` is the sole HTML allowlist. `markdownToHtml` calls it after `marked.parse` and before `upgradeTaskLists`; `sanitizePastedHtml` delegates to it.
- `isAllowedNoteUrl(value: string): boolean` accepts only `https:`, `http:`, `mailto:`, and fragment-only `#...` URLs; it rejects control characters, relative URLs, `data:`, `javascript:`, `vbscript:`, and all other schemes.
- `NoteEditor` must use `isAllowedNoteUrl` before `setLink`; pasted/external/imported/backup Markdown therefore crosses the same sanitizer before `editor.commands.setContent`.

- [ ] **Step 1: Write ingress, URL, and CSP red tests**

```ts
// src/lib/markdown.test.ts
it("removes executable markup and unsafe URLs from stored markdown", () => {
  const html = markdownToHtml('[bad](javascript:alert(1))<img src=x onerror=alert(1)><script>alert(1)</script>');
  expect(html).not.toMatch(/script|onerror|javascript:|<img/i);
});
it("keeps only approved note links", () => {
  expect(isAllowedNoteUrl("https://example.com/a")).toBe(true);
  expect(isAllowedNoteUrl("mailto:hello@example.com")).toBe(true);
  expect(isAllowedNoteUrl("#heading")).toBe(true);
  expect(isAllowedNoteUrl("/local")).toBe(false);
  expect(isAllowedNoteUrl("data:text/html,x")).toBe(false);
});
```

```ts
// src/components/notes/NoteEditor.test.tsx
it("does not apply an unsafe toolbar link", async () => {
  render(<NoteEditor content="hello" onChange={() => {}} />);
  fireEvent.mouseDown(await screen.findByRole("button", { name: "Edit link" }));
  fireEvent.change(screen.getByLabelText("Link URL"), { target: { value: "javascript:alert(1)" } });
  fireEvent.click(screen.getByRole("button", { name: "Set" }));
  expect(document.querySelector('[href^="javascript:"]')).toBeNull();
});
```

```js
// scripts/check-note-csp.mjs
import { readFile } from "node:fs/promises";
const config = JSON.parse(await readFile("src-tauri/tauri.conf.json", "utf8"));
const csp = config.app.security.csp;
if (!csp.includes("script-src 'self'")) throw new Error("CSP must restrict scripts to self");
if (csp.includes("'unsafe-eval'")) throw new Error("CSP must not allow unsafe-eval");
if (!csp.includes("connect-src 'self' ipc:")) throw new Error("CSP must retain IPC connectivity");
```

- [ ] **Step 2: Run red**

Run: `rtk vitest run src/lib/markdown.test.ts src/components/notes/NoteEditor.test.tsx`

Expected: FAIL because `markdownToHtml` returns marked raw HTML and the toolbar accepts `javascript:`.

Run: `rtk proxy node scripts/check-note-csp.mjs`

Expected: exit 0 before and after the change; this is a regression gate, not evidence that an exploit already exists.

- [ ] **Step 3: Implement the explicit allowlist**

```ts
// src/lib/markdown.ts
const ALLOWED_TAGS = new Set(["P", "BR", "H1", "H2", "H3", "STRONG", "EM", "S", "BLOCKQUOTE", "CODE", "PRE", "UL", "OL", "LI", "HR", "A", "LABEL", "INPUT", "SPAN", "DIV"]);
export function isAllowedNoteUrl(value: string): boolean {
  if (!value || /[\u0000-\u001F\u007F\s]/.test(value)) return false;
  if (value.startsWith("#")) return true;
  try { return ["https:", "http:", "mailto:"].includes(new URL(value).protocol); } catch { return false; }
}
export function sanitizeNoteHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.body.querySelectorAll("*").forEach((element) => {
    if (!ALLOWED_TAGS.has(element.tagName)) { element.replaceWith(...Array.from(element.childNodes)); return; }
    const href = element instanceof HTMLAnchorElement ? element.getAttribute("href") ?? "" : "";
    const checkbox = element instanceof HTMLInputElement && element.type === "checkbox";
    const checked = checkbox && element.checked;
    for (const attribute of Array.from(element.attributes)) element.removeAttribute(attribute.name);
    if (element instanceof HTMLAnchorElement && isAllowedNoteUrl(href)) element.setAttribute("href", href);
    if (element instanceof HTMLInputElement && checkbox) { element.setAttribute("type", "checkbox"); if (checked) element.setAttribute("checked", ""); }
  });
  return document.body.innerHTML;
}
export function markdownToHtml(markdown: string): string { return upgradeTaskLists(sanitizeNoteHtml(markdown ? marked.parse(markdown, { async: false }) as string : "<p></p>")); }
export function sanitizePastedHtml(html: string): string { return sanitizeNoteHtml(html); }
```

After removing attributes, restore only `data-type`/`data-checked` inside `upgradeTaskLists` for its own generated task markup. In `NoteEditor.tsx`, configure `Link` with `openOnClick: false` and `isAllowedUri: isAllowedNoteUrl`; replace both toolbar `if (url)` guards with `if (isAllowedNoteUrl(url))`.

Add `"check:note-csp": "node scripts/check-note-csp.mjs"` and append it to `check`.

- [ ] **Step 4: Run green and full security gates**

Run: `rtk vitest run src/lib/markdown.test.ts src/components/notes/NoteEditor.test.tsx`

Expected: PASS, including task-list Markdown round-trip tests already present.

Run: `rtk proxy node scripts/check-note-csp.mjs && rtk proxy node scripts/check-capture-capability.mjs`

Expected: both exit 0; capture remains incapable of SQL access and CSP remains script-restrictive.

Run: `rtk npm run check`

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
rtk git add src/lib/markdown.ts src/lib/markdown.test.ts src/components/notes/NoteEditor.tsx src/components/notes/NoteEditor.test.tsx src-tauri/tauri.conf.json scripts/check-note-csp.mjs package.json
rtk git commit -m "fix: sanitize imported markdown before editing"
```

### Task 4: Replace Dynamic Entity Updates with Explicit Patches

**Files:**
- Modify: `src/db/types.ts`, `src/db/repositories/tasks.ts`, `src/db/repositories/projects.ts`, `src/db/repositories/missions.ts`, `src/db/repositories/big_goals.ts`, `src/db/repositories/daily_systems.ts`
- Modify: `src/db/repositories/tasks.test.ts`, `src/db/repositories/daily_systems.test.ts`

**Interfaces:**

```ts
export type TaskPatch = Pick<Partial<Task>, "title" | "notes" | "due_date" | "due_time" | "project_id" | "goal_id" | "reminder_at" | "recurrence_rule" | "tags" | "sort_order" | "kanban_status">;
export type ProjectPatch = Pick<Partial<Project>, "name" | "description" | "goal_id">;
export type MissionPatch = Pick<Partial<Mission>, "title" | "description" | "category">;
export type BigGoalPatch = Pick<Partial<BigGoal>, "mission_id" | "title" | "description" | "who_does_this_serve">;
export type DailySystemPatch = Pick<Partial<DailySystem>, "checkpoint_goal_id" | "title" | "level_a" | "level_b" | "level_c" | "active">;
```

- [ ] **Step 1: Write one allowlist test for a sensitive task field**

```ts
// src/db/repositories/tasks.test.ts
it("updates only declared TaskPatch columns", async () => {
  await updateTask(3, { title: "New", reminder_at: null });
  expect(mockExecute).toHaveBeenLastCalledWith(
    "UPDATE tasks SET title = $2, reminder_at = $3 WHERE id = $1", [3, "New", null],
  );
});
```

- [ ] **Step 2: Run red**

Run: `rtk vitest run src/db/repositories/tasks.test.ts src/db/repositories/daily_systems.test.ts`

Expected: FAIL until the repositories no longer construct SQL from `Object.keys(fields)`.

- [ ] **Step 3: Use one local explicit builder in each repository**

```ts
// src/db/repositories/tasks.ts — literal field checks prevent column injection.
export async function updateTask(id: number, patch: TaskPatch): Promise<void> {
  const sets: string[] = []; const values: unknown[] = [];
  if (patch.title !== undefined) { sets.push(`title = $${values.length + 2}`); values.push(patch.title); }
  if (patch.notes !== undefined) { sets.push(`notes = $${values.length + 2}`); values.push(patch.notes); }
  if (patch.due_date !== undefined) { sets.push(`due_date = $${values.length + 2}`); values.push(patch.due_date); }
  if (patch.due_time !== undefined) { sets.push(`due_time = $${values.length + 2}`); values.push(patch.due_time); }
  if (patch.project_id !== undefined) { sets.push(`project_id = $${values.length + 2}`); values.push(patch.project_id); }
  if (patch.goal_id !== undefined) { sets.push(`goal_id = $${values.length + 2}`); values.push(patch.goal_id); }
  if (patch.reminder_at !== undefined) { sets.push(`reminder_at = $${values.length + 2}`); values.push(patch.reminder_at); }
  if (patch.recurrence_rule !== undefined) { sets.push(`recurrence_rule = $${values.length + 2}`); values.push(patch.recurrence_rule); }
  if (patch.tags !== undefined) { sets.push(`tags = $${values.length + 2}`); values.push(patch.tags); }
  if (patch.sort_order !== undefined) { sets.push(`sort_order = $${values.length + 2}`); values.push(patch.sort_order); }
  if (patch.kanban_status !== undefined) { sets.push(`kanban_status = $${values.length + 2}`); values.push(patch.kanban_status); }
  if (sets.length) await (await getDb()).execute(`UPDATE tasks SET ${sets.join(", ")} WHERE id = $1`, [id, ...values]);
}
```

```ts
// projects.ts / missions.ts / big_goals.ts / daily_systems.ts: each function is literal, no shared builder.
// updateProject: name, description, goal_id. updateMission: title, description, category.
// updateBigGoal: mission_id, title, description, who_does_this_serve. updateDailySystem: checkpoint_goal_id, title, level_a, level_b, level_c, active.
// Each line is: if (patch.name !== undefined) { sets.push(`name = $${values.length + 2}`); values.push(patch.name); }
// Finish each with: if (sets.length) await (await getDb()).execute(`UPDATE <table> SET ${sets.join(", ")} WHERE id = $1`, [id, ...values]);
```

Delete all `Partial<Entity>`, `(fields as any)[key]`, and `Object.keys(fields)` update paths; dedicated `completeTask`, `markReminderSent`, and checkpoint commands remain the only writers of their protected fields.

- [ ] **Step 4: Run green**

Run: `rtk vitest run src/db/repositories/tasks.test.ts src/db/repositories/daily_systems.test.ts && rtk tsc --noEmit`

Expected: PASS; TypeScript rejects `updateTask(1, { completed: 1 })` and SQL order is deterministic.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/types.ts src/db/repositories/tasks.ts src/db/repositories/projects.ts src/db/repositories/missions.ts src/db/repositories/big_goals.ts src/db/repositories/daily_systems.ts src/db/repositories/tasks.test.ts src/db/repositories/daily_systems.test.ts
rtk git commit -m "refactor: allowlist mutable entity fields"
```

### Task 5: Serialize Restore and Background Database Writers

**Files:**
- Modify: `src/db/index.ts`, `src/db/index.test.ts`, `src/lib/dataExport.ts`, `src/lib/dataExport.test.ts`, `src/db/repositories/calendar_events.ts`, `src/db/repositories/tasks.ts`, `src/lib/reminderScheduler.test.ts`

**Interfaces:**

```ts
export type DatabaseWork<T> = (database: DatabaseClient) => Promise<T>;
// All transaction writers use this FIFO coordinator.
withTransaction<T>(work: DatabaseWork<T>): Promise<T>;
// Restore is a named transaction mode, serialised before/after every withTransaction call.
withRestoreExclusive<T>(work: DatabaseWork<T>): Promise<T>;
```

- [ ] **Step 1: Write the ordering test**

```ts
// src/db/index.test.ts
it("does not start a calendar transaction while restore-exclusive work is pending", async () => {
  const context = createDatabaseContext(load);
  let release!: () => void;
  const restore = context.withRestoreExclusive(async () => new Promise<void>((resolve) => { release = resolve; }));
  const calendar = context.withTransaction(async () => undefined);
  expect(execute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
  release(); await restore; await calendar;
  expect(execute.mock.calls.filter(([sql]) => sql === "BEGIN IMMEDIATE")).toHaveLength(2);
});
```

- [ ] **Step 2: Run red**

Run: `rtk vitest run src/db/index.test.ts src/lib/dataExport.test.ts`

Expected: FAIL because `withRestoreExclusive` is not exported.

- [ ] **Step 3: Add the smallest FIFO coordinator and route writers through it**

```ts
// src/db/index.ts, inside createDatabaseContext
let writeTail: Promise<void> = Promise.resolve();
function serialize<T>(work: DatabaseWork<T>): Promise<T> {
  const result = writeTail.then(() => withTransactionNow(work));
  writeTail = result.then(() => undefined, () => undefined);
  return result;
}
async function withTransactionNow<T>(work: DatabaseWork<T>): Promise<T> {
  const database = await getDb();
  try { await database.execute("BEGIN IMMEDIATE"); const result = await work(database); await database.execute("COMMIT"); return result; }
  catch (error) { try { await database.execute("ROLLBACK"); } catch (rollbackError) { throw mapDatabaseError(rollbackError, "transaction"); } throw mapDatabaseError(error, "transaction"); }
}
const withTransaction = serialize;
const withRestoreExclusive = serialize;
return { getDb, withTransaction, withRestoreExclusive };
```

In `dataExport.ts`, import `withRestoreExclusive` and replace `const db = await getDb(); await db.execute("BEGIN IMMEDIATE"); try {` with `await withRestoreExclusive(async (db) => {`; replace the final `await db.execute("COMMIT"); } catch (error) { await db.execute("ROLLBACK"); throw error; }` with `});`. `calendar_events.ts` already uses `withTransaction`; change `tasks.markReminderSent` to `await withTransaction((db) => db.execute("UPDATE tasks SET reminder_sent = 1 WHERE id = $1", [id]).then(() => undefined));`.

- [ ] **Step 4: Run green**

Run: `rtk vitest run src/db/index.test.ts src/lib/dataExport.test.ts src/lib/reminderScheduler.test.ts`

Expected: PASS; restore begins/commits once and no queued reminder mark occurs inside it.

- [ ] **Step 5: Commit**

```bash
rtk git add src/db/index.ts src/db/index.test.ts src/lib/dataExport.ts src/lib/dataExport.test.ts src/db/repositories/calendar_events.ts src/db/repositories/tasks.ts src/lib/reminderScheduler.test.ts
rtk git commit -m "fix: serialize restore with background database writes"
```

### Task 6: Delete the Unused CalendarProvider Interface

**Files:**
- Delete: `src/lib/calendar/calendarProvider.ts`
- Modify: `src/lib/calendar/googleCalendar.ts`, `src/lib/calendar/googleCalendar.test.ts`, `src/components/calendar/CalendarConnect.tsx`, `src/components/calendar/CalendarEventList.tsx`, `src/components/onboarding/steps/CalendarStep.tsx`, `src/views/CalendarView.tsx`, `src/views/SettingsView.tsx`, and their affected tests.

**Interfaces:**

```ts
export function isGoogleCalendarConfigured(): boolean;
export function authenticateGoogleCalendar(): Promise<boolean>;
export function isGoogleCalendarAuthenticated(): Promise<boolean>;
export function getGoogleCalendarEventsForDate(date: string): Promise<CalendarDayResult>;
export function signOutGoogleCalendar(): Promise<void>;
```

- [ ] **Step 1: Write the direct-function test**

```ts
// src/lib/calendar/googleCalendar.test.ts
it("exports a direct date loader rather than a provider object", async () => {
  await expect(getGoogleCalendarEventsForDate("2026-07-16")).resolves.toMatchObject({ source: "cache" });
});
```

- [ ] **Step 2: Run red**

Run: `rtk vitest run src/lib/calendar/googleCalendar.test.ts`

Expected: FAIL because `getGoogleCalendarEventsForDate` does not exist.

- [ ] **Step 3: Delete the speculative seam and update imports**

```ts
// src/lib/calendar/googleCalendar.ts
export async function getGoogleCalendarEventsForDate(date: string): Promise<CalendarDayResult> {
  try { return await fetchAndCacheEventsForDate(date); }
  catch (error) { return { ...await getCachedResultForDate(date), issue: error instanceof CalendarAuthenticationExpiredError ? "auth-expired" : "offline" }; }
}
export async function authenticateGoogleCalendar() { return startAuthFlow(); }
export async function isGoogleCalendarAuthenticated() { return isAuthenticated(); }
export async function signOutGoogleCalendar() { return signOut(); }
```

Replace every `googleCalendarProvider.method()` call with the matching named function, delete `calendarProvider.ts`, and update mocks to mock named exports. The caller search found no injection or alternate provider, so retain no interface, provider object, factory, or adapter.

- [ ] **Step 4: Run green**

Run: `rtk vitest run src/lib/calendar/googleCalendar.test.ts src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.test.tsx src/components/onboarding/steps/CalendarStep.test.tsx src/views/CalendarView.test.tsx src/views/SettingsView.test.tsx && rtk tsc --noEmit`

Expected: PASS and no import references `calendarProvider` or `googleCalendarProvider`.

- [ ] **Step 5: Commit**

```bash
rtk git add -A src/lib/calendar src/components/calendar src/components/onboarding/steps/CalendarStep.tsx src/components/onboarding/steps/CalendarStep.test.tsx src/views/CalendarView.tsx src/views/CalendarView.test.tsx src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "refactor: use direct Google calendar functions"
```

## Dependencies and Handoff

- Implement after Plan 1: retain its `completeTask`, calendar-cache, and backup data contracts; Task 5 only changes their transaction ownership.
- Plan 3 consumes Task 2's direct calendar functions and Task 5's serialized cache writes for abort/cache behavior.
- Plan 4 consumes Task 1 capture capability gate, Task 2 token boundary, Task 3 Markdown/CSP gates, and Task 4 allowlists.
- Unresolved: confirm in a packaged desktop smoke test that `app_local_data_dir()/aria.db` is the same file opened by `tauri-plugin-sql`; if it differs, change only `capture.rs` to the plugin's resolved path before shipping.

## Self-Review

- Coverage: Tasks 1–6 cover capture capability, native OAuth/API ownership, Markdown/CSP defense, entity patch allowlists, restore-exclusive transaction serialization, and CalendarProvider deletion.
- Placeholder scan: no deferred implementation markers; every task names files, interfaces, red/green commands, and a commit.
- Type consistency: Task 2's native event DTO feeds Task 6 direct functions; Task 5 preserves `withTransaction` for calendar cache and adds `withRestoreExclusive` solely for restore.
