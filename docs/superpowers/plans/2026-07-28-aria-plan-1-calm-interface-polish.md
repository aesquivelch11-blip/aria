# Plan 1 — Aria Calm Interface Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria feel more distinctive and responsive by strengthening shared hierarchy, refining shared surfaces, and removing competing motion without changing product behavior or the rain background.

**Architecture:** Apply the visual refresh through the existing shared primitives (`PageHeader`, `Sidebar`, `Card`, and `Button`) so every view benefits without page-by-page decoration. Keep one 180ms route entrance, retain only state-explaining local motion, and enforce the result through the existing motion/design checks. Do not add a component, hook, token, or dependency unless this plan explicitly names it.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Vitest, Testing Library, Vite, Tauri 2.

## Global Constraints

- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every shell command with `rtk`, including every command in a command chain.
- Preserve all user data flows, labels, information architecture, keyboard behavior, and accessibility semantics.
- Do not modify `src/components/ambience/**`, `src/stores/ambience.tsx`, `public/ambience/**`, or any rain rendering, color, asset, toggle, test, or performance code.
- Preserve the shipped palette and fonts in `DESIGN.md`: graphite/mist surfaces, one sage accent, Bricolage Grotesque for UI, and Crimson Pro only for existing emotional accents.
- Add no package and no raw color. Use the existing tokens in `src/index.css`.
- Add no gradient, glass surface, blur effect, animation delay, stagger, bounce, `transition-all`, generic hover lift, or new shadow.
- Routine motion must use the existing 120ms, 180ms, and 220ms tokens. Route entrance must be 180ms.
- Keep meaningful motion for dialogs, overlays, inline forms, disclosures, note selection, task completion, system logging, theme-icon swaps, skeletons, sidebar expansion, and sortable lists.
- Every motion class must have a reduced-motion fallback.
- Validate the default 1200×800 Tauri window and the minimum 800×600 window in both light and dark themes.
- Existing uncommitted motion cleanup is intentional. Do not restore or discard it. At plan-authoring time it affects:
  - `src/components/calendar/CalendarEntryForm.tsx`
  - `src/components/calendar/CalendarEventList.tsx`
  - `src/components/goals/BigGoalCard.tsx`
  - `src/components/goals/DailyCheckInCard.tsx`
  - `src/components/home/GoalPulse.tsx`
  - `src/lib/motion.ts` (deleted)
  - `src/views/CalendarView.tsx`
  - `src/views/GoalsView.tsx`
  - `src/views/HabitsView.tsx`
  - `src/views/HomeView.tsx`
  - `src/views/NotesView.tsx`
  - `src/views/ProjectsView.tsx`
- If `rtk git status --short` shows additional changes in a file named by this plan, inspect the diff. Continue only when the additional change does not conflict. Never reset, restore, or overwrite unrelated work.

---

## File Map

- `src/index.css`: authoritative motion implementation and existing design tokens.
- `scripts/check-motion-contract.mjs`: mechanical guard for motion vocabulary and performance rules.
- `DESIGN.md`: shipped design-system contract.
- `src/components/layout/PageContainer.tsx`: shared page title hierarchy and signal mark.
- `src/components/layout/PageContainer.test.tsx`: page-header contract.
- `src/components/layout/Sidebar.tsx`: shared navigation selection treatment.
- `src/components/layout/Sidebar.test.tsx`: navigation selection contract.
- `src/components/ui/Card.tsx`: shared surface hierarchy.
- `src/components/ui/Card.test.tsx`: card hierarchy contract.
- `src/components/ui/Button.tsx`: shared control typography and secondary-hover treatment.
- `src/components/ui/Button.test.tsx`: button treatment contract.
- The twelve files listed in Global Constraints: removal of redundant mount/data fades and `useUpdateFade`.
- `docs/superpowers/handoff-2026-07-28-design-polish-deferred.md`: intentionally deferred review items; do not implement them under this plan.

---

### Task 1: Make the Motion Contract Fast and Singular

**Files:**
- Modify: `scripts/check-motion-contract.mjs`
- Modify: `src/index.css`
- Modify: `DESIGN.md`
- Delete: `src/lib/motion.ts`
- Modify: `src/components/calendar/CalendarEntryForm.tsx`
- Modify: `src/components/calendar/CalendarEventList.tsx`
- Modify: `src/components/goals/BigGoalCard.tsx`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/home/GoalPulse.tsx`
- Modify: `src/views/CalendarView.tsx`
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/HabitsView.tsx`
- Modify: `src/views/HomeView.tsx`
- Modify: `src/views/NotesView.tsx`
- Modify: `src/views/ProjectsView.tsx`

**Interfaces:**
- Consumes: `motion-route-enter` on the routed wrapper in `src/App.tsx`.
- Produces: one 180ms route entrance; no `useUpdateFade`; no dead `motion-view-enter`; no permanent `will-change` on `.pressable`.

- [ ] **Step 1: Confirm the worktree and preserve the existing cleanup**

Run:

```powershell
rtk git status --short
rtk git diff -- src/index.css scripts/check-motion-contract.mjs DESIGN.md src/lib/motion.ts src/components/calendar/CalendarEntryForm.tsx src/components/calendar/CalendarEventList.tsx src/components/goals/BigGoalCard.tsx src/components/goals/DailyCheckInCard.tsx src/components/home/GoalPulse.tsx src/views/CalendarView.tsx src/views/GoalsView.tsx src/views/HabitsView.tsx src/views/HomeView.tsx src/views/NotesView.tsx src/views/ProjectsView.tsx
```

Expected:

- The existing diff removes `useUpdateFade` and redundant `motion-fade-in` classes.
- `src/lib/motion.ts` is deleted.
- No rain file appears.

Decision logic:

- If the cleanup is already present, keep it and continue.
- If some listed cleanup is absent, implement it in Step 4.
- If unrelated edits overlap the same lines, stop and report the exact file and overlap. Do not restore or rewrite the user's work.

- [ ] **Step 2: Strengthen the mechanical motion test before changing CSS**

In `scripts/check-motion-contract.mjs`:

1. Replace `".motion-view-enter"` in `requiredCss` with `".motion-route-enter"`.
2. Replace `".motion-view-enter"` in the reduced-motion selector checklist with `".motion-route-enter"`.
3. Add `"motion-view-enter"` and `"useUpdateFade"` to `forbiddenSourceTokens`.
4. Immediately after the two existing `.pressable` checks, insert:

```js
if (pressableBlock.includes("will-change")) {
  failures.push(".pressable must not keep a permanent will-change hint");
}

const routeEnterBlock =
  css.match(/\.motion-route-enter\s*\{([\s\S]*?)\}/)?.[1] ?? "";
if (!routeEnterBlock.includes("var(--motion-duration-base)")) {
  failures.push(".motion-route-enter must use --motion-duration-base");
}
if (css.includes("@keyframes aria-view-enter") || css.includes(".motion-view-enter")) {
  failures.push("dead motion-view-enter vocabulary must be removed");
}
```

The final forbidden-token array must be exactly:

```js
const forbiddenSourceTokens = [
  "duration-200",
  "ease-drawer",
  "animate-fade-in",
  "motion-view-enter",
  "useUpdateFade",
];
```

- [ ] **Step 3: Run the strengthened contract and verify that it catches the current debt**

Run:

```powershell
rtk npm run check:motion
```

Expected before Step 4: exit code 1 with at least these messages:

```text
.pressable must not keep a permanent will-change hint
.motion-route-enter must use --motion-duration-base
dead motion-view-enter vocabulary must be removed
```

If all three checks pass before CSS changes, inspect the worktree: another contributor may already have completed this task. Do not reapply it; verify Step 4's final state and continue.

- [ ] **Step 4: Remove redundant and dead motion**

In `src/index.css`:

1. Delete the complete `@keyframes aria-view-enter` block.
2. Delete the complete `.motion-view-enter` rule and its explanatory comment.
3. Remove `.motion-view-enter,` from the reduced-motion selector list.
4. Delete `will-change: transform;` from `.pressable`.
5. Replace the route rule with exactly:

```css
/* Sole entrance animation for a routed view: nothing inside the view should
   re-fade its own top-level content on mount or the opacities multiply. */
.motion-route-enter {
  animation: aria-route-enter var(--motion-duration-base)
    var(--motion-ease-emphasized) backwards;
}
```

Delete `src/lib/motion.ts`.

Remove every `useUpdateFade` import, invocation, and returned class from:

```text
src/components/calendar/CalendarEventList.tsx
src/components/goals/DailyCheckInCard.tsx
src/components/home/GoalPulse.tsx
src/views/HabitsView.tsx
src/views/HomeView.tsx
src/views/ProjectsView.tsx
```

Remove `motion-fade-in` only from mount/data/empty-state wrappers in:

```text
src/components/calendar/CalendarEntryForm.tsx
src/components/calendar/CalendarEventList.tsx
src/components/goals/BigGoalCard.tsx
src/components/goals/DailyCheckInCard.tsx
src/components/home/GoalPulse.tsx
src/views/CalendarView.tsx
src/views/GoalsView.tsx
src/views/HabitsView.tsx
src/views/HomeView.tsx
src/views/NotesView.tsx
src/views/ProjectsView.tsx
```

Apply this decision rule to every occurrence:

- Remove the class when it animates a whole loaded result, empty state, expanded descriptive block, or route-mounted section.
- Keep the class when it acknowledges a newly appearing error, status message, saved confirmation, or check icon.
- Keep `motion-inline-form-enter`, `motion-disclosure-enter`, `motion-note-editor-enter`, `motion-task-check-*`, `motion-glow-pulse`, and all dialog/overlay classes.

- [ ] **Step 5: Update the design contract**

In the Motion table in `DESIGN.md`, remove the `motion-view-enter` row and add:

```markdown
| motion-route-enter | sole routed-view entrance; 180ms opacity + 8px vertical settle |
```

Replace any statement that says the route entrance is 220ms or that `motion-view-enter` is retained for CI. The final contract must state:

```markdown
- Routed views enter once through `App.tsx` with `motion-route-enter` at 180ms. Top-level loaded, empty, and data wrappers do not add a second fade.
- `.pressable` uses a 120ms active transform without a permanent `will-change` hint.
```

- [ ] **Step 6: Verify motion behavior**

Run:

```powershell
rtk npm run check:motion
rtk npm run test:run -- src/App.test.tsx src/views/HomeView.test.tsx src/views/NotesView.test.tsx src/components/calendar/CalendarEventList.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/home/GoalPulse.test.tsx
```

Expected:

```text
Motion contract check passed.
```

Vitest must exit 0 with every named test file passing. Warnings about mocked Tauri APIs are acceptable only if they already existed; test failures are not.

- [ ] **Step 7: Commit the motion cleanup**

Run:

```powershell
rtk git add DESIGN.md scripts/check-motion-contract.mjs src/index.css src/lib/motion.ts src/components/calendar/CalendarEntryForm.tsx src/components/calendar/CalendarEventList.tsx src/components/goals/BigGoalCard.tsx src/components/goals/DailyCheckInCard.tsx src/components/home/GoalPulse.tsx src/views/CalendarView.tsx src/views/GoalsView.tsx src/views/HabitsView.tsx src/views/HomeView.tsx src/views/NotesView.tsx src/views/ProjectsView.tsx
rtk git commit -m "fix: simplify app motion hierarchy"
```

Expected: one commit containing only the listed motion-contract and motion-cleanup files.

---

### Task 2: Add One Restrained Signature Mark to Navigation and Page Titles

**Files:**
- Modify: `src/components/layout/PageContainer.test.tsx`
- Modify: `src/components/layout/PageContainer.tsx`
- Modify: `src/components/layout/Sidebar.test.tsx`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `DESIGN.md`

**Interfaces:**
- Consumes: existing `PageHeader` props and `Sidebar` navigation model unchanged.
- Produces: a short sage signal rail beside page titles and active navigation items; stronger page-title scale without new props.

- [ ] **Step 1: Add failing page-header expectations**

Add this test to the existing `describe("PageHeader")` block in `src/components/layout/PageContainer.test.tsx`:

```tsx
it("uses the shared signal rail and stronger title hierarchy", () => {
  render(<PageHeader title="Tasks" description="Plan the day" />);

  const heading = screen.getByRole("heading", {
    level: 2,
    name: "Tasks",
  });
  expect(heading).toHaveClass("text-3xl", "leading-tight", "tracking-tight");
  expect(heading.parentElement?.previousElementSibling).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  expect(heading.parentElement?.previousElementSibling).toHaveClass(
    "h-6",
    "w-0.5",
    "bg-accent",
  );
  expect(screen.getByText("Plan the day")).toHaveClass("max-w-2xl");
});
```

- [ ] **Step 2: Add failing active-navigation expectations**

In `src/components/layout/Sidebar.test.tsx`, add or extend a test so it includes:

```tsx
const home = screen.getByRole("button", { name: "Home" });
const goals = screen.getByRole("button", { name: "Goals" });

expect(home).toHaveAttribute("aria-current", "page");
expect(home).toHaveClass("before:opacity-100");
expect(goals).not.toHaveClass("before:opacity-100");
```

Use the test file's existing render helper and required providers. Do not create a second helper.

- [ ] **Step 3: Run the focused tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/layout/PageContainer.test.tsx src/components/layout/Sidebar.test.tsx
```

Expected: exit code 1 because `text-3xl`, the header signal rail, and `before:opacity-100` do not exist yet.

- [ ] **Step 4: Implement the page-header signal rail**

Replace the title/description portion of `PageHeader` in `src/components/layout/PageContainer.tsx` with:

```tsx
<div className="flex min-w-0 items-start gap-3">
  <span
    aria-hidden="true"
    className="mt-1.5 h-6 w-0.5 shrink-0 rounded-micro bg-accent"
  />
  <div className="min-w-0">
    <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-text">
      {title}
    </h2>
    {description && (
      <p className="mt-1 max-w-2xl text-sm text-text-secondary">
        {description}
      </p>
    )}
  </div>
</div>
```

Do not change `PageHeader` props or the outer flex/action layout.

- [ ] **Step 5: Implement the matching active-navigation rail**

In `src/components/layout/Sidebar.tsx`, define this constant immediately after `NAV_ITEMS`:

```tsx
const NAV_ITEM_CLASS =
  "relative flex w-full items-center rounded-button py-2 text-sm transition-colors duration-[var(--motion-duration-base)] pressable before:absolute before:left-0 before:h-5 before:w-0.5 before:rounded-micro before:bg-accent before:opacity-0 before:transition-opacity before:duration-[var(--motion-duration-base)]";
```

Use `NAV_ITEM_CLASS` as the first class passed to `cn(...)` for both:

- mapped primary navigation buttons;
- the Settings navigation button.

For each active-state branch, append `before:opacity-100`:

```tsx
isActive
  ? "bg-accent-surface-selected text-accent before:opacity-100"
  : "text-text-secondary hover:bg-surface-elevated hover:text-text"
```

For Settings, use:

```tsx
activeView === "settings"
  ? "bg-accent-surface-selected text-accent before:opacity-100"
  : "text-text-secondary hover:bg-surface-elevated hover:text-text"
```

Do not add an indicator to the rain or theme controls.

- [ ] **Step 6: Document the signature rule**

Add this paragraph under `## Focus & interaction states` in `DESIGN.md`:

```markdown
The shared signal rail is Aria's restrained orientation mark: a 2px sage line appears beside every standard page title and the active navigation item. It communicates location, never decoration. Do not repeat it on cards, dialogs, empty states, or ambience controls.
```

- [ ] **Step 7: Verify and commit**

Run:

```powershell
rtk npm run test:run -- src/components/layout/PageContainer.test.tsx src/components/layout/Sidebar.test.tsx
rtk npm run check:design
```

Expected: both commands exit 0; the two test files pass; all design checks pass.

Then run:

```powershell
rtk git add DESIGN.md src/components/layout/PageContainer.tsx src/components/layout/PageContainer.test.tsx src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx
rtk git commit -m "feat: sharpen shared page hierarchy"
```

Expected: one commit containing only the five listed files.

---

### Task 3: Clarify Shared Surface and Control Hierarchy

**Files:**
- Modify: `src/components/ui/Card.test.tsx`
- Modify: `src/components/ui/Card.tsx`
- Modify: `src/components/ui/Button.test.tsx`
- Modify: `src/components/ui/Button.tsx`
- Modify: `DESIGN.md`

**Interfaces:**
- Consumes: existing `CardVariant`, `CardPadding`, and `ButtonVariant`; no signature changes.
- Produces: quieter supporting panels, unchanged elevated focal surfaces, and firmer button typography.

- [ ] **Step 1: Add failing card hierarchy expectations**

In `src/components/ui/Card.test.tsx`, use the existing render style and add:

```tsx
it("keeps panel borders quiet and elevated cards focal", () => {
  const { rerender } = render(<Card>Panel</Card>);
  expect(screen.getByText("Panel")).toHaveClass(
    "border-border-muted",
    "bg-surface",
  );
  expect(screen.getByText("Panel")).not.toHaveClass("shadow-lift");

  rerender(<Card variant="elevated">Focal</Card>);
  expect(screen.getByText("Focal")).toHaveClass(
    "border-border",
    "bg-surface-elevated",
    "shadow-lift",
  );
});
```

Add this assertion to the existing `CardTitle` test, or add a focused test if none exists:

```tsx
expect(screen.getByRole("heading", { level: 3 })).toHaveClass(
  "tracking-tight",
);
```

- [ ] **Step 2: Add failing button hierarchy expectations**

In `src/components/ui/Button.test.tsx`, add:

```tsx
it("uses firm control typography and a bounded secondary hover", () => {
  render(<Button variant="secondary">Review</Button>);
  expect(screen.getByRole("button", { name: "Review" })).toHaveClass(
    "font-medium",
    "border-border-muted",
    "hover:border-accent-border-hover",
  );
});
```

- [ ] **Step 3: Run focused tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/ui/Card.test.tsx src/components/ui/Button.test.tsx
```

Expected: exit code 1 because the new muted-border, tracking, and font-weight classes are absent.

- [ ] **Step 4: Implement the shared surface hierarchy**

In `src/components/ui/Card.tsx`, make `CARD_VARIANTS` exactly:

```tsx
const CARD_VARIANTS: Record<CardVariant, string> = {
  panel: "border border-border-muted bg-surface",
  plain: "bg-transparent",
  elevated: "border border-border bg-surface-elevated shadow-lift",
};
```

Change the `CardTitle` class list to:

```tsx
"mb-4 font-sans text-lg font-semibold tracking-tight text-text"
```

Do not change padding, radii, variants, or exported types.

- [ ] **Step 5: Implement the shared button hierarchy**

In `src/components/ui/Button.tsx`, replace the `base` string with:

```tsx
const base =
  "group inline-flex items-center justify-center gap-2 rounded-button px-4 py-2 font-sans text-sm font-medium transition-[background-color,border-color,color] duration-[var(--motion-duration-base)] disabled:cursor-not-allowed disabled:opacity-50 pressable";
```

Make the `secondary` variant exactly:

```tsx
secondary:
  "border border-border-muted bg-surface-elevated text-text hover:border-accent-border-hover hover:bg-surface",
```

Leave primary, ghost, danger, and trailing-icon behavior unchanged.

- [ ] **Step 6: Document the hierarchy**

Under `## Depth` in `DESIGN.md`, add:

```markdown
- Supporting `Card` panels use `border-muted`; only an explicitly elevated focal surface uses the stronger border plus `shadow-lift`.
- A page should normally have zero or one elevated focal surface. Do not promote every section to equal depth.
- Secondary buttons may acknowledge hover with the existing accent-border token; static cards do not gain hover motion.
```

- [ ] **Step 7: Verify all shared consumers and commit**

Run:

```powershell
rtk npm run test:run -- src/components/ui/Card.test.tsx src/components/ui/Button.test.tsx src/components/layout/PageContainer.test.tsx src/components/layout/Sidebar.test.tsx
rtk npm run check:design
```

Expected: all tests and design checks exit 0.

Then run:

```powershell
rtk git add DESIGN.md src/components/ui/Card.tsx src/components/ui/Card.test.tsx src/components/ui/Button.tsx src/components/ui/Button.test.tsx
rtk git commit -m "feat: refine shared surface hierarchy"
```

Expected: one commit containing only the five listed files.

---

### Task 4: Full-App Verification Without Expanding Scope

**Files:**
- Modify only if a check fails because of Tasks 1–3: the exact source or test file responsible for that regression.
- Read only: `docs/superpowers/handoff-2026-07-28-design-polish-deferred.md`

**Interfaces:**
- Consumes: completed Tasks 1–3.
- Produces: a verified, implementation-ready design polish with no rain changes and no unrelated redesign.

- [ ] **Step 1: Confirm scope**

Run:

```powershell
rtk git diff HEAD~3 --stat
rtk git diff HEAD~3 --name-only
```

Expected changed production files:

```text
DESIGN.md
scripts/check-motion-contract.mjs
src/index.css
src/components/layout/PageContainer.tsx
src/components/layout/Sidebar.tsx
src/components/ui/Button.tsx
src/components/ui/Card.tsx
the motion-cleanup files listed in Task 1
```

Tests for the shared components may also appear. No path containing `ambience`, `rain`, or `public/ambience` may appear.

- [ ] **Step 2: Run the complete automated gate**

Run:

```powershell
rtk npm run check
```

Expected:

- TypeScript build succeeds.
- Identity, token, contrast, UI-pattern, motion, note-CSP, and capture-capability checks pass.
- Vitest exits 0 with all tests passing.

If a failure is unrelated and existed before this plan, record the exact command and failure in the handoff document; do not change unrelated product code. If a failure names a file changed by this plan, fix the smallest root cause and rerun `rtk npm run check`.

- [ ] **Step 3: Run the Impeccable detector once**

Run exactly once after all UI edits:

```powershell
rtk node C:\Users\aesqu\.agents\skills\impeccable\scripts\detect.mjs --json src/index.css src/components/layout/PageContainer.tsx src/components/layout/Sidebar.tsx src/components/ui/Card.tsx src/components/ui/Button.tsx
```

Expected:

```json
[]
```

If findings are returned, fix only findings in the named changed files. Do not extend the pass into rain or unrelated views.

- [ ] **Step 4: Perform the visual acceptance check**

Start the desktop app in a dedicated terminal:

```powershell
rtk npm run tauri dev
```

Expected: the Aria desktop window opens.

Check both light and dark themes at 1200×800 and 800×600:

1. Navigate Home → Goals → Projects → Tasks → Notes → Calendar → Habits → Settings.
2. Confirm every standard page title has one signal rail and only the active navigation item has the matching rail.
3. Confirm the title/action row wraps cleanly at 800×600.
4. Confirm supporting panel borders are quieter than elevated focal surfaces.
5. Confirm primary actions still dominate secondary actions.
6. Switch rapidly between all views twice. Confirm there is one quick route entrance, no blank frame, no double fade, and no content re-fade after data arrives.
7. Open and close one dialog, one inline form, and one disclosure. Confirm their local motion still runs.
8. Complete one task or habit. Confirm its state feedback still runs.
9. Enable operating-system reduced motion and repeat steps 6–8. Confirm spatial motion and pulses are suppressed.
10. Confirm the rain scene and its controls are visually and behaviorally unchanged.

Decision logic:

- Fix clipping, double motion, lost focus, or unreadable hierarchy caused by Tasks 1–3.
- Do not “polish while here.” Put optional or page-specific ideas in `docs/superpowers/handoff-2026-07-28-design-polish-deferred.md`.

- [ ] **Step 5: Record final evidence**

Append this completed checklist to the final commit message body or implementation report:

```text
- npm run check: passed
- Impeccable detector: 0 findings
- Visual QA: light/dark at 1200x800 and 800x600
- Route switching: no blank frame or double fade
- Reduced motion: verified
- Rain files: unchanged
```

If Step 4 required a fix, return to the task that owns the affected file,
repeat that task's focused test and commit steps, then rerun Tasks 4.1–4.4.
If Step 4 required no fix, do not create an empty commit.

---

## Definition of Done

- The entire app inherits a stronger page-title and navigation hierarchy from shared primitives.
- Static supporting panels recede; existing elevated focal surfaces remain focal.
- Route transitions take 180ms and occur once per view change.
- Loaded content does not add a competing whole-section fade.
- Meaningful state feedback and reduced-motion behavior remain intact.
- No new dependency, token, component abstraction, shadow, gradient, or rain change exists.
- `rtk npm run check` passes.
- The Impeccable detector returns `[]`.
- Light/dark visual QA passes at 1200×800 and 800×600.
