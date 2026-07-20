# Redesign Plan 3: Identity Tokens (Graphite-Mist Palette, Depth, Serif Discipline)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the anonymous slate blue-gray palette with a graphite-mist identity (faint stone/green undertone) in both themes, add a tinted-depth shadow, restrict the serif font to emotional moments, and rename the theme labels.

**Architecture:** All color values live in two `:root[data-theme=...]` blocks in `src/index.css`. `scripts/check-contrast.mjs` hardcodes the expected hex of every semantic token and computes WCAG ratios (≥4.5:1) for every text-token/surface pair plus accent-foreground/accent pairs — so the script must be updated FIRST (it is the failing test), then the CSS (the implementation). Every hex below was pre-computed to pass all 46 pairs; do not substitute values.

**Tech Stack:** Tailwind CSS v4 (`@theme` / `@theme inline` in CSS), Node ESM check scripts, React 18, Vitest.

## Global Constraints

- Work on branch `aria-redesign` (`git checkout aria-redesign`). Assumes Plans 1–2 complete.
- Do NOT add any npm dependency. Do NOT change feature behavior.
- Copy hex values EXACTLY as written — they are contrast-validated as a set.
- Serif (`font-serif`, Crimson Pro) is allowed ONLY in: Sidebar logo, Home greeting, IntentionLine input, the three ritual screens (headings + question prompts), onboarding WelcomeStep title, `.note-prose` content styles, and the `CardTitle reflective` variant. Everywhere else serif must be removed.
- Before finishing: `npm run check` passes.
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: New palettes — update the contrast contract first, then the CSS

**Files:**
- Modify: `scripts/check-contrast.mjs` (lines 6-37, `expectedPalettes`)
- Modify: `src/index.css` (both theme blocks, lines ~29-67)

**Interfaces:**
- Consumes: existing token names (unchanged — only values change).
- Produces: the graphite-mist palette. Every later plan references these exact values.

- [ ] **Step 1: Update the expected palettes in the check script (the failing test)**

In `scripts/check-contrast.mjs`, replace the entire `expectedPalettes` object with:

```js
const expectedPalettes = {
  light: {
    bg: "#f3f4f2",
    surface: "#fafbf9",
    "surface-elevated": "#ffffff",
    border: "#d8ded9",
    text: "#262b27",
    "text-secondary": "#545b55",
    "text-tertiary": "#616861",
    accent: "#47695a",
    "accent-hover": "#3a584a",
    "accent-foreground": "#ffffff",
    success: "#4b7457",
    warning: "#8a642b",
    danger: "#8a3b41",
  },
  dark: {
    bg: "#171917",
    surface: "#1e211f",
    "surface-elevated": "#262a27",
    border: "#39403b",
    text: "#e6e9e6",
    "text-secondary": "#b2b8b3",
    "text-tertiary": "#9ba19c",
    accent: "#9fc0ad",
    "accent-hover": "#b0cdbc",
    "accent-foreground": "#17211b",
    success: "#8fb39a",
    warning: "#d0ad72",
    danger: "#d09a9a",
  },
};
```

- [ ] **Step 2: Run to verify it fails**

Run: `node scripts/check-contrast.mjs`
Expected: FAIL with a list of `expected <new hex>, received <old hex>` lines for both themes. (No ratio failures should appear — only value mismatches.)

- [ ] **Step 3: Update the CSS to match**

In `src/index.css`, replace the dark block's color values (keep the `--cat-*` lines added in Plan 1 unchanged):

```css
:root[data-theme="dark"] {
  --bg: #171917;
  --surface: #1e211f;
  --surface-elevated: #262a27;
  --border: #39403b;
  --text: #e6e9e6;
  --text-secondary: #b2b8b3;
  --text-tertiary: #9ba19c;
  --accent: #9fc0ad;
  --accent-hover: #b0cdbc;
  --accent-foreground: #17211b;
  --success: #8fb39a;
  --warning: #d0ad72;
  --danger: #d09a9a;
  --glass: rgba(255,255,255,0.05);
  --glass-border: rgba(255,255,255,0.08);
  --shadow: rgba(8,12,10,0.35);
  --shadow-ambient: rgba(8,12,10,0.32);
```

and the light block:

```css
:root[data-theme="light"] {
  --bg: #f3f4f2;
  --surface: #fafbf9;
  --surface-elevated: #ffffff;
  --border: #d8ded9;
  --text: #262b27;
  --text-secondary: #545b55;
  --text-tertiary: #616861;
  --accent: #47695a;
  --accent-hover: #3a584a;
  --accent-foreground: #ffffff;
  --success: #4b7457;
  --warning: #8a642b;
  --danger: #8a3b41;
  --glass: rgba(255,255,255,0.6);
  --glass-border: rgba(0,0,0,0.06);
  --shadow: rgba(24,32,27,0.08);
  --shadow-ambient: rgba(24,32,27,0.10);
```

(Each block keeps its closing `--cat-*` lines and `}` exactly as they are.)

- [ ] **Step 4: Run to verify it passes**

Run: `node scripts/check-contrast.mjs`
Expected: `Contrast check passed: 46 pairs across 2 themes.`

- [ ] **Step 5: Commit**

```bash
git add scripts/check-contrast.mjs src/index.css
git commit -m "feat: graphite-mist palette replaces slate blue-gray, both themes"
```

---

### Task 2: Tinted depth shadow (`shadow-lift`)

**Files:**
- Modify: `src/index.css` (`@theme inline` block, lines ~69-83)
- Modify: `src/components/ui/Card.tsx` (elevated variant)
- Modify: `src/components/onboarding/OnboardingWizard.tsx` (line ~35)

**Interfaces:**
- Consumes: `--shadow` / `--shadow-ambient` variables (theme-tinted in Task 1).
- Produces: Tailwind utility class `shadow-lift`. Later plans may use it on elevated surfaces.

- [ ] **Step 1: Define the shadow token**

In `src/index.css`, inside the `@theme inline { ... }` block, after the line `--color-danger: var(--danger);`, add:

```css
  /* Layered, theme-tinted elevation. Replaces generic black box-shadows. */
  --shadow-lift: 0 2px 6px -2px var(--shadow), 0 16px 40px -12px var(--shadow-ambient);
```

- [ ] **Step 2: Use it on elevated Cards**

In `src/components/ui/Card.tsx`, in `CARD_VARIANTS`:
`elevated: "border border-border bg-surface-elevated shadow-sm",` → `elevated: "border border-border bg-surface-elevated shadow-lift",`

- [ ] **Step 3: Use it on the onboarding card**

In `src/components/onboarding/OnboardingWizard.tsx` (~line 35):
`<div className="rounded-card border border-border bg-surface p-8 shadow-[0_20px_60px_var(--shadow-ambient)]">` → `<div className="rounded-card border border-border bg-surface p-8 shadow-lift">`

- [ ] **Step 4: Verify**

Run: `npm run build && npx vitest run src/components/ui/Card.test.tsx src/components/onboarding`
Expected: PASS. If a test asserts `shadow-sm` on the elevated variant, update it to `shadow-lift`.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/components/ui/Card.tsx src/components/onboarding/OnboardingWizard.tsx
git commit -m "feat: theme-tinted shadow-lift elevation token"
```

---

### Task 3: Serif discipline — remove serif from chrome, keep it for moments

**Files:**
- Modify: `src/components/goals/MissionCard.tsx` (~line 37)
- Modify: `src/views/GoalsView.tsx` (~lines 217, 251, 266)
- Modify: `src/views/TasksView.tsx` (~line 198)
- Modify: `src/views/ProjectsView.tsx` (~line 149)
- Modify: `src/components/projects/ProjectDetail.tsx` (~line 187)
- Possibly modify: `src/views/NotesView.tsx`, `src/components/projects/ProjectCard.tsx`, `src/components/goals/BigGoalCard.tsx`, `src/components/calendar/CalendarConnect.tsx` (see Step 2 sweep)

**Interfaces:**
- Consumes: nothing new.
- Produces: `font-serif` appears only in the allowlist (see Global Constraints).

- [ ] **Step 1: Known edits (exact)**

1. `src/components/goals/MissionCard.tsx` (~37): `<h3 className="font-serif text-base text-text">` → `<h3 className="text-sm font-medium text-text">`
2. `src/views/GoalsView.tsx` (~217): `<h3 className="font-serif text-xl text-text">` → `<h3 className="text-lg font-semibold tracking-tight text-text">`
3. `src/views/GoalsView.tsx` (~251): `<h3 className="font-serif text-lg text-text">{editingMission ? "Edit Mission" : "New Mission"}</h3>` → `<h3 className="text-lg font-semibold text-text">{editingMission ? "Edit Mission" : "New Mission"}</h3>`
4. `src/views/GoalsView.tsx` (~266): same pattern for the goal form title (`{editingGoal ? "Edit Goal" : "New Goal"}`) — `font-serif text-lg` → `text-lg font-semibold`
5. `src/views/TasksView.tsx` (~198): `<h3 className="font-serif text-lg text-text">{editingTask ? "Edit Task" : "New Task"}</h3>` → `<h3 className="text-lg font-semibold text-text">{editingTask ? "Edit Task" : "New Task"}</h3>`
6. `src/views/ProjectsView.tsx` (~149): same pattern (`{editingProject ? "Edit Project" : "New Project"}`) — `font-serif text-lg` → `text-lg font-semibold`
7. `src/components/projects/ProjectDetail.tsx` (~187): `<h3 className="mb-3 font-serif text-lg text-text">Linked Notes</h3>` → `<h3 className="mb-3 text-lg font-semibold text-text">Linked Notes</h3>`

- [ ] **Step 2: Sweep for the rest**

Run: `grep -rn "font-serif" src` (PowerShell: `Select-String -Path src -Pattern "font-serif" -Recurse`)

For every hit, apply this decision rule:
- **KEEP** if the hit is in: `src/components/layout/Sidebar.tsx` (logo), `src/views/HomeView.tsx` (greeting h2), `src/components/home/IntentionLine.tsx` (input), `src/components/goals/rituals/MonthlyCheckIn.tsx`, `AnnualReview.tsx`, `WantsReview.tsx` (headings and question `<p>`s), `src/components/onboarding/steps/WelcomeStep.tsx` (title), `src/index.css` (`.note-prose` rules), `src/components/ui/Card.tsx` (the `reflective` conditional), `src/views/NotesView.tsx` **only** on the note-title `<input>` element (user content, journal by nature).
- **REMOVE** everywhere else: delete `font-serif` from the className; if the element is a heading (`h1`–`h4`) and has no `font-semibold`/`font-medium`, add `font-semibold`. Onboarding step headings in `ThemeStep.tsx`, `MissionsStep.tsx`, `CalendarStep.tsx`, `HotkeyStep.tsx` count as chrome → REMOVE. `CalendarConnect.tsx` headings → REMOVE. Card titles in `ProjectCard.tsx` / `BigGoalCard.tsx` → REMOVE (if present).

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: PASS. Update any assertion referencing removed `font-serif` classes (prefer role/name queries over class assertions).

- [ ] **Step 4: Commit**

```bash
git add -A src
git commit -m "style: serif reserved for emotional moments; chrome goes sans"
```

---

### Task 4: Theme rename + onboarding swatch sync

**Files:**
- Modify: `src/views/SettingsView.tsx` (~lines 150-160)
- Modify: `src/components/onboarding/steps/ThemeStep.tsx` (swatch hexes + labels)
- Possibly modify: their test files (label assertions)

**Interfaces:**
- Consumes: new palette values from Task 1.
- Produces: user-facing theme names "Dark" / "Light" (palette is no longer slate; names shouldn't claim it).

- [ ] **Step 1: Settings labels**

In `src/views/SettingsView.tsx`: button text `Slate Dark` → `Dark`, `Slate Light` → `Light`.

- [ ] **Step 2: ThemeStep labels and swatches**

In `src/components/onboarding/steps/ThemeStep.tsx`:
- `<span className="text-sm text-text">Slate Dark</span>` → `<span className="text-sm text-text">Dark</span>`
- `<span className="text-sm text-text">Slate Light</span>` → `<span className="text-sm text-text">Light</span>`
- Dark swatch: `style={{ background: "#1a1b1e" }}` → `style={{ background: "#171917" }}`; `bg-[#383c45]` → `bg-[#39403b]`; `bg-[#9fb4c7]` → `bg-[#9fc0ad]`
- Light swatch: `style={{ background: "#f2f3f5" }}` → `style={{ background: "#f3f4f2" }}`; `bg-[#d9dde2]` → `bg-[#d8ded9]`; `bg-[#526b82]` → `bg-[#47695a]`

- [ ] **Step 3: Tests**

Run: `npx vitest run src/components/onboarding/steps/ThemeStep.test.tsx src/views/SettingsView.test.tsx`
Expected: PASS after updating any assertion on the strings `Slate Dark`/`Slate Light` to `Dark`/`Light`.

- [ ] **Step 4: Commit**

```bash
git add src/views/SettingsView.tsx src/components/onboarding/steps/ThemeStep.tsx
git commit -m "style: theme labels renamed, onboarding swatches match new palette"
```

Also update the test files in the same commit if they changed (`git add` them before committing).

---

### Task 5: Typographic niceties

**Files:**
- Modify: `src/index.css` (`body` rule, ~line 85)
- Modify: `src/components/ui/EmptyState.tsx` (title element)

**Interfaces:** none new.

- [ ] **Step 1: Tabular numerals globally**

In `src/index.css`, the `body { ... }` rule: add `font-variant-numeric: tabular-nums;` before the closing brace. (Dates, counts, and progress fractions stop wobbling as digits change.)

- [ ] **Step 2: Balanced empty-state titles**

In `src/components/ui/EmptyState.tsx`, find the element that renders the `title` prop (a heading or `<p>`), and add `text-balance` to its className.

- [ ] **Step 3: Full check**

Run: `npm run check`
Expected: build ok, `Contrast check passed: 46 pairs across 2 themes.`, both other scripts pass, all tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/index.css src/components/ui/EmptyState.tsx
git commit -m "style: tabular numerals and balanced empty-state titles"
```

---

## Self-Review Notes

- Deliberate skip: grain/noise overlay (proposal marked optional) — cheap-looking data-URI noise risks more than it adds; depth now comes from tinted `shadow-lift` + surface layering.
- The `--cat-*` variables from Plan 1 are decorative (icon/dot) and intentionally not in the contrast contract; their dark values remain legible on the new (very similar luminance) dark surfaces.
- `rainScene.ts` palettes intentionally NOT touched here — Plan 5 retunes the scene together with its default-on rollout.
- All hexes in Task 1 Step 1 and Step 3 match each other exactly (script is source of truth; CSS mirrors it).
