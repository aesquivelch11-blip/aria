# Redesign Plan 4: Motion Completion

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the motion dead zones — rituals and onboarding get entrance motion, snapping hovers get eased, the theme toggle icon animates its swap, skeletons join the app's motion system, and completing a daily system earns a glow pulse.

**Architecture:** Aria has a codified motion vocabulary in `src/index.css` (keyframes prefixed `aria-`, classes prefixed `.motion-`, three duration tokens, two easing tokens, a full `prefers-reduced-motion` override block) enforced by `scripts/check-motion-contract.mjs`. New motion = extend the contract script FIRST (failing test), then the CSS, then apply classes. `animation-delay` is banned by the contract (so no stagger anywhere). Whole-view fades in `src/views/*.tsx` are banned; ritual and onboarding components live outside `src/views/`, so their entrances are allowed.

**Tech Stack:** CSS keyframes + Tailwind v4, React 18, Node ESM check scripts, Vitest.

## Global Constraints

- Work on branch `aria-redesign` (`git checkout aria-redesign`). Assumes Plans 1–3 complete (rituals already wrapped in `PageContainer`).
- Do NOT add any npm dependency. No JS animation libraries — CSS only.
- Never use `animation-delay` (build fails). Never add `animate-fade-in` to any file under `src/views/` (build fails).
- Every new `.motion-*` class MUST appear inside the `@media (prefers-reduced-motion: reduce)` block.
- Before finishing: `npm run check` passes.
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Extend the motion contract, then the CSS vocabulary

**Files:**
- Modify: `scripts/check-motion-contract.mjs` (lines ~12-52)
- Modify: `src/index.css` (motion section, ~lines 115-238)

**Interfaces:**
- Consumes: existing duration/ease tokens (`--motion-duration-base`, `--motion-duration-slow`, `--motion-ease-standard`, `--motion-ease-emphasized`).
- Produces: classes `.motion-view-enter`, `.motion-icon-swap`, `.motion-skeleton`, `.motion-glow-pulse` — used by Tasks 2–6 and later plans.

- [ ] **Step 1: Extend the contract script (failing test)**

In `scripts/check-motion-contract.mjs`:

1. In the `requiredCss` array, after `'.motion-disclosure-icon[data-open="true"]',` add:
```js
  ".motion-view-enter",
  ".motion-icon-swap",
  ".motion-skeleton",
  ".motion-glow-pulse",
```

2. In the reduced-motion selector loop array (the one starting `".motion-overlay-enter",`), after `".motion-disclosure-icon",` add:
```js
  ".motion-view-enter",
  ".motion-icon-swap",
  ".motion-skeleton",
  ".motion-glow-pulse",
```

- [ ] **Step 2: Run to verify it fails**

Run: `node scripts/check-motion-contract.mjs`
Expected: FAIL — 8 missing-selector lines.

- [ ] **Step 3: Add the CSS**

In `src/index.css`, after the `@keyframes aria-task-check-ripple { ... }` block, add:

```css
@keyframes aria-view-enter {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes aria-icon-swap {
  from { opacity: 0; transform: rotate(-60deg) scale(0.8); }
  to { opacity: 1; transform: rotate(0deg) scale(1); }
}

@keyframes aria-glow-pulse {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent); }
  to { box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent) 0%, transparent); }
}

@keyframes aria-skeleton-pulse {
  from { opacity: 0.55; }
  to { opacity: 1; }
}
```

After the `.motion-task-check-ripple { ... }` rule, add:

```css
.motion-view-enter {
  animation: aria-view-enter var(--motion-duration-slow) var(--motion-ease-emphasized) both;
}

.motion-icon-swap {
  animation: aria-icon-swap var(--motion-duration-base) var(--motion-ease-emphasized) both;
}

.motion-glow-pulse {
  animation: aria-glow-pulse 500ms var(--motion-ease-emphasized) both;
}

.motion-skeleton {
  animation: aria-skeleton-pulse 1.1s var(--motion-ease-standard) infinite alternate;
}
```

Inside the `@media (prefers-reduced-motion: reduce)` block:
1. Add `.motion-view-enter,` and `.motion-icon-swap,` to the first selector group (the one ending in `.motion-task-check-enter` that gets the 80ms fade).
2. Change the ripple rule to also cover the two new "effect" classes:
```css
  .motion-task-check-ripple,
  .motion-glow-pulse,
  .motion-skeleton {
    animation: none !important;
  }
```

- [ ] **Step 4: Run to verify it passes**

Run: `node scripts/check-motion-contract.mjs`
Expected: `Motion contract check passed.`

- [ ] **Step 5: Commit**

```bash
git add scripts/check-motion-contract.mjs src/index.css
git commit -m "feat: motion vocabulary gains view-enter, icon-swap, skeleton, glow-pulse"
```

---

### Task 2: Ritual entrances

**Files:**
- Modify: `src/components/goals/rituals/MonthlyCheckIn.tsx`
- Modify: `src/components/goals/rituals/AnnualReview.tsx`
- Modify: `src/components/goals/rituals/WantsReview.tsx`

**Interfaces:**
- Consumes: `PageContainer` `className` prop (Plan 2) + `.motion-view-enter` (Task 1).

- [ ] **Step 1: Apply**

In each of the three files, the root element (converted to `<PageContainer>` in Plan 2) becomes:

`<PageContainer>` → `<PageContainer className="motion-view-enter">`

(If Plan 2 was not applied and the root is still `<div className="mx-auto max-w-2xl space-y-6">`, add ` motion-view-enter` to that className instead.)

- [ ] **Step 2: Verify + commit**

Run: `npx vitest run src/components/goals`
Expected: PASS.

```bash
git add src/components/goals/rituals
git commit -m "feat: rituals enter with motion instead of snapping in"
```

---

### Task 3: Onboarding step transitions

**Files:**
- Modify: `src/components/onboarding/OnboardingWizard.tsx` (lines ~36-40)

**Interfaces:**
- Consumes: `.motion-view-enter`. The `key={step}` forces React to remount the wrapper each step, replaying the animation.

- [ ] **Step 1: Wrap the step render**

Replace:
```tsx
            {step === 0 && <WelcomeStep onNext={next} />}
            {step === 1 && <ThemeStep onNext={next} />}
            {step === 2 && <MissionsStep onNext={next} />}
            {step === 3 && <CalendarStep onNext={next} />}
            {step === 4 && <HotkeyStep onComplete={onComplete} />}
```
with:
```tsx
            <div key={step} className="motion-view-enter">
              {step === 0 && <WelcomeStep onNext={next} />}
              {step === 1 && <ThemeStep onNext={next} />}
              {step === 2 && <MissionsStep onNext={next} />}
              {step === 3 && <CalendarStep onNext={next} />}
              {step === 4 && <HotkeyStep onComplete={onComplete} />}
            </div>
```

- [ ] **Step 2: Verify + commit**

Run: `npx vitest run src/components/onboarding`
Expected: PASS.

```bash
git add src/components/onboarding/OnboardingWizard.tsx
git commit -m "feat: onboarding steps transition instead of snapping"
```

---

### Task 4: Ease the four snapping hovers

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx` (Back button)
- Modify: `src/components/goals/GuidancePanel.tsx` (~line 48)
- Modify: `src/views/GoalsView.tsx` (~line 304)
- Modify: `src/components/goals/CheckpointList.tsx` (~line 76)

**Interfaces:** none new — adds `transition-colors duration-200` where hover color currently snaps.

- [ ] **Step 1: Apply all four**

1. `ProjectDetail.tsx` Back button: className `"flex items-center gap-2 text-sm text-text-secondary hover:text-text"` → `"flex items-center gap-2 text-sm text-text-secondary transition-colors duration-200 hover:text-text"`
2. `GuidancePanel.tsx` (~48): className `"flex items-center gap-1 text-xs text-accent hover:text-accent-hover"` → `"flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"`
3. `GoalsView.tsx` (~304): className `"ml-2 mt-1 inline-flex items-center gap-1 text-xs text-accent hover:text-accent-hover"` → `"ml-2 mt-1 inline-flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"`
4. `CheckpointList.tsx` (~76): className `"mt-1 inline-flex items-center gap-1 text-xs text-accent hover:text-accent-hover"` → `"mt-1 inline-flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"`

- [ ] **Step 2: Verify + commit**

Run: `npx vitest run src/components/goals src/components/projects src/views/GoalsView.test.tsx`
Expected: PASS.

```bash
git add src/components/projects/ProjectDetail.tsx src/components/goals/GuidancePanel.tsx src/views/GoalsView.tsx src/components/goals/CheckpointList.tsx
git commit -m "style: hover color changes ease instead of snapping"
```

---

### Task 5: Theme toggle icon swap + skeletons join the motion system

**Files:**
- Modify: `src/components/ui/ThemeToggle.tsx` (line ~17)
- Modify: `src/components/ui/Skeleton.tsx` (line ~10)

**Interfaces:**
- Consumes: `.motion-icon-swap`, `.motion-skeleton` (Task 1). `key={theme}` remounts the span on toggle, replaying the swap animation.

- [ ] **Step 1: ThemeToggle**

Replace:
```tsx
      {theme === "dark" ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}
```
with:
```tsx
      <span key={theme} className="motion-icon-swap inline-flex">
        {theme === "dark" ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}
      </span>
```

- [ ] **Step 2: Skeleton**

In `src/components/ui/Skeleton.tsx`:
`className={cn("animate-pulse rounded bg-surface-elevated", className)}` → `className={cn("motion-skeleton rounded bg-surface-elevated", className)}`

Then verify Tailwind's stock pulse is gone from the app: `grep -rn "animate-pulse" src` → zero matches.

- [ ] **Step 3: Verify + commit**

Run: `npx vitest run src/components/ui`
Expected: PASS.

```bash
git add src/components/ui/ThemeToggle.tsx src/components/ui/Skeleton.tsx
git commit -m "feat: animated theme-icon swap; skeletons use app motion system"
```

---

### Task 6: Glow pulse on daily-system completion

**Files:**
- Modify: `src/components/goals/DailyCheckInCard.tsx` (~lines 68-71)
- Modify: `src/components/goals/DailySystemList.tsx` (the A/B/C level buttons)

**Interfaces:**
- Consumes: `.motion-glow-pulse` (Task 1). The class is applied only while a level is hit; applying it replays the one-shot animation.

- [ ] **Step 1: DailyCheckInCard**

Replace:
```tsx
                    className={cn(
                      "flex-1 rounded-button border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-200",
                      isHit ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-text-secondary hover:border-accent/50"
                    )}
```
with:
```tsx
                    className={cn(
                      "flex-1 rounded-button border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-200",
                      isHit ? "motion-glow-pulse border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-text-secondary hover:border-accent/50"
                    )}
```

- [ ] **Step 2: DailySystemList**

In `src/components/goals/DailySystemList.tsx`, locate the A/B/C level buttons (a `map` over `['A', 'B', 'C']` with an `aria-pressed` or hit-state conditional, same shape as DailyCheckInCard). In its `cn(...)` call, prepend `motion-glow-pulse ` to the hit-state class string, exactly as in Step 1 (the hit branch gains `motion-glow-pulse`, the idle branch is untouched). If the file renders level buttons through a different structure, the rule is: whichever class string is applied only when today's log matches that level gets `motion-glow-pulse` added.

- [ ] **Step 3: Full check + commit**

Run: `npm run check`
Expected: all green.

```bash
git add src/components/goals/DailyCheckInCard.tsx src/components/goals/DailySystemList.tsx
git commit -m "feat: daily-system completion earns a glow pulse"
```

---

## Self-Review Notes

- Deliberate skip 1: staggered list entries — `animation-delay` is banned by the motion contract (a prior polish plan removed theatrical reveals); honoring that standing decision.
- Deliberate skip 2: capture-window entrance animation — the capture window is hidden/shown at the OS level without remounting React, so a mount animation would play once per app launch, not per invocation. Not worth a visibility-listener mechanism.
- The `motion-glow-pulse` on `isHit` replays when a level is toggled on, and (acceptably) once on initial load for already-hit levels — a soft "here's where you stand" cue, 500ms, reduced-motion-safe.
- Type/name check: all four new class names match between script (Task 1 Step 1) and CSS (Task 1 Step 3) and usages (Tasks 2–6). ✓
