# Redesign Plan 1: Trust Repairs & Token Guardrail

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix three verified UI bugs (unstyled error banners, literal `…` text, hardcoded category colors) and extend the UI-pattern check script so Tailwind classes referencing undefined color tokens fail the build.

**Architecture:** Aria is a Tauri 2 + React 18 + Tailwind v4 desktop app. All color tokens live in `src/index.css` as CSS custom properties bridged to Tailwind via an `@theme inline` block (only `--color-*` names there generate utility classes). Three lint scripts under `scripts/` enforce design contracts and run via `npm run check`.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4 (CSS-based config, no tailwind.config.js), Vitest + Testing Library, Node ESM scripts.

## Global Constraints

- Work on branch `aria-redesign`. Create it if missing: `git checkout aria-redesign 2>$null; if ($LASTEXITCODE -ne 0) { git checkout -b aria-redesign main }` (PowerShell) or `git checkout aria-redesign || git checkout -b aria-redesign main` (bash).
- Do NOT add any npm dependency.
- Do NOT change any feature behavior, database code, or Rust code. Visual/class/text changes only, plus the lint script.
- Every referenced color class must map to a `--color-*` token defined in `src/index.css` (`--color-bg`, `--color-surface`, `--color-surface-elevated`, `--color-border`, `--color-text`, `--color-text-secondary`, `--color-text-tertiary`, `--color-accent`, `--color-accent-hover`, `--color-accent-foreground`, `--color-success`, `--color-warning`, `--color-danger`). There is NO `error` token — that is the bug being fixed.
- Before finishing the plan, `npm run check` must pass (it runs build + all three check scripts + full test suite).
- All commands run from repo root `C:\Users\aesqu\projects\Life-tracker`.

---

### Task 1: Fix unstyled error banners (nonexistent `error` color classes)

**Files:**
- Modify: `src/views/TasksView.tsx:214`
- Modify: `src/components/projects/ProjectDetail.tsx:205`

**Interfaces:**
- Consumes: existing `--color-danger` token (`#d09a9a` dark / `#8a3b41` light).
- Produces: nothing new — class fix only.

**Context:** Both files render a delete-failure alert with `border-error-border bg-error/10 text-error`. No `error` or `error-border` token exists, so Tailwind generates no CSS for these classes and the banner renders completely unstyled at the exact moment a destructive action failed.

- [ ] **Step 1: Fix TasksView banner**

In `src/views/TasksView.tsx`, find this exact JSX (around line 213):

```tsx
      {actionError && (
        <div role="alert" className="rounded-card border border-error-border bg-error/10 px-4 py-3 text-sm text-error">
          {actionError}
        </div>
      )}
```

Replace with:

```tsx
      {actionError && (
        <div role="alert" className="rounded-card border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {actionError}
        </div>
      )}
```

- [ ] **Step 2: Fix ProjectDetail banner**

In `src/components/projects/ProjectDetail.tsx`, find this exact JSX (around line 204):

```tsx
      {actionError && (
        <div role="alert" className="rounded-card border border-error-border bg-error/10 px-4 py-3 text-sm text-error">
          {actionError}
        </div>
      )}
```

Replace with the identical corrected markup used in Step 1 (`border-danger/40 bg-danger/10 text-danger`).

- [ ] **Step 3: Verify no `error` classes remain anywhere**

Run (PowerShell):
```powershell
Select-String -Path src -Pattern "text-error|bg-error|border-error" -Recurse
```
Or bash: `grep -rn "text-error\|bg-error\|border-error" src`

Expected: zero matches.

- [ ] **Step 4: Run the affected test suites**

Run: `npx vitest run src/views/TasksView.test.tsx src/components/projects`
Expected: PASS. If any test fails asserting the old class string (`border-error-border`), update that assertion to the new string (`border-danger/40`).

- [ ] **Step 5: Commit**

```bash
git add src/views/TasksView.tsx src/components/projects/ProjectDetail.tsx
git commit -m "fix: error banners used undefined error color tokens"
```

---

### Task 2: Fix literal `…` in Home loading state

**Files:**
- Modify: `src/components/home/IntentionLine.tsx:60`
- Create: `src/components/home/IntentionLine.loading.test.tsx`

**Interfaces:**
- Consumes: `IntentionLine` component (no props).
- Produces: nothing new — text fix + regression test.

**Context:** JSX text content does not interpret `…` escape sequences — the six raw characters render on screen. The escape only works inside a JS string literal.

- [ ] **Step 1: Write the failing regression test**

Create `src/components/home/IntentionLine.loading.test.tsx` with exactly:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IntentionLine } from "./IntentionLine";

vi.mock("../../db/repositories/meta", () => ({
  // Never-resolving promise keeps the component in its pre-load state.
  getMeta: vi.fn(() => new Promise(() => {})),
  setMeta: vi.fn(),
}));

describe("IntentionLine loading state", () => {
  it("renders a real ellipsis, not a literal escape sequence", () => {
    render(<IntentionLine />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading focus…");
    expect(status.textContent).not.toContain("\\u2026");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/home/IntentionLine.loading.test.tsx`
Expected: FAIL — the rendered text is the literal `Loading focus…`, which does not match `Loading focus…` and DOES contain the `…` sequence.

- [ ] **Step 3: Fix the component**

In `src/components/home/IntentionLine.tsx`, find:

```tsx
      <div className="border-b border-border pb-3" role="status" aria-live="polite">
        Loading focus…
      </div>
```

Replace with (note: a real `…` character, U+2026):

```tsx
      <div className="border-b border-border pb-3 text-sm text-text-tertiary" role="status" aria-live="polite">
        Loading focus…
      </div>
```

(The added `text-sm text-text-tertiary` matches the styling of the loaded state's status line so the loading text no longer renders as bare unstyled body text.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/home/IntentionLine.loading.test.tsx src/components/home/IntentionLine.test.tsx`
Expected: PASS (both the new file and the existing test file).

- [ ] **Step 5: Commit**

```bash
git add src/components/home/IntentionLine.tsx src/components/home/IntentionLine.loading.test.tsx
git commit -m "fix: Home focus loading state rendered literal unicode escape"
```

---

### Task 3: Move mission category colors into the theme system

**Files:**
- Modify: `src/index.css` (both theme blocks)
- Modify: `src/components/goals/MissionCard.tsx:11-22`

**Interfaces:**
- Consumes: `:root[data-theme="dark"]` and `:root[data-theme="light"]` blocks in `src/index.css` (lines ~29-67).
- Produces: CSS variables `--cat-health`, `--cat-personal`, `--cat-professional`, `--cat-faith`, `--cat-family`, `--cat-friends`, `--cat-work`, `--cat-default` defined per theme; `MissionCard` reads them via `var()`. Later plans rely on these names.

**Context:** `MissionCard.tsx` hardcodes 7 hex colors that ignore the light/dark theme. The current values were tuned for the dark theme; light theme needs darker variants for visibility on light surfaces. These colors paint a 16px icon and a 6px dot — decorative, not text, so WCAG text contrast does not apply, but they must still adapt per theme.

- [ ] **Step 1: Add category variables to the dark theme block**

In `src/index.css`, inside the `:root[data-theme="dark"] { ... }` block, after the line `--shadow-ambient: rgba(0,0,0,0.30);`, add:

```css
  --cat-health: #7a9a82;
  --cat-personal: #9088aa;
  --cat-professional: #8a9aaa;
  --cat-faith: #9b8dc4;
  --cat-family: #aa8898;
  --cat-friends: #7aa0b0;
  --cat-work: #a09878;
  --cat-default: #8e929a;
```

- [ ] **Step 2: Add category variables to the light theme block**

Inside the `:root[data-theme="light"] { ... }` block, after the line `--shadow-ambient: rgba(0,0,0,0.10);`, add:

```css
  --cat-health: #4e6e56;
  --cat-personal: #5e5680;
  --cat-professional: #4e6276;
  --cat-faith: #63558e;
  --cat-family: #7a5666;
  --cat-friends: #45707f;
  --cat-work: #6e6448;
  --cat-default: #666d77;
```

- [ ] **Step 3: Rewrite MissionCard to use the variables**

In `src/components/goals/MissionCard.tsx`, replace this block:

```tsx
const CATEGORY_COLORS: Record<string, string> = {
  "Health": "#7a9a82",
  "Personal": "#9088aa",
  "Professional": "#8a9aaa",
  "Faith/Transcendence": "#9b8dc4",
  "Family": "#aa8898",
  "Friends": "#7aa0b0",
  "Work": "#a09878",
};

export function MissionCard({ mission, isActive, onClick }: MissionCardProps) {
  const color = CATEGORY_COLORS[mission.category] ?? "#8e929a";
```

with:

```tsx
const CATEGORY_VARS: Record<string, string> = {
  "Health": "--cat-health",
  "Personal": "--cat-personal",
  "Professional": "--cat-professional",
  "Faith/Transcendence": "--cat-faith",
  "Family": "--cat-family",
  "Friends": "--cat-friends",
  "Work": "--cat-work",
};

export function MissionCard({ mission, isActive, onClick }: MissionCardProps) {
  const color = `var(${CATEGORY_VARS[mission.category] ?? "--cat-default"})`;
```

The two existing `style={{ color }}` / `style={{ backgroundColor: color }}` usages lower in the file stay unchanged — `var(...)` is valid in inline styles.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/components/goals/MissionCard.test.tsx`
Expected: PASS. If a test asserts a literal hex like `#7a9a82` in a style attribute, update the assertion to `var(--cat-health)`.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/components/goals/MissionCard.tsx
git commit -m "fix: mission category colors now theme-aware via CSS variables"
```

---

### Task 4: Guardrail — fail the build on undefined semantic color classes

**Files:**
- Modify: `scripts/check-ui-patterns.mjs`

**Interfaces:**
- Consumes: `src/index.css` `@theme inline` block (`--color-*` definitions).
- Produces: new lint rule inside `npm run check:ui-patterns`. Later plans rely on this rule existing.

**Context:** The `error`/`error-border` bug class (a used class with no defined token) has now happened twice in this repo's history and is invisible to all three existing check scripts. This rule catches it mechanically: collect every defined `--color-*` name from `src/index.css`, then flag any `text-X` / `bg-X` / `border-X` class whose `X` *starts with a semantic family name* but is not a defined token.

- [ ] **Step 1: Add the token check to the script**

In `scripts/check-ui-patterns.mjs`, after the `allowedGlassFiles` constant (line ~11), add:

```js
const cssPath = path.join(sourceRoot, "index.css");
const cssSource = await readFile(cssPath, "utf8");
const definedColorTokens = new Set(
  [...cssSource.matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((match) => match[1]),
);
// Only flag classes whose name starts with a known semantic family — avoids
// false positives on stock Tailwind utilities like text-sm or bg-black/30.
const semanticClassPattern =
  /\b(?:text|bg|border|ring|fill|stroke|outline|decoration)-((?:bg|surface|border|text|accent|success|warning|danger|error|glass|cat)(?:-[a-z0-9]+)*)/g;
```

Note: `readFile` and `path` are already imported at the top of the file — do not re-import.

- [ ] **Step 2: Add the per-line rule inside the existing loop**

Inside the `lines.forEach((line, index) => { ... })` loop, after the existing `focus-visible:ring` check (line ~71), add:

```js
    if (
      (file.endsWith(".ts") || file.endsWith(".tsx") || file.endsWith(".js") || file.endsWith(".jsx"))
      && !file.includes(".test.")
    ) {
      for (const match of line.matchAll(semanticClassPattern)) {
        if (!definedColorTokens.has(match[1])) {
          addViolation(
            violations,
            file,
            lineNumber,
            `Class references undefined color token "${match[1]}" — define --color-${match[1]} in src/index.css or fix the class`,
            line,
          );
        }
      }
    }
```

- [ ] **Step 3: Verify the rule catches the original bug**

Temporarily add the string `text-error` anywhere inside a `className` in `src/views/TasksView.tsx`, run:

Run: `node scripts/check-ui-patterns.mjs`
Expected: FAIL with `Class references undefined color token "error"`.

Then REVERT that temporary edit and run again.
Expected: `UI pattern check passed.`

- [ ] **Step 4: Run everything**

Run: `npm run check`
Expected: build succeeds, `Contrast check passed: 46 pairs across 2 themes.`, `UI pattern check passed.`, `Motion contract check passed.`, all Vitest suites pass.

- [ ] **Step 5: Commit**

```bash
git add scripts/check-ui-patterns.mjs
git commit -m "chore: lint rule fails build on undefined semantic color classes"
```

---

## Self-Review Notes

- Spec coverage: 3 bugs + guardrail = Tasks 1–4. ✓
- The `--cat-*` variables are intentionally NOT added to `@theme inline` (no `--color-cat-*`): they are consumed via inline `style` `var()`, not Tailwind classes. The Task 4 regex includes the `cat` family prefix so that if someone later writes `text-cat-health` without a `--color-cat-health` token, the build fails.
- Task 4 must come after Tasks 1–3 (its check would fail on the unfixed files).
