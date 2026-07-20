# Aria Ambience: Rain on the Window Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An opt-in ambient scene behind the main app: a window looking onto a Pacific-Northwest fir forest in the rain — drizzle falling over the trees, occasional droplets running down the windowpane. Off by default, toggled in Settings → Appearance, theme-aware (twilight rain in dark, foggy morning in light), fully static under `prefers-reduced-motion`, paused when the window is hidden.

**Architecture:** Three pieces. (1) An `AmbienceProvider` context mirroring the existing theme store (`localStorage` key `aria-ambience`, values `"off" | "rain"`). (2) A dependency-free canvas engine (`rainScene.ts`) that paints a procedural forest backdrop once per resize into an offscreen canvas, then runs a ~30fps loop for rain streaks and pane droplets; droplet trails self-fade via a persistent offscreen layer with `destination-out` compositing. (3) An `AmbienceLayer` component mounted inside `AppShell` as an absolutely-positioned, `aria-hidden`, pointer-transparent canvas behind a `z-10` content wrapper — the sidebar stays solid, cards stay solid, and the scene shows through the content margins like a window. The scene is dimmed toward `--bg` so text contrast is never affected (all text sits on opaque tokens anyway).

**Tech Stack:** React 18, TypeScript 5.5, Canvas 2D (no libraries), Tailwind CSS v4 utility classes, Vitest 2 + Testing Library + jsdom, localStorage.

---

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`** (e.g. `rtk git status`, `rtk npm run test:run`).
- The working tree is dirty with user-owned work. **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or a repo-wide formatter. Task 0 saves a backup patch; after that, whole-file staging with `rtk git add <path>` is acceptable.
- **No new dependencies.** Canvas 2D only. No video files, no WebGL, no animation libraries.
- **CRITICAL scanner rule:** `scripts/check-ui-patterns.mjs` fails if the word "glass" appears in ANY `src/` file except `src/components/search/SearchPalette.tsx` and `src/index.css`. In all new ambience code, comments, and strings, say "pane" or "window" — never the g-word. Also never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- Scene colors are hardcoded per theme inside `rainScene.ts` **deliberately** — the scene is artwork, not UI chrome; it must not join the semantic token system, and `scripts/check-contrast.mjs` (which only parses `:root[data-theme=...]` blocks in `src/index.css`) is unaffected.
- Performance budget, enforced by the code in this plan: device-pixel-ratio capped at 1.5; frame loop skipped to ~30fps; ≤ 60 rain streaks; ≤ 5 concurrent pane droplets; loop fully cancelled when `document.hidden`; single static frame (zero animation) when `prefers-reduced-motion: reduce`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- This plan is independent of the other two 2026-07-14 plans; it can run before or after them.
- Do not run `npm run tauri dev` or cargo commands. Browser verification in Task 7 uses plain Vite.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/stores/ambience.tsx` | Create | Ambience mode context + localStorage persistence. Mirrors `src/stores/theme.tsx`. |
| `src/stores/ambience.test.tsx` | Create | Default, persistence, restore. |
| `src/components/ambience/rainScene.ts` | Create | The whole canvas engine: palettes, procedural backdrop, rain loop, lifecycle handle. No React. |
| `src/components/ambience/AmbienceLayer.tsx` | Create | Mounts/unmounts the canvas; picks palette by theme; respects reduced motion. |
| `src/components/ambience/AmbienceLayer.test.tsx` | Create | Off → renders nothing; rain → decorative canvas. |
| `src/components/layout/AppShell.tsx` | Modify | Hosts the layer behind a `z-10` content wrapper. |
| `src/components/layout/AppShell.test.tsx` | Modify | Wrap with providers; cover layer on/off. |
| `src/views/SettingsView.tsx` | Modify | Ambience toggle row in the Appearance section. |
| `src/views/SettingsView.test.tsx` | Modify | Provider wrap + toggle test. |
| `src/App.tsx` | Modify | Wrap the shell tree in `AmbienceProvider`. |

---

### Task 0: Snapshot the dirty working tree

- [ ] **Step 1: Record status and save a backup patch**

```powershell
rtk git status
rtk git diff > .git/pre-ambience-plan-backup.patch
```

- [ ] **Step 2: Baseline guardrails**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report before changing anything.

---

### Task 1: Ambience store

**Files:**
- Create: `src/stores/ambience.tsx`
- Create: `src/stores/ambience.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/stores/ambience.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider, useAmbience } from "./ambience";

function Probe() {
  const { mode, setMode } = useAmbience();
  return (
    <button type="button" onClick={() => setMode(mode === "rain" ? "off" : "rain")}>
      {mode}
    </button>
  );
}

describe("ambience store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to off", () => {
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("off");
  });

  it("persists the chosen mode", () => {
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("rain");
    expect(localStorage.getItem("aria-ambience")).toBe("rain");
  });

  it("restores a saved mode", () => {
    localStorage.setItem("aria-ambience", "rain");
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("rain");
  });
});
```

- [ ] **Step 2: Run to verify failure**

```powershell
rtk npx vitest run src/stores/ambience.test.tsx
```

Expected: FAIL — cannot resolve `./ambience`.

- [ ] **Step 3: Implement the store**

Create `src/stores/ambience.tsx`:

```tsx
import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export type AmbienceMode = "off" | "rain";

interface AmbienceContextValue {
  mode: AmbienceMode;
  setMode: (m: AmbienceMode) => void;
}

const AmbienceContext = createContext<AmbienceContextValue | undefined>(undefined);

export function AmbienceProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<AmbienceMode>(() => {
    return localStorage.getItem("aria-ambience") === "rain" ? "rain" : "off";
  });

  useEffect(() => {
    localStorage.setItem("aria-ambience", mode);
  }, [mode]);

  return (
    <AmbienceContext.Provider value={{ mode, setMode }}>
      {children}
    </AmbienceContext.Provider>
  );
}

export function useAmbience(): AmbienceContextValue {
  const ctx = useContext(AmbienceContext);
  if (!ctx) throw new Error("useAmbience must be used within AmbienceProvider");
  return ctx;
}
```

- [ ] **Step 4: Run to verify pass**

```powershell
rtk npx vitest run src/stores/ambience.test.tsx
```

Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```powershell
rtk git add src/stores/ambience.tsx src/stores/ambience.test.tsx
rtk git commit -m "feat: ambience mode store with localStorage persistence"
```

---

### Task 2: The rain scene engine

Pure TypeScript + Canvas 2D. Everything the scene needs lives in this one file: theme palettes, a seeded RNG (so the forest looks identical every launch), the procedural backdrop, the animation loop, and a destroyable handle.

**Files:**
- Create: `src/components/ambience/rainScene.ts`

- [ ] **Step 1: Create the file with this exact content**

```ts
// Rain-on-the-window ambient scene. Pure Canvas 2D, zero dependencies.
// The scene is artwork, not UI chrome: colors are hardcoded per theme on
// purpose and must NOT join the semantic token system.
// ponytail: procedural silhouettes + two small particle loops; if this ever
// feels flat the upgrade path is richer parallax layers, not a video file.

export interface ScenePalette {
  skyTop: string;
  skyBottom: string;
  ridge: string;
  midTrees: string;
  nearTrees: string;
  mist: string;
  rain: string;
  droplet: string;
  scrim: string;
  scrimAlpha: number;
}

/** Twilight rain — pairs with the Slate Dark theme. */
export const DARK_PALETTE: ScenePalette = {
  skyTop: "#161920",
  skyBottom: "#1e222b",
  ridge: "#1b1f27",
  midTrees: "#171a21",
  nearTrees: "#13161c",
  mist: "rgba(177, 181, 189, 0.05)",
  rain: "rgba(175, 193, 209, 0.16)",
  droplet: "rgba(229, 231, 236, 0.10)",
  scrim: "#1a1b1e",
  scrimAlpha: 0.42,
};

/** Foggy morning — pairs with the Slate Light theme. */
export const LIGHT_PALETTE: ScenePalette = {
  skyTop: "#e6eaee",
  skyBottom: "#eef0f3",
  ridge: "#d3d9de",
  midTrees: "#c3ccd2",
  nearTrees: "#b0bbc2",
  mist: "rgba(255, 255, 255, 0.35)",
  rain: "rgba(82, 107, 130, 0.14)",
  droplet: "rgba(44, 46, 52, 0.08)",
  scrim: "#f2f3f5",
  scrimAlpha: 0.38,
};

interface Streak {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface Runner {
  x: number;
  y: number;
  r: number;
  vy: number;
}

export interface RainSceneHandle {
  destroy(): void;
}

/** Deterministic RNG so the forest is the same forest every launch. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFir(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let tier = 0; tier < 3; tier++) {
    const tierH = h * (0.45 - 0.08 * tier);
    const tierW = h * (0.42 - 0.09 * tier);
    const tierBase = baseY - h * 0.3 * tier;
    ctx.beginPath();
    ctx.moveTo(x - tierW, tierBase);
    ctx.lineTo(x + tierW, tierBase);
    ctx.lineTo(x, tierBase - tierH);
    ctx.closePath();
    ctx.fill();
  }
}

function buildBackdrop(width: number, height: number, p: ScenePalette): HTMLCanvasElement {
  const backdrop = document.createElement("canvas");
  backdrop.width = width;
  backdrop.height = height;
  const ctx = backdrop.getContext("2d");
  if (!ctx) return backdrop;

  const rand = mulberry32(20260714);
  const horizon = height * 0.52;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 2);

  // Distant ridge line
  ctx.fillStyle = p.ridge;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 16) {
    ctx.lineTo(x, horizon - 12 - 9 * Math.sin(x / 170) - 5 * Math.sin(x / 53 + 2));
  }
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Mid fir line along the horizon
  for (let x = -10; x < width + 20; x += 14 + rand() * 18) {
    drawFir(ctx, x, horizon + 16, 34 + rand() * 30, p.midTrees);
  }
  ctx.fillStyle = p.midTrees;
  ctx.fillRect(0, horizon + 14, width, height - horizon - 14);

  // Low mist hanging in front of the mid trees
  ctx.fillStyle = p.mist;
  ctx.fillRect(0, horizon + 4, width, 26);

  // Near firs rising from the bottom edge
  for (let x = -20; x < width + 40; x += 26 + rand() * 34) {
    drawFir(ctx, x, height + 30, height * 0.34 + rand() * height * 0.14, p.nearTrees);
  }

  // Dim the whole scene toward the app background so it stays behind the work
  ctx.fillStyle = p.scrim;
  ctx.globalAlpha = p.scrimAlpha;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  // Static micro-droplets clinging to the windowpane
  ctx.strokeStyle = p.droplet;
  for (let i = 0; i < 110; i++) {
    const r = 0.6 + rand() * 1.8;
    ctx.beginPath();
    ctx.arc(rand() * width, rand() * height, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return backdrop;
}

/**
 * Starts the scene on the given canvas. Pass `animate: false` for a single
 * static frame (used for prefers-reduced-motion). Returns a handle whose
 * `destroy()` cancels the loop and removes all listeners.
 *
 * Safe in test environments: if the 2D context is unavailable (jsdom),
 * returns an inert handle.
 */
export function startRainScene(
  canvas: HTMLCanvasElement,
  palette: ScenePalette,
  options: { animate?: boolean } = {},
): RainSceneHandle {
  const animate = options.animate !== false;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { destroy() {} };

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const rand = mulberry32(Date.now() >>> 0);

  let width = 0;
  let height = 0;
  let backdrop: HTMLCanvasElement | null = null;
  let paneLayer: HTMLCanvasElement | null = null;
  let paneCtx: CanvasRenderingContext2D | null = null;
  let streaks: Streak[] = [];
  let runners: Runner[] = [];
  let raf = 0;
  let last = 0;

  function drawStill(): void {
    if (!backdrop) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);
  }

  function resize(): void {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    backdrop = buildBackdrop(width, height, palette);
    paneLayer = document.createElement("canvas");
    paneLayer.width = width;
    paneLayer.height = height;
    paneCtx = paneLayer.getContext("2d");
    const count = Math.min(60, Math.round(width / 28));
    streaks = Array.from({ length: count }, () => ({
      x: rand() * width,
      y: rand() * height,
      len: 14 + rand() * 14,
      speed: 130 + rand() * 90,
    }));
    runners = [];
    drawStill();
  }

  function frame(t: number): void {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; // ~30fps is plenty for rain
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!backdrop || !paneCtx || !paneLayer) return;

    // Rain falling over the forest, beyond the window
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);
    ctx.strokeStyle = palette.rain;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const s of streaks) {
      s.y += s.speed * dt;
      if (s.y > height) {
        s.y = -s.len;
        s.x = rand() * width;
      }
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - 2, s.y + s.len);
    }
    ctx.stroke();

    // Droplets running down the pane, each leaving a slowly fading trail
    paneCtx.globalCompositeOperation = "destination-out";
    paneCtx.fillStyle = "rgba(0, 0, 0, 0.02)";
    paneCtx.fillRect(0, 0, width, height);
    paneCtx.globalCompositeOperation = "source-over";
    if (runners.length < 5 && rand() < dt * 0.5) {
      runners.push({
        x: rand() * width,
        y: -4,
        r: 1.6 + rand() * 1.6,
        vy: 12 + rand() * 20,
      });
    }
    paneCtx.fillStyle = palette.droplet;
    for (const d of runners) {
      d.vy = Math.min(90, d.vy + 30 * dt);
      d.y += d.vy * dt;
      d.x += Math.sin(d.y / 16) * 0.35;
      paneCtx.beginPath();
      paneCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      paneCtx.fill();
    }
    runners = runners.filter((d) => d.y < height + 8);
    ctx.drawImage(paneLayer, 0, 0);
  }

  function onVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (animate && raf === 0) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  if (animate) raf = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
```

- [ ] **Step 2: Type-check and scan**

```powershell
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
```

Expected: both pass. If the pattern check flags this file, you typed the forbidden g-word somewhere — reword it.

- [ ] **Step 3: Commit**

```powershell
rtk git add src/components/ambience/rainScene.ts
rtk git commit -m "feat: procedural rain-on-the-window canvas scene"
```

---

### Task 3: AmbienceLayer component

**Files:**
- Create: `src/components/ambience/AmbienceLayer.tsx`
- Create: `src/components/ambience/AmbienceLayer.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/components/ambience/AmbienceLayer.test.tsx`:

```tsx
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider } from "../../stores/ambience";
import { ThemeProvider } from "../../stores/theme";
import { AmbienceLayer } from "./AmbienceLayer";

function renderLayer() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <AmbienceLayer />
      </AmbienceProvider>
    </ThemeProvider>,
  );
}

describe("AmbienceLayer", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders nothing while ambience is off", () => {
    const { container } = renderLayer();
    expect(container.firstChild).toBeNull();
  });

  it("mounts a decorative, pointer-transparent canvas when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    const { container } = renderLayer();
    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas).toHaveClass("pointer-events-none");
  });
});
```

- [ ] **Step 2: Run to verify failure**

```powershell
rtk npx vitest run src/components/ambience/AmbienceLayer.test.tsx
```

Expected: FAIL — cannot resolve `./AmbienceLayer`.

- [ ] **Step 3: Implement the component**

Create `src/components/ambience/AmbienceLayer.tsx`:

```tsx
import { useEffect, useRef } from "react";
import { useAmbience } from "../../stores/ambience";
import { useTheme } from "../../stores/theme";
import { DARK_PALETTE, LIGHT_PALETTE, startRainScene } from "./rainScene";

/**
 * Ambient scene behind the app content. Renders nothing unless the user
 * turned ambience on. The canvas is decorative: aria-hidden and
 * pointer-transparent. Under prefers-reduced-motion the scene renders a
 * single static frame with no animation loop.
 */
export function AmbienceLayer() {
  const { mode } = useAmbience();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (mode !== "rain") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const handle = startRainScene(
      canvas,
      theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE,
      { animate: !reduced },
    );
    return () => handle.destroy();
  }, [mode, theme]);

  if (mode !== "rain") return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="ambience-rain"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
```

- [ ] **Step 4: Run to verify pass**

```powershell
rtk npx vitest run src/components/ambience/AmbienceLayer.test.tsx
```

Expected: PASS (2 tests). jsdom returns `null` from `canvas.getContext("2d")`; the engine's guard makes that a no-op, so no canvas mocking is needed.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/ambience/AmbienceLayer.tsx src/components/ambience/AmbienceLayer.test.tsx
rtk git commit -m "feat: AmbienceLayer renders the rain scene behind the app"
```

---

### Task 4: Mount the layer in AppShell

The canvas sits absolutely at the shell root; sidebar + main move into a `relative z-10` wrapper so every surface and all text paint above the scene. The scene shows through wherever the app background (`bg-bg`) used to show — the content margins become the window.

**Files:**
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `src/components/layout/AppShell.test.tsx`

- [ ] **Step 1: Update the failing test first**

Replace the entire content of `src/components/layout/AppShell.test.tsx` with:

```tsx
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider } from "../../stores/ambience";
import { ThemeProvider } from "../../stores/theme";
import { AppShell } from "./AppShell";

function renderShell() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <AppShell sidebar={<aside>Sidebar</aside>}>
          <div>Content</div>
        </AppShell>
      </AmbienceProvider>
    </ThemeProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("uses the required responsive main padding", () => {
    renderShell();

    const main = screen.getByRole("main");
    expect(main).toHaveClass("min-w-0", "p-4", "lg:p-6", "xl:p-8");
    expect(main).not.toHaveClass("p-8");
  });

  it("hosts no ambience canvas while ambience is off", () => {
    const { container } = renderShell();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("hosts the ambience canvas behind a z-10 content wrapper when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    const { container } = renderShell();

    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");

    const main = screen.getByRole("main");
    const wrapper = main.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveClass("relative", "z-10");
  });
});
```

- [ ] **Step 2: Run to verify the new tests fail**

```powershell
rtk npx vitest run src/components/layout/AppShell.test.tsx
```

Expected: FAIL — the padding test may still pass, but the rain test fails (no canvas, no wrapper) and, until Step 3, `AppShell` doesn't render `AmbienceLayer` at all.

- [ ] **Step 3: Implement the shell change**

Replace the entire content of `src/components/layout/AppShell.tsx` with:

```tsx
import type { ReactNode } from "react";
import { AmbienceLayer } from "../ambience/AmbienceLayer";

interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
}

export function AppShell({ sidebar, children }: AppShellProps) {
  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-bg">
      <AmbienceLayer />
      <div className="relative z-10 flex h-full min-w-0 flex-1">
        {sidebar}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-6 xl:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run to verify pass**

```powershell
rtk npx vitest run src/components/layout/AppShell.test.tsx
```

Expected: PASS (3 tests).

- [ ] **Step 5: Run the full suite (App.test renders the shell)**

```powershell
rtk npm run test:run
```

Expected: FAIL is possible here in `src/App.test.tsx` — `AppShell` now calls `useAmbience`, and `App` doesn't provide it yet. If `App.test.tsx` fails with "useAmbience must be used within AmbienceProvider", proceed to Task 5 immediately (it adds the provider) and re-run there. Any OTHER failure: stop and investigate before continuing.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/components/layout/AppShell.tsx src/components/layout/AppShell.test.tsx
rtk git commit -m "feat: app shell hosts the ambience layer behind content"
```

---

### Task 5: Provide ambience from App

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Import the provider**

In `src/App.tsx`, after the line:

```tsx
import { ThemeProvider } from "./stores/theme";
```

add:

```tsx
import { AmbienceProvider } from "./stores/ambience";
```

- [ ] **Step 2: Wrap the main shell tree**

Replace:

```tsx
  return (
    <ThemeProvider>
      <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
        {views[activeView]}
      </AppShell>
      <SearchPalette
```

with:

```tsx
  return (
    <ThemeProvider>
      <AmbienceProvider>
        <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
          {views[activeView]}
        </AppShell>
        <SearchPalette
```

And at the end of that return statement, replace:

```tsx
      />
    </ThemeProvider>
  );
}
```

with:

```tsx
        />
      </AmbienceProvider>
    </ThemeProvider>
  );
}
```

Adjust the indentation of the `SearchPalette` props block (everything between `<SearchPalette` and its closing `/>`) by two extra spaces to match — indentation-only changes there are fine.

(The onboarding return path stays unwrapped: no ambience during onboarding, and the capture window is untouched.)

- [ ] **Step 3: Run the full suite**

```powershell
rtk npm run test:run
```

Expected: PASS, including `src/App.test.tsx`.

- [ ] **Step 4: Commit**

```powershell
rtk git add src/App.tsx
rtk git commit -m "feat: provide ambience mode to the app shell"
```

---

### Task 6: Settings toggle

One new row inside the existing Appearance section (keeps the six-section structure the Settings tests assert).

**Files:**
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`

- [ ] **Step 1: Update the tests first**

In `src/views/SettingsView.test.tsx`:

Add the import after the `ThemeProvider` import line:

```tsx
import { AmbienceProvider } from "../stores/ambience";
```

Replace the render helper:

```tsx
function renderSettings() {
  return render(
    <ThemeProvider>
      <SettingsView />
    </ThemeProvider>,
  );
}
```

with:

```tsx
function renderSettings() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <SettingsView />
      </AmbienceProvider>
    </ThemeProvider>,
  );
}
```

At the end of the `describe` block, add:

```tsx
  it("toggles the rain ambience", async () => {
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    const toggle = screen.getByRole("checkbox", { name: "Rain on the window" });
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(localStorage.getItem("aria-ambience")).toBe("rain");

    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(localStorage.getItem("aria-ambience")).toBe("off");
  });
```

- [ ] **Step 2: Run to verify the new test fails**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
```

Expected: the new test FAILS (no such checkbox yet); pre-existing tests pass.

- [ ] **Step 3: Implement the toggle row**

In `src/views/SettingsView.tsx`:

Extend the lucide import — replace:

```tsx
import { Calendar, Database, Download, Info, Keyboard, Moon, Power, Sun } from "lucide-react";
```

with:

```tsx
import { Calendar, CloudRain, Database, Download, Info, Keyboard, Moon, Power, Sun } from "lucide-react";
```

Add the store import after the `useTheme` import line:

```tsx
import { useAmbience } from "../stores/ambience";
```

Inside the component, after `const { theme, setTheme } = useTheme();`, add:

```tsx
  const { mode: ambienceMode, setMode: setAmbienceMode } = useAmbience();
```

In the Appearance section JSX, find the end of the theme-buttons row and the section close:

```tsx
            </div>
          </div>
        </section>

        <section aria-labelledby="settings-capture" className="border-t border-border p-5">
```

and replace it with:

```tsx
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CloudRain className="mt-0.5 text-text-secondary" size={18} strokeWidth={1.5} />
              <div>
                <p className="font-sans text-sm font-semibold text-text">Ambience</p>
                <p className="mt-1 text-xs text-text-secondary">
                  A quiet window onto a rainy forest, behind your work.
                </p>
              </div>
            </div>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={ambienceMode === "rain"}
                onChange={(event) => setAmbienceMode(event.target.checked ? "rain" : "off")}
                className="h-5 w-5 rounded border-border accent-accent"
              />
              <span className="text-sm text-text">Rain on the window</span>
            </label>
          </div>
        </section>

        <section aria-labelledby="settings-capture" className="border-t border-border p-5">
```

- [ ] **Step 4: Run to verify pass**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
rtk npm run check:ui-patterns
```

Expected: PASS — including the pre-existing "six named semantic sections" test (the row lives inside the Appearance section, so the section count is unchanged).

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "feat: ambience toggle in Settings appearance"
```

---

### Task 7: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Visual verification in a plain browser (no Tauri needed)**

```powershell
rtk npm run dev
```

The Vite server prints `Local: http://localhost:1420/`. Open it in a browser and in the devtools console run:

```js
localStorage.setItem("aria-onboarded", "true");
localStorage.setItem("aria-ambience", "rain");
location.reload();
```

Verify each of these, in both themes (switch via Settings → Appearance):

1. A dim forest-and-rain scene is visible in the content margins; drizzle falls; occasional droplets run down the view. Sidebar and cards remain fully solid; all text is unaffected.
2. Settings → Appearance shows the "Rain on the window" toggle; unchecking it removes the scene immediately without a reload; re-checking restores it.
3. Switch themes: the scene swaps between twilight (dark) and foggy morning (light) palettes.
4. Background-tab check: switch to another browser tab for ~10s, come back — the scene resumes cleanly (the loop pauses while hidden).
5. Data views show error/skeleton states — expected in a plain browser without the Tauri backend; ignore.

Stop the server afterward (Ctrl+C).

- [ ] **Step 3: Report**

List commits (`rtk git log --oneline -8`), confirm the four commands pass, and describe what you saw in Step 2 (which themes you checked, whether the toggle worked live).
