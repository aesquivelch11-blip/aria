# Plan 1: Motion Foundation — Elevation, Hover Materiality, Token Hygiene

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a third easing curve for elevated surfaces, implement hover lift/press materiality on cards and buttons, fix all token inconsistencies, add focus ring transitions, and fix CalendarBoard/KanbanBoard missing press feedback.

**Architecture:** This plan extends the existing CSS motion token system in `src/index.css` with one new easing curve (`--motion-ease-gravity`) and two new CSS utility classes (`.motion-hover-lift`, `.motion-focus-ring-transition`). All new classes follow the same reduced-motion contract enforced by `scripts/check-motion-contract.mjs`. Component changes are limited to adding CSS classes — no new hooks or state management.

**Tech Stack:** CSS custom properties, Tailwind CSS utility classes, existing motion contract script.

## Global Constraints

- Durations: only `--motion-duration-fast` (120ms), `--motion-duration-base` (180ms), `--motion-duration-slow` (220ms). Named exceptions: 500ms glow, 1.1s skeleton.
- Easings: `--motion-ease-standard`, `--motion-ease-emphasized`, plus the new `--motion-ease-gravity`.
- No `animation-delay` anywhere.
- No `transition-all`.
- Every new `.motion-*` class must appear in the `prefers-reduced-motion` block.
- All motion uses `transform` and `opacity` only.
- `npm run check:motion` must pass after every task.

---

### Task 1: Add new easing token and hover-lift class to CSS

**Files:**
- Modify: `src/index.css:60-67` (add new token)
- Modify: `src/index.css:493-501` (add `.motion-hover-lift` class after `.pressable`)
- Modify: `src/index.css:521-561` (add new classes to reduced-motion block)

**Interfaces:**
- Produces: `--motion-ease-gravity` CSS custom property, `.motion-hover-lift` CSS class

- [ ] **Step 1: Add the `--motion-ease-gravity` token**

In `src/index.css`, inside the `@theme` block (after line 64, the `--motion-ease-emphasized` line), add:

```css
--motion-ease-gravity: cubic-bezier(0.33, 1, 0.68, 1);
```

This is a slower deceleration curve — heavier surfaces feel like they have more mass when they settle. Use it for elevated surfaces (dialogs, lifted cards).

- [ ] **Step 2: Add the `.motion-hover-lift` class**

In `src/index.css`, after the `.pressable:active` block (after line 501), add:

```css
.motion-hover-lift {
  transition: transform var(--motion-duration-base) var(--motion-ease-gravity),
    box-shadow var(--motion-duration-base) var(--motion-ease-gravity);
  will-change: transform;
}

@media (hover: hover) {
  .motion-hover-lift:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-lift);
  }
}

.motion-hover-lift:active {
  transform: translateY(0) scale(0.98);
}
```

The `@media (hover: hover)` guard ensures the lift only activates on devices with hover capability — touch devices never see it. The `:active` returns to neutral + press scale.

- [ ] **Step 3: Add `.motion-hover-lift` to the reduced-motion block**

In `src/index.css`, inside the `@media (prefers-reduced-motion: reduce)` block, add `.motion-hover-lift` to the transition-killing selectors. Find the block that starts with:

```css
.motion-sidebar-width,
.motion-sidebar-label,
.motion-disclosure-icon,
.motion-sortable-item {
```

Change it to:

```css
.motion-sidebar-width,
.motion-sidebar-label,
.motion-disclosure-icon,
.motion-sortable-item,
.motion-hover-lift {
```

- [ ] **Step 4: Add `--motion-ease-gravity` and `.motion-hover-lift` to the contract script**

In `scripts/check-motion-contract.mjs`, add to the `requiredCss` array (after line 34):

```javascript
"--motion-ease-gravity: cubic-bezier(0.33, 1, 0.68, 1);",
```

Add to the `requiredCss` array (after the existing `.motion-sortable-item` entry):

```javascript
".motion-hover-lift",
```

Add `.motion-hover-lift` to the reduced-motion selector check array (around line 91, after `.motion-sortable-item`).

- [ ] **Step 5: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 6: Run the full check suite**

Run: `npm run check`
Expected: All checks pass.

- [ ] **Step 7: Commit**

```bash
git add src/index.css scripts/check-motion-contract.mjs
git commit -m "feat(motion): add gravity easing token and hover-lift class

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 2: Add focus ring transition to global styles

**Files:**
- Modify: `src/index.css:196-210` (add transition to focus-visible rule)

**Interfaces:**
- Consumes: existing global `:focus-visible` rule

- [ ] **Step 1: Add transition to the focus-visible rule**

In `src/index.css`, find the focus-visible rule block starting at line 201:

```css
button:focus-visible,
a:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
[role="button"]:focus-visible,
[tabindex]:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}
```

Change it to:

```css
button:focus-visible,
a:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
[role="button"]:focus-visible,
[tabindex]:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
  transition: outline-color var(--motion-duration-fast) var(--motion-ease-standard),
    outline-offset var(--motion-duration-fast) var(--motion-ease-standard);
}
```

This makes the focus ring fade in/out over 120ms instead of popping instantly. The ring itself is not animated — only its color and offset transition smoothly.

- [ ] **Step 2: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 3: Verify visually**

Open the app. Tab through any page (Home, Tasks, Calendar). Confirm the focus ring appears with a brief, smooth transition rather than a hard pop. Tab away and confirm it fades cleanly.

- [ ] **Step 4: Commit**

```bash
git add src/index.css
git commit -m "feat(motion): smooth focus ring transition (120ms)

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 3: Fix HabitForm raw duration-180 tokens

**Files:**
- Modify: `src/components/habits/HabitForm.tsx:249,266,305` (replace `duration-180` with `duration-[var(--motion-duration-base)]`)

**Interfaces:**
- No interface changes. Pure token hygiene.

- [ ] **Step 1: Replace the three `duration-180` occurrences**

In `src/components/habits/HabitForm.tsx`:

**Line 249** — change:
```
transition-[border-color,outline] duration-180
```
to:
```
transition-[border-color,outline] duration-[var(--motion-duration-base)]
```

**Line 266** — change:
```
transition-[border-color,outline] duration-180
```
to:
```
transition-[border-color,outline] duration-[var(--motion-duration-base)]
```

**Line 305** — change:
```
transition-colors duration-180
```
to:
```
transition-colors duration-[var(--motion-duration-base)]
```

- [ ] **Step 2: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/habits/HabitForm.tsx
git commit -m "fix(motion): replace raw duration-180 with token in HabitForm

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 4: Apply hover-lift to InteractiveCard

**Files:**
- Modify: `src/components/ui/InteractiveCard.tsx:17` (add `motion-hover-lift` class)

**Interfaces:**
- Consumes: `.motion-hover-lift` class from Task 1
- Produces: lifted hover behavior on all InteractiveCard instances (Projects, Goals mission cards)

- [ ] **Step 1: Add `motion-hover-lift` to InteractiveCard**

In `src/components/ui/InteractiveCard.tsx`, line 17, change:

```tsx
"pressable rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]";
```

to:

```tsx
"pressable motion-hover-lift rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]";
```

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Verify visually**

Open the app. Navigate to Projects or Goals. Hover over a project card or mission card. Confirm the card lifts 1px with a subtle shadow on hover and returns on press. On a touch device (or with hover disabled), confirm nothing lifts.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/components/ui/InteractiveCard.test.tsx`
Expected: All tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/InteractiveCard.tsx
git commit -m "feat(motion): add hover-lift to InteractiveCard

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 5: Apply hover-lift to primary Button variant

**Files:**
- Modify: `src/components/ui/Button.tsx:19` (add `motion-hover-lift` to primary variant only)

**Interfaces:**
- Consumes: `.motion-hover-lift` class from Task 1

- [ ] **Step 1: Add `motion-hover-lift` to the primary button variant**

In `src/components/ui/Button.tsx`, line 19, change:

```tsx
primary: "bg-accent text-accent-foreground hover:bg-accent-hover",
```

to:

```tsx
primary: "bg-accent text-accent-foreground hover:bg-accent-hover motion-hover-lift",
```

Only the primary variant gets the lift. Secondary, ghost, and danger buttons stay color-only — they are lower-emphasis and should not lift.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Verify visually**

Open the app. Find any primary button (e.g., "New Task", "Add Checkpoint"). Hover and confirm the button lifts 1px. Press and confirm it settles back. Confirm secondary/ghost/danger buttons do NOT lift.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/components/ui/Button.test.tsx`
Expected: All tests pass (if test file exists; skip if not).

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/Button.tsx
git commit -m "feat(motion): add hover-lift to primary Button variant

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 6: Fix CalendarBoard missing press feedback on interactive elements

**Files:**
- Modify: `src/components/calendar/CalendarBoard.tsx:117,158,179` (add `pressable` + `transition-colors`)

**Interfaces:**
- Consumes: existing `.pressable` class

- [ ] **Step 1: Add `pressable` and `transition-colors` to the edit event button**

In `src/components/calendar/CalendarBoard.tsx`, line 117, change:

```tsx
className="rounded-button p-0.5 text-text-tertiary hover:text-text"
```

to:

```tsx
className="pressable rounded-button p-0.5 text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:text-text"
```

- [ ] **Step 2: Add `pressable` and `transition-colors` to the Google Meet link**

In `src/components/calendar/CalendarBoard.tsx`, line 158, change:

```tsx
className="mt-0.5 inline-flex items-center gap-1 text-accent hover:text-accent-hover"
```

to:

```tsx
className="pressable mt-0.5 inline-flex items-center gap-1 text-accent transition-colors duration-[var(--motion-duration-base)] hover:text-accent-hover"
```

- [ ] **Step 3: Add `pressable` and `transition-colors` to the retry button**

In `src/components/calendar/CalendarBoard.tsx`, line 179, change:

```tsx
className="ml-auto flex items-center gap-1 rounded-button px-1 py-0.5 text-accent hover:bg-accent-surface-selected"
```

to:

```tsx
className="pressable ml-auto flex items-center gap-1 rounded-button px-1 py-0.5 text-accent transition-colors duration-[var(--motion-duration-base)] hover:bg-accent-surface-selected"
```

- [ ] **Step 4: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 5: Run tests**

Run: `npx vitest run src/components/calendar/`
Expected: All tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/components/calendar/CalendarBoard.tsx
git commit -m "fix(motion): add pressable + transition-colors to CalendarBoard interactive elements

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 7: Fix KanbanBoard drag handle missing press feedback

**Files:**
- Modify: `src/components/projects/KanbanBoard.tsx:55` (add `pressable` + `transition-colors`)

**Interfaces:**
- Consumes: existing `.pressable` class

- [ ] **Step 1: Add `pressable` and `transition-colors` to the KanbanBoard drag handle**

In `src/components/projects/KanbanBoard.tsx`, line 55, change:

```tsx
className="-m-1 flex h-6 w-6 flex-shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
```

to:

```tsx
className="pressable -m-1 flex h-6 w-6 flex-shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text active:cursor-grabbing"
```

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors.

- [ ] **Step 3: Run tests**

Run: `npx vitest run src/components/projects/KanbanBoard.test.tsx`
Expected: All tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/projects/KanbanBoard.tsx
git commit -m "fix(motion): add pressable + transition-colors to KanbanBoard drag handle

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```

---

### Task 8: Remove unnecessary `will-change: transform` from `.pressable`

**Files:**
- Modify: `src/index.css:493-497` (remove `will-change` from `.pressable`)

**Interfaces:**
- No interface changes.

- [ ] **Step 1: Remove `will-change: transform` from `.pressable`**

In `src/index.css`, lines 493-497, change:

```css
.pressable {
  transition: transform var(--motion-duration-fast) var(--motion-ease-standard),
    opacity var(--motion-duration-fast) var(--motion-ease-standard);
  will-change: transform;
}
```

to:

```css
.pressable {
  transition: transform var(--motion-duration-fast) var(--motion-ease-standard),
    opacity var(--motion-duration-fast) var(--motion-ease-standard);
}
```

The 120ms `scale(0.98)` transform is fast enough that modern browsers composit it efficiently without `will-change` prompting. Removing it avoids promoting dozens of elements to their own compositor layer in dense views.

Note: The `.motion-hover-lift` class added in Task 1 keeps its own `will-change: transform` because the hover transform is sustained (not just 120ms on press).

- [ ] **Step 2: Run the motion contract check**

Run: `npm run check:motion`
Expected: "Motion contract check passed."

- [ ] **Step 3: Verify visually**

Open the app. Navigate to any view with many interactive elements (Tasks, Calendar, Habits). Confirm press feedback (scale 0.98) still works smoothly on all clickable elements. Test on a lower-end machine if available.

- [ ] **Step 4: Commit**

```bash
git add src/index.css
git commit -m "perf(motion): remove will-change from pressable to reduce compositor layers

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>"
```
