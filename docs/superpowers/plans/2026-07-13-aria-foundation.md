# Aria Foundation & App Shell — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a working Tauri v2 + React + Tailwind v4 desktop app with both themes, sidebar navigation, system tray, global shortcut, DB connection, first-run onboarding, and test infrastructure.

**Architecture:** Tauri v2 shell with React frontend. SQLite via tauri-plugin-sql (TypeScript repository pattern). Design tokens as CSS custom properties in Tailwind v4 @theme, switchable via data-theme attribute. UI settings in localStorage; data in SQLite. System tray + close-to-tray + global shortcut in Rust. Keyring for OAuth token storage.

**Tech Stack:** Tauri v2, React 18, TypeScript, Tailwind CSS v4, tauri-plugin-sql, tauri-plugin-notification, tauri-plugin-global-shortcut, keyring, Vitest, @testing-library/react

---

## File Structure

```
Life-tracker/
├── package.json, tsconfig.json, vite.config.ts, vitest.config.ts, index.html
├── src/
│   ├── main.tsx, App.tsx, index.css
│   ├── lib/utils.ts
│   ├── db/index.ts, db/repositories/meta.ts, meta.test.ts
│   ├── stores/theme.tsx
│   ├── components/ui/Card.tsx, Button.tsx, ThemeToggle.tsx
│   ├── components/layout/AppShell.tsx, Sidebar.tsx
│   ├── components/onboarding/OnboardingWizard.tsx
│   ├── views/HomeView.tsx, GoalsView.tsx, ProjectsView.tsx, TasksView.tsx, NotesView.tsx, CalendarView.tsx, SettingsView.tsx
│   └── test/setup.ts, test/mocks/tauri-sql.ts
├── src-tauri/
│   ├── Cargo.toml, build.rs, tauri.conf.json
│   ├── capabilities/default.json, icons/
│   └── src/main.rs, lib.rs, migrations.rs, credentials.rs
└── docs/superpowers/plans/design-brief.md (already exists)
```

---

### Task 1: Create project config files and install dependencies

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "aria",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "tauri": "tauri",
    "test": "vitest",
    "test:run": "vitest run"
  },
  "dependencies": {
    "@fontsource/bricolage-grotesque": "^5.0.0",
    "@fontsource/crimson-pro": "^5.0.0",
    "@tauri-apps/api": "^2.0.0",
    "@tauri-apps/plugin-notification": "^2.0.0",
    "@tauri-apps/plugin-sql": "^2.0.0",
    "lucide-react": "^0.400.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@testing-library/jest-dom": "^6.4.0",
    "@testing-library/react": "^16.0.0",
    "@tauri-apps/cli": "^2.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "jsdom": "^24.0.0",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.5.0",
    "vite": "^5.4.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Run npm install**

Run: `npm install`
Expected: packages install without errors (1-2 min).

- [ ] **Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src", "vite.config.ts", "vitest.config.ts"]
}
```

- [ ] **Step 4: Create vite.config.ts**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
});
```

- [ ] **Step 5: Create index.html**

```html
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aria</title>
  <script>
    const savedTheme = localStorage.getItem("aria-theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
  </script>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
```

---

### Task 2: Create Tauri v2 Rust backend

**Files:** Create all files under `src-tauri/`

- [ ] **Step 1: Create src-tauri/Cargo.toml**

```toml
[package]
name = "aria"
version = "0.1.0"
edition = "2021"

[lib]
name = "aria_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = ["tray-icon"] }
tauri-plugin-sql = { version = "2", features = ["sqlite"] }
tauri-plugin-notification = "2"
keyring = { version = "3", features = ["windows-native"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"

[target.'cfg(not(any(target_os = "android", target_os = "ios")))'.dependencies]
tauri-plugin-global-shortcut = "2"
```

- [ ] **Step 2: Create src-tauri/build.rs**

```rust
fn main() {
    tauri_build::build()
}
```

- [ ] **Step 3: Create src-tauri/tauri.conf.json**

```json
{
  "$schema": "../src-tauri/gen/schemas/desktop-schema.json",
  "productName": "Aria",
  "version": "0.1.0",
  "identifier": "com.aria.app",
  "build": {
    "beforeDevCommand": "npm run dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "windows": [
      { "title": "Aria", "width": 1200, "height": 800, "minWidth": 800, "minHeight": 600 }
    ],
    "security": { "csp": null }
  },
  "bundle": {
    "active": true,
    "targets": "all",
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"]
  },
  "plugins": { "sql": { "preload": ["sqlite:aria.db"] } }
}
```

- [ ] **Step 4: Create src-tauri/capabilities/default.json**

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "main-capability",
  "description": "Capability for the main window",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "sql:default", "sql:allow-execute", "sql:allow-select", "sql:allow-load",
    "notification:default",
    "global-shortcut:allow-is-registered", "global-shortcut:allow-register", "global-shortcut:allow-unregister"
  ]
}
```

- [ ] **Step 5: Create src-tauri/src/main.rs**

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    aria_lib::run();
}
```

- [ ] **Step 6: Create src-tauri/src/migrations.rs**

```rust
use tauri_plugin_sql::{Migration, MigrationKind};

pub fn get_migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "create_meta_table",
        sql: "CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
        kind: MigrationKind::Up,
    }]
}
```

- [ ] **Step 7: Create src-tauri/src/credentials.rs**

```rust
use keyring::Entry;

const SERVICE: &str = "com.aria.app";
const USERNAME: &str = "oauth-token";

#[tauri::command]
pub fn store_oauth_token(token: String) -> Result<(), String> {
    let entry = Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?;
    entry.set_password(&token).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_oauth_token() -> Result<Option<String>, String> {
    let entry = Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(password) => Ok(Some(password)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn delete_oauth_token() -> Result<(), String> {
    let entry = Entry::new(SERVICE, USERNAME).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
```

- [ ] **Step 8: Create src-tauri/src/lib.rs**

```rust
mod credentials;
mod migrations;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Manager, WindowEvent};
use tauri_plugin_sql::Builder as SqlBuilder;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            SqlBuilder::default()
                .add_migrations("sqlite:aria.db", migrations::get_migrations())
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            credentials::store_oauth_token,
            credentials::get_oauth_token,
            credentials::delete_oauth_token,
        ])
        .setup(|app| {
            #[cfg(desktop)]
            {
                use tauri_plugin_global_shortcut::{
                    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState,
                };
                let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
                app.handle().plugin(
                    tauri_plugin_global_shortcut::Builder::new()
                        .with_handler(move |app, sc, event| {
                            if sc == &shortcut {
                                if let ShortcutState::Pressed = event.state() {
                                    if let Some(window) = app.get_webview_window("main") {
                                        let _ = window.show();
                                        let _ = window.unminimize();
                                        let _ = window.set_focus();
                                    }
                                }
                            }
                        })
                        .build(),
                )?;
                app.global_shortcut().register(shortcut)?;
            }

            let show_i = MenuItem::with_id(app, "show", "Show Aria", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::with_id("main-tray")
                .tooltip("Aria")
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => { app.exit(0); }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up, ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

- [ ] **Step 9: Generate placeholder app icons**

```powershell
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap(512, 512)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 247, 111, 83))
$g.FillRectangle($brush, 0, 0, 512, 512)
$bmp.Save("src-tauri\icon.png", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
```

Then: `npx @tauri-apps/cli icon src-tauri\icon.png`
Expected: icons generated in `src-tauri/icons/`.

- [ ] **Step 10: Verify Rust compiles**

Run: `cargo check` (in src-tauri/)
Expected: compiles without errors (first run downloads deps, 3-5 min).

---

### Task 3: Set up Tailwind v4, design tokens, and fonts

**Files:** Create `src/index.css`, `src/main.tsx`, `src/App.tsx` (placeholder)

- [ ] **Step 1: Create src/index.css**

```css
@import "tailwindcss";

@font-face { font-family: "Bricolage Grotesque"; src: url("/fonts/BricolageGrotesque-Regular.woff2") format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "Bricolage Grotesque"; src: url("/fonts/BricolageGrotesque-SemiBold.woff2") format("woff2"); font-weight: 600; font-display: swap; }
@font-face { font-family: "Bricolage Grotesque"; src: url("/fonts/BricolageGrotesque-Bold.woff2") format("woff2"); font-weight: 700; font-display: swap; }
@font-face { font-family: "Crimson Pro"; src: url("/fonts/CrimsonPro-Regular.woff2") format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "Crimson Pro"; src: url("/fonts/CrimsonPro-SemiBold.woff2") format("woff2"); font-weight: 600; font-display: swap; }

@theme {
  --color-accent: #f76f53;
  --color-accent-hover: #e55a3e;
  --color-accent-muted: #d4604a;
  --color-success: #7ca982;
  --color-warning: #d4a574;
  --font-sans: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-serif: "Crimson Pro", ui-serif, Georgia, serif;
  --radius-card: 16px;
  --radius-button: 12px;
  --radius-input: 10px;
}

:root[data-theme="dark"] {
  --bg: #1a1816; --surface: #252220; --surface-elevated: #2e2b28;
  --border: #3a3633; --text: #e8e3dc; --text-secondary: #a09a91; --text-tertiary: #6b6660;
  --glass: rgba(255,255,255,0.05); --glass-border: rgba(255,255,255,0.08); --shadow: rgba(0,0,0,0.3);
}

:root[data-theme="light"] {
  --bg: #f5f1e8; --surface: #fffbf2; --surface-elevated: #ffffff;
  --border: #e0d9cc; --text: #2e2e2e; --text-secondary: #6b6660; --text-tertiary: #9a948a;
  --glass: rgba(255,255,255,0.6); --glass-border: rgba(0,0,0,0.06); --shadow: rgba(0,0,0,0.08);
}

@theme inline {
  --color-bg: var(--bg);
  --color-surface: var(--surface);
  --color-surface-elevated: var(--surface-elevated);
  --color-border: var(--border);
  --color-text: var(--text);
  --color-text-secondary: var(--text-secondary);
  --color-text-tertiary: var(--text-tertiary);
}

body { background-color: var(--bg); color: var(--text); font-family: var(--font-sans); margin: 0; -webkit-font-smoothing: antialiased; }

@utility glass {
  background: var(--glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border);
}

::-webkit-scrollbar { width: 8px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
::-webkit-scrollbar-thumb:hover { background: var(--text-tertiary); }
```

- [ ] **Step 2: Copy font files to public/fonts/**

```powershell
New-Item -ItemType Directory -Path "public/fonts" -Force
Copy-Item "node_modules/@fontsource/bricolage-grotesque/files/*latin-400*.woff2" "public/fonts/BricolageGrotesque-Regular.woff2"
Copy-Item "node_modules/@fontsource/bricolage-grotesque/files/*latin-600*.woff2" "public/fonts/BricolageGrotesque-SemiBold.woff2"
Copy-Item "node_modules/@fontsource/bricolage-grotesque/files/*latin-700*.woff2" "public/fonts/BricolageGrotesque-Bold.woff2"
Copy-Item "node_modules/@fontsource/crimson-pro/files/*latin-400*.woff2" "public/fonts/CrimsonPro-Regular.woff2"
Copy-Item "node_modules/@fontsource/crimson-pro/files/*latin-600*.woff2" "public/fonts/CrimsonPro-SemiBold.woff2"
```

If filenames differ, list files: `Get-ChildItem node_modules/@fontsource/bricolage-grotesque/files/` and match the patterns.

- [ ] **Step 3: Create src/main.tsx**

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 4: Create placeholder src/App.tsx**

```tsx
export default function App() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-bg text-text">
      <p className="font-serif text-2xl">Aria</p>
    </div>
  );
}
```

- [ ] **Step 5: Verify Tauri dev launches**

Run: `npm run tauri dev`
Expected: Aria window opens showing "Aria" in serif on dark warm background. Close button hides to tray. Ctrl+Shift+Space shows window. Tray menu has Show/Quit. Press Ctrl+C to stop.

---

### Task 4: Create utility functions

**Files:** Create `src/lib/utils.ts`

- [ ] **Step 1: Create src/lib/utils.ts**

```ts
export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(date);
}

export function getGreeting(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
```

---

### Task 5: Create theme system

**Files:** Create `src/stores/theme.tsx`, `src/components/ui/ThemeToggle.tsx`

- [ ] **Step 1: Create src/stores/theme.tsx**

```tsx
import { createContext, useContext, useState, useEffect, ReactNode } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    return (localStorage.getItem("aria-theme") as Theme) || "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("aria-theme", theme);
  }, [theme]);

  const toggleTheme = () => setThemeState((p) => (p === "dark" ? "light" : "dark"));
  const setTheme = (t: Theme) => setThemeState(t);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
```

- [ ] **Step 2: Create src/components/ui/ThemeToggle.tsx**

```tsx
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../stores/theme";
import { cn } from "../../lib/utils";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      onClick={toggleTheme}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-button",
        "text-text-secondary hover:text-text hover:bg-surface-elevated",
        "transition-colors duration-200"
      )}
      aria-label="Toggle theme"
    >
      {theme === "dark" ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}
    </button>
  );
}
```

---

### Task 6: Create base UI components

**Files:** Create `src/components/ui/Card.tsx`, `src/components/ui/Button.tsx`

- [ ] **Step 1: Create src/components/ui/Card.tsx**

```tsx
import { cn } from "../../lib/utils";

interface CardProps { children: React.ReactNode; className?: string; elevated?: boolean; }

export function Card({ children, className, elevated = false }: CardProps) {
  return (
    <div className={cn("rounded-card border border-border p-6 shadow-sm transition-all duration-200", elevated ? "bg-surface-elevated" : "bg-surface", className)}>
      {children}
    </div>
  );
}

interface CardTitleProps { children: React.ReactNode; className?: string; }
export function CardTitle({ children, className }: CardTitleProps) {
  return <h3 className={cn("mb-4 font-serif text-lg text-text", className)}>{children}</h3>;
}
```

- [ ] **Step 2: Create src/components/ui/Button.tsx**

```tsx
import { cn } from "../../lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost";
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: React.ReactNode;
}

export function Button({ variant = "primary", className, children, ...props }: ButtonProps) {
  const base = "inline-flex items-center justify-center gap-2 rounded-button px-4 py-2 font-sans text-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-white hover:bg-accent-hover shadow-sm",
    secondary: "bg-surface-elevated text-text border border-border hover:bg-surface",
    ghost: "text-text-secondary hover:text-text hover:bg-surface-elevated",
  };
  return <button className={cn(base, variants[variant], className)} {...props}>{children}</button>;
}
```

---

### Task 7: Create DB connection singleton and meta repository

**Files:** Create `src/test/mocks/tauri-sql.ts`, `src/db/index.ts`, `src/db/repositories/meta.ts`, `src/db/repositories/meta.test.ts`, `vitest.config.ts`, `src/test/setup.ts`

- [ ] **Step 1: Create vitest.config.ts**

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", globals: true, setupFiles: ["./src/test/setup.ts"] },
});
```

- [ ] **Step 2: Create src/test/setup.ts**

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 3: Create src/test/mocks/tauri-sql.ts**

```ts
import { vi } from "vitest";

export const mockSelect = vi.fn();
export const mockExecute = vi.fn();

vi.mock("@tauri-apps/plugin-sql", () => ({
  default: { load: vi.fn().mockResolvedValue({ select: mockSelect, execute: mockExecute }) },
}));
```

- [ ] **Step 4: Create the failing test src/db/repositories/meta.test.ts**

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import "../test/mocks/tauri-sql";
import { getMeta, setMeta, deleteMeta } from "./meta";

describe("meta repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("getMeta returns value when key exists", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ value: "dark" }]);
    const result = await getMeta("theme");
    expect(result).toBe("dark");
    expect(mockSelect).toHaveBeenCalledWith("SELECT value FROM _meta WHERE key = $1", ["theme"]);
  });

  it("getMeta returns null when key does not exist", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([]);
    const result = await getMeta("nonexistent");
    expect(result).toBeNull();
  });

  it("setMeta inserts or updates a value", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await setMeta("theme", "light");
    expect(mockExecute).toHaveBeenCalledWith("INSERT INTO _meta (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = $2", ["theme", "light"]);
  });

  it("deleteMeta removes a key", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await deleteMeta("theme");
    expect(mockExecute).toHaveBeenCalledWith("DELETE FROM _meta WHERE key = $1", ["theme"]);
  });
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `npx vitest run src/db/repositories/meta.test.ts`
Expected: FAIL — module `./meta` not found.

- [ ] **Step 6: Create src/db/index.ts**

```ts
import Database from "@tauri-apps/plugin-sql";

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) { db = await Database.load("sqlite:aria.db"); }
  return db;
}
```

- [ ] **Step 7: Create src/db/repositories/meta.ts**

```ts
import { getDb } from "../index";

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>("SELECT value FROM _meta WHERE key = $1", [key]);
  return rows.length > 0 ? rows[0].value : null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute("INSERT INTO _meta (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = $2", [key, value]);
}

export async function deleteMeta(key: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM _meta WHERE key = $1", [key]);
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `npx vitest run src/db/repositories/meta.test.ts`
Expected: PASS — all 4 tests pass.

---

### Task 8: Create app shell and sidebar

**Files:** Create `src/components/layout/Sidebar.tsx`, `src/components/layout/AppShell.tsx`

- [ ] **Step 1: Create src/components/layout/Sidebar.tsx**

```tsx
import { Home, Target, FolderKanban, CheckSquare, StickyNote, Calendar, Settings } from "lucide-react";
import { cn } from "../../lib/utils";
import { ThemeToggle } from "../ui/ThemeToggle";

export type ViewId = "home" | "goals" | "projects" | "tasks" | "notes" | "calendar" | "settings";

interface SidebarProps { activeView: ViewId; onNavigate: (view: ViewId) => void; }

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "goals", label: "Goals", icon: Target },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "calendar", label: "Calendar", icon: Calendar },
];

export function Sidebar({ activeView, onNavigate }: SidebarProps) {
  return (
    <nav className="glass flex h-full w-64 flex-col border-r border-border p-4">
      <div className="mb-8 px-2"><h1 className="font-serif text-2xl text-text">Aria</h1></div>
      <div className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button key={item.id} onClick={() => onNavigate(item.id)}
              className={cn("flex items-center gap-3 rounded-button px-3 py-2 text-sm transition-all duration-200",
                isActive ? "bg-accent/10 text-accent" : "text-text-secondary hover:text-text hover:bg-surface-elevated")}>
              <Icon size={18} strokeWidth={1.5} /><span>{item.label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <button onClick={() => onNavigate("settings")}
          className={cn("flex items-center gap-3 rounded-button px-3 py-2 text-sm transition-all duration-200",
            activeView === "settings" ? "bg-accent/10 text-accent" : "text-text-secondary hover:text-text hover:bg-surface-elevated")}>
          <Settings size={18} strokeWidth={1.5} /><span>Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </nav>
  );
}
```

- [ ] **Step 2: Create src/components/layout/AppShell.tsx**

```tsx
import { ReactNode } from "react";

interface AppShellProps { sidebar: ReactNode; children: ReactNode; }

export function AppShell({ sidebar, children }: AppShellProps) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      {sidebar}
      <main className="flex-1 overflow-y-auto p-8">{children}</main>
    </div>
  );
}
```

---

### Task 9: Create view stubs and placeholder onboarding

**Files:** Create `src/views/HomeView.tsx`, `GoalsView.tsx`, `ProjectsView.tsx`, `TasksView.tsx`, `NotesView.tsx`, `CalendarView.tsx`, `SettingsView.tsx`, `src/components/onboarding/OnboardingWizard.tsx`, modify `src/App.tsx`

- [ ] **Step 1: Create all view stubs**

For each of `GoalsView.tsx`, `ProjectsView.tsx`, `TasksView.tsx`, `NotesView.tsx`, `CalendarView.tsx`, `SettingsView.tsx` — create in `src/views/` with this pattern (replace name/description):

```tsx
export function GoalsView() {
  return (
    <div>
      <h2 className="font-serif text-2xl text-text">Goals</h2>
      <p className="mt-2 text-text-secondary">Your missions, goals, and daily systems.</p>
    </div>
  );
}
```

Use these descriptions: Goals="Your missions, goals, and daily systems.", Projects="Group related tasks toward a bigger outcome.", Tasks="What needs doing.", Notes="A space for your thoughts.", Calendar="Your schedule at a glance.", Settings="Configure Aria to your liking."

- [ ] **Step 2: Create src/views/HomeView.tsx (empty state)**

```tsx
import { formatDate, getGreeting } from "../lib/utils";
import { Card, CardTitle } from "../components/ui/Card";
import { CheckSquare, Calendar, Sparkles } from "lucide-react";

export function HomeView() {
  const now = new Date();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm text-text-tertiary">{formatDate(now)}</p>
        <h2 className="font-serif text-3xl text-text">{getGreeting(now)}</h2>
      </div>
      <div className="rounded-card border border-border bg-surface px-6 py-4">
        <div className="flex items-center gap-2">
          <Sparkles size={16} strokeWidth={1.5} className="text-accent" />
          <input type="text" placeholder="What matters today?"
            className="w-full bg-transparent font-serif text-lg text-text placeholder:text-text-tertiary focus:outline-none" />
        </div>
      </div>
      <Card>
        <CardTitle><div className="flex items-center gap-2"><CheckSquare size={18} strokeWidth={1.5} />Today's Tasks</div></CardTitle>
        <p className="text-sm text-text-tertiary">No tasks for today. Add one to get started.</p>
      </Card>
      <Card>
        <CardTitle><div className="flex items-center gap-2"><Calendar size={18} strokeWidth={1.5} />Today's Schedule</div></CardTitle>
        <p className="text-sm text-text-tertiary">No events today. Connect your calendar in Settings.</p>
      </Card>
    </div>
  );
}
```

- [ ] **Step 3: Create placeholder OnboardingWizard**

```tsx
import { ThemeProvider, useTheme } from "../../stores/theme";
import { Button, Card } from "../ui/Button";
import { cn } from "../../lib/utils";

export function OnboardingWizard({ onComplete }: { onComplete: () => void }) {
  const { setTheme, theme } = useTheme();
  return (
    <ThemeProvider>
      <div className="flex h-screen w-screen items-center justify-center bg-bg">
        <Card className="max-w-lg text-center" elevated>
          <h1 className="mb-2 font-serif text-3xl text-text">Aria</h1>
          <p className="mb-8 text-text-secondary">A calm space for your goals, tasks, and thoughts.</p>
          <p className="mb-6 text-sm text-text-secondary">Choose your theme:</p>
          <div className="mb-8 flex justify-center gap-4">
            <button onClick={() => setTheme("dark")} className={cn("rounded-card border-2 p-6 transition-all", theme === "dark" ? "border-accent" : "border-border")}>
              <div className="mb-2 h-16 w-24 rounded-lg" style={{ background: "#1a1816" }} />
              <span className="text-sm text-text">Dark</span>
            </button>
            <button onClick={() => setTheme("light")} className={cn("rounded-card border-2 p-6 transition-all", theme === "light" ? "border-accent" : "border-border")}>
              <div className="mb-2 h-16 w-24 rounded-lg" style={{ background: "#f5f1e8" }} />
              <span className="text-sm text-text">Light</span>
            </button>
          </div>
          <Button onClick={onComplete}>Begin</Button>
        </Card>
      </div>
    </ThemeProvider>
  );
}
```

Note: import `Card` from `../ui/Card` not `../ui/Button`. Fix the import line: `import { Button } from "../ui/Button"; import { Card } from "../ui/Card";`

- [ ] **Step 4: Update src/App.tsx with shell + view routing**

```tsx
import { useState } from "react";
import { ThemeProvider } from "./stores/theme";
import { AppShell } from "./components/layout/AppShell";
import { Sidebar, ViewId } from "./components/layout/Sidebar";
import { HomeView } from "./views/HomeView";
import { GoalsView } from "./views/GoalsView";
import { ProjectsView } from "./views/ProjectsView";
import { TasksView } from "./views/TasksView";
import { NotesView } from "./views/NotesView";
import { CalendarView } from "./views/CalendarView";
import { SettingsView } from "./views/SettingsView";
import { OnboardingWizard } from "./components/onboarding/OnboardingWizard";

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>("home");
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem("aria-onboarded") === "true");

  if (!onboarded) {
    return (
      <ThemeProvider>
        <OnboardingWizard onComplete={() => { localStorage.setItem("aria-onboarded", "true"); setOnboarded(true); }} />
      </ThemeProvider>
    );
  }

  const views: Record<ViewId, JSX.Element> = {
    home: <HomeView />, goals: <GoalsView />, projects: <ProjectsView />,
    tasks: <TasksView />, notes: <NotesView />, calendar: <CalendarView />, settings: <SettingsView />,
  };

  return (
    <ThemeProvider>
      <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
        {views[activeView]}
      </AppShell>
    </ThemeProvider>
  );
}
```

---

### Task 10: Initialize git repo and verify everything

- [ ] **Step 1: Create .gitignore**

```
node_modules/
dist/
src-tauri/target/
src-tauri/gen/
*.log
.env
.DS_Store
```

- [ ] **Step 2: Initialize git and make initial commit**

Run:
```
git init
git add .
git commit -m "feat: foundation — Tauri v2 + React + Tailwind v4 shell, themes, sidebar, tray, DB connection"
```

- [ ] **Step 3: Final verification — run tauri dev and test all features**

Run: `npm run tauri dev`

Verify all of:
1. App opens, shows sidebar + Home dashboard with date/greeting/intention line
2. Clicking each sidebar item navigates to the corresponding stub view
3. Theme toggle switches between dark and light (both warm)
4. Close button hides to tray; tray icon shows "Aria"
5. Right-click tray → Show Aria / Quit both work
6. Ctrl+Shift+Space brings window to front from any state
7. First-run: delete `localStorage.aria-onboarded`, reload → onboarding shows theme choice + Begin
8. `npx vitest run` passes the meta repository tests

- [ ] **Step 4: Commit final state**

Run: `git add . && git commit -m "feat: foundation complete — onboarding, views, tests, git init"`

---

## Self-Review Checklist

**Spec coverage:**
- ✅ Tauri v2 shell with tray + close-to-tray + global shortcut
- ✅ React + Tailwind v4 with both warm dark/light themes
- ✅ Design tokens (coral accent, Bricolage Grotesque + Crimson Pro, 16px radii, glassmorphism)
- ✅ SQLite connection singleton + meta repository (pattern for all future repos)
- ✅ Sidebar navigation (Home, Goals, Projects, Tasks, Notes, Calendar, Settings)
- ✅ AppShell layout with glassmorphism sidebar
- ✅ View routing with stub views (later plans fill these in)
- ✅ First-run onboarding (theme choice; full wizard in Plan 15)
- ✅ Keyring credentials module (for OAuth in Plan 14)
- ✅ Test infrastructure (Vitest + mocks for Tauri SQL)
- ✅ Utility functions (cn, formatDate, getGreeting, generateId)

**What later plans build on from here:**
- Plan 2 adds all table migrations + repository modules
- Plans 3-17 fill in the stub views with real functionality
- Plan 13 wires the global shortcut to quick-capture floating window (currently just shows main window)
- Plan 15 replaces the placeholder OnboardingWizard with the full flow
- Plan 16 replaces HomeView stub with the full dashboard

**Patterns established for future plans:**
- Repository pattern: `src/db/repositories/<name>.ts` with functions calling `getDb()` + `db.select()`/`db.execute()`
- Test pattern: mock `@tauri-apps/plugin-sql` via `src/test/mocks/tauri-sql.ts`, write test first, then implementation
- Component pattern: functional components, `cn()` for classes, Tailwind utilities with theme tokens, Lucide icons at `strokeWidth={1.5}`
- Theme pattern: CSS custom properties on `:root[data-theme]`, mapped to Tailwind via `@theme inline`
- Migration pattern: add `Migration` entries in `src-tauri/src/migrations.rs`, increment version number
