# Aria Quick Capture (Floating Window + Hotkey) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a global quick-capture window that opens via a hotkey from anywhere on the system, lets you type a thought, pick type (task/note/reminder) via prefix, and save it instantly.

**Architecture:** A second Tauri window (the quick-capture window) that's separate from the main window. The global shortcut (Ctrl+Shift+Space, configurable) opens/focuses this capture window. The window has a single text input, prefix detection (`t:` task, `n:` note, `r:` reminder), and Enter to save. The capture window writes directly to SQLite via tauri-plugin-sql.

**Tech Stack:** Tauri v2 multi-window, React 18, tauri-plugin-global-shortcut

---

## Prerequisites
- Plans 1-3 complete (foundation with global shortcut, tasks + notes repositories)
- The global shortcut in Plan 1 currently shows the main window — this plan repurposes it to show the capture window

---

## File Structure
```
src/capture/main.tsx, CaptureApp.tsx, capture.css
src-tauri/tauri.conf.json (modify — add capture window)
src-tauri/src/lib.rs (modify — shortcut opens capture window, not main)
```

---

### Task 1: Configure the capture window in Tauri

**Files:** Modify `src-tauri/tauri.conf.json`, `src-tauri/src/lib.rs`

- [ ] **Step 1: Add capture window to tauri.conf.json**

In `src-tauri/tauri.conf.json`, under `"app" > "windows"`, add a second window entry:

```json
    "windows": [
      {
        "title": "Aria",
        "label": "main",
        "width": 1200,
        "height": 800,
        "minWidth": 800,
        "minHeight": 600
      },
      {
        "title": "Quick Capture",
        "label": "capture",
        "width": 500,
        "height": 120,
        "resizable": false,
        "decorations": false,
        "visible": false,
        "transparent": true,
        "alwaysOnTop": true,
        "center": true,
        "skipTaskbar": true
      }
    ],
```

- [ ] **Step 2: Modify lib.rs to open capture window on shortcut**

In `src-tauri/src/lib.rs`, change the global shortcut handler to show the capture window instead of the main window. Find the `with_handler` closure and replace:

```rust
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
```

Also update the tray "show" handler to show the main window (this stays the same, just make sure it references "main").

- [ ] **Step 3: Add a close handler for the capture window (hide instead of close)**

In the `.on_window_event` handler, distinguish between windows:

```rust
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Both windows hide instead of close (app stays in tray)
                if window.label() == "main" || window.label() == "capture" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
```

- [ ] **Step 4: Verify Rust compiles**

Run: `cargo check` (in `src-tauri/`)
Expected: compiles.

---

### Task 2: Create the capture window frontend

**Files:** Create `src/capture/CaptureApp.tsx`, `src/capture/main.tsx`, `src/capture/capture.css`

- [ ] **Step 1: Create src/capture/main.tsx**

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { CaptureApp } from "./CaptureApp";
import "./capture.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <CaptureApp />
  </React.StrictMode>
);
```

- [ ] **Step 2: Create src/capture/capture.css**

```css
@import "../index.css";

body { background: transparent; margin: 0; padding: 0; }
```

- [ ] **Step 3: Create src/capture/CaptureApp.tsx**

```tsx
import { useState, useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import * as tasksRepo from "../db/repositories/tasks";
import * as notesRepo from "../db/repositories/notes";
import { cn } from "../lib/utils";
import { CheckSquare, StickyNote, Bell } from "lucide-react";

type CaptureType = "task" | "note" | "reminder";

export function CaptureApp() {
  const [input, setInput] = useState("");
  const [type, setType] = useState<CaptureType>("task");
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Detect prefix from input
  useEffect(() => {
    const match = input.match(/^([tnr]):\s*(.*)$/);
    if (match) {
      const prefix = match[1];
      const rest = match[2];
      if (prefix === "t") setType("task");
      else if (prefix === "n") setType("note");
      else if (prefix === "r") setType("reminder");
      // Keep the full input including prefix for now — strip on save
    } else {
      // Default based on content? Keep last selected type
    }
  }, [input]);

  const handleSave = async () => {
    let text = input.trim();
    if (!text) { closeWindow(); return; }

    // Strip prefix if present
    const prefixMatch = text.match(/^([tnr]):\s*(.*)$/);
    if (prefixMatch) text = prefixMatch[2];
    if (!text) { closeWindow(); return; }

    if (type === "task") {
      const today = new Date().toISOString().split("T")[0];
      await tasksRepo.createTask({
        title: text, notes: "", due_date: today, due_time: null,
        project_id: null, goal_id: null, reminder_at: null,
        recurrence_rule: null, tags: "[]",
      });
    } else if (type === "note") {
      await notesRepo.createNote({ title: text, content_markdown: text });
    } else if (type === "reminder") {
      const today = new Date().toISOString().split("T")[0];
      await tasksRepo.createTask({
        title: text, notes: "", due_date: today, due_time: null,
        project_id: null, goal_id: null,
        reminder_at: `${today}T09:00:00`,
        recurrence_rule: null, tags: "[]",
      });
    }

    setSaved(true);
    setTimeout(closeWindow, 600);
  };

  const closeWindow = async () => {
    const win = getCurrentWindow();
    await win.hide();
    setInput("");
    setSaved(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); handleSave(); }
    else if (e.key === "Escape") { e.preventDefault(); closeWindow(); }
  };

  const icons = {
    task: <CheckSquare size={16} strokeWidth={1.5} className="text-accent" />,
    note: <StickyNote size={16} strokeWidth={1.5} className="text-accent" />,
    reminder: <Bell size={16} strokeWidth={1.5} className="text-accent" />,
  };

  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3" style={{ height: "100%" }}>
      {icons[type]}
      <input
        ref={inputRef}
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type t: task, n: note, r: reminder..."
        className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
      />
      {saved && <span className="text-xs text-success">Saved</span>}
    </div>
  );
}
```

- [ ] **Step 4: Create an entry HTML for the capture window**

Create a file at the project root called `capture.html`:

```html
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <script>
    const savedTheme = localStorage.getItem("aria-theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
  </script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/capture/main.tsx"></script>
</body>
</html>
```

- [ ] **Step 5: Configure Vite for multi-entry**

In `vite.config.ts`, add `build.rollupOptions.input` for multiple entry points:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        capture: resolve(__dirname, "capture.html"),
      },
    },
  },
});
```

- [ ] **Step 6: Update tauri.conf.json to point capture window at capture.html**

In `src-tauri/tauri.conf.json`, the capture window needs a `url` pointing to the capture page. Update the capture window entry:

```json
      {
        "title": "Quick Capture",
        "label": "capture",
        "url": "capture.html",
        "width": 500,
        "height": 120,
        "resizable": false,
        "decorations": false,
        "visible": false,
        "transparent": true,
        "alwaysOnTop": true,
        "center": true,
        "skipTaskbar": true
      }
```

---

### Task 3: Verify and commit

- [ ] **Step 1: Run tauri dev**

Run: `npm run tauri dev`
Expected: Main window opens normally. Press Ctrl+Shift+Space → a small floating capture window appears (no decorations, always on top, centered). Type "t: Buy milk" → press Enter → "Saved" appears briefly → window hides. Go to Tasks view in main window → "Buy milk" is there with today's date. Type "n: Great idea" → Enter → it appears in Notes. Type "r: Call mom" → Enter → appears in Tasks with a reminder set for 9am today. Press Escape → window hides without saving.

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: quick capture — floating window, prefix detection, global hotkey"
```

---

## Self-Review

**Spec coverage:**
- ✅ Global hotkey (Ctrl+Shift+Space) opens floating capture window from anywhere
- ✅ Works independently of main window state
- ✅ Prefix detection: `t:` task, `n:` note, `r:` reminder
- ✅ Enter to save, Escape to close
- ✅ Window hides (not closes) after saving
- ✅ Tasks get today's date; reminders get 9am today
- ✅ No decorations, always on top, skip taskbar
- ✅ Glassmorphism styling matching the app
- ✅ Configurable hotkey (in Settings — Plan 17)
