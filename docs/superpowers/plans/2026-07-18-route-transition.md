# Route Transition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a single, calm route transition (fade + 8px upward settle over 180ms) to every primary tab switch so the app breathes consistently instead of hard-cutting, and unify the ritual/onboarding entrances under the same timing.

**Architecture:** Pure CSS keyframe animation (no new dependencies). A `key={activeView}` wrapper div in `App.tsx` forces React to remount the routed view on every tab change, replaying a `motion-route-enter` class. The existing `motion-view-enter` class is removed from the 4 ritual/onboarding call sites so the new wrapper owns all entrance motion at one unified duration. Reduced-motion is handled by extending the existing global media query.

**Tech Stack:** React 18, Tailwind CSS (v4, `@theme` tokens), plain CSS keyframes in `src/index.css`. No animation library.

## Global Constraints

- All motion must animate `transform` and `opacity` only (GPU-composited, no layout thrash).
- All durations/easings must use the existing tokens: `--motion-duration-base` (180ms), `--motion-duration-slow` (220ms), `--motion-ease-standard` (cubic-bezier(0.2, 0, 0, 1)).
- The project uses Tailwind v4 with `@theme` and `@utility` blocks in `src/index.css`; do NOT add a separate CSS file.
- `prefers-reduced-motion` must be honored; never introduce motion that ignores it.
- No new npm dependencies. No framer-motion, no react-transition-group.
- Commits must end with the trailer: `Co-authored-by: CommandCodeBot <noreply@commandcode.ai>`
- Current branch is `aria-redesign`. Work directly on it (no new branch unless told).

---

## File Structure

| File | Responsibility |
|------|----------------|
| `src/index.css` | Define `aria-route-enter` keyframe + `.motion-route-enter` class; add `.motion-route-enter` to the reduced-motion media block. |
| `src/App.tsx` | Wrap `{views[activeView]}` in `<div key={activeView} className="motion-route-enter">` so the entrance replays per tab. |
| `src/components/goals/rituals/MonthlyCheckIn.tsx` | Remove `motion-view-enter` from its `PageContainer`. |
| `src/components/goals/rituals/AnnualReview.tsx` | Remove `motion-view-enter` from its `PageContainer`. |
| `src/components/goals/rituals/WantsReview.tsx` | Remove `motion-view-enter` from its `PageContainer`. |
| `src/components/onboarding/OnboardingWizard.tsx` | Remove `motion-view-enter` from the step wrapper div. |

No new files are created.

---

### Task 1: Add the route-enter keyframe and class to `src/index.css`

**Files:**
- Modify: `src/index.css` (add keyframe + class near the other `aria-*` motion definitions, e.g. after the `.pressable:active` block around line 330)
- Modify: `src/index.css` (extend the `@media (prefers-reduced-motion: reduce)` block, which starts at line 332)

**Interfaces:**
- Consumes: CSS custom properties `--motion-duration-base` and `--motion-ease-standard` (already defined in `@theme` at top of file).
- Produces: class `.motion-route-enter` (applied by Task 2) and keyframe `aria-route-enter` (referenced by that class).

- [ ] **Step 1: Add the keyframe and class**

Open `src/index.css`. Find this block (it ends the `.pressable:active` rule):

```css
.pressable:active {
  transform: scale(0.98);
}
```

Immediately after that block, insert:

```css
@keyframes aria-route-enter {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

.motion-route-enter {
  animation: aria-route-enter var(--motion-duration-base) var(--motion-ease-standard) both;
}
```

- [ ] **Step 2: Add the class to the reduced-motion media block**

Find the `@media (prefers-reduced-motion: reduce)` block. It currently lists several selectors to collapse to an 80ms fade:

```css
@media (prefers-reduced-motion: reduce) {
  .animate-fade-in,
  .motion-overlay-enter,
  .motion-dialog-enter,
  .motion-inline-form-enter,
  .motion-note-editor-enter,
  .motion-disclosure-enter,
  .motion-task-check-enter,
  .motion-view-enter,
  .motion-icon-swap {
    animation: aria-fade-in 80ms linear both !important;
    transform: none !important;
  }
```

Add `.motion-route-enter,` to that selector list (before `.motion-icon-swap`, keep the trailing comma after `.motion-icon-swap` intact):

```css
@media (prefers-reduced-motion: reduce) {
  .animate-fade-in,
  .motion-overlay-enter,
  .motion-dialog-enter,
  .motion-inline-form-enter,
  .motion-note-editor-enter,
  .motion-disclosure-enter,
  .motion-task-check-enter,
  .motion-view-enter,
  .motion-route-enter,
  .motion-icon-swap {
    animation: aria-fade-in 80ms linear both !important;
    transform: none !important;
  }
```

- [ ] **Step 3: Verify the CSS is valid**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx tsc --noEmit`
Expected: No new TypeScript errors (this is a CSS change; tsc should report 0 errors or only pre-existing ones unrelated to this edit). If a CSS syntax error existed, the Vite build would fail later — note tsc does not lint CSS, so also confirm visually in Task 5.

- [ ] **Step 4: Commit**

```bash
git add src/index.css
git commit -m "feat(motion): add route-enter keyframe and class

Adds a calm 180ms fade + 8px upward settle for tab transitions and
wires it into the reduced-motion fallback.

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Wrap the routed view in `App.tsx` with a keyed transition div

**Files:**
- Modify: `src/App.tsx` (the `<AppShell>` render, around line 109–111)

**Interfaces:**
- Consumes: `activeView` state (type `ViewId`) and `views` record, both already defined in `App.tsx`. The `.motion-route-enter` class from Task 1.
- Produces: A `key`-remounted wrapper so the entrance animation replays on every tab switch. No new exported symbols.

- [ ] **Step 1: Locate the render output**

In `src/App.tsx`, find:

```tsx
        <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
          {views[activeView]}
        </AppShell>
```

- [ ] **Step 2: Wrap the routed content**

Replace that block with:

```tsx
        <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
          <div key={activeView} className="motion-route-enter">
            {views[activeView]}
          </div>
        </AppShell>
```

The `key={activeView}` forces React to unmount the old view and mount a fresh `<div>` when the tab changes, which replays the `motion-route-enter` animation.

- [ ] **Step 3: Type-check**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx tsc --noEmit`
Expected: 0 errors. (No types changed; this is a JSX wrapper.)

- [ ] **Step 4: Run the existing App test to confirm no regression**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx vitest run src/App.test.tsx`
Expected: All tests PASS. (The test mocks `AppShell` as `<main>{children}</main>`, so the new wrapper div is transparent to it.)

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx
git commit -m "feat(motion): key route wrapper to replay entrance per tab

Wraps the routed view in a keyed div using motion-route-enter so every
primary tab switch fades + settles instead of hard-cutting.

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Remove `motion-view-enter` from the four ritual/onboarding call sites

**Files:**
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx` (line 47)
- Modify: `src/components/goals/rituals/AnnualReview.tsx` (line 35)
- Modify: `src/components/goals/rituals/WantsReview.tsx` (line 50)
- Modify: `src/components/onboarding/OnboardingWizard.tsx` (line 36)

**Interfaces:**
- Consumes: `.motion-route-enter` (now applied globally in `App.tsx` via Task 2) which already animates these views on entry.
- Produces: No behavioral change to entrance timing except unification — these views now inherit the 180ms wrapper entrance instead of their own 220ms `motion-view-enter`.

- [ ] **Step 1: Edit `MonthlyCheckIn.tsx`**

Find:
```tsx
      <PageContainer className="motion-view-enter">
```
Replace with:
```tsx
      <PageContainer>
```

- [ ] **Step 2: Edit `AnnualReview.tsx`**

Find:
```tsx
      <PageContainer className="motion-view-enter">
```
Replace with:
```tsx
      <PageContainer>
```

- [ ] **Step 3: Edit `WantsReview.tsx`**

Find:
```tsx
      <PageContainer className="motion-view-enter">
```
Replace with:
```tsx
      <PageContainer>
```

- [ ] **Step 4: Edit `OnboardingWizard.tsx`**

Find:
```tsx
            <div key={step} className="motion-view-enter">
```
Replace with:
```tsx
            <div key={step}>
```

Note: `OnboardingWizard` already uses `key={step}` on this div, so each onboarding step still remounts and will replay the global `motion-route-enter` wrapper... actually onboarding renders inside `App.tsx`'s `views`, so it gets the wrapper entrance on open. The per-step `key={step}` remount is preserved; we only drop the now-redundant `motion-view-enter` class.

- [ ] **Step 5: Confirm no remaining `motion-view-enter` usages in components**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx grep "motion-view-enter" src/`
Expected: Output shows ONLY the definition in `src/index.css` (the `.motion-view-enter { ... }` rule and its reduced-motion entry), and NO matches in any `.tsx` file. If any `.tsx` still references it, return to Steps 1–4 and fix.

- [ ] **Step 6: Run the affected component tests**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx vitest run src/components/goals/rituals src/components/onboarding`
Expected: All tests PASS. (These tests assert presence of `motion-view-enter` in some cases — see Step 7. If a test asserts `motion-view-enter` and now fails, that test must be updated to assert the wrapper behavior instead.)

- [ ] **Step 7: Fix any test that asserted `motion-view-enter`**

If Step 6 shows a failure referencing `motion-view-enter`, open the failing test file and remove or update the assertion. Example: if a test contains:
```tsx
expect(screen.getByTestId("x")).toHaveClass("motion-view-enter");
```
replace with an assertion that the element still renders without that class, e.g.:
```tsx
expect(screen.getByTestId("x")).not.toHaveClass("motion-view-enter");
```
Re-run Step 6 until PASS.

- [ ] **Step 8: Commit**

```bash
git add src/components/goals/rituals/MonthlyCheckIn.tsx src/components/goals/rituals/AnnualReview.tsx src/components/goals/rituals/WantsReview.tsx src/components/onboarding/OnboardingWizard.tsx
git commit -m "refactor(motion): drop standalone view-enter, unify under route wrapper

Removes motion-view-enter from ritual and onboarding call sites so all
entrances share the single 180ms route transition.

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Full verification (type-check + build + manual)

**Files:**
- None modified. This task validates the whole change.

**Interfaces:**
- Consumes: All changes from Tasks 1–3.

- [ ] **Step 1: Type-check the whole project**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 2: Run the full test suite**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npx vitest run`
Expected: All tests PASS.

- [ ] **Step 3: Production build**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npm run build`
Expected: Build completes with no CSS or TS errors. (If using pnpm, run `pnpm build` instead — check `package.json` scripts first.)

- [ ] **Step 4: Manual browser check (if a dev environment is available)**

Run: `cd "C:\Users\aesqu\projects\Life-tracker" && npm run dev` (or `pnpm dev`).
In the browser:
1. Click between Home, Goals, Tasks, Notes, Projects, Calendar, Settings. Each new view should fade in and settle upward over ~180ms. No hard cut, no layout jump.
2. Open a ritual (e.g. via Goals → a monthly check-in) and the onboarding wizard. Entrance should feel the same 180ms as tabs (no longer a distinct slower motion).
3. Enable OS "reduce motion" (or emulate `prefers-reduced-motion: reduce` in devtools rendering tab). Tab switches should become instant with no translate.
Stop the dev server after checking (Ctrl+C / kill the process).

- [ ] **Step 5: Final commit if any fixes were needed**

If Steps 1–4 required fixes not yet committed, stage and commit them with a descriptive message ending in the `Co-authored-by` trailer. If everything passed, no commit is needed.

---

## Self-Review

**1. Spec coverage:**
- Calm route transition on every primary tab → Task 2 (keyed wrapper) + Task 1 (class). ✅
- Fade + 8px upward settle, 180ms → Task 1 keyframe uses `translateY(8px)` and `--motion-duration-base` (180ms). ✅
- Unify rituals/onboarding under same timing → Task 3 removes `motion-view-enter`. ✅
- Reduced-motion honored → Task 1 adds `.motion-route-enter` to media block. ✅
- Transform + opacity only → Task 1 keyframe uses only those. ✅
- No new dependencies → no install steps anywhere. ✅

**2. Placeholder scan:** No "TBD"/"TODO"/"similar to" found. Every step has explicit code or command. ✅

**3. Type/name consistency:** `.motion-route-enter` and `aria-route-enter` are defined in Task 1 and referenced in Task 2 (consumes the class) and Task 1's media block. `activeView` / `views` referenced in Task 2 are the existing `App.tsx` symbols. No renamed symbols across tasks. ✅
