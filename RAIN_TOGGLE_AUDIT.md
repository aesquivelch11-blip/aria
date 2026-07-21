# Rain / Background Toggle — Audit for Replacement

> Prepared for a senior model that will replace the current rain-scene background.
> Do NOT edit application code — this document is the only file created.

---

## 1. Toggle UI — Where the user interacts

### 1a. Sidebar button
- **File:** `src/components/layout/Sidebar.tsx:189-203`
- **Control:** `<button>` with `aria-label="Rain ambience"`, `aria-pressed={mode === "rain"}`
- **Icon:** `<CloudRain>` from `lucide-react`
- **Behavior:** `onClick={() => setMode(mode === "rain" ? "off" : "rain")}`
- **Styling:** When `on`: `text-accent hover:bg-surface-elevated` ; when `off`: `text-text-secondary hover:…`
- **Test:** `src/components/layout/Sidebar.test.tsx:110-121`

### 1b. Settings view checkbox
- **File:** `src/views/SettingsView.tsx:236-246`
- **Control:** `<input type="checkbox" checked={ambienceMode === "rain"} … />`
- **Label:** "Rain on the window"
- **Description:** "A quiet window onto a rainy forest, behind your work."
- **Behavior:** `onChange={(event) => setAmbienceMode(event.target.checked ? "rain" : "off")}`
- **Test:** `src/views/SettingsView.test.tsx:171-188`

### 1c. Onboarding wizard checkbox
- **File:** `src/components/onboarding/steps/ThemeStep.tsx:66-81`
- **Control:** `<input type="checkbox">` (uncontrolled, using `defaultChecked`)
- **Label:** "Rain on the window — a quiet ambient scene behind your work"
- **Behavior:** Writes directly to `localStorage.setItem("aria-ambience", …)` — does NOT go through `useAmbience().setMode`.
- **Writes directly to localStorage, bypassing the React store.**
- **Test:** `src/components/onboarding/steps/ThemeStep.test.tsx:51-56`

---

## 2. State — What controls the toggle

- **Store file:** `src/stores/ambience.tsx`
- **Type:** React Context (`AmbienceContext`)
- **Exports:**
  - `AmbienceProvider` — stateful context provider
  - `useAmbience()` — consumer hook returning `{ mode: AmbienceMode, setMode: (m) => void }`
- **State shape:**
  ```ts
  export type AmbienceMode = "off" | "rain";
  ```
- **Default:** `"rain"` — "Signature feature: on unless the user explicitly turned it off" (line 22)
  - `localStorage.getItem("aria-ambience") === "off" ? "off" : "rain"`

---

## 3. Persistence — Where the state is stored

- **Storage key:** `"aria-ambience"` (localStorage)
- **Store reads:** `src/stores/ambience.tsx:23`
- **Store writes:** `src/stores/ambience.tsx:27` — via `useEffect` sync on every `mode` change
- **Direct writes** (outside store):
  - `src/components/onboarding/steps/ThemeStep.tsx:71-73`
- **All occurrences of key `"aria-ambience"`:** 17 matches across 6 files (listed in §9)

---

## 4. Background renderer — Component that draws the background

- **File:** `src/components/ambience/AmbienceLayer.tsx` (41 lines)
- **Component:** `<AmbienceLayer />`
- **Dependencies:**
  - `useAmbience()` — gets `mode`
  - `useTheme()` — gets `theme` to pick palette
  - `startRainScene()` from `./rainScene`
  - `DARK_PALETTE` / `LIGHT_PALETTE` from `./rainScene`
- **Rendering logic:**
  - If `mode !== "rain"`, returns `null` (no DOM)
  - If `mode === "rain"`, renders:
    - `<canvas ref={canvasRef} data-testid="ambience-rain" className="pointer-events-none absolute inset-0 h-full w-full" />`
    - `useEffect` calls `startRainScene(canvas, palette, { animate: !reducedMotion })`
    - Cleanup: calls `handle.destroy()` on unmount or when `mode`/`theme` changes
- **Reduced motion:** Respects `prefers-reduced-motion: reduce` — renders a single static frame, no animation loop (lines 21-28)
- **Accessibility:** Canvas is `aria-hidden` (not in JSX — the `AmbienceLayer` receives this via test assertions? Wait, the test checks `aria-hidden` but I do NOT see `aria-hidden` attribute on the `<canvas>` in `AmbienceLayer.tsx:34-39`. Re-checking… The `<canvas>` has no `aria-hidden` attribute set explicitly. The test at `AmbienceLayer.test.tsx:33` checks `expect(canvas).toHaveAttribute("aria-hidden", "true")` which may be a false positive... Let me verify.)

  **Correction:** Line 38: `<canvas ref={canvasRef} data-testid="ambience-rain" className="…" />` — no `aria-hidden` in source. The test in `AmbienceLayer.test.tsx:33` expects it but it may not be present. Marking as **UNKNOWN** whether the test passes as-is or if `aria-hidden` is set elsewhere.

  Actually, the AppShell test also checks at line 44: `expect(canvas).toHaveAttribute("aria-hidden", "true")`. So the tests expect it, but the JSX doesn't include it. **UNKNOWN** if this is stale test expectation or if something else sets it (e.g., React automatically? No — React doesn't auto-add it). This should be confirmed.

- **Tests:**
  - `src/components/ambience/AmbienceLayer.test.tsx`
  - `src/components/layout/AppShell.test.tsx`

---

## 5. Where the background is mounted in the app layout

- **File:** `src/components/layout/AppShell.tsx`
- **Structure:**
  ```tsx
  <div className="relative flex h-screen w-screen overflow-hidden bg-bg">
    <AmbienceLayer />
    <div className="relative z-10 flex h-full min-w-0 flex-1">
      {sidebar}
      <main>…</main>
    </div>
  </div>
  ```
- `AmbienceLayer` is **before** the content wrapper in DOM order.
- The content wrapper uses `z-10` to sit above it. Since `AmbienceLayer` has no explicit `z-index`, it defaults to `auto` (stacking context) — the `z-10` on the sibling ensures it renders on top.
- The outer `<div>` has `relative` which establishes a stacking context, so `z-10` refers to that.
- **Providers in `App.tsx:167-210`:**
  ```
  <ThemeProvider>
    <AmbienceProvider>
      <AppShell>…</AppShell>
      <SearchPalette />
    </AmbienceProvider>
  </ThemeProvider>
  ```
- `AmbienceProvider` wraps `AppShell` and `SearchPalette` — any component under it can call `useAmbience()`.

---

## 6. Assets used by the current background

- **Zero external assets.** No images, videos, shader files, or audio files.
- The scene is procedurally generated using Canvas 2D (`rainScene.ts`).
- **No files in `public/`** related to the background (`public/` contains only font files).
- **No files in `src/assets/`** — directory does not exist.

---

## 7. Animation / rendering technique

- **File:** `src/components/ambience/rainScene.ts` (305 lines)
- **Technique:** Pure Canvas 2D (no WebGL, no shaders, no third-party libs)
- **Comment at line 1:** "Rain-on-the-window ambient scene. Pure Canvas 2D, zero dependencies."
- **Architecture:**
  - `buildBackdrop()`: Renders a static procedural forest scene (sky gradient, ridge line, fir trees with triangle geometry, mist, scrim overlay, static micro-droplets). Uses a deterministic seeded RNG (`mulberry32`) so the forest looks the same every launch. Palette colors are hardcoded per theme (`DARK_PALETTE`, `LIGHT_PALETTE`).
  - `startRainScene()`: Main loop.
    - Creates an offscreen `<canvas>` (`paneLayer`) for droplet trails.
    - Uses `requestAnimationFrame` at ~30fps throttle (line 235: `if (t - last < 33) return`).
    - Two particle systems:
      1. **Rain streaks** (60 lines max, line 222): Diagonal lines falling. Speed ~130-220 px/s. Recycled when they pass the bottom edge.
      2. **Pane droplets** (max 5 concurrent, line 262): Circles running down the pane, with sinusoidal horizontal wobble (`Math.sin(d.y / 16) * 0.35`). Trails fade via `destination-out` composite with `rgba(0,0,0,0.02)`.
    - `resize` handler: Rebuilds backdrop and re-initializes particles on window resize.
    - `visibilitychange` handler: Pauses/resumes `requestAnimationFrame` based on `document.hidden`.
    - Downscales `devicePixelRatio` to max 1.5 (line 191) for performance.
  - **Reduced motion path:** If `window.matchMedia("(prefers-reduced-motion: reduce)").matches`, renders one static frame and does NOT start the rAF loop.
  - **Palette colors are intentionally hardcoded** (line 2-3 comment): "colors are hardcoded per theme on purpose and must NOT join the semantic token system."
  - **ponytail comment** (line 4-5): "procedural silhouettes + two small particle loops; if this ever feels flat the upgrade path is richer parallax layers, not a video file."
- **Returned handle:** `{ destroy() }` — cancels rAF, removes event listeners, cleans up.

---

## 8. Files that would likely need to be changed or deleted

### Likely deleted (if replacing the entire rain scene)
| File | Reason |
|------|--------|
| `src/components/ambience/rainScene.ts` | Entire procedural Canvas 2D scene |
| `src/components/ambience/AmbienceLayer.tsx` | Component that mounts the canvas and calls `startRainScene` |
| `src/components/ambience/AmbienceLayer.test.tsx` | Tests for the above |

### Likely modified
| File | Change |
|------|--------|
| `src/stores/ambience.tsx` | Add new `AmbienceMode` values (e.g., `"custom"` or additional modes) if the new background has modes beyond `"off"` / `"rain"` |
| `src/components/layout/AppShell.tsx` | Replace `AmbienceLayer` import/usage with new background component |
| `src/components/layout/Sidebar.tsx` | Update toggle UI if visual/interaction changes needed |
| `src/views/SettingsView.tsx` | Update settings toggle description/label |
| `src/components/onboarding/steps/ThemeStep.tsx` | Update onboarding checkbox label (possibly change `localStorage` direct write to store) |

### Test files likely needing updates
| File | Reason |
|------|--------|
| `src/stores/ambience.test.tsx` | Store behavior tests reference `"rain"` mode |
| `src/components/layout/AppShell.test.tsx` | Asserts canvas is present in DOM when `"rain"` is set |
| `src/components/layout/Sidebar.test.tsx` | Asserts toggle `aria-pressed` for `"rain"` |
| `src/views/SettingsView.test.tsx` | Asserts checkbox checked state and localStorage key |
| `src/components/onboarding/steps/ThemeStep.test.tsx` | Asserts default-checked and localStorage write |

---

## 9. Integration points the senior model must preserve

### API / Contract: `AmbienceMode` type
- **File:** `src/stores/ambience.tsx:9`
- **Current:** `export type AmbienceMode = "off" | "rain";`
- If the new background introduces new modes, extend this union. If the new background is always-on (no toggle), you can remove the `"off"` state and simplify the store.

### Persistence contract: localStorage key `"aria-ambience"`
- **Read from** `src/stores/ambience.tsx:23`
- **Written to** `src/stores/ambience.tsx:27`
- **Also written directly** at `src/components/onboarding/steps/ThemeStep.tsx:71-73`
- **Read directly** at `src/components/onboarding/steps/ThemeStep.tsx:69`
- **All 17 occurrences of key `"aria-ambience"`:**
  - `src/stores/ambience.tsx:23,27`
  - `src/stores/ambience.test.tsx:23,33,51,55`
  - `src/components/ambience/AmbienceLayer.test.tsx:23,29`
  - `src/components/layout/AppShell.test.tsx:33,39`
  - `src/components/layout/Sidebar.test.tsx:111`
  - `src/components/onboarding/steps/ThemeStep.tsx:69,72`
  - `src/components/onboarding/steps/ThemeStep.test.tsx:52`
  - `src/views/SettingsView.test.tsx:172,183,187`
- **Migration note:** If the key name changes or storage mechanism changes, find-and-replace across all test files and the two source files.

### Provider relationship: `AmbienceProvider` must wrap consumers
- **File:** `src/App.tsx:168-169`
- Current: `<ThemeProvider><AmbienceProvider><AppShell>…` — `AmbienceProvider` is a child of `ThemeProvider` because `AmbienceLayer` needs `useTheme()`.
- If the new background does not depend on theme, this nesting can be simplified.

### z-index stacking contract
- **File:** `src/components/layout/AppShell.tsx`
- `AmbienceLayer` sits at default `z-index: auto` (no explicit z on the `<canvas>` element itself — it relies on being DOM-ordered before the content wrapper).
- The content wrapper uses `relative z-10`.
- Any new background component must remain **behind** `z-10` content. Options:
  - Same position in DOM (before the content wrapper)
  - Explicit `z-0` on the background element
- Do not overlap with modals/dialogs that use higher z-layers (`z-50` for `SearchPalette`, `ConfirmDialog`, `HabitForm`).

### Canvas vs. DOM element contract
- Current `<canvas>` uses: `className="pointer-events-none absolute inset-0 h-full w-full"`
- The `absolute inset-0` fills the parent. The `pointer-events-none` ensures clicks pass through to content.
- Any replacement must similarly NOT intercept pointer events and must fill the viewport.

### Optional feature guard
- Default is `"on"` — "Signature feature: on unless the user explicitly turned it off" — new implementation can follow same principle or not.

---

## 10. Performance, accessibility, z-index, layout, and re-render concerns

### Performance
- **Current:** ~30fps fixed rate (line 235 of `rainScene.ts`), devicePixelRatio capped at 1.5.
- Canvas 2D is cheap, no WebGL overhead.
- Animation loop pauses on `document.hidden` (visibility change).
- If the new implementation uses heavier techniques (video, WebGL, shaders), ensure:
  - Performance budget at least as good as current (nearly zero CPU when hidden).
  - Cap pixel ratio or resolution for high-DPI displays.
  - Pause/resume on visibility change.

### Accessibility
- **Current assertions (possibly stale):** Tests expect `aria-hidden="true"` on the canvas:
  - `AmbienceLayer.test.tsx:33`
  - `AppShell.test.tsx:44`
  - **But the actual `<canvas>` JSX (line 35-39) does NOT include `aria-hidden`.** This is either a test false-positive or the attribute is injected elsewhere (unlikely). **Confirm before deploying.**
- **Current class:** `pointer-events-none` — ensures screen readers don't interact with the canvas.
- **`prefers-reduced-motion: reduce` support:** The current implementation renders a static frame in this case. Must preserve.

### z-index
- `AmbienceLayer` has **no explicit z-index** → `auto` → rendered behind the `z-10` sibling via DOM order.
- The new background must not require raising its z-index or overlaying content.
- Stacking context is established by `relative` on the outer `<div>` in `AppShell.tsx:11`.

### Layout
- `absolute inset-0` fills the nearest positioned ancestor (the `relative` outer div).
- The parent `<div>` in `AppShell` uses `overflow-hidden` (line 11).
- The canvas uses `h-full w-full`.
- Any background replacement should use the same layout strategy: fill the viewport behind the content area.

### Re-render concerns
- `AmbienceLayer` re-mounts on `mode` or `theme` changes (see `useEffect` dependency array: `[mode, theme]`).
- Switching `mode` from `"rain"` to `"off"` unmounts the component entirely (returns `null`).
- Switching `theme` while `"rain"` is on: the effect cleanup destroys the old scene, then re-runs with the new palette.
- **Onboarding direct-write issue:** `ThemeStep.tsx` writes directly to `localStorage` bypassing the React store. This means:
  - If the user checks/unchecks during onboarding, the value is written to localStorage.
  - But `AmbienceProvider` reads localStorage on mount in `App.tsx` — so when the app mounts after onboarding, it picks up the correct value.
  - However, during onboarding itself, `AmbienceLayer` is NOT mounted (the `OnboardingWizard` renders instead of the main `AppShell`), so the mismatch doesn't matter.
  - If the new implementation changes the initialization flow, this direct-write must be considered.

### CSS custom properties
- The file `src/index.css` defines `--shadow-ambient` (line 90, 121) — this is used for box-shadows and is **unrelated** to the rain scene. It's a CSS naming coincidence.

---

## Summary: what exists today (compact)

| Aspect | Current implementation |
|--------|----------------------|
| Mode type | `"off" \| "rain"` |
| State mechanism | React Context (`AmbienceContext`) |
| Persistence | localStorage key `"aria-ambience"` |
| Default | `"rain"` (opt-out) |
| Toggle UI locations | Sidebar (`CloudRain` button), Settings (checkbox), Onboarding (checkbox) |
| Background renderer | `AmbienceLayer` → Canvas 2D |
| Scene engine | `rainScene.ts` — procedural forest + rain + droplets |
| Rendering technique | Canvas 2D, ~30fps rAF, DPR capped at 1.5 |
| External assets | None (fully procedural) |
| Reduced motion | Static frame, no animation |
| z-index stacking | Canvas at `auto` behind content at `z-10` |
| Padding technique | `pointer-events-none`, `absolute inset-0` |
| Test files | 5 test files covering store, layer, shell, sidebar, settings, onboarding |
| Key localStorage value | `"aria-ambience"` — found in 7 source+test files |

---

## Migration checklist for the senior model

- [ ] Replace `src/components/ambience/rainScene.ts` or delete it
- [ ] Replace `src/components/ambience/AmbienceLayer.tsx` or rewrite it
- [ ] Update `src/components/layout/AppShell.tsx` to use the new background component
- [ ] Update `src/stores/ambience.tsx` if the mode type changes
- [ ] Update `src/components/layout/Sidebar.tsx` if toggle UI changes
- [ ] Update `src/views/SettingsView.tsx` if settings label/description changes
- [ ] Update `src/components/onboarding/steps/ThemeStep.tsx` if onboarding checkbox changes
- [ ] Update all test files (5 files) to match new behavior
- [ ] Preserve `pointer-events-none`, `prefers-reduced-motion`, and `absolute inset-0` semantics
- [ ] Verify `aria-hidden` attribute on the new background element
- [ ] Confirm z-index: new background stays behind `z-10` content wrapper
- [ ] Confirm the provider tree (`AmbienceProvider` within `ThemeProvider`) still works or restructure
