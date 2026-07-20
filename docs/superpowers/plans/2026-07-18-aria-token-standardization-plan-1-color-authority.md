# Plan 1: Aria Color Authority and Identity Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `src/index.css` Aria's only editable UI-palette source, remove shipped palette copies, add missing semantic foreground/scrim roles, and mechanically verify native-artwork alignment.

**Architecture:** Parse the existing theme blocks instead of maintaining a second JavaScript palette object. Theme previews consume scoped CSS variables, while native SVG and the deliberately hard-coded rain artwork remain standalone assets guarded by a sync check. Preserve every current rendered color except the stale native mark, which must adopt the current dark `bg` and `accent` values.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Node.js ESM scripts, Vitest 2, Tauri 2. Repository root: `C:\Users\aesqu\projects\Life-tracker`. Shell: PowerShell.

## Global Constraints

- This is **Plan 1 of 4**. Execute it before Plans 2-4.
- Run every command from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every shell command with `rtk`, including every segment of a chained command.
- The worktree may contain unrelated user changes. Never revert, overwrite, stage, or commit unrelated files.
- Use `apply_patch` for source edits. The one binary font copy belongs to Plan 2 and is the only planned exception.
- Preserve the current semantic color values in `src/index.css`; do not redesign the palette.
- Preserve all rain artwork colors except changes explicitly required to keep `scrim` synchronized with theme `bg`.
- Add no dependency and no build-time token generator.
- Use TDD: write a failing test/check, run it and observe the expected failure, make the minimum change, rerun, then commit.
- Focused tests use `rtk npx vitest run <files>`.
- Final gate: `rtk npm run check`. Expected: build, identity, contrast, UI-pattern, motion, and all Vitest tests exit `0`.

## File Map

- Create `scripts/lib/theme-tokens.mjs`: theme-block parser shared by checks.
- Create `scripts/lib/theme-tokens.test.mjs`: parser unit tests.
- Create `scripts/check-identity-sync.mjs`: verifies native mark and rain scrims against CSS.
- Modify `scripts/check-contrast.mjs`: calculate from parsed CSS; delete copied palettes.
- Modify `src/index.css`: add preview scopes plus `danger-foreground` and `scrim` semantic roles.
- Modify `src/components/onboarding/steps/ThemeStep.tsx`: consume scoped tokens, no hex.
- Modify `src/components/onboarding/steps/ThemeStep.test.tsx`: lock preview scopes and token classes.
- Modify `src/components/ui/Button.tsx` and `src/components/ui/Button.test.tsx`: use `danger-foreground`.
- Modify `src/components/search/SearchPalette.tsx`: use `bg-scrim`.
- Modify `src-tauri/icons/aria-mark.svg`: synchronize with current identity.
- Modify `package.json`: add identity check to the standard gate.
- Modify `DESIGN.md`: document value authority and standalone-asset verification.

## Required Task Order

1. Task 1 — reusable CSS theme parser.
2. Task 2 — contrast check consumes parsed values.
3. Task 3 — semantic foreground and scrim roles.
4. Task 4 — token-driven onboarding previews.
5. Task 5 — native mark/rain identity synchronization.
6. Task 6 — documentation and release gate.

---

### Task 1: Add a reusable theme-token parser

**Files:**
- Create: `scripts/lib/theme-tokens.mjs`
- Create: `scripts/lib/theme-tokens.test.mjs`

**Interfaces:**
- Produces `SEMANTIC_COLOR_TOKENS: readonly string[]`.
- Produces `readThemeTokens(css: string, theme: "dark" | "light"): Record<string, string>`.
- The parser must support a selector written as `:root[data-theme="dark"], [data-theme-preview="dark"] { ... }`.
- Missing theme blocks throw `Error('Missing theme block: <theme>')`.

- [ ] **Step 1: Write the failing parser tests**

Create `scripts/lib/theme-tokens.test.mjs`:

```js
import { describe, expect, it } from "vitest";
import { readThemeTokens, SEMANTIC_COLOR_TOKENS } from "./theme-tokens.mjs";

describe("theme token parser", () => {
  it("reads hex and rgba values from a combined theme selector", () => {
    const css = `
      :root[data-theme="dark"],
      [data-theme-preview="dark"] {
        --bg: #171917;
        --accent: #9fc0ad;
        --scrim: rgba(0, 0, 0, 0.30);
      }
    `;

    expect(readThemeTokens(css, "dark")).toEqual({
      bg: "#171917",
      accent: "#9fc0ad",
      scrim: "rgba(0, 0, 0, 0.30)",
    });
  });

  it("throws a precise error when a theme block is missing", () => {
    expect(() => readThemeTokens(":root {}", "light")).toThrow(
      "Missing theme block: light",
    );
  });

  it("publishes the required semantic UI roles", () => {
    expect(SEMANTIC_COLOR_TOKENS).toEqual([
      "bg",
      "surface",
      "surface-elevated",
      "border",
      "text",
      "text-secondary",
      "text-tertiary",
      "accent",
      "accent-hover",
      "accent-foreground",
      "success",
      "warning",
      "danger",
      "danger-foreground",
    ]);
  });
});
```

- [ ] **Step 2: Run the parser tests and verify failure**

Run:

```powershell
rtk npx vitest run scripts/lib/theme-tokens.test.mjs
```

Expected: FAIL because `scripts/lib/theme-tokens.mjs` does not exist.

- [ ] **Step 3: Implement the parser**

Create `scripts/lib/theme-tokens.mjs`:

```js
export const SEMANTIC_COLOR_TOKENS = Object.freeze([
  "bg",
  "surface",
  "surface-elevated",
  "border",
  "text",
  "text-secondary",
  "text-tertiary",
  "accent",
  "accent-hover",
  "accent-foreground",
  "success",
  "warning",
  "danger",
  "danger-foreground",
]);

export function readThemeTokens(css, theme) {
  const block = css.match(
    new RegExp(
      `:root\\[data-theme=["']${theme}["']\\][^{}]*\\{([\\s\\S]*?)\\}`,
    ),
  );

  if (!block) {
    throw new Error(`Missing theme block: ${theme}`);
  }

  return Object.fromEntries(
    [...block[1].matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+)\s*;/gi)].map(
      ([, name, value]) => [name, value.trim().toLowerCase()],
    ),
  );
}
```

- [ ] **Step 4: Run the parser tests**

Run:

```powershell
rtk npx vitest run scripts/lib/theme-tokens.test.mjs
```

Expected: 3 tests PASS.

- [ ] **Step 5: Commit Task 1**

```powershell
rtk git add scripts/lib/theme-tokens.mjs scripts/lib/theme-tokens.test.mjs
rtk git diff --cached --check
rtk git commit -m "test: add reusable theme token parser"
```

Expected: one commit containing only the parser and its tests.

---

### Task 2: Make contrast validation consume `src/index.css`

**Files:**
- Modify: `scripts/check-contrast.mjs`

**Interfaces:**
- Consumes `readThemeTokens` and `SEMANTIC_COLOR_TOKENS` from Task 1.
- Keeps WCAG AA minimum at 4.5:1.
- Produces `Contrast check passed: 48 pairs across 2 themes.` after Task 3 adds `danger-foreground`.

- [ ] **Step 1: Remove one copied palette value and verify the old check fails**

Temporarily delete only `bg: "#f3f4f2",` from `expectedPalettes.light` in `scripts/check-contrast.mjs`.

Run:

```powershell
rtk npm run check:contrast
```

Expected: FAIL or a reduced/incorrect checked-pair result, proving the checker depends on its copied object. Restore that line before Step 2.

- [ ] **Step 2: Replace the copied palettes and local parser**

At the top of `scripts/check-contrast.mjs`, use:

```js
import { readFile } from "node:fs/promises";
import {
  readThemeTokens,
  SEMANTIC_COLOR_TOKENS,
} from "./lib/theme-tokens.mjs";

const css = await readFile(new URL("../src/index.css", import.meta.url), "utf8");
const minimumTextRatio = 4.5;
const surfaceTokens = ["bg", "surface", "surface-elevated"];
const textTokens = [
  "text",
  "text-secondary",
  "text-tertiary",
  "accent",
  "success",
  "warning",
  "danger",
];
```

Delete the entire `expectedPalettes` object and the local `readThemeTokens` function. Keep `linearize`, `luminance`, and `contrastRatio` unchanged.

Replace the validation loop with:

```js
const failures = [];
let checkedPairs = 0;

for (const theme of ["light", "dark"]) {
  let tokens;
  try {
    tokens = readThemeTokens(css, theme);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
    continue;
  }

  for (const token of SEMANTIC_COLOR_TOKENS) {
    if (!tokens[token]) {
      failures.push(`${theme}: missing --${token}`);
      continue;
    }

    const mapping = new RegExp(
      `--color-${token}\\s*:\\s*var\\(--${token}\\)\\s*;`,
    );
    if (!mapping.test(css)) {
      failures.push(`Tailwind mapping missing: --color-${token}: var(--${token});`);
    }
  }

  for (const textToken of textTokens) {
    for (const surfaceToken of surfaceTokens) {
      checkedPairs += 1;
      const ratio = contrastRatio(tokens[textToken], tokens[surfaceToken]);
      if (ratio < minimumTextRatio) {
        failures.push(
          `${theme}: --${textToken} on --${surfaceToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
        );
      }
    }
  }

  for (const accentToken of ["accent", "accent-hover"]) {
    checkedPairs += 1;
    const ratio = contrastRatio(tokens["accent-foreground"], tokens[accentToken]);
    if (ratio < minimumTextRatio) {
      failures.push(
        `${theme}: --accent-foreground on --${accentToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
      );
    }
  }

  checkedPairs += 1;
  const dangerRatio = contrastRatio(tokens["danger-foreground"], tokens.danger);
  if (dangerRatio < minimumTextRatio) {
    failures.push(
      `${theme}: --danger-foreground on --danger is ${dangerRatio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
    );
  }
}
```

Keep the existing final failure/success output block.

- [ ] **Step 3: Run the contrast check and observe the intended intermediate failure**

Run:

```powershell
rtk npm run check:contrast
```

Expected: FAIL with missing `--danger-foreground` definitions/mappings. Task 3 resolves this deliberate red state.

---

### Task 3: Add semantic danger foreground and scrim roles

**Files:**
- Modify: `src/index.css`
- Modify: `src/components/ui/Button.tsx`
- Modify: `src/components/ui/Button.test.tsx`
- Modify: `src/components/search/SearchPalette.tsx`

**Interfaces:**
- Adds `--danger-foreground` to both themes and `--color-danger-foreground` to Tailwind.
- Adds `--scrim` to both themes and `--color-scrim` to Tailwind.
- Danger Button must use `text-danger-foreground`.
- Search overlay must use `bg-scrim`, not `bg-black/30`.

- [ ] **Step 1: Update Button tests first**

In `src/components/ui/Button.test.tsx`, replace the danger assertion with:

```tsx
  it("uses the danger-specific foreground for a destructive fill", () => {
    render(<Button variant="danger">Delete</Button>);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toHaveClass("bg-danger", "text-danger-foreground");
    expect(btn).not.toHaveClass("text-accent-foreground");
  });
```

Run:

```powershell
rtk npx vitest run src/components/ui/Button.test.tsx
```

Expected: FAIL because danger still uses `text-accent-foreground`.

- [ ] **Step 2: Add the new CSS roles**

In the dark theme block, immediately after `--danger`, add:

```css
  --danger-foreground: #17211b;
  --scrim: rgba(0, 0, 0, 0.30);
```

In the light theme block, add:

```css
  --danger-foreground: #ffffff;
  --scrim: rgba(0, 0, 0, 0.30);
```

In `@theme inline`, immediately after `--color-danger`, add:

```css
  --color-danger-foreground: var(--danger-foreground);
  --color-scrim: var(--scrim);
```

- [ ] **Step 3: Migrate the two consumers**

In `Button.tsx`, replace:

```ts
danger: "bg-danger text-accent-foreground hover:opacity-90",
```

with:

```ts
danger: "bg-danger text-danger-foreground hover:opacity-90",
```

In `SearchPalette.tsx`, replace `bg-black/30` with `bg-scrim` and replace `animate-fade-in` with `motion-overlay-enter`.

- [ ] **Step 4: Run focused tests and checks**

```powershell
rtk npx vitest run src/components/ui/Button.test.tsx src/components/search/SearchPalette.test.tsx
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: all commands PASS; contrast output says `48 pairs across 2 themes`; `rtk rg "bg-black/30|animate-fade-in" src/components/search/SearchPalette.tsx` returns no matches.

- [ ] **Step 5: Commit Tasks 2-3 together**

```powershell
rtk git add scripts/check-contrast.mjs src/index.css src/components/ui/Button.tsx src/components/ui/Button.test.tsx src/components/search/SearchPalette.tsx
rtk git diff --cached --check
rtk git commit -m "refactor: centralize semantic color authority"
```

---

### Task 4: Replace onboarding preview literals with scoped tokens

**Files:**
- Modify: `src/index.css`
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`
- Modify: `src/components/onboarding/steps/ThemeStep.test.tsx`

**Interfaces:**
- Adds `[data-theme-preview="dark"]` and `[data-theme-preview="light"]` to the existing theme selectors.
- Preview markup uses `bg-bg`, `bg-border`, and `bg-accent` only.

- [ ] **Step 1: Add failing preview tests**

Add this import at the top of `ThemeStep.test.tsx`:

```tsx
import { readFileSync } from "node:fs";
```

Add this source fixture immediately after the imports:

```tsx
const themeStepSource = readFileSync(
  new URL("./ThemeStep.tsx", import.meta.url),
  "utf8",
);
```

Then append these tests inside `describe("ThemeStep ARIA", ...)`:

```tsx
  it("renders both previews from scoped semantic tokens", () => {
    const { container } = renderWithTheme();
    const darkPreview = container.querySelector('[data-theme-preview="dark"]');
    const lightPreview = container.querySelector('[data-theme-preview="light"]');

    expect(darkPreview).toHaveClass("bg-bg");
    expect(lightPreview).toHaveClass("bg-bg");
    expect(darkPreview?.querySelector(".bg-border")).not.toBeNull();
    expect(darkPreview?.querySelector(".bg-accent")).not.toBeNull();
    expect(lightPreview?.querySelector(".bg-border")).not.toBeNull();
    expect(lightPreview?.querySelector(".bg-accent")).not.toBeNull();
  });

  it("contains no literal preview colors", () => {
    expect(themeStepSource).not.toMatch(/#[0-9a-f]{6}/i);
  });
```

Run:

```powershell
rtk npx vitest run src/components/onboarding/steps/ThemeStep.test.tsx
```

Expected: FAIL because preview scopes/classes are absent.

- [ ] **Step 2: Extend the theme selectors**

Replace each selector opening in `src/index.css`:

```css
:root[data-theme="dark"],
[data-theme-preview="dark"] {
```

and:

```css
:root[data-theme="light"],
[data-theme-preview="light"] {
```

Do not duplicate either declaration block.

- [ ] **Step 3: Replace both preview bodies**

Use this dark preview body:

```tsx
<div data-theme-preview="dark" className="mb-3 h-20 w-32 rounded-input bg-bg">
  <div className="flex h-full flex-col justify-end p-2">
    <div className="mb-1 h-2 w-16 rounded bg-border" />
    <div className="h-2 w-10 rounded bg-accent" />
  </div>
</div>
```

Use the identical structure with `data-theme-preview="light"` for the light preview. Do not add inline styles or arbitrary color classes.

- [ ] **Step 4: Run focused tests and contrast parsing**

```powershell
rtk npx vitest run src/components/onboarding/steps/ThemeStep.test.tsx scripts/lib/theme-tokens.test.mjs
rtk npm run check:contrast
```

Expected: all PASS. Contrast parser must still read the combined selectors.

- [ ] **Step 5: Commit Task 4**

```powershell
rtk git add src/index.css src/components/onboarding/steps/ThemeStep.tsx src/components/onboarding/steps/ThemeStep.test.tsx
rtk git diff --cached --check
rtk git commit -m "refactor: render theme previews from tokens"
```

---

### Task 5: Synchronize standalone identity assets

**Files:**
- Create: `scripts/check-identity-sync.mjs`
- Modify: `src-tauri/icons/aria-mark.svg`
- Modify: `package.json`

**Interfaces:**
- Native mark background equals dark `bg`.
- Native mark glyph equals dark `accent`.
- `DARK_PALETTE.scrim` equals dark `bg`; `LIGHT_PALETTE.scrim` equals light `bg`.
- `npm run check:identity` exits non-zero with exact mismatch messages.

- [ ] **Step 1: Add the identity check script before fixing the stale SVG**

Create `scripts/check-identity-sync.mjs`:

```js
import { readFile } from "node:fs/promises";
import { readThemeTokens } from "./lib/theme-tokens.mjs";

const css = await readFile(new URL("../src/index.css", import.meta.url), "utf8");
const rain = await readFile(new URL("../src/components/ambience/rainScene.ts", import.meta.url), "utf8");
const mark = await readFile(new URL("../src-tauri/icons/aria-mark.svg", import.meta.url), "utf8");
const dark = readThemeTokens(css, "dark");
const light = readThemeTokens(css, "light");
const failures = [];

const fills = [...mark.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map((match) => match[1].toLowerCase());
if (fills[0] !== dark.bg) failures.push(`native mark background expected ${dark.bg}, received ${fills[0] ?? "missing"}`);
if (fills[1] !== dark.accent) failures.push(`native mark glyph expected ${dark.accent}, received ${fills[1] ?? "missing"}`);

function readScrim(paletteName) {
  const block = rain.match(new RegExp(`export const ${paletteName}_PALETTE[\\s\\S]*?scrim:\\s*"(#[0-9a-f]{6})"`, "i"));
  return block?.[1].toLowerCase();
}

const darkScrim = readScrim("DARK");
const lightScrim = readScrim("LIGHT");
if (darkScrim !== dark.bg) failures.push(`dark rain scrim expected ${dark.bg}, received ${darkScrim ?? "missing"}`);
if (lightScrim !== light.bg) failures.push(`light rain scrim expected ${light.bg}, received ${lightScrim ?? "missing"}`);

if (failures.length) {
  console.error(`Identity sync check failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("Identity sync check passed: native mark and rain scrims match theme tokens.");
}
```

Add to `package.json` scripts:

```json
"check:identity": "node scripts/check-identity-sync.mjs"
```

Insert `npm run check:identity` after build in the existing `check` script.

- [ ] **Step 2: Run and verify the stale asset is caught**

```powershell
rtk npm run check:identity
```

Expected: FAIL with two native-mark mismatches; rain scrims should not fail.

- [ ] **Step 3: Update the SVG values**

Change only the two `fill` attributes in `src-tauri/icons/aria-mark.svg`:

```svg
<rect x="32" y="32" width="448" height="448" rx="112" fill="#171917"/>
<path fill="#9fc0ad" fill-rule="evenodd" d="M116 392 226 116c10-25 50-25 60 0l110 276h-62l-24-64H202l-24 64h-62Zm106-120h68l-34-91-34 91Z"/>
```

- [ ] **Step 4: Run the identity check**

```powershell
rtk npm run check:identity
```

Expected: `Identity sync check passed: native mark and rain scrims match theme tokens.`

- [ ] **Step 5: Commit Task 5**

```powershell
rtk git add scripts/check-identity-sync.mjs src-tauri/icons/aria-mark.svg package.json
rtk git diff --cached --check
rtk git commit -m "fix: synchronize identity assets with theme tokens"
```

---

### Task 6: Document authority and run the release gate

**Files:**
- Modify: `DESIGN.md`

**Interfaces:**
- Documents CSS as editable authority.
- Documents preview consumption and standalone-asset verification.
- Leaves rain artwork exempt from normal UI tokenization.

- [ ] **Step 1: Update the Color section**

Replace the opening Color paragraph with:

```markdown
All editable UI palette values live in `src/index.css` (`:root[data-theme="dark"]` / `:root[data-theme="light"]`, with matching scoped selectors for onboarding previews). Tailwind aliases, previews, and validation consume those values; they must not maintain copied palettes. `scripts/check-contrast.mjs` parses the CSS and enforces WCAG AA. `scripts/check-identity-sync.mjs` verifies standalone native/rain assets that cannot consume runtime CSS variables.
```

Add these roles to the color table:

```markdown
| danger-foreground | #17211b | #ffffff | text/icons on filled danger controls |
| scrim | rgba(0,0,0,0.30) | rgba(0,0,0,0.30) | modal/search backdrop only |
```

In the Ambience section, append:

```markdown
`rainScene.ts` remains an artwork exception. Only its two `scrim` values are mechanically required to equal the matching `--bg` token.
```

- [ ] **Step 2: Run focused and full verification**

```powershell
rtk npx vitest run scripts/lib/theme-tokens.test.mjs src/components/onboarding/steps/ThemeStep.test.tsx src/components/ui/Button.test.tsx src/components/search/SearchPalette.test.tsx
rtk npm run check
```

Expected: all focused tests PASS; full check exits `0`; identity reports sync; contrast reports 48 pairs.

- [ ] **Step 3: Confirm copied shipped preview colors are gone**

```powershell
rtk rg --line-number "#[0-9a-fA-F]{6}|bg-black/30" src/components/onboarding/steps/ThemeStep.tsx src/components/search/SearchPalette.tsx
```

Expected: no matches.

- [ ] **Step 4: Commit documentation**

```powershell
rtk git add DESIGN.md
rtk git diff --cached --check
rtk git commit -m "docs: define Aria color authority"
```

## Plan 1 Completion Gate

- `src/index.css` is the only editable UI-palette value source.
- Contrast checker contains no `expectedPalettes` literal object.
- ThemeStep contains no hex or arbitrary palette class.
- Danger Button uses `danger-foreground`.
- Search uses semantic scrim and overlay motion.
- Native mark and rain scrims pass identity sync.
- `rtk npm run check` exits `0`.

Stop after this gate. Execute Plan 2 only from a clean review checkpoint.
