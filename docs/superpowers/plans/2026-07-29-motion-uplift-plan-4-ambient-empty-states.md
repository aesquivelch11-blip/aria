# Plan 4: Ambient + Empty States

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make empty states feel alive (gentle icon breathing), smooth the skeleton-to-content transition with a crossfade, and add a CSS-only ambient gradient fallback for when the rain canvas is disabled.

**Architecture:** This plan adds 2 new CSS keyframes (empty-state breathe, ambient gradient drift), updates the `EmptyState` component with the breathe animation, adds a `SkeletonCrossfade` wrapper for smooth skeleton→content transitions, and adds a CSS gradient animation to the app background that activates when rain is off. All new classes follow the existing reduced-motion contract.

**Tech Stack:** CSS `@keyframes`, CSS custom properties, React components.

## Global Constraints

- Durations: only `--motion-duration-fast` (120ms), `--motion-duration-base` (180ms), `--motion-duration-slow` (220ms). Named exceptions: 500ms glow, 1.1s skeleton, and the new ambient gradient (8s).
- Easings: `--motion-ease-standard`, `--motion-ease-emphasized`, `--motion-ease-gravity`.
- No `animation-delay` anywhere.
- No `transition-all`.
- Every new `.motion-*` class must appear in the `prefers-reduced-motion` block.
- `npm run check:motion` must pass after every task.

---

### Task 1: Add empty-state-breathe keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe after existing keyframes, add class, add to reduced-motion block)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-empty-breathe` CSS class

- [ ] **Step 1: Add the `aria-empty-breathe` keyframe**

In `src/index.css`, after the last keyframe (before the motion class definitions), add:

```css
@keyframes aria-empty-breathe {
  0%,
  100% {
    opacity: 0.6;
    transform: scale(1);
  }
  50% {
    opacity: 0.85;
    transform: scale(1.02);
  }
}
```

This is a very subtle breathe — the icon pulses between 60% and 85% opacity with a barely-perceptible 2% scale change. It says "this space is alive, waiting for you" without demanding attention.

- [ ] **Step 2: Add the `.motion-empty-breathe` class**

After the `.motion-skeleton` class definition, add:

```css
.motion-empty-breathe {
  animation: aria-empty-breathe 4s var(--motion-ease-standard) infinite alternate;
}
```

Duration: 4s per cycle. Slow enough that it feels ambient, not loading. `infinite alternate` makes it breathe back and forth without a jarring restart.

- [ ] **Step 3: Add to the reduced-motion block**

In the `@media (prefers-reduced-motion: reduce)` block, add `.motion-empty-breathe` to the animation-killing selectors:

```css
.motion-task-check-ripple,
.motion-glow-pulse,
.motion-skeleton,
.motion-empty-breathe {
```

- [ ] **Step 4: Update the contract script**

Add `.motion-empty-breathe` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add empty-state-breathe keyframe and class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Apply breathe animation to EmptyState component

**Files:**
- Modify: `src/components/ui/EmptyState.tsx` (add `motion-empty-breathe` to the icon container)

**Interfaces:**
- Consumes: `.motion-empty-breathe` from Task 1

- [ ] **Step 1: Add the breathe class to the icon container**

In `src/components/ui/EmptyState.tsx`, find the icon container (line 29):

```tsx
<div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-surface-selected">
  <Icon size={22} strokeWidth={1.5} className="text-accent" />
</div>
```

Change to:

```tsx
<div className="motion-empty-breathe mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-surface-selected">
  <Icon size={22} strokeWidth={1.5} className="text-accent" />
</div>
```

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Verify visually**

Open the app. Navigate to a view with an empty state (e.g., Projects with no projects, or Tasks with no tasks). The icon in the empty state should gently breathe — very subtle opacity and scale oscillation over 4 seconds. It should feel calm, not like a loading indicator.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/components/ui/EmptyState.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/EmptyState.tsx
git commit -m "feat(motion): add breathe animation to EmptyState icon

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Add ambient gradient keyframe and class

**Files:**
- Modify: `src/index.css` (add keyframe and class for ambient gradient)
- Modify: `scripts/check-motion-contract.mjs` (add to required CSS)

**Interfaces:**
- Produces: `.motion-ambient-gradient` CSS class

- [ ] **Step 1: Add the `aria-ambient-gradient` keyframe**

In `src/index.css`, after the `aria-empty-breathe` keyframe, add:

```css
@keyframes aria-ambient-gradient {
  0%,
  100% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
}
```

- [ ] **Step 2: Add the `.motion-ambient-gradient` class**

After the `.motion-empty-breathe` class, add:

```css
.motion-ambient-gradient {
  background: linear-gradient(
    135deg,
    var(--color-bg) 0%,
    var(--color-surface) 25%,
    var(--color-bg) 50%,
    var(--color-surface) 75%,
    var(--color-bg) 100%
  );
  background-size: 400% 400%;
  animation: aria-ambient-gradient 8s var(--motion-ease-standard) infinite;
}
```

This creates a very subtle gradient drift across the app background. The colors are `bg` and `surface` — the two most neutral tokens — so the effect is barely visible. It's meant to replace the ambient life that the rain canvas provides, in a CSS-only fallback.

- [ ] **Step 3: Add to the reduced-motion block**

In the reduced-motion block, add `.motion-ambient-gradient` to the animation-killing selectors (same block as `.motion-empty-breathe`).

- [ ] **Step 4: Update the contract script**

Add `.motion-ambient-gradient` to both the `requiredCss` and reduced-motion selector check arrays.

Note: the reduced-motion check will also verify it appears in the reduced-motion block.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add ambient gradient fallback class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Wire ambient gradient into app shell when rain is off

**Files:**
- Modify: `src/components/layout/AppShell.tsx` (apply ambient gradient class when rain is disabled)

**Interfaces:**
- Consumes: `.motion-ambient-gradient` from Task 3, `useAmbience` context for rain state

- [ ] **Step 1: Read the current AppShell component**

Read `src/components/layout/AppShell.tsx` to understand its structure and how it accesses the ambience context.

- [ ] **Step 2: Add the ambient gradient class conditionally**

In `AppShell.tsx`, find the main content wrapper (the outermost div or the element that wraps the sidebar + main content). Add the ambient gradient class when rain is off:

```tsx
import { useAmbience } from "../ambience/AmbienceProvider";
// ... (check if this import already exists)

// Inside the component:
const { rainEnabled } = useAmbience();

// On the root wrapper:
<div className={cn(
  "flex h-screen ...",
  !rainEnabled && "motion-ambient-gradient"
)}>
```

If `useAmbience` is not directly accessible from AppShell, check how the rain state flows. The `AmbienceProvider` wraps `AppShell` in `App.tsx` (line 170), so `useAmbience` should be available.

The exact prop name may be `rainEnabled`, `enabled`, or similar. Read `src/components/ambience/AmbienceProvider.tsx` to find the correct property name.

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Go to Settings and disable the rain canvas. The app background should now show a very subtle, slow gradient drift. It should be barely visible — just enough to feel like the background is alive rather than a flat color. Enable rain again and confirm the gradient stops (the rain canvas overlays it).

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/components/layout/`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/components/layout/AppShell.tsx
git commit -m "feat(motion): add ambient gradient fallback when rain is disabled

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 5: Add skeleton-crossfade class

**Files:**
- Modify: `src/index.css` (add keyframe and class)
- Modify: `scripts/check-motion-contract.mjs` (add to checks)

**Interfaces:**
- Produces: `.motion-skeleton-crossfade` CSS class

- [ ] **Step 1: Add the `aria-skeleton-crossfade` keyframe**

In `src/index.css`, after the `aria-ambient-gradient` keyframe, add:

```css
@keyframes aria-skeleton-crossfade {
  0% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}
```

A simple fade-in for the content that replaces the skeleton. The skeleton itself fades out via the `motion-skeleton` class removal (which stops the pulse animation, causing it to disappear naturally as the class is removed).

- [ ] **Step 2: Add the `.motion-skeleton-crossfade` class**

After the `.motion-ambient-gradient` class, add:

```css
.motion-skeleton-crossfade {
  animation: aria-skeleton-crossfade var(--motion-duration-base)
    var(--motion-ease-standard) backwards;
}
```

Duration: 180ms. Content fades in as the skeleton fades out. The `backwards` fill mode means the element starts invisible before the animation begins.

- [ ] **Step 3: Add to the reduced-motion block**

In the reduced-motion block, add `.motion-skeleton-crossfade` to the animation-killing selectors.

- [ ] **Step 4: Update the contract script**

Add `.motion-skeleton-crossfade` to both the `requiredCss` and reduced-motion selector check arrays.

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add skeleton-crossfade class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 6: Wire skeleton-crossfade into SkeletonCrossfade wrapper

**Files:**
- Modify: `src/components/ui/Skeleton.tsx` (add SkeletonCrossfade component)

**Interfaces:**
- Consumes: `.motion-skeleton-crossfade` from Task 5
- Produces: `SkeletonCrossfade` React component

- [ ] **Step 1: Add the SkeletonCrossfade component**

In `src/components/ui/Skeleton.tsx`, add the new component after the existing `SkeletonCard`:

```tsx
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "../../lib/utils";

interface SkeletonCrossfadeProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Shows skeleton while loading, then crossfades to content.
 *
 * Usage:
 * ```tsx
 * <SkeletonCrossfade loading={isLoading} skeleton={<SkeletonCard />}>
 *   <ActualContent />
 * </SkeletonCrossfade>
 * ```
 */
export function SkeletonCrossfade({
  loading,
  skeleton,
  children,
  className,
}: SkeletonCrossfadeProps) {
  const [showContent, setShowContent] = useState(!loading);

  useEffect(() => {
    if (!loading && !showContent) {
      // Brief delay to let skeleton fade, then show content
      const timer = setTimeout(() => setShowContent(true), 50);
      return () => clearTimeout(timer);
    }
    if (loading) {
      setShowContent(false);
    }
  }, [loading, showContent]);

  return (
    <div className={cn("relative", className)}>
      {loading && skeleton}
      {!loading && showContent && (
        <div className="motion-skeleton-crossfade">{children}</div>
      )}
    </div>
  );
}
```

Wait — there's a simpler approach. The crossfade doesn't need a timeout. When `loading` becomes false, the skeleton disappears (its class is removed) and the content appears with the crossfade class. The 50ms delay was meant to create overlap, but it's not needed — the content fades in over 180ms, and the skeleton's pulse just stops. The visual effect is: skeleton pulse stops → content fades in. That's clean enough.

Simplified version:

```tsx
interface SkeletonCrossfadeProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SkeletonCrossfade({
  loading,
  skeleton,
  children,
  className,
}: SkeletonCrossfadeProps) {
  return (
    <div className={className}>
      {loading ? skeleton : <div className="motion-skeleton-crossfade">{children}</div>}
    </div>
  );
}
```

This is the clean version. When `loading` is true, skeleton shows. When `loading` becomes false, content appears with a 180ms fade-in. The skeleton's `motion-skeleton` animation stops immediately (the class is removed when the skeleton unmounts), but the content fade is soft enough that the transition feels smooth.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/components/ui/Skeleton.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/Skeleton.tsx
git commit -m "feat(motion): add SkeletonCrossfade wrapper component

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 7: Wire SkeletonCrossfade into one caller (GoalsView) as proof

**Files:**
- Modify: `src/views/GoalsView.tsx` (replace direct SkeletonCard rendering with SkeletonCrossfade)

**Interfaces:**
- Consumes: `SkeletonCrossfade` from Task 6

- [ ] **Step 1: Read GoalsView to find skeleton usage**

In `src/views/GoalsView.tsx`, find the skeleton rendering pattern. It will look something like:

```tsx
if (loading) return <SkeletonCard />;
// ... render actual content
```

Or:

```tsx
{loading ? <SkeletonCard /> : <ActualContent />}
```

- [ ] **Step 2: Wrap with SkeletonCrossfade**

Replace the conditional skeleton rendering with:

```tsx
<SkeletonCrossfade loading={loading} skeleton={<SkeletonCard />}>
  {/* existing content */}
</SkeletonCrossfade>
```

Import the component:

```tsx
import { SkeletonCard, SkeletonCrossfade } from "../components/ui/Skeleton";
```

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Verify visually**

Open the app. Navigate to Goals. When data loads, the skeleton should stop pulsing and the content should fade in over 180ms. The transition should feel smoother than the current hard swap (skeleton disappears, content appears instantly).

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/views/GoalsView.test.tsx`
Expected: All tests pass (if test file exists).

- [ ] **Step 6: Commit**

```bash
git add src/views/GoalsView.tsx
git commit -m "feat(motion): wire SkeletonCrossfade in GoalsView

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 8: Run full check suite and verify everything passes

**Files:**
- None modified

**Interfaces:**
- None

- [ ] **Step 1: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 2: Run the full check suite**

Run: `npm run check`
Expected: All checks pass.

- [ ] **Step 3: Run all tests**

Run: `npx vitest run`
Expected: All tests pass.

- [ ] **Step 4: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Build**

Run: `npm run build`
Expected: Build succeeds with no errors.
