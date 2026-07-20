# Plan 4 — Aria Native Capture, Hotkeys, Search Safety, and CSP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Quick Capture authorized and failure-aware, replace destructive hotkey swapping with atomic native state, render Search highlights without raw HTML, and enable a restrictive Tauri content security policy.

**Architecture:** Give the capture window a least-privilege Tauri capability separate from the main window. Keep the active shortcut in Rust-managed state and switch only after candidate registration succeeds. Represent FTS highlights with sentinel characters rendered as React nodes, then remove inline scripts so Tauri can enforce CSP.

**Tech Stack:** Tauri 2 capabilities and managed state, Rust global shortcuts, React, TypeScript, Vitest, SQLite FTS5, HTML/CSP.

---

## Execution order and safety

- This is **Plan 4 of 6**. Execute it after Plans 1–3.
- Plan 1 owns Capture's local-date/reminder timestamp changes. Plan 3 owns Calendar domains in CSP. Do not revert either plan.
- Work from `C:\Users\aesqu\projects\Life-tracker` and obey `GUARDRAILS.md`.
- Prefix every command with `rtk`; stop if unavailable.
- Preserve user changes. Never use `git reset`, `git checkout`, `git clean`, or `git add .`.
- Native capability and hotkey acceptance require a packaged Tauri run; jsdom tests cannot prove OS behavior.

### Task 1: Give Quick Capture least-privilege authority and visible failure states

**Files:**
- Create: `src-tauri/capabilities/capture.json`
- Modify: `capture.html`
- Modify: `src/capture/CaptureApp.tsx`
- Create: `src/capture/CaptureApp.test.tsx`

- [ ] **Step 1: Verify the capability gap**

```powershell
rtk grep '"windows"' src-tauri/capabilities/default.json
rtk grep '"label": "capture"' src-tauri/tauri.conf.json
rtk git status --short
```

Expected: the default capability names only `main`; Tauri config contains `capture`.

- [ ] **Step 2: Write failing Capture behavior tests**

Mock the task/note repositories and `getCurrentWindow().hide`. Test:

1. Enter while save is pending calls the repository once.
2. Successful save shows `Saved`, waits 600ms, hides the window, and clears input.
3. Repository rejection shows `Couldn't save. Try again.`, retains input, and does not hide.
4. Escape hides and clears without saving.
5. The input has accessible name `Quick capture` and the status uses `aria-live="polite"`.

Use fake timers for the 600ms delay and restore them after each test.

- [ ] **Step 3: Run and verify failures**

```powershell
rtk npm run test:run -- src/capture/CaptureApp.test.tsx
```

Expected: FAIL because the component has no pending/error protection or accessible status contract.

- [ ] **Step 4: Create the least-privilege capability**

Create `src-tauri/capabilities/capture.json`:

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "capture-capability",
  "description": "Quick Capture may write tasks and notes and hide its own window.",
  "windows": ["capture"],
  "permissions": [
    "core:window:allow-hide",
    "sql:allow-load",
    "sql:allow-execute"
  ]
}
```

Do not grant filesystem, shell, dialogs, notifications, autostart, or global-shortcut permissions to `capture`.

- [ ] **Step 5: Add document metadata**

In `capture.html`, add inside `<head>`:

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Quick Capture — Aria</title>
```

Do not remove the theme bootstrap yet; Task 4 owns that change.

- [ ] **Step 6: Implement pending/success/error state**

Replace `saved: boolean` with:

```ts
const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
```

At the start of `handleSave`, return when `status === "saving"`. Wrap repository work:

```ts
setStatus("saving");
try {
  // Keep the Plan 1 task/note/reminder creation branches exactly as implemented.
  setStatus("saved");
  setTimeout(() => { void closeWindow(); }, 600);
} catch (error) {
  console.error("Quick Capture save failed", error);
  setStatus("error");
}
```

After a successful hide, reset status to `idle`. On input changes after an error, reset status to `idle` before storing the new input.

Use:

```tsx
<input aria-label="Quick capture" disabled={status === "saving"} ... />
<span aria-live="polite" className="text-xs text-text-tertiary">
  {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Couldn't save. Try again." : ""}
</span>
```

Mark all three decorative type icons `aria-hidden="true"`.

- [ ] **Step 7: Run tests and commit**

```powershell
rtk npm run test:run -- src/capture/CaptureApp.test.tsx
rtk git add src-tauri/capabilities/capture.json capture.html src/capture/CaptureApp.tsx src/capture/CaptureApp.test.tsx
rtk git commit -m "fix: authorize and harden Quick Capture"
```

Expected: PASS.

### Task 2: Make native hotkey switching atomic and observable

**Files:**
- Modify: `src-tauri/src/lib.rs:9-75`
- Modify: `src/lib/hotkey.ts`
- Modify: `src/lib/hotkey.test.ts`
- Modify: `src/views/SettingsView.tsx:16-65`
- Modify: `src/views/SettingsView.test.tsx`
- Modify: `src/components/onboarding/steps/HotkeyStep.tsx:31-40`
- Modify: `src/components/onboarding/steps/HotkeyStep.test.tsx`

- [ ] **Step 1: Write failing frontend active-shortcut tests**

Change the `registerCaptureHotkey` contract to return the active shortcut string. Test:

```ts
mocks.invoke.mockResolvedValue("Ctrl+Alt+K");
await expect(registerCaptureHotkey("Ctrl+Alt+K")).resolves.toBe("Ctrl+Alt+K");
```

Add `getActiveCaptureHotkey()` and test it invokes `get_capture_shortcut` and falls back to `DEFAULT_HOTKEY` only when Rust returns null.

In Settings tests, make candidate registration reject, then make `get_capture_shortcut` resolve `Ctrl+Shift+Space`; assert UI displays that actual value and announces `That shortcut is unavailable. Active shortcut: Ctrl+Shift+Space.`

In onboarding tests, make registration reject and active lookup return the default; assert onboarding completes and `_meta.hotkey` is set to the active default rather than the rejected candidate.

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/lib/hotkey.test.ts src/views/SettingsView.test.tsx src/components/onboarding/steps/HotkeyStep.test.tsx
```

Expected: FAIL because Rust returns void and has no active-shortcut query.

- [ ] **Step 3: Add Rust-managed shortcut state**

At module scope in `src-tauri/src/lib.rs`, add:

```rust
use std::sync::Mutex;
use tauri::State;

const DEFAULT_CAPTURE_SHORTCUT: &str = "Ctrl+Shift+Space";

struct CaptureShortcutState(Mutex<Option<String>>);
```

Replace `set_capture_shortcut` with:

```rust
#[tauri::command]
fn set_capture_shortcut(
    app: tauri::AppHandle,
    state: State<'_, CaptureShortcutState>,
    shortcut: String,
) -> Result<String, String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

    let candidate = shortcut
        .parse::<Shortcut>()
        .map_err(|error| format!("invalid shortcut '{shortcut}': {error:?}"))?;
    let previous_text = state.0.lock().map_err(|_| "shortcut state poisoned".to_string())?.clone();
    if previous_text.as_deref() == Some(shortcut.as_str()) return Ok(shortcut);

    app.global_shortcut().register(candidate).map_err(|error| error.to_string())?;
    if let Some(previous_text) = previous_text {
        let previous = previous_text.parse::<Shortcut>().map_err(|error| error.to_string())?;
        if let Err(error) = app.global_shortcut().unregister(previous) {
            let _ = app.global_shortcut().unregister(candidate);
            return Err(error.to_string());
        }
    }
    *state.0.lock().map_err(|_| "shortcut state poisoned".to_string())? = Some(shortcut.clone());
    Ok(shortcut)
}

#[tauri::command]
fn get_capture_shortcut(state: State<'_, CaptureShortcutState>) -> Result<Option<String>, String> {
    state.0.lock().map(|value| value.clone()).map_err(|_| "shortcut state poisoned".to_string())
}
```

Register both commands. Add to the builder before `.setup(...)`:

```rust
.manage(CaptureShortcutState(Mutex::new(None)))
```

- [ ] **Step 4: Make default registration non-fatal**

In setup, replace `app.global_shortcut().register(shortcut)?;` with:

```rust
match app.global_shortcut().register(shortcut) {
    Ok(()) => {
        if let Ok(mut active) = app.state::<CaptureShortcutState>().0.lock() {
            *active = Some(DEFAULT_CAPTURE_SHORTCUT.to_string());
        }
    }
    Err(error) => eprintln!("Quick Capture shortcut unavailable at startup: {error}"),
}
```

Startup must continue when the default is taken.

- [ ] **Step 5: Reconcile frontend state with Rust**

In `hotkey.ts`:

```ts
export async function registerCaptureHotkey(hotkey: string): Promise<string> {
  return invoke<string>("set_capture_shortcut", { shortcut: hotkey });
}

export async function getActiveCaptureHotkey(): Promise<string> {
  return (await invoke<string | null>("get_capture_shortcut")) ?? DEFAULT_HOTKEY;
}
```

Change `applySavedHotkey` to return the actual string. On registration failure, query Rust, persist the active value to `_meta.hotkey`, log the failure, and return the active value.

In Settings, persist and display the resolved return value after success. On failure, call `getActiveCaptureHotkey()`, display it, persist it, and announce the exact message from Step 1.

In HotkeyStep, persist the returned active shortcut on success; on failure query/persist the actual active shortcut, then complete onboarding.

- [ ] **Step 6: Run TypeScript and Rust verification**

```powershell
rtk npm run test:run -- src/lib/hotkey.test.ts src/views/SettingsView.test.tsx src/components/onboarding/steps/HotkeyStep.test.tsx
rtk cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: all commands pass. If Rust reports that `Shortcut` is moved after registration, clone the candidate only at the two API call sites; do not return to `unregister_all()`.

- [ ] **Step 7: Commit atomic hotkey switching**

```powershell
rtk git add src-tauri/src/lib.rs src/lib/hotkey.ts src/lib/hotkey.test.ts src/views/SettingsView.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/HotkeyStep.tsx src/components/onboarding/steps/HotkeyStep.test.tsx
rtk git commit -m "fix: switch capture hotkeys atomically"
```

### Task 3: Render FTS highlights as React text, never raw HTML

**Files:**
- Modify: `src/db/repositories/search.ts`
- Modify: `src/db/repositories/search.test.ts`
- Create: `src/components/search/HighlightedSnippet.tsx`
- Create: `src/components/search/HighlightedSnippet.test.tsx`
- Modify: `src/components/search/SearchPalette.tsx:253-260`
- Modify: `src/components/search/SearchPalette.test.tsx`

- [ ] **Step 1: Write failing safe-render tests**

Test the component with:

```tsx
render(<HighlightedSnippet snippet={'<img src=x onerror=alert(1)> \u0001milk\u0002'} />);
expect(screen.getByText("milk").tagName).toBe("MARK");
expect(document.querySelector("img")).toBeNull();
expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
```

Update repository tests to expect sentinel markers rather than `<b>` tags. Update SearchPalette fixture snippets to `Buy \u0001milk\u0002 today`.

- [ ] **Step 2: Run and verify failures**

```powershell
rtk npm run test:run -- src/db/repositories/search.test.ts src/components/search/HighlightedSnippet.test.tsx src/components/search/SearchPalette.test.tsx
```

Expected: FAIL because the new component does not exist and repository still emits `<b>`.

- [ ] **Step 3: Emit sentinel markers from SQLite**

In `search.ts`, define:

```ts
export const HIGHLIGHT_START = "\u0001";
export const HIGHLIGHT_END = "\u0002";
```

Change the select expression to interpolate only these static constants:

```ts
`SELECT entity_type, entity_id, title,
        snippet(search_index, 2, '${HIGHLIGHT_START}', '${HIGHLIGHT_END}', '…', 20) AS snippet
 FROM search_index
 WHERE search_index MATCH $1
 ORDER BY rank
 LIMIT 50`
```

Do not interpolate the user query; keep it bound as `$1`.

- [ ] **Step 4: Implement the safe renderer**

Create `HighlightedSnippet.tsx`:

```tsx
import { Fragment } from "react";
import { HIGHLIGHT_END, HIGHLIGHT_START } from "../../db/repositories/search";

export function HighlightedSnippet({ snippet }: { snippet: string }) {
  const nodes: JSX.Element[] = [];
  let cursor = 0;
  let index = 0;
  while (cursor < snippet.length) {
    const start = snippet.indexOf(HIGHLIGHT_START, cursor);
    if (start === -1) {
      nodes.push(<Fragment key={index++}>{snippet.slice(cursor)}</Fragment>);
      break;
    }
    if (start > cursor) nodes.push(<Fragment key={index++}>{snippet.slice(cursor, start)}</Fragment>);
    const end = snippet.indexOf(HIGHLIGHT_END, start + HIGHLIGHT_START.length);
    if (end === -1) {
      nodes.push(<Fragment key={index++}>{snippet.slice(start + HIGHLIGHT_START.length)}</Fragment>);
      break;
    }
    nodes.push(<mark key={index++} className="bg-transparent font-semibold text-text">{snippet.slice(start + HIGHLIGHT_START.length, end)}</mark>);
    cursor = end + HIGHLIGHT_END.length;
  }
  return <>{nodes}</>;
}
```

In SearchPalette, replace the `dangerouslySetInnerHTML` span with:

```tsx
<span className="block truncate text-xs text-text-tertiary">
  <HighlightedSnippet snippet={result.snippet} />
</span>
```

Import the component. There must be no `dangerouslySetInnerHTML` in Search.

- [ ] **Step 5: Run tests and commit**

```powershell
rtk npm run test:run -- src/db/repositories/search.test.ts src/components/search/HighlightedSnippet.test.tsx src/components/search/SearchPalette.test.tsx
rtk grep 'dangerouslySetInnerHTML' src/components/search
rtk git add src/db/repositories/search.ts src/db/repositories/search.test.ts src/components/search/HighlightedSnippet.tsx src/components/search/HighlightedSnippet.test.tsx src/components/search/SearchPalette.tsx src/components/search/SearchPalette.test.tsx
rtk git commit -m "fix: render search highlights without raw HTML"
```

Expected: tests pass; grep returns no match and may exit 1 as expected.

### Task 4: Remove inline theme scripts and enable CSP

**Files:**
- Create: `src/themeBootstrap.ts`
- Create: `src/themeBootstrap.test.ts`
- Modify: `index.html`
- Modify: `capture.html`
- Modify: `src-tauri/tauri.conf.json:37`

- [ ] **Step 1: Write the failing theme bootstrap test**

Test by setting `localStorage.aria-theme` to `light`, dynamically importing the module after `vi.resetModules()`, and asserting `document.documentElement.dataset.theme === "light"`. Add a second test for absent/invalid values and expect `dark`.

- [ ] **Step 2: Implement the bootstrap module**

Create:

```ts
const savedTheme = localStorage.getItem("aria-theme");
document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
```

Run:

```powershell
rtk npm run test:run -- src/themeBootstrap.test.ts
```

Expected: PASS.

- [ ] **Step 3: Replace both inline scripts**

In both HTML files, delete the inline `<script>...</script>` block and insert before the application entry script:

```html
<script type="module" src="/src/themeBootstrap.ts"></script>
```

Keep the application entry scripts unchanged.

- [ ] **Step 4: Set the exact CSP**

Replace `"security": { "csp": null }` with:

```json
"security": {
  "csp": "default-src 'self'; connect-src 'self' ipc: http://ipc.localhost http://localhost:1420 ws://localhost:1420 https://oauth2.googleapis.com https://www.googleapis.com; img-src 'self' asset: http://asset.localhost data:; font-src 'self' asset: http://asset.localhost data:; style-src 'self' 'unsafe-inline'; script-src 'self'"
}
```

`style-src 'unsafe-inline'` remains because Vite/Tailwind injects styles during development. Do not add `'unsafe-eval'` or script `'unsafe-inline'`.

- [ ] **Step 5: Build, run tests, and commit**

```powershell
rtk npm run test:run -- src/themeBootstrap.test.ts
rtk npm run build
rtk cargo check --manifest-path src-tauri/Cargo.toml
rtk git add src/themeBootstrap.ts src/themeBootstrap.test.ts index.html capture.html src-tauri/tauri.conf.json
rtk git commit -m "security: enable Tauri content policy"
```

Expected: all commands pass.

### Task 5: Repair the development verification entry points

**Files:**
- Modify: `.claude/launch.json:8`
- Modify: `package.json:scripts`

- [ ] **Step 1: Correct the strict Vite port**

Change `.claude/launch.json` port from `5173` to `1420`.

- [ ] **Step 2: Add one verification script**

Add under `scripts` in `package.json`:

```json
"check": "npm run build && npm run check:contrast && npm run check:ui-patterns && npm run test:run"
```

Do not rename existing scripts.

- [ ] **Step 3: Run the combined check**

```powershell
rtk npm run check
```

Expected: TypeScript/Vite build passes, contrast passes, UI patterns pass, and all Vitest files pass.

- [ ] **Step 4: Commit developer entry points**

```powershell
rtk git add .claude/launch.json package.json
rtk git commit -m "chore: align Aria development checks"
```

### Task 6: Verify Plan 4 in the packaged app

**Files:**
- No production changes expected

- [ ] **Step 1: Run complete automated verification**

```powershell
rtk npm run check
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: every command exits 0.

- [ ] **Step 2: Run Tauri and inspect CSP before functional checks**

```powershell
rtk npm run tauri dev
```

Expected: no CSP violation blocks Tauri IPC, fonts, styles, Google token fetch, Calendar API fetch, or Vite HMR. A violation is a failure: copy the exact blocked directive and stop rather than broadening CSP casually.

- [ ] **Step 3: Perform native acceptance checks**

1. Default shortcut opens and focuses Quick Capture.
2. `t:`, `n:`, and `r:` each save successfully.
3. Force a repository failure; Capture retains input and remains open.
4. Choose an available custom shortcut; it replaces the previous shortcut.
5. Attempt a known occupied shortcut; the previous shortcut continues working and Settings displays it.
6. Occupy the default shortcut before launch; Aria still opens and Settings reports capture unavailable/actual state.
7. Search a note containing literal `<img src=x onerror=alert(1)>`; it renders as text and creates no image element.
8. Dark/light bootstrap applies before the main UI and capture UI become visible.

- [ ] **Step 4: Inspect final scope**

```powershell
rtk git status --short
rtk git log --oneline -6
```

Expected: only Plan 4 files appear in Plan 4 commits. Stop and report any mismatch before Plan 5.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute Plan 4 only after Plans 1–3 pass. Do not start Plan 5 until every Plan 4 manual and automated check passes.
