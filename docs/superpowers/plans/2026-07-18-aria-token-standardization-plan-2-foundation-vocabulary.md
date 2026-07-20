# Plan 2: Aria Foundation Token Vocabulary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Normalize Aria's typography, radius, shadow, semantic-state, spacing, layout, and motion foundations while retaining current product structure and palette.

**Architecture:** Keep Tailwind 4 and `src/index.css` as the runtime token layer. Add a small primitive scale plus semantic aliases; do not introduce a parallel JavaScript token system. Preserve compatibility aliases needed by existing components, then migrate conflicting consumers to one motion and elevation vocabulary.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Vitest 2, Node.js ESM checks, Tauri 2. Repository root: `C:\Users\aesqu\projects\Life-tracker`. Shell: PowerShell.

## Global Constraints

- This is **Plan 2 of 4**. Plan 1 must be merged and `rtk npm run check` must pass before starting.
- Run every command from `C:\Users\aesqu\projects\Life-tracker`; prefix every command with `rtk`.
- Preserve unrelated worktree changes. Stage only files named by the current task.
- Use `apply_patch` for text edits. Task 1's explicit binary font copy is the only filesystem-copy exception.
- Preserve the current 13 core palette values and all Plan 1 color roles.
- Add no package dependency. The installed `@fontsource/bricolage-grotesque` package is the approved source for the existing licensed 500-weight font asset.
- Preserve reduced-motion behavior, the `desk:68rem` breakpoint, and Tauri 1200×800 default / 800×600 minimum.
- Do not create a global spacing scale that duplicates Tailwind. Add only repeated semantic layout/component values.
- Use TDD and frequent task-level commits.
- Final gate: `rtk npm run check`, exit `0`.

## File Map

- Create `public/fonts/BricolageGrotesque-Medium.woff2`: real UI 500 weight.
- Create `src/designTokens.test.ts`: source-level token contract tests.
- Modify `src/index.css`: fonts, radius primitives, semantic state composites, spacing/layout values, motion cleanup.
- Modify `src/components/notes/NoteListItem.tsx`: remove arbitrary 11px size.
- Modify `src/components/ui/Button.tsx`, Search, Capture: canonical elevation.
- Modify 21 listed TSX files: replace `duration-200` with the 180ms base token.
- Modify `scripts/check-motion-contract.mjs`: enforce the normalized motion vocabulary.
- Modify `DESIGN.md`: publish exact values and aliases.

## Required Task Order

1. Task 1 — real 500 typography and caption cleanup.
2. Task 2 — radius, state-composite, spacing, and layout primitives.
3. Task 3 — one elevation recipe.
4. Task 4 — one duration/easing vocabulary.
5. Task 5 — documentation and release gate.

---

### Task 1: Supply the requested 500 weight and remove the micro-size outlier

**Files:**
- Create: `public/fonts/BricolageGrotesque-Medium.woff2`
- Create: `src/designTokens.test.ts`
- Modify: `src/index.css`
- Modify: `src/components/notes/NoteListItem.tsx`
- Test: `src/components/notes/NoteListItem.test.tsx`

**Interfaces:**
- `font-medium` resolves to a real Bricolage Grotesque 500 face.
- Note project tags use the canonical 12px `text-xs` caption size.

- [ ] **Step 1: Add failing source-contract tests**

Create `src/designTokens.test.ts`:

```ts
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./index.css", import.meta.url), "utf8");

describe("design token source contract", () => {
  it("ships a real Bricolage Grotesque 500 face", () => {
    expect(
      existsSync(
        new URL("../public/fonts/BricolageGrotesque-Medium.woff2", import.meta.url),
      ),
    ).toBe(true);
    expect(css).toContain('src: url("/fonts/BricolageGrotesque-Medium.woff2")');
    expect(css).toMatch(/font-weight:\s*500/);
  });
});
```

Run:

```powershell
rtk npx vitest run src/designTokens.test.ts
```

Expected: the font-face test FAILS because the medium asset and matching `@font-face` source are absent.

- [ ] **Step 2: Copy the installed medium font asset**

Run exactly:

```powershell
rtk powershell -NoProfile -Command "Copy-Item -LiteralPath 'node_modules\@fontsource\bricolage-grotesque\files\bricolage-grotesque-latin-500-normal.woff2' -Destination 'public\fonts\BricolageGrotesque-Medium.woff2'"
```

Expected: `public/fonts/BricolageGrotesque-Medium.woff2` exists and is approximately 22 KB.

- [ ] **Step 3: Register the face**

Add between Regular and SemiBold in `src/index.css`:

```css
@font-face { font-family: "Bricolage Grotesque"; src: url("/fonts/BricolageGrotesque-Medium.woff2") format("woff2"); font-weight: 500; font-display: swap; }
```

- [ ] **Step 4: Remove the 11px type outlier**

In `NoteListItem.tsx`, replace `text-[11px]` with `text-xs` on the project tag. In `NoteListItem.test.tsx`, add:

```tsx
  it("uses the canonical caption size for the project tag", () => {
    render(<NoteListItem note={note} active={false} onSelect={vi.fn()} />);
    const projectTag = screen.getByText(note.project_name!);
    expect(projectTag).toHaveClass("text-xs");
    expect(projectTag.className).not.toContain("text-[11px]");
  });
```

If the test fixture has no `project_name`, extend only that test's note value with `project_name: "Aria"`; do not alter production types.

- [ ] **Step 5: Run focused tests**

```powershell
rtk npx vitest run src/designTokens.test.ts src/components/notes/NoteListItem.test.tsx
```

Expected: the font contract and all NoteListItem tests PASS. Commit only from this green state.

- [ ] **Step 6: Commit Task 1**

```powershell
rtk git add public/fonts/BricolageGrotesque-Medium.woff2 src/index.css src/designTokens.test.ts src/components/notes/NoteListItem.tsx src/components/notes/NoteListItem.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: supply canonical medium typography"
```

---

### Task 2: Add primitive geometry and named semantic state composites

**Files:**
- Modify: `src/index.css`
- Test: `src/designTokens.test.ts`

**Interfaces:**
- Radius primitives: micro 4px, small 10px, medium 12px, large 16px.
- Existing `radius-input/button/card` remain compatibility aliases.
- Comfortable inset: 20px.
- Rails: compact 16rem; standard 18rem.
- Repeated alpha combinations receive named Tailwind color roles.

- [ ] **Step 1: Expand the failing token tests**

Append to `src/designTokens.test.ts` inside the existing `describe`:

```ts
  it("publishes primitive radius aliases", () => {
    expect(css).toContain("--radius-micro: 4px;");
    expect(css).toContain("--radius-sm: 10px;");
    expect(css).toContain("--radius-md: 12px;");
    expect(css).toContain("--radius-lg: 16px;");
  });

  it("publishes standard layout values", () => {
    expect(css).toContain("--spacing-card-comfortable: 1.25rem;");
    expect(css).toContain("--layout-rail-compact: 16rem;");
    expect(css).toContain("--layout-rail-standard: 18rem;");
  });

  it("maps semantic radii onto the primitive scale", () => {
    expect(css).toContain("--radius-input: var(--radius-sm);");
    expect(css).toContain("--radius-button: var(--radius-md);");
    expect(css).toContain("--radius-card: var(--radius-lg);");
  });

  it("names repeated semantic state composites", () => {
    for (const token of [
      "accent-surface-subtle",
      "accent-surface-selected",
      "accent-border-subtle",
      "accent-border-hover",
      "danger-surface",
      "danger-border",
      "warning-surface",
      "warning-border",
    ]) {
      expect(css).toContain(`--color-${token}:`);
    }
  });
```

Run `rtk npx vitest run src/designTokens.test.ts`.

Expected: primitive/layout/composite tests FAIL.

- [ ] **Step 2: Replace the radius definitions in `@theme`**

Use:

```css
  --radius-micro: 4px;
  --radius-sm: 10px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-input: var(--radius-sm);
  --radius-button: var(--radius-md);
  --radius-card: var(--radius-lg);

  --spacing-card-comfortable: 1.25rem;
  --layout-rail-compact: 16rem;
  --layout-rail-standard: 18rem;
```

Do not change the rendered 10/12/16px values.

- [ ] **Step 3: Add semantic state colors in `@theme inline`**

After the Plan 1 semantic aliases, add:

```css
  --color-accent-surface-subtle: color-mix(in srgb, var(--accent) 5%, transparent);
  --color-accent-surface-selected: color-mix(in srgb, var(--accent) 10%, transparent);
  --color-accent-border-subtle: color-mix(in srgb, var(--accent) 20%, transparent);
  --color-accent-border-hover: color-mix(in srgb, var(--accent) 40%, transparent);
  --color-danger-surface: color-mix(in srgb, var(--danger) 10%, transparent);
  --color-danger-border: color-mix(in srgb, var(--danger) 40%, transparent);
  --color-warning-surface: color-mix(in srgb, var(--warning) 10%, transparent);
  --color-warning-border: color-mix(in srgb, var(--warning) 40%, transparent);
```

These aliases preserve dominant existing values. Plan 3 migrates consumers.

- [ ] **Step 4: Replace two CSS literal radii**

Use:

```css
::-webkit-scrollbar-thumb { background: var(--border); border-radius: var(--radius-micro); }
```

and in `.note-prose code`:

```css
border-radius: var(--radius-micro);
```

- [ ] **Step 5: Run token and build verification**

```powershell
rtk npx vitest run src/designTokens.test.ts
rtk npm run build
```

Expected: all `designTokens` tests PASS; Tailwind build recognizes the new variables; build exits `0`.

- [ ] **Step 6: Commit Task 2**

```powershell
rtk git add src/index.css src/designTokens.test.ts
rtk git diff --cached --check
rtk git commit -m "refactor: name geometry and state token scales"
```

---

### Task 3: Collapse elevation onto `shadow-lift`

**Files:**
- Modify: `src/components/ui/Button.tsx`
- Modify: `src/components/ui/Button.test.tsx`
- Modify: `src/components/search/SearchPalette.tsx`
- Modify: `src/components/search/SearchPalette.test.tsx`
- Modify: `src/capture/CaptureApp.tsx`
- Modify: `src/capture/CaptureApp.test.tsx`

**Interfaces:**
- Primary controls have no drop shadow.
- Elevated Search and Capture surfaces use `shadow-lift` only.
- `shadow-sm`, `shadow-xl`, and arbitrary shadow utilities reach zero production usages.

- [ ] **Step 1: Add failing assertions**

Add to `Button.test.tsx`:

```tsx
  it("does not invent a control-specific drop shadow", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" }).className).not.toMatch(/shadow-/);
  });
```

Add to the existing SearchPalette render test after locating `dialog`:

```tsx
expect(dialog).toHaveClass("shadow-lift");
expect(dialog).not.toHaveClass("shadow-xl");
```

Add to the existing CaptureApp render test after locating its outer container:

```tsx
expect(container.firstElementChild).toHaveClass("shadow-lift");
expect(container.firstElementChild).not.toHaveClass("shadow-sm");
```

Run:

```powershell
rtk npx vitest run src/components/ui/Button.test.tsx src/components/search/SearchPalette.test.tsx src/capture/CaptureApp.test.tsx
```

Expected: the three new assertions FAIL.

- [ ] **Step 2: Apply the exact class changes**

- In Button primary variant, remove `shadow-[0_2px_12px_var(--shadow-ambient)]` and add no replacement.
- In SearchPalette dialog, replace `shadow-xl` with `shadow-lift`.
- In CaptureApp root, replace `shadow-sm` with `shadow-lift`.

- [ ] **Step 3: Verify focused tests and absence of outliers**

```powershell
rtk npx vitest run src/components/ui/Button.test.tsx src/components/search/SearchPalette.test.tsx src/capture/CaptureApp.test.tsx
rtk rg --line-number --glob "*.tsx" --glob "!*.test.tsx" "shadow-sm|shadow-xl|shadow-\[" src
```

Expected: tests PASS; `rg` returns no matches.

- [ ] **Step 4: Commit Task 3**

```powershell
rtk git add src/components/ui/Button.tsx src/components/ui/Button.test.tsx src/components/search/SearchPalette.tsx src/components/search/SearchPalette.test.tsx src/capture/CaptureApp.tsx src/capture/CaptureApp.test.tsx
rtk git diff --cached --check
rtk git commit -m "refactor: standardize elevation vocabulary"
```

---

### Task 4: Normalize motion to 120/180/220ms and two easings

**Files:**
- Modify: `src/index.css`
- Modify: `scripts/check-motion-contract.mjs`
- Modify: the 21 production TSX files listed below
- Modify tests that explicitly assert `duration-200`: `src/components/tasks/TagInput.test.tsx`, `src/components/tasks/TaskFilter.test.tsx`

**Interfaces:**
- Fast 120ms, base 180ms, slow 220ms.
- Only `motion-ease-standard` and `motion-ease-emphasized` remain.
- Every former `duration-200` becomes `duration-[var(--motion-duration-base)]`.

- [ ] **Step 1: Strengthen the motion check first**

In `check-motion-contract.mjs`, after the animation-delay check, add:

```js
for (const legacyToken of ["--ease-out", "--ease-in-out", "--ease-drawer"]) {
  if (css.includes(legacyToken)) failures.push(`src/index.css still defines legacy ${legacyToken}`);
}

if (/animation:\s*aria-task-check-ripple\s+220ms/.test(css)) {
  failures.push("task-check ripple must use --motion-duration-slow");
}
```

Replace:

```js
const viewsPath = path.join(root, "src", "views");
```

with this complete recursive scanner setup:

```js
const sourcePath = path.join(root, "src");
const productionExtensions = new Set([".ts", ".tsx"]);

async function collectProductionSource(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await collectProductionSource(absolute));
    } else if (
      productionExtensions.has(path.extname(entry.name)) &&
      !entry.name.includes(".test.")
    ) {
      files.push(absolute);
    }
  }
  return files.sort();
}
```

Then replace the existing `for (const entry of await readdir(viewsPath, ...))` loop with:

```js
const forbiddenSourceTokens = ["duration-200", "ease-drawer", "animate-fade-in"];

for (const file of await collectProductionSource(sourcePath)) {
  const source = await readFile(file, "utf8");
  const relativeFile = path.relative(root, file).split(path.sep).join("/");
  for (const token of forbiddenSourceTokens) {
    if (source.includes(token)) {
      failures.push(`${relativeFile} uses prohibited ${token}`);
    }
  }
}
```

Do not retain the old `src/views`-only loop. The new loop emits one `<relative-file> uses prohibited <token>` failure per file/token pair and excludes all `*.test.*` files.

Run `rtk npm run check:motion`.

Expected: FAIL on legacy definitions and 32 `duration-200` occurrences.

- [ ] **Step 2: Normalize CSS definitions and direct uses**

Delete these definitions from `@theme`:

```css
--ease-out: ...;
--ease-in-out: ...;
--ease-drawer: ...;
```

Replace defaults with:

```css
--default-transition-timing-function: var(--motion-ease-standard);
--default-transition-duration: var(--motion-duration-base);
```

Replace sidebar easing references with `var(--motion-ease-emphasized)`. Replace the task ripple's literal `220ms` with `var(--motion-duration-slow)`.

- [ ] **Step 3: Apply the exact class migration**

In every file below, replace every exact `duration-200` token with `duration-[var(--motion-duration-base)]`:

```text
src/components/goals/BigGoalCard.tsx
src/components/layout/Sidebar.tsx
src/components/goals/CheckpointList.tsx
src/components/goals/GuidancePanel.tsx
src/components/goals/DailySystemList.tsx
src/components/goals/DailyCheckInCard.tsx
src/components/ui/Button.tsx
src/components/goals/MissionCard.tsx
src/components/ui/IconButton.tsx
src/components/home/RecentNotesCard.tsx
src/components/home/GoalPulse.tsx
src/components/notes/NoteListItem.tsx
src/components/ui/ThemeToggle.tsx
src/components/tasks/TagInput.tsx
src/components/tasks/TaskFilter.tsx
src/components/onboarding/OnboardingWizard.tsx
src/components/reminders/ReminderIndicator.tsx
src/components/tasks/TaskForm.tsx
src/components/tasks/TaskItem.tsx
src/components/tasks/TaskList.tsx
src/components/onboarding/steps/ThemeStep.tsx
```

In Button's trailing-icon span, replace `ease-drawer` with `ease-[var(--motion-ease-emphasized)]`.

Update TagInput and TaskFilter test expectations from `duration-200` to `duration-[var(--motion-duration-base)]`.

- [ ] **Step 4: Verify no legacy vocabulary remains**

```powershell
rtk rg --line-number "duration-200|ease-drawer|--ease-out|--ease-in-out|--ease-drawer|animate-fade-in" src scripts/check-motion-contract.mjs
rtk npm run check:motion
rtk npx vitest run src/components/tasks/TagInput.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/ui/Button.test.tsx
```

Expected: `rg` returns only the checker’s forbidden-pattern declarations; motion check and tests PASS.

- [ ] **Step 5: Commit Task 4**

Stage only `src/index.css`, `scripts/check-motion-contract.mjs`, the 21 listed TSX files, and the two test files. Then:

```powershell
rtk git diff --cached --check
rtk git commit -m "refactor: normalize motion token vocabulary"
```

---

### Task 5: Publish the normalized foundation and run release verification

**Files:**
- Modify: `DESIGN.md`

- [ ] **Step 1: Update Typography, Layout, Depth, and Motion contracts**

Record these exact rules:

```markdown
- Bricolage Grotesque ships real 400/500/600/700 faces; never synthesize a requested UI weight.
- Radius primitives are micro 4px, small 10px, medium 12px, and large 16px. Input/button/card aliases map to small/medium/large during migration.
- Repeated 20px interactive-card/section insets use `--spacing-card-comfortable`; Card defaults remain 24px and compact remains 16px × 12px.
- Support rails use compact 16rem or standard 18rem. Do not introduce near-neighbor rail widths.
- `shadow-lift` is the only drop-shadow token. Primary buttons have no drop shadow.
- Routine interaction motion uses 120/180/220ms and standard/emphasized easing only. Glow 500ms, skeleton 1.1s, and reduced-motion fallbacks remain named exceptions.
```

Clarify Notes typography:

```markdown
- Notes prose body is sans; prose headings and blockquotes use serif. This is the intended emotional-accent split.
```

- [ ] **Step 2: Run the complete gate**

```powershell
rtk npx vitest run src/designTokens.test.ts src/components/notes/NoteListItem.test.tsx src/components/ui/Button.test.tsx src/components/search/SearchPalette.test.tsx src/capture/CaptureApp.test.tsx
rtk npm run check
```

Expected: all focused tests PASS; full check exits `0`.

- [ ] **Step 3: Commit documentation**

```powershell
rtk git add DESIGN.md
rtk git diff --cached --check
rtk git commit -m "docs: define normalized token foundation"
```

## Plan 2 Completion Gate

- Real 500 font face shipped.
- No arbitrary 11px text.
- Radius values have primitive names and semantic compatibility aliases.
- Repeated state colors have semantic names.
- No generic/arbitrary production shadow.
- No `duration-200`, legacy easing token, or `animate-fade-in` production use.
- `rtk npm run check` exits `0`.

Stop after this gate. Execute Plan 3 only from a clean review checkpoint.
