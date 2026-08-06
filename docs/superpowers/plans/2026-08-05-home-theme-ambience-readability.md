# Home Theme Frame and Ambience Readability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria's native window frame follow the selected application theme and preserve rain ambience without allowing it to compete with Home's orientation and support content.

**Architecture:** Synchronize the existing React `ThemeProvider` state to Tauri's current-window `setTheme` API only when the renderer is running inside Tauri. Add a single CSS quiet-zone recipe driven by existing semantic tokens, then apply it only to Home's greeting/focus block and supporting rail. The task surface remains the existing elevated anchor and needs no new decoration.

**Tech Stack:** React 18, TypeScript, Tauri v2 `@tauri-apps/api`, Vitest, Tailwind v4, CSS semantic tokens.

## Global Constraints

- This plan assumes Plan 1 is already merged or present in the worktree. Preserve its Home semantic changes.
- Do not add packages, custom window decorations, CSS `backdrop-filter`, raw color values, new theme storage, or changes to `src-tauri/tauri.conf.json`.
- Preserve the existing `aria-theme` attribute and `aria-theme` localStorage key as the sole application theme state.
- Use Tauri's existing `isTauri()` runtime check before calling `getCurrentWindow().setTheme(theme)` so browser tests and Vite preview never invoke native window APIs.
- Do not make theme synchronization block rendering. Native sync failures are non-fatal and must be reported only to `console.error`.
- Use existing CSS variables and `color-mix()` for the quiet zone. Do not hard-code a color or add a second accent color.
- Do not add cards inside cards, a glass effect, a gradient text effect, or a new motion effect.
- Any Home visual treatment must work in both dark and light themes, and reduced motion must remain unaffected because this plan adds no animation.
- Stage only listed files. Never use `git add .`.

---

## File map

| File | Responsibility after this plan |
|---|---|
| `src/stores/theme.tsx` | Continues to own app theme state and synchronizes the current native window when applicable. |
| `src/stores/theme.test.tsx` | Tests browser-safe no-op behavior and exact native theme synchronization. |
| `src/index.css` | Defines one semantic `.home-ambient-quiet` recipe using existing background and border tokens. |
| `src/views/HomeView.tsx` | Applies the quiet-zone class only around the greeting/focus orientation block and support rail. |
| `src/views/HomeView.test.tsx` | Pins the Home placement of quiet zones without changing task-surface hierarchy. |

## Interfaces

```ts
// Existing public interface, behavior extended internally only.
type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}
```

---

### Task 1: Synchronize the native title bar with the existing theme state

**Files:**
- Modify: `src/stores/theme.tsx`
- Create: `src/stores/theme.test.tsx`

**Consumes:** `isTauri` from `@tauri-apps/api/core` and `getCurrentWindow` from `@tauri-apps/api/window`. The installed Tauri API declares `setTheme(theme?: "light" | "dark" | null): Promise<void>`, so the existing `Theme` union is directly compatible.

**Produces:** A browser preview updates DOM and storage only. A Tauri runtime also calls `getCurrentWindow().setTheme("dark" | "light")` whenever the current app theme is applied.

- [ ] **Step 1: Create failing ThemeProvider synchronization tests**

Create `src/stores/theme.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockIsTauri, mockSetTheme } = vi.hoisted(() => ({
  mockIsTauri: vi.fn(),
  mockSetTheme: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: mockIsTauri,
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setTheme: mockSetTheme }),
}));

import { ThemeProvider, useTheme } from "./theme";

function ThemeControls() {
  const { theme, setTheme } = useTheme();
  return (
    <>
      <output aria-label="Current theme">{theme}</output>
      <button type="button" onClick={() => setTheme("light")}>
        Use light
      </button>
    </>
  );
}

function renderTheme() {
  return render(
    <ThemeProvider>
      <ThemeControls />
    </ThemeProvider>,
  );
}

describe("ThemeProvider native window synchronization", () => {
  beforeEach(() => {
    localStorage.clear();
    mockIsTauri.mockReset();
    mockSetTheme.mockReset();
    mockSetTheme.mockResolvedValue(undefined);
  });

  it("does not call native window APIs in a browser runtime", async () => {
    localStorage.setItem("aria-theme", "dark");
    mockIsTauri.mockReturnValue(false);

    renderTheme();

    await waitFor(() =>
      expect(document.documentElement).toHaveAttribute("data-theme", "dark"),
    );
    expect(mockSetTheme).not.toHaveBeenCalled();
  });

  it("sets the native window theme on startup and on an explicit theme change", async () => {
    localStorage.setItem("aria-theme", "dark");
    mockIsTauri.mockReturnValue(true);

    renderTheme();

    await waitFor(() => expect(mockSetTheme).toHaveBeenCalledWith("dark"));
    fireEvent.click(screen.getByRole("button", { name: "Use light" }));
    await waitFor(() => expect(mockSetTheme).toHaveBeenLastCalledWith("light"));
    expect(screen.getByRole("status", { name: "Current theme" })).toHaveTextContent(
      "light",
    );
  });
});
```

- [ ] **Step 2: Run the new tests to verify they fail**

Run:

```bash
rtk npm run test:run -- src/stores/theme.test.tsx
```

Expected: FAIL because `theme.tsx` does not currently import or call Tauri's current-window theme API.

- [ ] **Step 3: Implement a browser-safe native theme synchronization effect**

Replace the imports at the top of `src/stores/theme.tsx` with:

```tsx
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
```

Inside the existing `useEffect` that writes `data-theme` and localStorage, append this exact non-blocking code:

```tsx
if (isTauri()) {
  void getCurrentWindow().setTheme(theme).catch((error: unknown) => {
    console.error("Failed to synchronize native window theme", error);
  });
}
```

The complete effect must remain:

```tsx
useEffect(() => {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("aria-theme", theme);
  if (isTauri()) {
    void getCurrentWindow().setTheme(theme).catch((error: unknown) => {
      console.error("Failed to synchronize native window theme", error);
    });
  }
}, [theme]);
```

Do not call `setTheme` from `toggleTheme` or `setTheme`. The effect is the single synchronization point and covers startup, onboarding, Settings, and the sidebar toggle.

- [ ] **Step 4: Run ThemeProvider tests to verify they pass**

Run:

```bash
rtk npm run test:run -- src/stores/theme.test.tsx src/components/onboarding/steps/ThemeStep.test.tsx
```

Expected: PASS. Browser tests do not call the mock native window API; native simulation calls `setTheme` once for dark startup and once after selecting light.

- [ ] **Step 5: Commit the native frame synchronization**

```bash
git add src/stores/theme.tsx src/stores/theme.test.tsx
git commit -m "feat: synchronize native window theme"
```

---

### Task 2: Add Home quiet zones around text that sits over rain ambience

> **SUPERSEDED (2026-08-06):** This task's `.home-ambient-quiet` treatment
> was reverted — it conflicted with `DESIGN.md`'s "Home tab contract"
> ("no card surrounds" the greeting; rail uses "divided open lists instead
> of nested bordered mini-cards") and the user did not want it. See
> `docs/superpowers/specs/2026-08-06-home-ambient-quiet-removal-design.md`
> for the removal record. Task 1 above (native window theme sync) is
> unaffected and remains shipped.

**Files:**
- Modify: `src/index.css` after the existing `@utility glass` block
- Modify: `src/views/HomeView.tsx:147-161, 371-385`
- Modify: `src/views/HomeView.test.tsx`

**Consumes:** Existing `--bg`, `--border`, and `--radius-card` semantic tokens from `src/index.css`.

**Produces:** A token-based, non-animated quiet zone behind Home's orientation content and narrow support rail. The task Card remains the one elevated primary anchor.

- [ ] **Step 1: Add failing Home quiet-zone placement tests**

Add this test to `src/views/HomeView.test.tsx`:

```tsx
it("uses quiet zones for ambient Home text without changing the task anchor", async () => {
  renderHome();

  const heading = await screen.findByRole("heading", { level: 1 });
  expect(heading.closest("header")).toHaveClass("home-ambient-quiet");
  expect(screen.getByLabelText("Home supporting information")).toHaveClass(
    "home-ambient-quiet",
  );
  expect(screen.getByTestId("home-task-surface")).toHaveClass(
    "shadow-lift",
  );
});
```

This test assumes Plan 1 has changed the greeting to `h1`. If it has not, complete Plan 1 first rather than weakening this assertion.

- [ ] **Step 2: Run the focused Home test to verify it fails**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx
```

Expected: FAIL because neither the header nor the support rail has the quiet-zone class.

- [ ] **Step 3: Add the token-only quiet-zone recipe**

Immediately after the existing `@utility glass` block in `src/index.css`, add:

```css
.home-ambient-quiet {
  border: 1px solid color-mix(in srgb, var(--border) 52%, transparent);
  border-radius: var(--radius-card);
  background: color-mix(in srgb, var(--bg) 72%, transparent);
}
```

This is intentionally a simple translucent surface. Do not add blur, a gradient, box shadow, a new accent color, or an animation.

- [ ] **Step 4: Apply quiet zones only to the orientation and support groups**

In `HomeView.tsx`, replace the current header opening tag with:

```tsx
<header className="home-ambient-quiet px-4 py-3">
```

Replace the current support aside `className` with:

```tsx
className="home-ambient-quiet min-w-0 space-y-8 p-4"
```

Do not add `home-ambient-quiet` to the task Card, habits Card, daily check-in Card, or schedule component. Their existing surfaces already create hierarchy.

- [ ] **Step 5: Run the Home and design-contract tests**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx
rtk npm run check:tokens
rtk npm run check:contrast
rtk npm run check:ui-patterns
```

Expected: PASS. If a token check rejects the new `color-mix()` form, retain the same semantic intent but use only values already accepted by the repository's token checker. Do not introduce raw CSS colors.

- [ ] **Step 6: Commit the readability treatment**

```bash
git add src/index.css src/views/HomeView.tsx src/views/HomeView.test.tsx
git commit -m "feat: protect Home content from ambient rain"
```

## Final manual verification

- Launch `rtk npm run tauri dev` on Windows.
- Start in dark mode. Verify the native title bar changes to dark while the main content, sidebar, and rain scene remain dark.
- Use the sidebar theme toggle and Settings theme buttons. Verify the app content and native title bar switch together to light and back to dark.
- Launch plain Vite preview with `rtk npm run dev`. Verify browser execution does not throw a Tauri API error when changing themes.
- Inspect Home with rain enabled in both themes. The greeting, focus input, and support rail must remain easily readable against changing rain frames.
- Confirm the task surface remains visually stronger than the quiet zones. There must still be exactly one elevated primary task anchor.
- Verify the reduced-motion preference does not change quiet-zone behavior and still uses the existing static rain fallback.
