# Plan 2: Capture Hotkey End-to-End Wiring — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the quick-capture hotkey the user records in Settings (or onboarding) actually register with Windows, instead of being stored and silently ignored while Rust hardcodes Ctrl+Shift+Space.

**Architecture:** A new Rust command `set_capture_shortcut` parses a shortcut string (e.g. `"Ctrl+Alt+K"`), unregisters all shortcuts, and registers the new one; the global-shortcut handler stops comparing against the compile-time default so re-registration keeps working. A tiny frontend module `src/lib/hotkey.ts` wraps the command and applies the saved `_meta` value at startup. Settings and the onboarding HotkeyStep both go through it; the onboarding localStorage dead-end (`"aria-hotkey"`, which nothing ever reads) is removed. Single source of truth: the `hotkey` key in the `_meta` table.

**Tech Stack:** Tauri 2 (`tauri-plugin-global-shortcut`, Rust), React 18, TypeScript 5.5, Vitest 2 + Testing Library.

This is Plan 2 of a 6-plan series. It is independent of the other plans. Note: Plan 5 also edits `SettingsView.tsx`/`SettingsView.test.tsx` in a different section — the anchors below are chosen so order doesn't matter.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`**.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies. `@tauri-apps/api` (JS) and `tauri-plugin-global-shortcut` (Rust) are already installed, and `src-tauri/capabilities/default.json` already grants `global-shortcut:allow-register` / `allow-unregister` / `allow-is-registered`.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. The ONLY Rust command allowed is `cargo check` (Task 1). Full end-to-end confirmation of the OS-level shortcut requires a manual `tauri dev` session by the user — note that in the final report instead of running it.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src-tauri/src/lib.rs` | Modify | Generalize the shortcut handler; add + register the `set_capture_shortcut` command. |
| `src/lib/hotkey.ts` | Create | `registerCaptureHotkey()` (invoke wrapper), `applySavedHotkey()` (startup), `DEFAULT_HOTKEY`. |
| `src/lib/hotkey.test.ts` | Create | Unit tests for both functions. |
| `src/App.tsx` | Modify | Apply the saved hotkey once the onboarded app starts. |
| `src/App.test.tsx` | Modify | Mock `./lib/hotkey` so startup stays inert in jsdom. |
| `src/views/SettingsView.tsx` | Modify | Recording a hotkey registers it for real; failure reverts with a status message. |
| `src/views/SettingsView.test.tsx` | Modify | Cover the register-success and register-failure paths. |
| `src/components/onboarding/steps/HotkeyStep.tsx` | Modify | Save to `_meta` + register, instead of dead localStorage. |
| `src/components/onboarding/steps/HotkeyStep.test.tsx` | Create | Cover finish-setup persistence and the failure path. |

---

### Task 0: Baseline

- [ ] **Step 1: Baseline guardrails**

```powershell
rtk git status
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: Rust — generalized handler + `set_capture_shortcut` command

**Files:**
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Produces: Tauri command `set_capture_shortcut(shortcut: String) -> Result<(), String>`, invokable from JS as `invoke("set_capture_shortcut", { shortcut: "Ctrl+Alt+K" })`. Accepted string format: `+`-separated parts, modifiers `Ctrl`/`Shift`/`Alt` plus one key name (`Space`, single letters `A`–`Z`, digits, `F1`–`F12`, arrow names). This matches what the existing recorders in `SettingsView.tsx` and `HotkeyStep.tsx` already produce.

- [ ] **Step 1: Generalize the shortcut handler**

In `src-tauri/src/lib.rs`, find this block inside `.setup(|app| { ... })` (currently lines 32–47):

```rust
                let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_handler(move |app, sc, event| {
                            if sc == &shortcut {
                                if let ShortcutState::Pressed = event.state() {
                                    if let Some(window) = app.get_webview_window("capture") {
                                        let _ = window.show();
                                        let _ = window.set_focus();
                                    }
                                }
                            }
                        })
                        .build(),
                )?;
                app.global_shortcut().register(shortcut)?;
```

Replace it with:

```rust
                let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        // The app only ever registers one shortcut (quick capture), so the
                        // handler acts on whichever shortcut is registered instead of
                        // comparing against the compile-time default — that comparison is
                        // what made runtime re-registration impossible.
                        .with_handler(|app, _shortcut, event| {
                            if let ShortcutState::Pressed = event.state() {
                                if let Some(window) = app.get_webview_window("capture") {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        })
                        .build(),
                )?;
                app.global_shortcut().register(shortcut)?;
```

- [ ] **Step 2: Add the command**

Still in `src-tauri/src/lib.rs`, immediately above the line `#[cfg_attr(mobile, tauri::mobile_entry_point)]`, add:

```rust
/// Re-registers the global quick-capture shortcut from a string like "Ctrl+Shift+Space".
/// This app builds for desktop only; tauri-plugin-global-shortcut is a desktop-target dependency.
#[tauri::command]
fn set_capture_shortcut(app: tauri::AppHandle, shortcut: String) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

    let parsed = shortcut
        .parse::<Shortcut>()
        .map_err(|e| format!("invalid shortcut '{shortcut}': {e:?}"))?;
    app.global_shortcut()
        .unregister_all()
        .map_err(|e| e.to_string())?;
    if let Err(e) = app.global_shortcut().register(parsed) {
        // ponytail: fall back to the default so capture never loses its hotkey entirely
        let fallback = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
        let _ = app.global_shortcut().register(fallback);
        return Err(e.to_string());
    }
    Ok(())
}
```

- [ ] **Step 3: Register the command**

In the same file, replace:

```rust
        .invoke_handler(tauri::generate_handler![
            credentials::store_oauth_token,
            credentials::get_oauth_token,
            credentials::delete_oauth_token,
        ])
```

with:

```rust
        .invoke_handler(tauri::generate_handler![
            credentials::store_oauth_token,
            credentials::get_oauth_token,
            credentials::delete_oauth_token,
            set_capture_shortcut,
        ])
```

- [ ] **Step 4: Verify the Rust side compiles**

```powershell
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: ends with `Finished` and no errors. The first run may take several minutes; do not abort it early. If the compiler reports that the `parse::<Shortcut>()` error type doesn't support `{e:?}`, switch that one `format!` to `.map_err(|e| format!("invalid shortcut '{shortcut}'"))` and re-run.

- [ ] **Step 5: Commit**

```powershell
rtk git add src-tauri/src/lib.rs
rtk git commit -m "feat: set_capture_shortcut command re-registers the capture hotkey"
```

---

### Task 2: `src/lib/hotkey.ts` (frontend wrapper) — TDD

**Files:**
- Create: `src/lib/hotkey.ts`
- Create: `src/lib/hotkey.test.ts`

**Interfaces:**
- Consumes: the Rust command from Task 1; `getMeta` from `src/db/repositories/meta.ts` (signature: `getMeta(key: string): Promise<string | null>`).
- Produces (used by Tasks 3–5):
  - `DEFAULT_HOTKEY: string` — `"Ctrl+Shift+Space"`.
  - `registerCaptureHotkey(hotkey: string): Promise<void>` — throws when the backend rejects.
  - `applySavedHotkey(): Promise<void>` — never throws.

- [ ] **Step 1: Write the failing test**

Create `src/lib/hotkey.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getMeta: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("../db/repositories/meta", () => ({
  getMeta: mocks.getMeta,
  setMeta: vi.fn(),
  deleteMeta: vi.fn(),
}));

import { applySavedHotkey, DEFAULT_HOTKEY, registerCaptureHotkey } from "./hotkey";

describe("hotkey", () => {
  beforeEach(() => {
    mocks.invoke.mockReset().mockResolvedValue(undefined);
    mocks.getMeta.mockReset();
  });

  it("registers a shortcut through the backend command", async () => {
    await registerCaptureHotkey("Ctrl+Alt+K");
    expect(mocks.invoke).toHaveBeenCalledWith("set_capture_shortcut", { shortcut: "Ctrl+Alt+K" });
  });

  it("applies a saved non-default hotkey at startup", async () => {
    mocks.getMeta.mockResolvedValue("Ctrl+Alt+K");
    await applySavedHotkey();
    expect(mocks.getMeta).toHaveBeenCalledWith("hotkey");
    expect(mocks.invoke).toHaveBeenCalledWith("set_capture_shortcut", { shortcut: "Ctrl+Alt+K" });
  });

  it("does nothing when no hotkey is saved", async () => {
    mocks.getMeta.mockResolvedValue(null);
    await applySavedHotkey();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("skips re-registering the default hotkey", async () => {
    mocks.getMeta.mockResolvedValue(DEFAULT_HOTKEY);
    await applySavedHotkey();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("swallows registration failures at startup", async () => {
    mocks.getMeta.mockResolvedValue("Ctrl+Alt+K");
    mocks.invoke.mockRejectedValue(new Error("taken"));
    await expect(applySavedHotkey()).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

```powershell
rtk npx vitest run src/lib/hotkey.test.ts
```

Expected: FAIL — cannot resolve `./hotkey`.

- [ ] **Step 3: Implement**

Create `src/lib/hotkey.ts`:

```ts
import { invoke } from "@tauri-apps/api/core";
import * as metaRepo from "../db/repositories/meta";

export const DEFAULT_HOTKEY = "Ctrl+Shift+Space";

/** Registers `hotkey` as the global quick-capture shortcut. Throws if the backend rejects it. */
export async function registerCaptureHotkey(hotkey: string): Promise<void> {
  await invoke("set_capture_shortcut", { shortcut: hotkey });
}

/**
 * Applies the hotkey saved in `_meta` at startup. Rust registers the default at
 * launch, so this only acts on a saved non-default value. Never throws — a bad
 * saved hotkey must not break app startup.
 */
export async function applySavedHotkey(): Promise<void> {
  try {
    const saved = await metaRepo.getMeta("hotkey");
    if (saved && saved !== DEFAULT_HOTKEY) {
      await registerCaptureHotkey(saved);
    }
  } catch (error) {
    console.error("Failed to apply saved capture hotkey", error);
  }
}
```

- [ ] **Step 4: Run it to verify it passes**

```powershell
rtk npx vitest run src/lib/hotkey.test.ts
```

Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```powershell
rtk git add src/lib/hotkey.ts src/lib/hotkey.test.ts
rtk git commit -m "feat: frontend hotkey module wraps set_capture_shortcut"
```

---

### Task 3: Apply the saved hotkey at app startup

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes: `applySavedHotkey` from Task 2.

- [ ] **Step 1: Mock the hotkey module in App tests first**

In `src/App.test.tsx`, immediately after this existing block:

```tsx
vi.mock("./lib/reminderScheduler", () => ({
  startReminderScheduler: vi.fn(() => vi.fn()),
}));
```

add:

```tsx
vi.mock("./lib/hotkey", () => ({
  applySavedHotkey: vi.fn().mockResolvedValue(undefined),
}));
```

- [ ] **Step 2: Wire the startup call**

In `src/App.tsx`:

Add this import below `import { startReminderScheduler } from "./lib/reminderScheduler";`:

```tsx
import { applySavedHotkey } from "./lib/hotkey";
```

Then replace:

```tsx
  useEffect(() => {
    if (onboarded) {
      requestNotificationPermission();
      const cleanup = startReminderScheduler();
      return cleanup;
    }
  }, [onboarded]);
```

with:

```tsx
  useEffect(() => {
    if (onboarded) {
      requestNotificationPermission();
      applySavedHotkey();
      const cleanup = startReminderScheduler();
      return cleanup;
    }
  }, [onboarded]);
```

- [ ] **Step 3: Verify**

```powershell
rtk npx vitest run src/App.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/App.tsx src/App.test.tsx
rtk git commit -m "feat: apply the saved capture hotkey at startup"
```

---

### Task 4: Settings — recording a hotkey registers it for real

**Files:**
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`

**Interfaces:**
- Consumes: `registerCaptureHotkey` from Task 2; existing `metaRepo.setMeta`.

- [ ] **Step 1: Write the failing tests**

In `src/views/SettingsView.test.tsx`:

1. In the `vi.hoisted` mocks object, after the line `autostartIsEnabled: vi.fn(),` add:

```tsx
  registerCaptureHotkey: vi.fn(),
```

2. After the `vi.mock("@tauri-apps/plugin-autostart", ...)` block, add:

```tsx
vi.mock("../lib/hotkey", () => ({
  registerCaptureHotkey: mocks.registerCaptureHotkey,
  applySavedHotkey: vi.fn(),
  DEFAULT_HOTKEY: "Ctrl+Shift+Space",
}));
```

3. In `beforeEach`, after the line `mocks.autostartIsEnabled.mockResolvedValue(false);` add:

```tsx
    mocks.registerCaptureHotkey.mockReset();
    mocks.registerCaptureHotkey.mockResolvedValue(undefined);
```

4. At the end of the `describe` block (after the `"toggles the rain ambience"` test), add:

```tsx
  it("registers a newly recorded hotkey and persists it", async () => {
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.keyDown(window, { key: "K", ctrlKey: true, altKey: true });

    await waitFor(() =>
      expect(mocks.registerCaptureHotkey).toHaveBeenCalledWith("Ctrl+Alt+K"),
    );
    await waitFor(() =>
      expect(mocks.setMeta).toHaveBeenCalledWith("hotkey", "Ctrl+Alt+K"),
    );
    expect(screen.getByText("Ctrl+Alt+K")).toBeInTheDocument();
  });

  it("reverts the hotkey when registration fails", async () => {
    mocks.registerCaptureHotkey.mockRejectedValue(new Error("taken"));
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.keyDown(window, { key: "K", ctrlKey: true, altKey: true });

    expect(
      await screen.findByText("Couldn't register that shortcut. Keeping the previous one."),
    ).toBeInTheDocument();
    expect(screen.getByText("Ctrl+Shift+Space")).toBeInTheDocument();
    expect(mocks.setMeta).not.toHaveBeenCalledWith("hotkey", "Ctrl+Alt+K");
  });
```

- [ ] **Step 2: Run to verify the new tests fail**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
```

Expected: the two new tests FAIL (`registerCaptureHotkey` never called); the existing tests still pass.

- [ ] **Step 3: Implement in `SettingsView.tsx`**

1. Add this import below `import { exportAllData } from "../lib/dataExport";`:

```tsx
import { registerCaptureHotkey } from "../lib/hotkey";
```

2. Add a status state. After the line `const [testingHotkey, setTestingHotkey] = useState(false);` add:

```tsx
  const [hotkeyStatus, setHotkeyStatus] = useState<string | null>(null);
```

3. Replace the whole `handleHotkeyRecord` function:

```tsx
  const handleHotkeyRecord = () => {
    setTestingHotkey(true);
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.shiftKey) parts.push("Shift");
      if (e.altKey) parts.push("Alt");
      if (e.key !== "Control" && e.key !== "Shift" && e.key !== "Alt" && e.key !== "Meta") {
        parts.push(e.key === " " ? "Space" : e.key.toUpperCase());
        const newHotkey = parts.join("+");
        setHotkey(newHotkey);
        metaRepo.setMeta("hotkey", newHotkey);
        setTestingHotkey(false);
        window.removeEventListener("keydown", handler);
      }
    };
    window.addEventListener("keydown", handler);
  };
```

with:

```tsx
  const handleHotkeyRecord = () => {
    setTestingHotkey(true);
    const previousHotkey = hotkey;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.shiftKey) parts.push("Shift");
      if (e.altKey) parts.push("Alt");
      if (e.key !== "Control" && e.key !== "Shift" && e.key !== "Alt" && e.key !== "Meta") {
        parts.push(e.key === " " ? "Space" : e.key.toUpperCase());
        const newHotkey = parts.join("+");
        setHotkey(newHotkey);
        setTestingHotkey(false);
        window.removeEventListener("keydown", handler);
        registerCaptureHotkey(newHotkey)
          .then(() => metaRepo.setMeta("hotkey", newHotkey))
          .catch(() => {
            // Registration failed — the backend fell back to the default shortcut.
            setHotkey(previousHotkey);
            setHotkeyStatus("Couldn't register that shortcut. Keeping the previous one.");
            setTimeout(() => setHotkeyStatus(null), 4000);
          });
      }
    };
    window.addEventListener("keydown", handler);
  };
```

4. In the "Quick capture" section JSX, replace:

```tsx
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-button border border-border bg-surface-elevated px-4 py-2">
                <span className="font-mono text-sm text-text">{hotkey}</span>
              </div>
              <Button variant="secondary" onClick={handleHotkeyRecord}>
                {testingHotkey ? "Press keys..." : "Change"}
              </Button>
            </div>
```

with:

```tsx
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-button border border-border bg-surface-elevated px-4 py-2">
                  <span className="font-mono text-sm text-text">{hotkey}</span>
                </div>
                <Button variant="secondary" onClick={handleHotkeyRecord}>
                  {testingHotkey ? "Press keys..." : "Change"}
                </Button>
              </div>
              {hotkeyStatus && (
                <span role="status" className="text-xs text-text-tertiary">{hotkeyStatus}</span>
              )}
            </div>
```

- [ ] **Step 4: Run to verify everything passes**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: all pass.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "feat: hotkey change in Settings registers the shortcut for real"
```

---

### Task 5: Onboarding HotkeyStep — persist to `_meta`, drop dead localStorage

Today `HotkeyStep.tsx:33` writes `localStorage.setItem("aria-hotkey", hotkey)` — no code anywhere reads that key, and Settings reads `_meta` instead, so the onboarding choice vanishes.

**Files:**
- Modify: `src/components/onboarding/steps/HotkeyStep.tsx`
- Create: `src/components/onboarding/steps/HotkeyStep.test.tsx`

**Interfaces:**
- Consumes: `registerCaptureHotkey` from Task 2; `setMeta` from `src/db/repositories/meta.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/components/onboarding/steps/HotkeyStep.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HotkeyStep } from "./HotkeyStep";

const mocks = vi.hoisted(() => ({
  setMeta: vi.fn(),
  registerCaptureHotkey: vi.fn(),
}));

vi.mock("../../../db/repositories/meta", () => ({
  getMeta: vi.fn(),
  setMeta: mocks.setMeta,
  deleteMeta: vi.fn(),
}));
vi.mock("../../../lib/hotkey", () => ({
  registerCaptureHotkey: mocks.registerCaptureHotkey,
}));

describe("HotkeyStep", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.setMeta.mockReset().mockResolvedValue(undefined);
    mocks.registerCaptureHotkey.mockReset().mockResolvedValue(undefined);
  });

  it("registers and persists the hotkey on finish", async () => {
    const onComplete = vi.fn();
    render(<HotkeyStep onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "Finish Setup" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(mocks.registerCaptureHotkey).toHaveBeenCalledWith("Ctrl+Shift+Space");
    expect(mocks.setMeta).toHaveBeenCalledWith("hotkey", "Ctrl+Shift+Space");
    expect(localStorage.getItem("aria-hotkey")).toBeNull();
  });

  it("still completes onboarding when registration fails", async () => {
    mocks.registerCaptureHotkey.mockRejectedValue(new Error("nope"));
    const onComplete = vi.fn();
    render(<HotkeyStep onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "Finish Setup" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(mocks.setMeta).not.toHaveBeenCalled();
  });
});
```

Note the mock paths: `HotkeyStep.tsx` sits in `src/components/onboarding/steps/`, so the relative paths are `../../../db/repositories/meta` and `../../../lib/hotkey`.

- [ ] **Step 2: Run to verify it fails**

```powershell
rtk npx vitest run src/components/onboarding/steps/HotkeyStep.test.tsx
```

Expected: FAIL — `registerCaptureHotkey` not called (the current implementation writes localStorage instead).

- [ ] **Step 3: Implement**

In `src/components/onboarding/steps/HotkeyStep.tsx`:

1. Add these imports below `import { Keyboard } from "lucide-react";`:

```tsx
import * as metaRepo from "../../../db/repositories/meta";
import { registerCaptureHotkey } from "../../../lib/hotkey";
```

2. Replace:

```tsx
  // Save the hotkey preference to localStorage (the actual registration is in Rust)
  const saveHotkey = () => {
    localStorage.setItem("aria-hotkey", hotkey);
    onComplete();
  };
```

with:

```tsx
  const saveHotkey = async () => {
    try {
      await registerCaptureHotkey(hotkey);
      await metaRepo.setMeta("hotkey", hotkey);
    } catch (error) {
      // Onboarding must not dead-end on a bad hotkey — the default stays registered.
      console.error("Couldn't register the capture hotkey during onboarding", error);
    }
    onComplete();
  };
```

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/components/onboarding/steps/HotkeyStep.test.tsx
rtk npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/onboarding/steps/HotkeyStep.tsx src/components/onboarding/steps/HotkeyStep.test.tsx
rtk git commit -m "fix: onboarding hotkey persists to _meta and registers for real"
```

---

### Task 6: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: all pass.

- [ ] **Step 2: Report**

List the commits (`rtk git log --oneline -8`), confirm all five commands pass, and note explicitly that the OS-level shortcut change needs one manual `npm run tauri dev` session on the user's machine for end-to-end confirmation (record a hotkey in Settings, press it from another app, capture window must appear).
