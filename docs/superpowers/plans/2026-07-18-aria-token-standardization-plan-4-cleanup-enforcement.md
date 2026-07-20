# Plan 4: Aria Token Cleanup and Enforcement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove remaining unnamed token variants and dead options, convert directional values to logical placement, and make token drift a failing build condition.

**Architecture:** Finish migration before enabling strict checks. A small pure rule module detects forbidden source patterns; a repository script applies it to production source. Existing contrast, identity, UI-pattern, and motion checks keep their focused responsibilities.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Node.js ESM checks, Vitest 2, Tauri 2. Repository root: `C:\Users\aesqu\projects\Life-tracker`. Shell: PowerShell.

## Global Constraints

- This is **Plan 4 of 4**. Plans 1-3 must be merged and green first.
- Run every command from the repository root; prefix every command with `rtk`.
- Use `apply_patch`; preserve and avoid staging unrelated worktree changes.
- Do not change product behavior, routes, data, palette identity, information architecture, or feature scope.
- Preserve `rainScene.ts` as the only production TypeScript raw-color exception. `src/index.css` remains the UI value source; native SVG is governed by Plan 1 identity sync.
- Do not ban `rounded-full`, arbitrary layout values with documented structural roles, or opacity utilities such as `disabled:opacity-50`. This plan bans only unnamed semantic-color alpha combinations and literal type/radius drift.
- All enforcement errors must include file, line, rule, and source excerpt.
- Use TDD and task-level commits.
- Final gate: `rtk npm run check`, exit `0`.

## File Map

- Modify `src/index.css`: last named composites and logical properties.
- Modify remaining consumers of semantic `/N` colors.
- Modify bare-radius consumers in Settings, Skeleton, ThemeStep, TaskFilter.
- Modify `CheckpointList.tsx`: logical margin.
- Modify `Card.tsx`/tests: remove unused reflective branch.
- Create `scripts/lib/token-contract.mjs` and tests: pure source rules.
- Create `scripts/check-token-contract.mjs`: repository scanner.
- Modify `package.json`: run strict token check.
- Modify `DESIGN.md`: final allowlist and maintenance workflow.

## Required Task Order

1. Task 1 — name and migrate all semantic alpha combinations.
2. Task 2 — remove bare radii and physical-direction placement.
3. Task 3 — delete unreferenced component options.
4. Task 4 — add strict token-contract enforcement.
5. Task 5 — final inventory, documentation, and release gate.

---

### Task 1: Eliminate unnamed semantic color opacity combinations

**Files:**
- Modify: `src/index.css`
- Modify: `src/designTokens.test.ts`
- Modify every production TSX file returned by the preflight command below.
- Modify affected tests that assert old class names.

**Interfaces:**
- Existing Plan 2 composites replace accent/danger/warning `/N` utilities.
- Adds `surface-overlay`, `text-disabled`, and `border-muted` for three non-state opacity roles.
- After migration, production TSX has zero semantic color classes ending in `/number`.

- [ ] **Step 1: Capture the exact preflight inventory**

Run:

```powershell
rtk rg --line-number --glob "*.tsx" --glob "!*.test.tsx" "(?:bg|text|border|hover:bg|hover:text|hover:border)-(?:bg|surface|border|text|accent|success|warning|danger)(?:-[a-z-]+)?/[0-9]+" src
```

Expected before Task 1: remaining matches such as `bg-accent/10`, `border-accent/20`, `bg-warning/5`, `bg-surface/95`, `text-text-tertiary/50`, and `bg-border/60`. Save this output in the task notes; do not add it to the repository.

- [ ] **Step 2: Add failing tests for the final three named roles**

Append to `src/designTokens.test.ts`:

```ts
  it("names overlay, disabled-text, and muted-border opacity roles", () => {
    expect(css).toContain("--color-surface-overlay:");
    expect(css).toContain("--color-text-disabled:");
    expect(css).toContain("--color-border-muted:");
  });
```

Run `rtk npx vitest run src/designTokens.test.ts`.

Expected: FAIL.

- [ ] **Step 3: Define the roles in `@theme inline`**

Add:

```css
  --color-surface-overlay: color-mix(in srgb, var(--surface) 95%, transparent);
  --color-text-disabled: color-mix(in srgb, var(--text-tertiary) 50%, transparent);
  --color-border-muted: color-mix(in srgb, var(--border) 60%, transparent);
```

- [ ] **Step 4: Apply the complete replacement map**

Use these exact substitutions in production TSX and update class assertions in tests:

| Old class fragment | New class fragment |
|---|---|
| `bg-accent/5` | `bg-accent-surface-subtle` |
| `hover:bg-accent/5` | `hover:bg-accent-surface-subtle` |
| `bg-accent/10` or `bg-accent/15` | `bg-accent-surface-selected` |
| `border-accent/20` or `border-accent/30` | `border-accent-border-subtle` |
| `border-accent/40`, `/50`, or `/60` | `border-accent-border-hover` |
| `hover:border-accent/40` or `/50` | `hover:border-accent-border-hover` |
| `bg-danger/10` or `hover:bg-danger/10` | `bg-danger-surface` or `hover:bg-danger-surface` |
| `border-danger/40` | `border-danger-border` |
| `bg-warning/5` or `bg-warning/10` | `bg-warning-surface` |
| `border-warning/40` | `border-warning-border` |
| `bg-surface/95` | `bg-surface-overlay` |
| `text-text-tertiary/50` | `text-text-disabled` |
| `bg-border/60` | `bg-border-muted` |

Plan 3 should already have removed several old forms. Never reintroduce them merely to follow this table.

- [ ] **Step 5: Verify the inventory reaches zero**

Run the same preflight `rg` command.

Expected: no production matches.

Run:

```powershell
rtk npx vitest run src/designTokens.test.ts
rtk npm run build
```

Expected: tests and Tailwind build PASS.

- [ ] **Step 6: Commit Task 1**

Stage `src/index.css`, `src/designTokens.test.ts`, and only consumer/test files changed by the replacement map. Then:

```powershell
rtk git diff --cached --check
rtk git commit -m "refactor: name semantic color composites"
```

---

### Task 2: Remove bare radius and physical-direction drift

**Files:**
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/components/ui/Skeleton.tsx`
- Modify: `src/components/onboarding/steps/ThemeStep.tsx`
- Modify: `src/components/tasks/TaskFilter.tsx`
- Modify matching tests.
- Modify: `src/index.css`
- Modify: `src/components/goals/CheckpointList.tsx`

**Interfaces:**
- Micro geometry uses `rounded-micro` everywhere instead of stock bare `rounded`.
- Directional content indentation uses logical inline-start properties/classes.

- [ ] **Step 1: Add failing source-level assertions**

Append to `src/designTokens.test.ts`:

```ts
  it("uses logical properties for prose blockquotes", () => {
    expect(css).toContain("border-inline-start: 3px solid var(--color-accent);");
    expect(css).toContain("padding-inline-start: 1rem;");
    expect(css).not.toContain("border-left: 3px");
    expect(css).not.toContain("padding: 0.2rem 0 0.2rem 1rem");
  });
```

Run `rtk npx vitest run src/designTokens.test.ts`.

Expected: FAIL on physical blockquote properties.

- [ ] **Step 2: Replace all nine stock bare-radius uses**

Make these exact changes:

- Settings: both `h-5 w-5 rounded` checkboxes → `rounded-micro`.
- Skeleton: base `rounded` → `rounded-micro`.
- ThemeStep: four preview bars and ambience checkbox `rounded` → `rounded-micro`.
- TaskFilter: today-only checkbox `rounded` → `rounded-micro`.

Do not replace `rounded-full` or named `rounded-sm/md/lg` classes.

- [ ] **Step 3: Convert physical indentation to logical placement**

Replace the blockquote declarations with:

```css
.note-prose blockquote {
  margin: 1.2rem 0;
  border-inline-start: 3px solid var(--color-accent);
  padding-block: 0.2rem;
  padding-inline-start: 1rem;
  color: var(--text-secondary);
  font-family: var(--font-serif);
  font-size: 1.08rem;
}
```

In `CheckpointList.tsx`, replace `ml-7` with `ms-7`. If any test asserts `ml-7`, update it to `ms-7`.

- [ ] **Step 4: Verify radius and direction cleanup**

```powershell
rtk rg --pcre2 --line-number --glob "*.tsx" --glob "!*.test.tsx" "\brounded(?=[^-\w])|\bml-7\b" src
rtk npx vitest run src/designTokens.test.ts src/components/tasks/TaskFilter.test.tsx src/components/goals/CheckpointList.test.tsx src/components/onboarding/steps/ThemeStep.test.tsx
```

Expected: `rg` returns no matches; tests PASS.

- [ ] **Step 5: Commit Task 2**

Stage Task 2 files, run `rtk git diff --cached --check`, then:

```powershell
rtk git commit -m "refactor: normalize micro radius and direction"
```

---

### Task 3: Delete unreferenced component vocabulary

**Files:**
- Modify: `src/components/ui/Card.tsx`
- Modify: `src/components/ui/Card.test.tsx`

**Interfaces:**
- `CardTitle` no longer accepts unused `reflective`.
- Callers continue using `className="font-serif"` only if a documented emotional title needs it; current production has no such caller.

- [ ] **Step 1: Change the test first**

Replace the existing reflective test with:

```tsx
  it("uses the product sans title recipe", () => {
    render(<CardTitle>Today</CardTitle>);
    expect(screen.getByRole("heading", { name: "Today" })).toHaveClass(
      "font-sans",
      "text-lg",
      "font-semibold",
    );
  });
```

Run `rtk npx vitest run src/components/ui/Card.test.tsx`.

Expected: PASS before implementation; this establishes retained behavior. Then run:

```powershell
rtk rg --line-number "reflective" src --glob "!*.test.tsx"
```

Expected: only the definition in `Card.tsx`; zero callers.

- [ ] **Step 2: Remove the dead option**

Replace the CardTitle props/function with:

```tsx
interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  children: ReactNode;
}

export function CardTitle({ children, className, ...props }: CardTitleProps) {
  return (
    <h3
      className={cn("mb-4 font-sans text-lg font-semibold text-text", className)}
      {...props}
    >
      {children}
    </h3>
  );
}
```

Remove old reflective-specific assertions/import assumptions.

- [ ] **Step 3: Run and commit**

```powershell
rtk npx vitest run src/components/ui/Card.test.tsx
rtk rg --line-number "reflective" src
```

Expected: tests PASS; `rg` returns no matches.

```powershell
rtk git add src/components/ui/Card.tsx src/components/ui/Card.test.tsx
rtk git diff --cached --check
rtk git commit -m "refactor: remove orphaned card title option"
```

---

### Task 4: Add a strict token-contract check

**Files:**
- Create: `scripts/lib/token-contract.mjs`
- Create: `scripts/lib/token-contract.test.mjs`
- Create: `scripts/check-token-contract.mjs`
- Modify: `package.json`

**Interfaces:**
- Pure `inspectTokenLine({file, line, lineNumber})` returns violation objects.
- Repository check scans production `.css/.js/.jsx/.mjs/.ts/.tsx` under `src`.
- Tests and `rainScene.ts` raw colors are excluded deliberately.

- [ ] **Step 1: Write failing rule tests**

Create `scripts/lib/token-contract.test.mjs`:

```js
import { describe, expect, it } from "vitest";
import { inspectTokenLine } from "./token-contract.mjs";

const inspect = (line, file = "src/components/Test.tsx") =>
  inspectTokenLine({ file, line, lineNumber: 7 }).map(({ rule }) => rule);

describe("token contract source rules", () => {
  it("rejects raw component colors", () => {
    expect(inspect('<div className="bg-[#123456]" />')).toContain("raw-color");
  });

  it("rejects noncanonical shadows and semantic alpha classes", () => {
    expect(inspect('<div className="shadow-xl bg-accent/10" />')).toEqual(
      expect.arrayContaining(["shadow-vocabulary", "semantic-alpha"]),
    );
  });

  it("rejects bare radius and arbitrary type size", () => {
    expect(inspect('<span className="rounded text-[11px]" />')).toEqual(
      expect.arrayContaining(["bare-radius", "arbitrary-type-size"]),
    );
  });

  it("allows canonical tokens and the rain artwork exception", () => {
    expect(inspect('<div className="rounded-md bg-accent-surface-selected shadow-lift" />')).toEqual([]);
    expect(inspect('skyTop: "#141a17",', "src/components/ambience/rainScene.ts")).toEqual([]);
  });
});
```

Run `rtk npx vitest run scripts/lib/token-contract.test.mjs`.

Expected: FAIL because module is absent.

- [ ] **Step 2: Implement pure rules**

Create `scripts/lib/token-contract.mjs`:

```js
const RAW_COLOR = /#[0-9a-f]{3,8}\b/i;
const NONCANONICAL_SHADOW = /\bshadow-(?!lift\b)(?:sm|md|lg|xl|2xl|\[[^\]]+\])/;
const SEMANTIC_ALPHA = /\b(?:bg|text|border|hover:bg|hover:text|hover:border)-(?:bg|surface|border|text|accent|success|warning|danger)(?:-[a-z-]+)?\/[0-9]+\b/;
const BARE_RADIUS = /(?:^|[\s"'])rounded(?=[\s"'])/;
const ARBITRARY_TYPE_SIZE = /\btext-\[[0-9.]+(?:px|rem|em)\]/;

export function inspectTokenLine({ file, line, lineNumber }) {
  const violations = [];
  const push = (rule) => violations.push({ file, lineNumber, rule, excerpt: line.trim() });

  if (file !== "src/index.css" && file !== "src/components/ambience/rainScene.ts" && RAW_COLOR.test(line)) push("raw-color");
  if (NONCANONICAL_SHADOW.test(line)) push("shadow-vocabulary");
  if (SEMANTIC_ALPHA.test(line)) push("semantic-alpha");
  if (BARE_RADIUS.test(line)) push("bare-radius");
  if (ARBITRARY_TYPE_SIZE.test(line)) push("arbitrary-type-size");

  return violations;
}
```

- [ ] **Step 3: Implement repository scanning**

Create `scripts/check-token-contract.mjs`:

```js
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectTokenLine } from "./lib/token-contract.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(projectRoot, "src");
const extensions = new Set([".css", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);

async function collect(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await collect(absolute));
    else if (extensions.has(path.extname(entry.name)) && !entry.name.includes(".test.")) result.push(absolute);
  }
  return result.sort();
}

const violations = [];
for (const absolute of await collect(sourceRoot)) {
  const file = path.relative(projectRoot, absolute).split(path.sep).join("/");
  const lines = (await readFile(absolute, "utf8")).split(/\r?\n/);
  lines.forEach((line, index) => {
    violations.push(...inspectTokenLine({ file, line, lineNumber: index + 1 }));
  });
}

if (violations.length) {
  console.error("Token contract check failed:");
  for (const violation of violations) {
    console.error(`- ${violation.file}:${violation.lineNumber} [${violation.rule}]`);
    console.error(`  ${violation.excerpt}`);
  }
  process.exitCode = 1;
} else {
  console.log("Token contract check passed.");
}
```

- [ ] **Step 4: Run unit and repository checks**

```powershell
rtk npx vitest run scripts/lib/token-contract.test.mjs
rtk node scripts/check-token-contract.mjs
```

Expected: unit tests PASS; repository check PASS. If repository check fails, fix the reported production source using Tasks 1-2 mappings. Do not add new allowlist exceptions unless the file is `rainScene.ts` or `index.css`.

- [ ] **Step 5: Add the standard package gate**

Add:

```json
"check:tokens": "node scripts/check-token-contract.mjs"
```

Insert `npm run check:tokens` after `check:identity` and before contrast in the existing `check` script.

Run `rtk npm run check:tokens`.

Expected: `Token contract check passed.`

- [ ] **Step 6: Commit Task 4**

```powershell
rtk git add scripts/lib/token-contract.mjs scripts/lib/token-contract.test.mjs scripts/check-token-contract.mjs package.json
rtk git diff --cached --check
rtk git commit -m "chore: enforce token source contract"
```

---

### Task 5: Final inventory, documentation, and release gate

**Files:**
- Modify: `DESIGN.md`

- [ ] **Step 1: Document the enforceable allowlist**

Add to Guardrails:

```markdown
4. `check:identity` — native mark and rain scrims match theme identity.
5. `check:tokens` — production source contains no raw UI colors, noncanonical shadows, semantic `/N` color classes, bare radii, or arbitrary type sizes.

Raw colors are permitted only in `src/index.css`, the documented `rainScene.ts` artwork, and the native SVG guarded by `check:identity`. Tests may mention forbidden classes only to assert their absence. New exceptions require updating this document and a dedicated mechanical check; never add a silent allowlist entry.
```

Update the radius paragraph to state that `rounded-full` is shape semantics, `rounded-micro` is 4px detail geometry, and standard controls/surfaces consume their shared recipes.

- [ ] **Step 2: Run the final mechanical inventory**

```powershell
rtk rg --line-number --glob "*.tsx" --glob "!*.test.tsx" "#[0-9a-fA-F]{3,8}|shadow-sm|shadow-xl|shadow-\[|duration-200|animate-fade-in|text-\[[0-9]|(?:accent|danger|warning|surface|border|text-tertiary)/[0-9]+" src
```

Expected: no matches outside deliberately hard-coded `rainScene.ts`; this command targets TSX, so normally no matches at all.

Run:

```powershell
rtk rg --line-number -- "--ease-in-out|--ease-out|--ease-drawer|reflective" src scripts
```

Expected: no production definition/use matches. Checker test strings may appear only if they explicitly test rejection.

- [ ] **Step 3: Run focused checks**

```powershell
rtk npx vitest run src/designTokens.test.ts scripts/lib/theme-tokens.test.mjs scripts/lib/token-contract.test.mjs
rtk npm run check:identity
rtk npm run check:tokens
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run check:motion
```

Expected: every command exits `0`.

- [ ] **Step 4: Run the complete release gate**

```powershell
rtk npm run check
```

Expected: TypeScript build, Vite build, identity, token, contrast, UI-pattern, motion, and complete Vitest suite all pass.

- [ ] **Step 5: Commit final documentation**

```powershell
rtk git add DESIGN.md
rtk git diff --cached --check
rtk git commit -m "docs: finalize token maintenance contract"
```

## Plan 4 Completion Gate

- No unnamed semantic color alpha classes in production TSX.
- No bare radius, arbitrary type size, noncanonical shadow, or raw component color.
- Physical blockquote/checkpoint indent uses logical direction.
- No unused reflective CardTitle option.
- Token contract is part of `npm run check`.
- Full release gate exits `0`.

The complete four-plan token-standardization program is finished only when all four completion gates pass in sequence.
