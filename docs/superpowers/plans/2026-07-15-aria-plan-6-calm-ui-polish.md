# Plan 6 — Aria Calm UI Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:test-driven-development` for every code change in this plan and `superpowers:verification-before-completion` before claiming completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria calmer and more intentional at its primary 1200×800 window by reducing persistent navigation weight, removing theatrical Home reveals, simplifying heavy card shells, unifying focus treatment, and giving the Windows app a recognizable icon.

**Architecture:** Keep the existing React/Tailwind component structure. Store one sidebar preference in `localStorage`; do not introduce a global state library. Use existing semantic color/font tokens and one global focus outline. Generate all Tauri icon sizes from one checked-in vector source.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, Vitest, Testing Library, Tauri 2 icon generator, Windows MSI/NSIS bundle.

**Plan number:** Plan 6 of 6.

**Sequence:** Execute only after Plans 1–5 pass. Plan 4 will have replaced the null CSP; preserve that CSP exactly. Plan 5 establishes interaction semantics and focus-safe dialogs; this plan may change their visual classes but not their behavior.

**Scope guardrails:** This is a polish pass, not a redesign. Preserve the Slate Dark/Slate Light token values, Bricolage Grotesque, Crimson Pro, Home's today-first content order, the 70/30 Home grid, warning-colored overdue dates, the task-completion ripple, and all feature vocabulary. Do not add gradients, glass surfaces, water/rain motifs, dashboard widgets, hover-only navigation, or new motion sequences. Do not modify `src/components/ambience/AmbienceLayer.tsx`, `src/components/ambience/rainScene.ts`, or ambience tests; the photorealistic rain redesign is explicitly deferred. Every terminal command must run from `C:\Users\aesqu\projects\Life-tracker`, must start with `rtk`, and must produce the stated result. Stop and correct any mismatch before continuing.

---

### Task 1: Make the sidebar compact by default with explicit label expansion

**Files:**

- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/layout/Sidebar.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Write failing sidebar tests**

Replace the current breakpoint-driven test with tests for this exact contract:

1. With no stored preference, the sidebar is a 64px rail at 1200px and every navigation button remains available by accessible name.
2. A button named `Show navigation labels` has `aria-expanded="false"`; clicking it changes the name to `Hide navigation labels`, sets `aria-expanded="true"`, reveals visible text labels, and persists `localStorage["aria-sidebar-expanded"] === "true"`.
3. A new mount with `aria-sidebar-expanded=true` starts expanded.
4. Clicking the toggle again collapses and persists `false`.
5. Labels never appear from hover; tests must not use hover to expose them.

Clear localStorage in `beforeEach` so persistence does not leak between tests.

- [ ] **Step 2: Run the test and confirm failure**

```powershell
rtk vitest run src/components/layout/Sidebar.test.tsx
```

Expected: FAIL because the current sidebar expands automatically at `lg` and has no explicit toggle or persistence.

- [ ] **Step 3: Implement explicit expansion**

In `Sidebar.tsx`:

- Import `useState`.
- Import `PanelLeftOpen` and `PanelLeftClose` from `lucide-react`.
- Add `const SIDEBAR_EXPANDED_KEY = "aria-sidebar-expanded";`.
- Initialize `expandedPreference` from localStorage; the default must be `false`.
- Persist only explicit user toggle changes.
- Render the nav width as `w-16` when collapsed and `w-64` when expanded; remove all `lg:w-64`, `lg:p-4`, `lg:justify-start`, and `lg:*label*` behavior.
- Add the expansion toggle directly beneath the Aria mark/name. It must always be visible, use `type="button"`, have `aria-expanded={expanded}`, and use the exact names required by the tests.
- Visible labels must be controlled only by the `expanded` boolean. Keep `aria-label` and `title` on the navigation buttons in both states.
- When expanded, use `justify-start gap-3 px-3`; when collapsed, use `justify-center gap-0 px-2`.
- Show `Aria` when expanded and `A` when collapsed. The accessible heading name remains `Aria` in both states.
- Keep Settings and ThemeToggle reachable at the bottom. When expanded, keep them on separate full-width rows; do not compress both into one narrow row.

Use `cn` for conditional class groups; do not construct Tailwind class names dynamically from fragments.

- [ ] **Step 4: Correct the motion curve**

In `src/index.css`, set:

```css
.motion-sidebar-width {
  transition: width 220ms cubic-bezier(0.32, 0.72, 0, 1), padding 220ms cubic-bezier(0.32, 0.72, 0, 1);
}

.motion-sidebar-label {
  transition: opacity 160ms ease-out, max-width 200ms cubic-bezier(0.32, 0.72, 0, 1);
}
```

Labels must fade within the width transition; do not slide or bounce. Preserve the existing reduced-motion rule that removes these transitions.

- [ ] **Step 5: Run the focused test**

```powershell
rtk vitest run src/components/layout/Sidebar.test.tsx src/components/layout/AppShell.test.tsx
```

Expected: PASS. There must be no localStorage or matchMedia leakage between tests.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx src/index.css
rtk git commit -m "feat: make navigation compact on demand"
```

Expected: one commit containing the sidebar behavior and its motion tokens.

---

### Task 2: Remove the theatrical Home reveal sequence

**Files:**

- Modify: `src/views/HomeView.tsx`
- Modify: `src/views/HomeView.test.tsx`
- Delete: `src/lib/useReveal.tsx`
- Delete: `src/lib/useReveal.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Add failing assertions for immediate functional content**

In `HomeView.test.tsx`, add a test that waits for Home to resolve and asserts:

- `Focus field`, `Simulate quick task`, and the task container have no ancestor with class `reveal`.
- `home-grid` has `animate-fade-in` and no translate/blur class.
- Home's order remains header → intention → grid.

Use DOM sibling/order assertions; do not take a snapshot.

- [ ] **Step 2: Run the test and confirm failure**

```powershell
rtk vitest run src/views/HomeView.test.tsx
```

Expected: FAIL because intention, quick capture, and tasks are wrapped in staggered `Reveal` components.

- [ ] **Step 3: Remove reveal wrappers and dead code**

In `HomeView.tsx`:

- Delete the `Reveal` import.
- Render `<IntentionLine />`, `<QuickTaskInput onCreated={load} />`, and the task empty/list branch directly.
- Add `animate-fade-in` only to `home-grid`, so the resolved snapshot receives one 180ms opacity fade. Do not animate the header, controls, or individual children.
- Preserve the existing Home order and 70/30 grid.

Delete `src/lib/useReveal.tsx` and its test because repository search shows Home is the only consumer.

In `src/index.css`, delete the `.reveal`, `.reveal.is-visible`, and reveal-specific reduced-motion blocks. Keep `aria-fade-in` at 180ms opacity only.

- [ ] **Step 4: Prove no reveal implementation remains**

```powershell
rtk grep "Reveal|useReveal|className=\"reveal" src
```

Expected: no matches. RTK may report the underlying no-match exit code; no textual matches is the required result.

- [ ] **Step 5: Run focused tests**

```powershell
rtk vitest run src/views/HomeView.test.tsx
```

Expected: PASS. Home's loading/error tests and recent-note ID test remain intact.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/views/HomeView.tsx src/views/HomeView.test.tsx src/index.css
rtk git add -u src/lib/useReveal.tsx src/lib/useReveal.test.tsx
rtk git commit -m "refactor: calm the Home entrance motion"
```

Expected: one commit removing the stagger/blur system and retaining one short opacity fade.

---

### Task 3: Replace double-bezel cards with one clear surface

**Files:**

- Modify: `src/components/goals/MissionCard.tsx`
- Create: `src/components/goals/MissionCard.test.tsx`
- Modify: `src/components/goals/BigGoalCard.tsx`
- Modify: `src/components/goals/BigGoalCard.test.tsx`
- Modify: `src/components/projects/ProjectCard.tsx`
- Create: `src/components/projects/ProjectCard.test.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Replace the double-bezel expectations with failing single-surface tests**

For all three card tests, assert that the root button has:

```text
rounded-card border border-border bg-surface p-5
```

and does not contain `bezel-outer`, `bezel-inner`, or an extra full-card shell element.

For `MissionCard`, additionally assert:

- Active state uses `border-accent/50 bg-accent/5`.
- Inactive state uses `border-border bg-surface`.
- The category text uses `text-text-secondary`, not an inline category color.
- A decorative category dot or Compass icon may retain the category color and is `aria-hidden`.

For `ProjectCard` and `BigGoalCard`, assert hover treatment is limited to `hover:border-accent/40 hover:bg-surface-elevated`; do not assert a shadow or transform.

- [ ] **Step 2: Run focused tests and confirm failure**

```powershell
rtk vitest run src/components/goals/MissionCard.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/projects/ProjectCard.test.tsx
```

Expected: FAIL because the components still use nested double-bezel shells.

- [ ] **Step 3: Flatten the three card components**

In each component:

- Move the inner content directly inside the root button.
- Set `type="button"`.
- Use one 16px `rounded-card` border/surface.
- Use `transition-[background-color,border-color,color] duration-200`.
- Keep `pressable`, but do not add hover lift, hover shadow, or scale.
- Preserve all existing text, counts, icons, and click behavior.

For `MissionCard`, use:

```tsx
<span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-xs text-text-secondary">
  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
  {mission.category}
</span>
```

This keeps category distinction without using low-contrast colored text. The fallback color remains `#8e929a` because it is decorative, not textual.

Delete the three `@utility bezel-*` blocks from `src/index.css`.

- [ ] **Step 4: Prove the old visual vocabulary is gone**

```powershell
rtk grep "bezel-" src
```

Expected: no matches.

- [ ] **Step 5: Run focused tests and contrast check**

```powershell
rtk vitest run src/components/goals/MissionCard.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/projects/ProjectCard.test.tsx
rtk npm run check:contrast
```

Expected: all tests pass and contrast checker exits 0. Do not modify the global palette to make the test pass.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/components/goals/MissionCard.tsx src/components/goals/MissionCard.test.tsx src/components/goals/BigGoalCard.tsx src/components/goals/BigGoalCard.test.tsx src/components/projects/ProjectCard.tsx src/components/projects/ProjectCard.test.tsx src/index.css
rtk git commit -m "refactor: simplify card surface hierarchy"
```

Expected: one visual-surface commit with no palette change.

---

### Task 4: Use one focus treatment instead of stacked rings and outlines

**Files:**

- Modify: `src/index.css`
- Modify: `src/components/ui/Button.tsx`
- Modify: `src/components/ui/IconButton.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/tasks/TaskItem.tsx`
- Modify: `src/components/home/QuickTaskInput.tsx`
- Modify: `src/components/goals/rituals/WantsReview.tsx`
- Modify: `src/views/HomeView.tsx`
- Modify: `src/views/NotesView.tsx`
- Modify: `scripts/check-ui-patterns.mjs`
- Modify: `src/components/ui/Button.test.tsx`
- Modify: `src/components/ui/IconButton.test.tsx`

- [ ] **Step 1: Write failing primitive and checker assertions**

Update Button/IconButton tests to assert their base classes do not include any `focus-visible:ring-*` class. They still require an accessible native button and must rely on global `:focus-visible`.

In `scripts/check-ui-patterns.mjs`, add a violation whenever a TypeScript/TSX source line contains `focus-visible:ring`. Use rule text `Use the global focus outline; do not stack a Tailwind ring.`

- [ ] **Step 2: Run tests/checker and confirm failure**

```powershell
rtk vitest run src/components/ui/Button.test.tsx src/components/ui/IconButton.test.tsx
rtk npm run check:ui-patterns
```

Expected: FAIL because eight current files contain Tailwind focus rings in addition to the global outline.

- [ ] **Step 3: Consolidate on the global outline**

Remove every `focus-visible:ring-*`, `focus-visible:ring-offset-*`, and matching ring-offset class from the files listed above. Do not remove accessible names or `:focus-visible` behavior.

In `src/index.css`:

- Keep one global selector covering `button`, `a`, `input`, `select`, `textarea`, `[role="button"]`, and `[tabindex]`.
- Set `outline: 2px solid var(--accent); outline-offset: 3px;`.
- Keep `:focus:not(:focus-visible) { outline: none; }`.
- Remove the earlier duplicate standalone `:focus-visible` block so only one rule draws focus.
- Do not apply `box-shadow` or change border colors for focus.

The result must be one 2px accent outline with 3px separation in both themes.

- [ ] **Step 4: Run the tests and checker**

```powershell
rtk vitest run src/components/ui/Button.test.tsx src/components/ui/IconButton.test.tsx
rtk npm run check:ui-patterns
```

Expected: PASS with zero `focus-visible:ring` violations.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/index.css src/components/ui/Button.tsx src/components/ui/Button.test.tsx src/components/ui/IconButton.tsx src/components/ui/IconButton.test.tsx src/components/layout/Sidebar.tsx src/components/tasks/TaskItem.tsx src/components/home/QuickTaskInput.tsx src/components/goals/rituals/WantsReview.tsx src/views/HomeView.tsx src/views/NotesView.tsx scripts/check-ui-patterns.mjs
rtk git commit -m "refactor: unify keyboard focus styling"
```

Expected: one commit establishing one focus system.

---

### Task 5: Replace the placeholder Windows icon with a deterministic Aria mark

**Files:**

- Create: `src-tauri/icons/aria-mark.svg`
- Regenerate: every platform image generated by Tauri under `src-tauri/icons/`
- Verify only: `src-tauri/tauri.conf.json`

- [ ] **Step 1: Create the vector source**

Create `src-tauri/icons/aria-mark.svg` with exactly this content:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect x="32" y="32" width="448" height="448" rx="112" fill="#1a1b1e"/>
  <path fill="#9fb4c7" fill-rule="evenodd" d="M116 392 226 116c10-25 50-25 60 0l110 276h-62l-24-64H202l-24 64h-62Zm106-120h68l-34-91-34 91Z"/>
</svg>
```

Design constraints encoded here:

- It is a geometric `A`, not a raindrop; rain remains an optional ambience feature, not the whole brand.
- The dark rounded square remains legible against light and dark Windows taskbars.
- The mark uses existing dark-background and accent tokens.
- There is no text/font dependency, gradient, thin line, or sub-8px detail.

Do not substitute an AI-generated raster or add ornamental detail.

- [ ] **Step 2: Generate all Tauri icon outputs**

Run:

```powershell
rtk npm run tauri -- icon src-tauri/icons/aria-mark.svg
```

Expected: exit 0 and regeneration of PNG, ICO, ICNS, Windows Store, Android, and iOS icon assets under `src-tauri/icons/`.

- [ ] **Step 3: Verify bundle configuration still points to generated files**

Run:

```powershell
rtk grep 'icons/32x32.png|icons/128x128.png|icons/128x128@2x.png|icons/icon.icns|icons/icon.ico' src-tauri/tauri.conf.json
```

Expected: all five configured bundle paths are present. Do not change the application identifier, product name, or version.

- [ ] **Step 4: Inspect the icon at taskbar-relevant sizes**

Open `src-tauri/icons/32x32.png`, `src-tauri/icons/64x64.png`, and `src-tauri/icons/128x128.png` with the available image viewer. Required visual result:

- The rounded square has clean transparent outer corners.
- The `A` remains recognizable at 32×32 without merging into a triangle.
- No coral placeholder block remains.
- Edges are antialiased and centered; left/right optical margins are within two pixels of each other at 32×32.

If and only if the 32×32 counter closes, widen the counter by changing the inner points from `222/290` to `216/296`, regenerate once, and repeat the same inspection. Do not make any other design variation.

- [ ] **Step 5: Build Windows bundles**

```powershell
rtk npm run tauri -- build --bundles nsis,msi
```

Expected: exit 0 with an NSIS installer and MSI under `src-tauri/target/release/bundle/`. Build output must not report missing icon formats.

- [ ] **Step 6: Verify installed identity on Windows**

Install the disposable build or launch the release executable in a clean test context. Verify:

- Taskbar icon uses the new mark.
- Window switcher uses the new mark.
- Installed shortcut and Apps list use the new mark.
- Quick Capture remains `skipTaskbar: true` and does not create a second taskbar icon.

Do not edit `tauri.conf.json` merely to force a dev-mode icon cache refresh; Windows may cache old icons. Clear only the disposable test shortcut or reinstall the build if cache invalidation is needed.

- [ ] **Step 7: Commit**

```powershell
rtk git add src-tauri/icons
rtk git commit -m "design: add recognizable Aria app icon"
```

Expected: one asset-only commit containing the SVG source and regenerated icon set.

---

### Task 6: Verify the complete calm-polish pass in both themes and window sizes

**Files:**

- No new files unless a failing check requires a correction in a file already listed above.

- [ ] **Step 1: Prove deferred and preserved areas were untouched**

```powershell
rtk git diff -- src/components/ambience/AmbienceLayer.tsx src/components/ambience/rainScene.ts src/stores/ambience.tsx
rtk git diff -- src/index.css
```

Expected: the ambience diff is empty. In `src/index.css`, the Slate palette hex values and font declarations are unchanged; only sidebar/reveal/bezel/focus rules changed.

- [ ] **Step 2: Run all tests and design checks**

```powershell
rtk vitest run
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: all tests pass; UI-pattern check exits 0; contrast check reports all configured pairs passing across both themes.

- [ ] **Step 3: Build frontend and Rust application**

```powershell
rtk npm run build
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: both exit 0 with no TypeScript or Rust errors.

- [ ] **Step 4: Perform the 1200×800 primary review**

Run:

```powershell
rtk npm run tauri dev
```

At 1200×800 in Slate Dark, then Slate Light, verify:

1. Sidebar starts compact on a fresh profile; labels appear only after the explicit toggle.
2. Collapsing creates more breathing room without changing main-content order or widths.
3. Home shows date/greeting, intention, today's tasks, calendar, daily systems, and supporting information in the same order as before.
4. Home has one subtle 180ms opacity appearance after loading; no child staggers, blur, or upward travel occur.
5. Mission, Goal, and Project cards use one 16px surface each; no nested rim remains.
6. Mission category text is readable in both themes.
7. Tab through all visible controls. Every focused element shows exactly one accent outline; no stacked ring/outline appears.
8. Functional transitions finish within 120–220ms. Only the existing task completion ripple may last 420ms.
9. Optional rain still turns on/off and behaves exactly as before.

- [ ] **Step 5: Perform the 800×600 resilience review**

At 800×600 in both themes, verify:

- Sidebar defaults to the 64px rail. Expanding it on demand is allowed; verify the remaining content reflows and stays usable.
- No navigation item becomes hover-only or inaccessible.
- Main content scrolls vertically and no page-level horizontal scrollbar appears.
- Project Kanban keeps its intentional local horizontal scroller.
- Dialogs remain within the viewport and keyboard focus remains visible.

Stop the dev process after the review.

- [ ] **Step 6: Inspect final repository state**

```powershell
rtk git status --short
rtk git diff --check
rtk git log -6 --oneline
```

Expected: no whitespace errors, no unrelated files, and the Plan 6 commits appear in task order.

- [ ] **Step 7: Commit verification corrections only when needed**

If a correction was necessary in a listed Plan 6 file:

```powershell
rtk git add src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx src/views/HomeView.tsx src/views/HomeView.test.tsx src/components/goals/MissionCard.tsx src/components/goals/MissionCard.test.tsx src/components/goals/BigGoalCard.tsx src/components/goals/BigGoalCard.test.tsx src/components/projects/ProjectCard.tsx src/components/projects/ProjectCard.test.tsx src/components/ui/Button.tsx src/components/ui/Button.test.tsx src/components/ui/IconButton.tsx src/components/ui/IconButton.test.tsx src/components/tasks/TaskItem.tsx src/components/home/QuickTaskInput.tsx src/components/goals/rituals/WantsReview.tsx src/views/NotesView.tsx src/index.css scripts/check-ui-patterns.mjs src-tauri/icons
rtk git commit -m "test: verify calm interface polish"
```

Expected: create this commit only if corrections exist. Never create an empty verification commit.

---

## Plan 6 completion criteria

- Navigation defaults to a 64px rail, expands only by explicit action at any supported width, and persists the user's preference.
- Home keeps its content hierarchy but removes staggered translate/blur reveals.
- Mission, Goal, and Project cards use one surface and 16px radius; category text meets the normal text contrast target.
- All keyboard focus uses one 2px accent outline with a 3px offset.
- Windows installers, taskbar, switcher, shortcuts, and Apps list use the geometric Aria `A` mark.
- Slate Dark and Slate Light remain equal-quality at 1200×800 and usable at 800×600.
- Rain ambience, palette values, typography, overdue treatment, and completion ripple remain unchanged.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.

Execute Plan 6 only after Plans 1–5 pass. Do not combine the deferred photorealistic rain redesign with this plan.
