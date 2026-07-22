# Rain Glass Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**PREREQUISITE:** Plan 1 (`docs/superpowers/plans/2026-07-21-plan-1-rain-glass-module.md`) MUST be fully executed and committed before starting this plan. Plan 1 produces `src/components/ambience/rainGlass.ts` (exporting `startRainGlass`, `DARK_GLASS`, `LIGHT_GLASS`, `RainGlassPalette`, `RainGlassOptions`, `RainGlassHandle`) and the two backdrop images `public/ambience/rain-dark.webp` / `public/ambience/rain-light.webp`. This plan only *consumes* that module — never edit `rainGlass.ts` while executing this plan. Before starting Task 1, run `git log --oneline -5` and confirm a Plan 1 commit is present, and run `ls src/components/ambience/rainGlass.ts public/ambience/rain-dark.webp public/ambience/rain-light.webp` and confirm all three exist. If any are missing, stop and run Plan 1 first.

**Goal:** Swap the procedural canvas-2D `AmbienceLayer` for the new WebGL2 `rainGlass` module (with static-image fallback), delete the old scene, and produce reviewable screenshots of the final result.

**Architecture:** `AmbienceLayer.tsx` renders a wrapper `<div>` containing either a `<canvas>` driven by `startRainGlass` or a fallback `<img>` of the theme backdrop, plus a scrim `<div>` on top for readability. A two-effect React pattern resets the fallback flag on mode/theme change and then attempts `startRainGlass` against the (now-mounted) canvas, falling back on `null`, `prefers-reduced-motion`, or a WebGL context-loss callback.

**Tech Stack:** React 18, TypeScript, Vitest + `@testing-library/react` (jsdom), the `src/components/ambience/rainGlass.ts` module from Plan 1.

## Global Constraints

- Component contract (verbatim, from `docs/superpowers/plans/2026-07-21-rain-glass-spec.md`): `mode !== "rain"` renders `null`; otherwise a wrapper `<div aria-hidden="true" data-testid="ambience-rain" className="pointer-events-none absolute inset-0 overflow-hidden">` containing exactly one of a `<canvas data-testid="ambience-rain-canvas" className="h-full w-full" />` (WebGL path) or `<img data-testid="ambience-rain-still" src={imageUrl} alt="" className="h-full w-full object-cover" />` (fallback path), plus a scrim `<div data-testid="ambience-scrim" className="absolute inset-0" style={{ backgroundColor: scrim }} />`.
- Scrim values (verbatim): dark theme `rgba(23, 25, 23, 0.42)`, light theme `rgba(243, 244, 242, 0.38)`.
- Backdrop URLs (verbatim): dark theme `/ambience/rain-dark.webp`, light theme `/ambience/rain-light.webp`.
- Fallback triggers (verbatim, locked decision 4): WebGL2 unavailable (`startRainGlass` returns `null`), `prefers-reduced-motion`, or WebGL context loss (`onContextLost` callback).
- The old procedural scene (`rainScene.ts` and everything it exports: `ScenePalette`, `DARK_PALETTE`, `LIGHT_PALETTE`, `RainSceneHandle`, `mulberry32`, `startRainScene`) is deleted entirely, with zero remaining references in `src/`.
- `scripts/check-ui-patterns.mjs` bans the standalone lowercase word `glass` (`\bglass\b`, word-boundary, case-sensitive) in prose/comments anywhere under `src/` except `src/components/search/SearchPalette.tsx` and `src/index.css`. Capitalized identifiers from the spec (`DARK_GLASS`, `LIGHT_GLASS`, `startRainGlass`, `RainGlassPalette`, etc.) do not trip this rule and must be used verbatim; new prose/comments must avoid the literal word "glass" (use "pane"/"window" instead, matching the deleted file's own convention).
- `npm run check` (build + all `check:*` scripts + `test:run`) must pass at the end of Task 2 and must not be broken by Task 1.
- Task 3's harness files (`qa-rain.html`, `src/qaRain.ts`) are never committed; they must be deleted before the task ends, and `git status --short` must show no leftover tracked/untracked files outside the gitignored `.ai/` directory.
- All commands below are Git Bash syntax, run from the repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Rewrite AmbienceLayer to the rainGlass contract (TDD)

**Files:**
- Modify: `src/components/ambience/AmbienceLayer.tsx`
- Modify: `src/components/ambience/AmbienceLayer.test.tsx`

**Interfaces:**
- Consumes (from Plan 1's `src/components/ambience/rainGlass.ts`): `startRainGlass(canvas: HTMLCanvasElement, options: { imageUrl: string; palette: RainGlassPalette; onContextLost?: () => void }): RainGlassHandle | null`, `DARK_GLASS: RainGlassPalette`, `LIGHT_GLASS: RainGlassPalette`, `RainGlassHandle { destroy(): void }`.
- Consumes (unchanged): `useAmbience()` from `src/stores/ambience.tsx` returns `{ mode: "off" | "rain"; setMode }`; `useTheme()` from `src/stores/theme.tsx` returns `{ theme: "dark" | "light"; toggleTheme; setTheme }`.
- Produces: `AmbienceLayer` component, unchanged export name and zero-prop signature, consumed by `src/components/layout/AppShell.tsx` (no changes needed there).

- [ ] **Step 1: Read the current files**

Run: `cat src/components/ambience/AmbienceLayer.tsx src/components/ambience/AmbienceLayer.test.tsx`
Expected: prints the current 44-line component (single `<canvas>` with `data-testid="ambience-rain"`, imports from `./rainScene`) and the current 37-line test file (2 tests, wraps in `ThemeProvider`/`AmbienceProvider`).

- [ ] **Step 2: Replace the test file with the new contract's failing tests**

Overwrite `src/components/ambience/AmbienceLayer.test.tsx` with:

```tsx
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe("AmbienceLayer", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    // biome-ignore lint/performance/noDelete: test-only cleanup of a per-test stub
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("renders nothing while ambience is off", () => {
    localStorage.setItem("aria-ambience", "off");
    const { container } = renderLayer();
    expect(container.firstChild).toBeNull();
  });

  it("mounts a decorative, pointer-transparent wrapper when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    renderLayer();
    const wrapper = screen.getByTestId("ambience-rain");
    expect(wrapper.tagName).toBe("DIV");
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper).toHaveClass("pointer-events-none");
  });

  it("falls back to the dark backdrop image when WebGL2 is unavailable", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const img = screen.getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-dark.webp");
  });

  it("falls back to the light backdrop image when WebGL2 is unavailable", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "light");
    renderLayer();
    const img = screen.getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-light.webp");
  });

  it("renders the dark-theme scrim value", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const scrim = screen.getByTestId("ambience-scrim");
    expect(scrim.style.backgroundColor).toBe("rgba(23, 25, 23, 0.42)");
  });

  it("renders the light-theme scrim value", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "light");
    renderLayer();
    const scrim = screen.getByTestId("ambience-scrim");
    expect(scrim.style.backgroundColor).toBe("rgba(243, 244, 242, 0.38)");
  });

  it("renders the still image fallback when prefers-reduced-motion is set", () => {
    mockReducedMotion(true);
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const wrapper = screen.getByTestId("ambience-rain");
    const img = within(wrapper).getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-dark.webp");
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npx vitest run src/components/ambience/AmbienceLayer.test.tsx`
Expected: FAIL — the old component still imports from `./rainScene` and renders a bare `<canvas data-testid="ambience-rain">`, so `screen.getByTestId("ambience-rain-still")` and `screen.getByTestId("ambience-scrim")` throw `TestingLibraryElementError: Unable to find an element by: [data-testid="ambience-rain-still"]` (and similarly for `ambience-scrim`), and the wrapper-tag assertion fails because `wrapper.tagName` is `"CANVAS"` not `"DIV"`.

- [ ] **Step 4: Replace the component with the new implementation**

Overwrite `src/components/ambience/AmbienceLayer.tsx` with:

```tsx
import { useEffect, useRef, useState } from "react";
import { useAmbience } from "../../stores/ambience";
import { useTheme } from "../../stores/theme";
import { DARK_GLASS, LIGHT_GLASS, startRainGlass } from "./rainGlass";

const BACKDROP_URL: Record<"dark" | "light", string> = {
  dark: "/ambience/rain-dark.webp",
  light: "/ambience/rain-light.webp",
};

const SCRIM_COLOR: Record<"dark" | "light", string> = {
  dark: "rgba(23, 25, 23, 0.42)",
  light: "rgba(243, 244, 242, 0.38)",
};

/**
 * Ambient scene behind the app content. Renders nothing unless the user
 * turned ambience on. The pane is decorative: aria-hidden and
 * pointer-transparent. Falls back to a static backdrop image when WebGL2
 * is unavailable, prefers-reduced-motion is set, or the WebGL context is
 * lost after starting.
 */
export function AmbienceLayer() {
  const { mode } = useAmbience();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  const imageUrl = BACKDROP_URL[theme];
  const palette = theme === "dark" ? DARK_GLASS : LIGHT_GLASS;
  const scrim = SCRIM_COLOR[theme];

  // Reset the fallback flag on every mode/theme change so a fresh WebGL
  // attempt happens after a theme switch, even if a prior attempt fell
  // back (context loss, reduced motion, etc). This must be a separate
  // effect from the one below: if it lived in the same effect, a change
  // straight from "fallback" back to "canvas" would read a stale (still
  // unmounted) canvasRef.current on the same pass.
  useEffect(() => {
    setFallback(false);
  }, [mode, theme]);

  useEffect(() => {
    if (mode !== "rain" || fallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setFallback(true);
      return;
    }

    const handle = startRainGlass(canvas, {
      imageUrl,
      palette,
      onContextLost: () => setFallback(true),
    });
    if (!handle) {
      setFallback(true);
      return;
    }
    return () => handle.destroy();
  }, [mode, fallback, imageUrl, palette]);

  if (mode !== "rain") return null;

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: decorative pane, not in the tab order; hidden from assistive tech by design
    <div
      aria-hidden="true"
      data-testid="ambience-rain"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {fallback ? (
        <img
          data-testid="ambience-rain-still"
          src={imageUrl}
          alt=""
          className="h-full w-full object-cover"
        />
      ) : (
        <canvas
          ref={canvasRef}
          data-testid="ambience-rain-canvas"
          className="h-full w-full"
        />
      )}
      <div
        data-testid="ambience-scrim"
        className="absolute inset-0"
        style={{ backgroundColor: scrim }}
      />
    </div>
  );
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/components/ambience/AmbienceLayer.test.tsx`
Expected: PASS — all 7 tests green. (In jsdom, `startRainGlass` always returns `null` because there is no WebGL2 context, so every "rain on" test observes the `ambience-rain-still` image, never the canvas — this is expected and matches the spec's note that the no-WebGL2 fallback and the reduced-motion fallback are indistinguishable in jsdom.)

- [ ] **Step 6: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors referencing `AmbienceLayer.tsx` or `AmbienceLayer.test.tsx`. (Errors from other unrelated files, if any pre-existed, are out of scope for this task — but there should be none in this repo state.)

- [ ] **Step 7: Run the ui-patterns check**

Run: `node scripts/check-ui-patterns.mjs`
Expected: passes with no violations reported for `AmbienceLayer.tsx` or `AmbienceLayer.test.tsx` (no standalone lowercase "glass" in the new prose; `DARK_GLASS`/`LIGHT_GLASS`/`startRainGlass` identifiers are exempt from the word-boundary rule).

- [ ] **Step 8: Commit**

```bash
git add src/components/ambience/AmbienceLayer.tsx src/components/ambience/AmbienceLayer.test.tsx
git commit -m "feat(ambience): photoreal ambience layer with static fallback

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```
Expected: `git commit` prints a `[aria-redesign <hash>] feat(ambience): photoreal ambience layer with static fallback` summary line with `2 files changed`.

---

### Task 2: Delete the old procedural scene and run the full gate

**Files:**
- Delete: `src/components/ambience/rainScene.ts`

**Interfaces:**
- Consumes: nothing new (Task 1 already stopped importing from `rainScene.ts`).
- Produces: nothing new — this task removes dead code and verifies the whole repo is clean.

- [ ] **Step 1: Delete the old scene file**

Run: `git rm src/components/ambience/rainScene.ts`
Expected: prints `rm 'src/components/ambience/rainScene.ts'`.

- [ ] **Step 2: Grep-sweep for any remaining references**

Run: `grep -rn "rainScene\|startRainScene\|mulberry32\|DARK_PALETTE\|LIGHT_PALETTE" src/`
Expected: no output (exit with nothing printed, meaning zero matches). If this prints any lines, open the listed file, replace the reference (it should only ever be a stray import left over from a bad merge — remove or fix the import), save, and re-run this grep until it prints nothing before proceeding to Step 3.

- [ ] **Step 3: Run the full check gate**

Run: `npm run check`
Expected: PASS — build succeeds, `check:identity`, `check:tokens`, `check:contrast`, `check:ui-patterns`, `check:motion`, `check:note-csp`, `check:capture-capability` all report no violations, and `test:run` reports all test files passing (including the 7 new `AmbienceLayer.test.tsx` tests from Task 1).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "refactor(ambience): delete procedural rain scene

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```
Expected: `git commit` prints a `[aria-redesign <hash>] refactor(ambience): delete procedural rain scene` summary line with `1 file changed` (the deletion; if Step 2 required a fix, that file is included too).

---

### Task 3: Temporary visual QA harness (never committed)

**Files:**
- Create (temporary, deleted at the end of this task): `qa-rain.html`
- Create (temporary, deleted at the end of this task): `src/qaRain.ts`

**Interfaces:**
- Consumes (from Plan 1's `src/components/ambience/rainGlass.ts`): `startRainGlass`, `DARK_GLASS`, `LIGHT_GLASS` — same signatures as Task 1.
- Produces: two screenshots for the orchestrator to visually judge (this task does not judge them itself). No exported code — both harness files are deleted before the task ends and neither is ever committed.

- [ ] **Step 1: Create the QA HTML entry point**

Create `qa-rain.html` at the repo root with:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>rain-glass QA</title>
    <style>
      html,
      body {
        margin: 0;
        padding: 0;
        height: 100%;
        background: #17190f;
      }
      canvas {
        display: block;
        width: 100vw;
        height: 100vh;
      }
    </style>
  </head>
  <body>
    <canvas id="qa-canvas"></canvas>
    <script type="module" src="/src/qaRain.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Create the QA driver script**

Create `src/qaRain.ts` with:

```ts
import {
  DARK_GLASS,
  LIGHT_GLASS,
  startRainGlass,
} from "./components/ambience/rainGlass";

const theme = new URLSearchParams(location.search).get("theme");
const isLight = theme === "light";
const palette = isLight ? LIGHT_GLASS : DARK_GLASS;
const imageUrl = isLight ? "/ambience/rain-light.webp" : "/ambience/rain-dark.webp";

const canvas = document.getElementById("qa-canvas") as HTMLCanvasElement;
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const handle = startRainGlass(canvas, { imageUrl, palette });
if (!handle) {
  document.title = "WEBGL-UNAVAILABLE";
}
```

- [ ] **Step 3: Start the dev server in the background**

Run:
```bash
npm run dev > /tmp/rain-glass-qa-dev.log 2>&1 &
echo $! > /tmp/rain-glass-qa-dev.pid
sleep 2
cat /tmp/rain-glass-qa-dev.log
```
Expected: the log contains a line like `Local:   http://localhost:1420/`. If instead it contains `Port 1420 is already in use`, run `kill "$(cat /tmp/rain-glass-qa-dev.pid)"`, free the port (find and stop whatever else is using it), and retry this step.

- [ ] **Step 4: Screenshot the dark theme**

Using the agent-browser skill: open `http://localhost:1420/qa-rain.html`, wait 3 seconds for the texture to load and the animation to start, then screenshot to `C:\Users\aesqu\projects\Life-tracker\.ai\qa\rain-dark.png`.

- [ ] **Step 5: Screenshot the light theme**

Using the agent-browser skill: open `http://localhost:1420/qa-rain.html?theme=light`, wait 3 seconds, then screenshot to `C:\Users\aesqu\projects\Life-tracker\.ai\qa\rain-light.png`.

- [ ] **Step 6: Stop the dev server**

On Windows, killing the MSYS shell pid does not reliably kill vite's child node process, so verify the port is actually free and fall back to `taskkill` on the listener's Windows pid:

Run:
```bash
kill "$(cat /tmp/rain-glass-qa-dev.pid)" 2>/dev/null || true
sleep 1
netstat -ano | grep ":1420" | grep LISTENING || echo PORT-FREE
```
Expected: `PORT-FREE`. If instead a netstat line prints, its last column is the Windows PID of the surviving listener — run `taskkill //F //T //PID <that-pid>` (double slashes required in Git Bash), then re-run the netstat line above and confirm it prints `PORT-FREE` before continuing.

Then run:
```bash
rm /tmp/rain-glass-qa-dev.pid /tmp/rain-glass-qa-dev.log
```
Expected: no output.

- [ ] **Step 7: Delete the harness files**

Run:
```bash
rm qa-rain.html src/qaRain.ts
```
Expected: no output.

- [ ] **Step 8: Verify the working tree is clean**

Run: `git status --short`
Expected: no output (empty). `qa-rain.html` and `src/qaRain.ts` were never staged/committed and are now deleted, and `.ai/qa/rain-dark.png` / `.ai/qa/rain-light.png` are inside the gitignored `.ai/` directory so they do not appear. If anything else prints here, stop and investigate before reporting completion — do not commit in this task.

- [ ] **Step 9: Report the screenshots for review**

Report back to the orchestrator (do not judge the images yourself) with these two absolute paths for visual QA against the spec's checklist (droplets visibly refract, runners leave trails, fog layer present, fir silhouettes recognizable, no obvious tiling/banding):
- `C:\Users\aesqu\projects\Life-tracker\.ai\qa\rain-dark.png`
- `C:\Users\aesqu\projects\Life-tracker\.ai\qa\rain-light.png`

---

## Self-Review

**Spec coverage:** Component contract (wrapper div, canvas/img testids, scrim div, exact classNames) — Task 1 Step 4. Scrim rgba values — Task 1 Steps 2/4 (dark/light tests + `SCRIM_COLOR` map). Backdrop URLs by theme — Task 1 Steps 2/4 (`BACKDROP_URL` map). Fallback triggers (WebGL2 unavailable, reduced-motion, context loss) — Task 1 Step 4 (`startRainGlass` returning `null`, the `reduced` check, `onContextLost: () => setFallback(true)`); reduced-motion is explicitly tested in Task 1 Step 2's last test; the other two triggers collapse to the same jsdom-observable fallback path per the spec's own note. Old scene deletion — Task 2 Steps 1-2. Full gate — Task 2 Step 3. Visual QA method (temp harness, dev server, agent-browser, two screenshots, cleanup, no commit) — Task 3 Steps 1-9, matching the spec's "Visual QA method (Plan 2)" section line for line. `rainGlass.ts` module contract itself (shader, asset prep) is out of scope for this plan — it belongs to Plan 1, which is the stated prerequisite.

**Placeholder scan:** No "TBD"/"TODO"/"similar to Task N" language anywhere in this document; every code step has complete file contents; every command step has a concrete expected output.

**Type consistency:** `AmbienceLayer.tsx` (Task 1) imports `startRainGlass`, `DARK_GLASS`, `LIGHT_GLASS` from `./rainGlass` with the exact call shape `startRainGlass(canvas, { imageUrl, palette, onContextLost })` — matches Task 3's `qaRain.ts` which imports the same three names from `./components/ambience/rainGlass` and calls `startRainGlass(canvas, { imageUrl, palette })`, both consistent with Plan 1's stated module contract (`RainGlassOptions.onContextLost` is optional). `data-testid` strings (`ambience-rain`, `ambience-rain-canvas`, `ambience-rain-still`, `ambience-scrim`) are identical between the component (Task 1 Step 4) and its tests (Task 1 Step 2). No gaps found.
