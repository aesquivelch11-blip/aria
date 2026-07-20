# Redesign Plan 6: Signature Moments, DESIGN.md, Final Verification

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Craft the two daily emotional beats (morning arrival on Home, evening daily-systems check-in), write `DESIGN.md` as the living source of truth for the shipped aesthetic, and run the final whole-app verification.

**Architecture:** RUN THIS PLAN LAST — it documents what Plans 1–5 shipped. Home's greeting becomes a composed arrival moment (serif display type, quiet date label, the focus line integrated without a harsh divider). `DESIGN.md` ends the drift between the outdated `docs/superpowers/plans/design-brief.md` (coral/cream vision, never shipped) and reality.

**Tech Stack:** React 18, Tailwind v4, Markdown.

## Global Constraints

- Work on branch `aria-redesign` (`git checkout aria-redesign`). Assumes Plans 1–5 complete.
- Do NOT add any npm dependency. Do NOT change feature behavior.
- Serif allowlist from Plan 3 applies; Home greeting and IntentionLine are ON the allowlist.
- Before finishing: `npm run check` passes.
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Morning arrival — greeting + focus line as one composed block

**Files:**
- Modify: `src/views/HomeView.tsx` (header, ~lines 86-89)
- Modify: `src/components/home/IntentionLine.tsx` (both wrapper divs)

**Interfaces:** none new — visual composition only.

- [ ] **Step 1: Compose the greeting**

In `src/views/HomeView.tsx`, replace:
```tsx
      <header>
        <p className="text-sm text-text-tertiary">{formatDate(now)}</p>
        <h2 className="font-serif text-3xl text-text">{getGreeting(now)}</h2>
      </header>
```
with:
```tsx
      <header className="pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">{formatDate(now)}</p>
        <h2 className="mt-1 font-serif text-4xl text-text">{getGreeting(now)}</h2>
      </header>
```

- [ ] **Step 2: Quiet the focus line**

In `src/components/home/IntentionLine.tsx`:

1. Loaded-state wrapper: `<div className="border-b border-border pb-3">` → `<div className="pb-2">` (whitespace separates the arrival block from the grid; the hard border read as a form field, not a thought).
2. Loading-state wrapper (as fixed in Plan 1): `<div className="border-b border-border pb-3 text-sm text-text-tertiary" role="status" aria-live="polite">` → `<div className="pb-2 text-sm text-text-tertiary" role="status" aria-live="polite">`
3. The input: `className="w-full bg-transparent font-serif text-lg text-text placeholder:text-text-tertiary focus:outline-none"` → `className="w-full bg-transparent font-serif text-xl text-text placeholder:text-text-tertiary focus:outline-none"`

- [ ] **Step 3: Tests + commit**

Run: `npx vitest run src/views/HomeView.test.tsx src/components/home`
Expected: PASS. Update any assertion on the old classes (`text-3xl`, `border-b`) accordingly.

```bash
git add src/views/HomeView.tsx src/components/home/IntentionLine.tsx
git commit -m "style: Home greeting composed as an arrival moment"
```

---

### Task 2: Evening beat — all-engaged state gets acknowledged

**Files:**
- Modify: `src/components/goals/DailyCheckInCard.tsx` (~lines 49-51)

**Interfaces:** none new.

- [ ] **Step 1: Accent the completed day**

Replace:
```tsx
          <span className="text-xs font-normal text-text-tertiary">
            {engagedCount}/{systems.length} engaged today
          </span>
```
with:
```tsx
          <span
            className={cn(
              "text-xs font-normal",
              engagedCount === systems.length ? "text-accent" : "text-text-tertiary",
            )}
          >
            {engagedCount}/{systems.length} engaged today
          </span>
```

(`cn` is already imported in this file.)

- [ ] **Step 2: Tests + commit**

Run: `npx vitest run src/components/goals/DailyCheckInCard.test.tsx`
Expected: PASS.

```bash
git add src/components/goals/DailyCheckInCard.tsx
git commit -m "style: daily check-in count turns accent when all systems engaged"
```

---

### Task 3: Write DESIGN.md — the living source of truth

**Files:**
- Create: `DESIGN.md` (repo root)
- Modify: `docs/superpowers/plans/design-brief.md` (pointer note at top)

**Interfaces:**
- Consumes: everything Plans 1–5 shipped.
- Produces: the reference future work must follow.

- [ ] **Step 1: Create DESIGN.md**

Create `DESIGN.md` at the repo root with exactly this content:

```markdown
# Aria Design System — Source of Truth

This file describes the SHIPPED aesthetic. If code and this file disagree, fix one of them — never let them drift. The historical vision doc (`docs/superpowers/plans/design-brief.md`) is superseded.

## Identity

Premium, soothing, calm — never dull. Quiet graphite-mist base; life comes from the rain ambience, responsive motion, accent glow-moments, and layered depth. Not a journal: serif is an accent voice, not the app's voice.

## Color

All tokens live in `src/index.css` (`:root[data-theme="dark"]` / `:root[data-theme="light"]`, bridged to Tailwind in `@theme inline`). `scripts/check-contrast.mjs` pins every hex and enforces WCAG AA (4.5:1) on all 46 text/surface pairs — change a color there AND in the CSS, never in only one place.

| Token | Dark | Light | Role |
|---|---|---|---|
| bg | #171917 | #f3f4f2 | app background |
| surface | #1e211f | #fafbf9 | cards, sidebar |
| surface-elevated | #262a27 | #ffffff | raised cards, inputs |
| border | #39403b | #d8ded9 | hairlines |
| text | #e6e9e6 | #262b27 | primary text |
| text-secondary | #b2b8b3 | #545b55 | supporting text |
| text-tertiary | #9ba19c | #616861 | captions, labels |
| accent | #9fc0ad | #47695a | THE accent (sage-mist); one per app |
| accent-hover | #b0cdbc | #3a584a | hover state |
| accent-foreground | #17211b | #ffffff | text on accent fills |
| success / warning / danger | #8fb39a / #d0ad72 / #d09a9a | #4b7457 / #8a642b / #8a3b41 | status only |

Rules: one accent, desaturated at rest, allowed to glow only at meaningful moments (task complete, system logged). Category colors (`--cat-*`) are decorative-only inline-style variables. Never hardcode a hex in a component. Never use a Tailwind color class without a matching `--color-*` token (`check-ui-patterns.mjs` fails the build).

## Typography

- Sans (Bricolage Grotesque) is the app's voice: all chrome, headings, controls.
- Serif (Crimson Pro) is reserved for emotional beats ONLY: sidebar logo, Home greeting, daily focus input, ritual headings/prompts, onboarding welcome, notes content (`.note-prose`), `CardTitle reflective`.
- Scale: greeting/welcome `text-4xl` (serif) → page titles `text-2xl font-semibold tracking-tight` (via `PageHeader`) → section/card titles `text-lg font-semibold` (via `CardTitle`) → body `text-sm` → captions `text-xs`.
- Body uses `font-variant-numeric: tabular-nums`. Headings and empty-state titles use `text-balance`.

## Layout

- `PageContainer` (src/components/layout/PageContainer.tsx) wraps every page: width tiers `narrow`(max-w-3xl: Tasks, Calendar, Settings, rituals) / `roomy`(max-w-5xl: Goals, Projects) / `wide`(max-w-7xl: Home, Notes). Vertical rhythm `space-y-6`.
- `PageHeader` renders every page title + right-aligned action. Title first, actions beside — never actions above title.
- App-shell splits use the `desk:` breakpoint (68rem / 1088px) — NOT `xl:` (1280px is wider than the default 1200px window; layouts gated on it never render). Tauri window: 1200×800 default, 800×600 min.
- Card padding: `md` (p-6, default), `compact` (px-4 py-3), `none` — via the `padding` prop, never className overrides.

## Depth

- Elevation ladder: bg → surface (+border) → surface-elevated (+border +`shadow-lift`).
- `shadow-lift` is the only drop shadow (theme-tinted, defined in `@theme inline`). Generic black `shadow-lg`/`hover:shadow-lg` are banned.
- Glass (`@utility glass`) is allowed in SearchPalette only (enforced).

## Motion

Vocabulary in `src/index.css`, enforced by `scripts/check-motion-contract.mjs`:

| Class | Use |
|---|---|
| motion-overlay-enter / motion-dialog-enter | modals + scrims |
| motion-inline-form-enter | inline create/edit forms |
| motion-view-enter | rituals, onboarding steps (full swaps outside src/views) |
| motion-disclosure-enter / -icon | expand/collapse |
| motion-task-check-enter / -ripple | task completion |
| motion-glow-pulse | daily-system logged (accent glow, 500ms) |
| motion-icon-swap | icon state swaps (theme toggle) |
| motion-skeleton | loading skeletons |
| motion-sidebar-width / -label | sidebar expand |
| pressable | every clickable (scale 0.98 on press) |

Rules: durations only 120/180/220ms tokens (+500ms glow, 1.1s skeleton loop); easing only the two `--motion-ease-*` tokens; NO `animation-delay` (no staggering — a standing decision); NO `transition-all`; NO whole-view fades inside `src/views/`; every `.motion-*` class must appear in the reduced-motion block; hover color changes always carry `transition-colors duration-200`.

## Ambience

Rain-on-the-window scene = the signature. On by default (explicit off honored), toggled in sidebar or Settings, offered at onboarding. Scene colors are hardcoded artwork in `rainScene.ts` (deliberately outside the token system) but must harmonize with the palette: `scrim` equals the theme `--bg`; rain/droplet tints derive from accent/text.

## Focus & interaction states

One global accent outline (`:focus-visible`, index.css) — never stack Tailwind rings (enforced). Every interactive element: visible hover + `pressable` press. Errors: `text-danger` on `bg-danger/10` with `border-danger/40`, inline, no alert() ever. Loading: skeletons matching layout shape. Empty: `EmptyState` with icon + action.

## Guardrails (npm run check)

1. `check-contrast.mjs` — pins palette hexes + AA contrast.
2. `check-ui-patterns.mjs` — bans transition-all, stray glass, universal fades, hover:shadow-lg, ring stacking, undefined color-token classes.
3. `check-motion-contract.mjs` — motion vocabulary + reduced-motion completeness + no animation-delay.
Run before every merge. Extend the scripts when adding vocabulary — the contract is the design system's test suite.
```

- [ ] **Step 2: Mark the old brief as superseded**

At the very top of `docs/superpowers/plans/design-brief.md` (line 1, before the existing content), insert:

```markdown
> **SUPERSEDED (2026-07-16):** This was the original vision document. The shipped design system diverged deliberately (graphite-mist palette, restrained glass, Crimson Pro). The living source of truth is now [`DESIGN.md`](../../../DESIGN.md).

```

- [ ] **Step 3: Commit**

```bash
git add DESIGN.md docs/superpowers/plans/design-brief.md
git commit -m "docs: DESIGN.md is the living design source of truth"
```

---

### Task 4: Final verification pass

**Files:** none modified (verification only; fix regressions if found).

- [ ] **Step 1: Full automated check**

Run: `npm run check`
Expected output, in order: TypeScript+Vite build succeeds; `Contrast check passed: 46 pairs across 2 themes.`; `UI pattern check passed.`; `Motion contract check passed.`; Vitest run with 0 failures.

If anything fails: fix the regression (the failure message names the file and rule), re-run, and include the fix in a `fix:` commit.

- [ ] **Step 2: Manual visual checklist (requires a display; skip if headless, and say so in the final report)**

Run: `npm run tauri dev`

Walk this list in BOTH themes (toggle via sidebar moon/sun):
1. Home at default window size shows TWO columns (tasks left, goal pulse right) — the single-column pile is the old bug.
2. Rain scene visibly animates behind content on first launch (default on); sidebar cloud button toggles it instantly.
3. Goals shows the vertical mission rail left of content (not a horizontal chip strip).
4. Open a ritual (Goals → Monthly Check-in): it eases in, serif heading intact.
5. Onboarding (temporarily run `localStorage.removeItem("aria-onboarded")` in devtools console, reload): steps animate between, theme swatches match the app, ambience checkbox present.
6. Toggle theme: icon swap animates; no color flashes wrong anywhere.
7. Complete a task: ripple. Log a daily system: glow pulse.
8. Trigger a delete failure state is impractical manually — instead confirm in code that both error banners use `danger` classes (`grep -rn "border-danger/40" src` → 2+ hits).
9. Resize window to 800px min width: everything stacks gracefully, kanban scrolls horizontally.

- [ ] **Step 3: Final commit + report**

If the checklist produced fixes, commit them individually (`fix: <what>`). Then produce a short completion report: what shipped per plan, any checklist items skipped and why.

---

## Self-Review Notes

- Order dependency: Task 3's DESIGN.md documents Plans 1–5 output; running this plan before them would document fiction. The plan header says run last.
- Deliberate skip: capture-window visual polish beyond what Plans 3–4 already delivered via shared tokens/components — the popup inherits the new palette automatically; nothing bespoke needed.
- Greeting `text-4xl` matches the onboarding welcome — the two "arrival" moments share the display size (documented in DESIGN.md scale).
