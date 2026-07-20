# Redesign Plan 5: Ambience as Signature

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Promote the rain-on-the-window scene from a buried opt-in checkbox to the app's visible signature: on by default, one-click toggle in the sidebar, scene colors retuned to the new graphite-mist palette, and an opt-out offered during onboarding.

**Architecture:** The scene is a dependency-free Canvas 2D animation (`src/components/ambience/rainScene.ts`) rendered by `AmbienceLayer` behind all content (`AppShell` stacks a `z-10` content wrapper over it). State lives in `src/stores/ambience.tsx` (React context persisted to `localStorage["aria-ambience"]`, values `"rain"`/`"off"`). Scene colors are deliberately hardcoded per theme (artwork, not UI chrome — documented in the file header) and must NOT join the token system; they are hand-retuned here to harmonize with Plan 3's palette.

**Tech Stack:** React 18 context, Canvas 2D, localStorage, Vitest.

## Global Constraints

- Work on branch `aria-redesign` (`git checkout aria-redesign`). Assumes Plans 1–4 complete (palette values below match Plan 3).
- Do NOT add any npm dependency. Do NOT move scene colors into the semantic token system.
- Backward compatibility: a user who previously chose `"off"` must stay off. Only the *unset* default flips to `"rain"`.
- Reduced-motion behavior (static single frame) and tab-hidden pausing are already handled inside `AmbienceLayer`/`rainScene` — do not touch that logic.
- Before finishing: `npm run check` passes.
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Rain on by default

**Files:**
- Modify: `src/stores/ambience.tsx` (lines ~13-15)
- Modify: `src/stores/ambience.test.tsx` (default-state assertions)

**Interfaces:**
- Consumes: `localStorage["aria-ambience"]`.
- Produces: `useAmbience()` unchanged API (`{ mode, setMode }`); default `mode` is now `"rain"` unless stored value is exactly `"off"`.

- [ ] **Step 1: Write/adjust the failing test**

In `src/stores/ambience.test.tsx`, add this test (adapt imports to the file's existing style — it already renders `AmbienceProvider` and calls `useAmbience`):

```tsx
it("defaults to rain when nothing is stored", () => {
  localStorage.removeItem("aria-ambience");
  // render a probe component inside AmbienceProvider and read mode
  // (reuse the file's existing probe/harness pattern)
  // expect mode to be "rain"
});

it("respects a stored explicit off", () => {
  localStorage.setItem("aria-ambience", "off");
  // expect mode to be "off"
});
```

Concretely: copy the file's existing test that asserts the default mode, duplicate it, and flip the expectation — unset storage → `"rain"`, stored `"off"` → `"off"`. If an existing test asserts `defaults to off`, rewrite that test to the new behavior (it is superseded, not broken).

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/stores/ambience.test.tsx`
Expected: FAIL — default is currently `"off"`.

- [ ] **Step 3: Flip the default**

In `src/stores/ambience.tsx`, replace:
```tsx
  const [mode, setMode] = useState<AmbienceMode>(() => {
    return localStorage.getItem("aria-ambience") === "rain" ? "rain" : "off";
  });
```
with:
```tsx
  const [mode, setMode] = useState<AmbienceMode>(() => {
    // Signature feature: on unless the user explicitly turned it off.
    return localStorage.getItem("aria-ambience") === "off" ? "off" : "rain";
  });
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/stores/ambience.test.tsx src/components/ambience`
Expected: PASS. If an `AmbienceLayer` test constructed its own provider state assuming default-off, update its setup to set `localStorage.setItem("aria-ambience", "off")` explicitly before render (tests should state their preconditions, not rely on defaults).

- [ ] **Step 5: Commit**

```bash
git add src/stores/ambience.tsx src/stores/ambience.test.tsx
git commit -m "feat: rain ambience on by default (explicit off still honored)"
```

---

### Task 2: Sidebar quick toggle

**Files:**
- Modify: `src/components/layout/Sidebar.tsx` (imports + bottom cluster, ~line 127-152)
- Modify: `src/components/layout/Sidebar.test.tsx` (render wrapper)

**Interfaces:**
- Consumes: `useAmbience` from `../../stores/ambience`; `CloudRain` icon from `lucide-react`. Sidebar is rendered inside `AmbienceProvider` in `App.tsx`, so the hook is available at runtime.
- Produces: an `aria-pressed` toggle button labeled "Rain ambience" next to the ThemeToggle.

- [ ] **Step 1: Update Sidebar test harness first**

`Sidebar.test.tsx` renders `Sidebar` directly; after this task it needs `AmbienceProvider`. In `src/components/layout/Sidebar.test.tsx`, add the import:

```tsx
import { AmbienceProvider } from "../../stores/ambience";
```

and wrap every `render(<Sidebar ... />)` call as `render(<AmbienceProvider><Sidebar ... /></AmbienceProvider>)`.

- [ ] **Step 2: Add the toggle**

In `src/components/layout/Sidebar.tsx`:

1. Add to the lucide import list: `CloudRain` (alphabetical position: after `Calendar`, before `FolderKanban` — actual order doesn't matter, just include it).
2. Add: `import { useAmbience } from "../../stores/ambience";`
3. At the top of the `Sidebar` function body, add: `const { mode, setMode } = useAmbience();`
4. In the bottom cluster (the `mt-auto` div), directly BEFORE `<ThemeToggle />`, add:

```tsx
        <button
          type="button"
          title="Rain ambience"
          aria-label="Rain ambience"
          aria-pressed={mode === "rain"}
          onClick={() => setMode(mode === "rain" ? "off" : "rain")}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-button pressable transition-colors duration-200",
            mode === "rain"
              ? "text-accent hover:bg-surface-elevated"
              : "text-text-secondary hover:bg-surface-elevated hover:text-text",
          )}
        >
          <CloudRain size={20} strokeWidth={1.5} />
        </button>
```

- [ ] **Step 3: Add a behavior test**

In `src/components/layout/Sidebar.test.tsx`, add:

```tsx
it("toggles rain ambience", async () => {
  localStorage.removeItem("aria-ambience");
  render(
    <AmbienceProvider>
      <Sidebar activeView="home" onNavigate={() => {}} />
    </AmbienceProvider>,
  );
  const toggle = screen.getByRole("button", { name: "Rain ambience" });
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "false");
});
```

(If the file doesn't already import `userEvent`, use `fireEvent.click(toggle)` from `@testing-library/react` instead and drop the `async`/`await`.)

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/components/layout/Sidebar.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx
git commit -m "feat: one-click rain ambience toggle in sidebar"
```

---

### Task 3: Retune scene palettes to graphite-mist

**Files:**
- Modify: `src/components/ambience/rainScene.ts` (lines ~20-46)

**Interfaces:**
- Consumes: nothing — self-contained artwork constants.
- Produces: `DARK_PALETTE` / `LIGHT_PALETTE` harmonized with Plan 3 tokens (`scrim` must equal the theme's `--bg`; rain/droplet tints derive from the new accent/text).

- [ ] **Step 1: Replace both palettes**

Replace the two palette constants (including their doc comments) with:

```ts
/** Twilight rain — pairs with the Dark theme. */
export const DARK_PALETTE: ScenePalette = {
  skyTop: "#141a17",
  skyBottom: "#1b2320",
  ridge: "#182019",
  midTrees: "#141b15",
  nearTrees: "#101610",
  mist: "rgba(178, 184, 179, 0.05)",
  rain: "rgba(176, 205, 188, 0.16)",
  droplet: "rgba(230, 233, 230, 0.10)",
  scrim: "#171917",
  scrimAlpha: 0.42,
};

/** Foggy morning — pairs with the Light theme. */
export const LIGHT_PALETTE: ScenePalette = {
  skyTop: "#e7ebe7",
  skyBottom: "#eff1ee",
  ridge: "#d4dad4",
  midTrees: "#c4cdc5",
  nearTrees: "#b1bbb2",
  mist: "rgba(255, 255, 255, 0.35)",
  rain: "rgba(71, 105, 90, 0.14)",
  droplet: "rgba(38, 43, 39, 0.08)",
  scrim: "#f3f4f2",
  scrimAlpha: 0.38,
};
```

(Derivations, for the record: `scrim` = theme `--bg`; `rain` = accent-hover (dark) / accent (light) at the original alphas; `droplet`/`mist` = text/text-secondary at original alphas; sky/tree hues keep original luminance, hue-shifted from blue-slate to green-graphite.)

- [ ] **Step 2: Verify + commit**

Run: `npm run build && npx vitest run src/components/ambience`
Expected: PASS (palettes are data; tests exercise lifecycle, not hex values).

```bash
git add src/components/ambience/rainScene.ts
git commit -m "style: rain scene retuned to graphite-mist palette"
```

---

### Task 4: Onboarding opt-out

**Files:**
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`

**Interfaces:**
- Consumes: `localStorage["aria-ambience"]` directly. (The onboarding tree has no `AmbienceProvider` — App mounts it only after onboarding completes, at which point the provider initializer reads this key. Direct storage write is therefore the correct mechanism here, not the hook.)
- Produces: onboarding surfaces the signature with a default-checked opt-out.

- [ ] **Step 1: Add the ambience row**

In `src/components/onboarding/steps/ThemeStep.tsx`, between the theme radiogroup `</div>` (closing the `mb-6 flex justify-center gap-4` div) and the final `<div className="text-center">` block, add:

```tsx
      <label className="mb-6 flex items-center justify-center gap-3">
        <input
          type="checkbox"
          defaultChecked={localStorage.getItem("aria-ambience") !== "off"}
          onChange={(event) =>
            localStorage.setItem("aria-ambience", event.target.checked ? "rain" : "off")
          }
          className="h-5 w-5 rounded border-border accent-accent"
        />
        <span className="text-sm text-text">Rain on the window — a quiet ambient scene behind your work</span>
      </label>
```

- [ ] **Step 2: Test**

In `src/components/onboarding/steps/ThemeStep.test.tsx`, add:

```tsx
it("offers the ambience opt-out, checked by default", () => {
  localStorage.removeItem("aria-ambience");
  // reuse the file's existing render harness for ThemeStep
  // then:
  const checkbox = screen.getByRole("checkbox");
  expect(checkbox).toBeChecked();
});
```

(Adapt the render call to the harness already in that file — it wraps ThemeStep in a ThemeProvider.)

Run: `npx vitest run src/components/onboarding/steps/ThemeStep.test.tsx`
Expected: PASS.

- [ ] **Step 3: Full check + commit**

Run: `npm run check`
Expected: all green.

```bash
git add src/components/onboarding/steps/ThemeStep.tsx src/components/onboarding/steps/ThemeStep.test.tsx
git commit -m "feat: onboarding surfaces rain ambience with default-on opt-out"
```

---

## Self-Review Notes

- Deliberate skip: ambience presence in the capture window — the 500×120 always-on-top popup is too small for a background scene; it would read as noise, not calm.
- Battery note: the scene throttles to ~30fps, pauses when the tab is hidden, and renders one static frame under reduced motion — all pre-existing behavior, untouched.
- The Settings checkbox (`SettingsView.tsx` "Rain on the window") continues to work unchanged — it drives the same `useAmbience` store the sidebar toggle uses.
