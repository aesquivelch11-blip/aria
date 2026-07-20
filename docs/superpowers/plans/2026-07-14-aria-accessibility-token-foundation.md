# Aria Accessibility Token Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repair Aria's light/dark semantic color tokens, enforce WCAG AA text contrast with a deterministic local guardrail, and make the selected task and search interfaces keyboard- and screen-reader-accessible.

**Architecture:** Keep theme values in `src/index.css` as per-theme semantic custom properties, then expose them to Tailwind v4 through `@theme inline`; component accent fills consume `text-accent-foreground` rather than a fixed white foreground. Add a dependency-free Node contrast checker that validates the exact approved palette and all supported semantic text/background pairs. Improve component semantics in place, preserving public props and existing visual behavior, with focused Vitest/jsdom + React Testing Library regression tests.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS v4, Vite 5, Vitest 2, jsdom, React Testing Library, lucide-react, Node.js ESM, Tauri 2

## Global Constraints

- The working tree is currently dirty. In-scope dirty files include `src/index.css`, `src/components/tasks/TaskItem.tsx`, `src/components/tasks/TaskFilter.tsx`, `src/components/search/SearchPalette.tsx`, and `src/components/ui/Button.tsx`; additional unrelated files are also dirty.
- Preserve every unrelated user change. Never run `git reset --hard`, `git checkout -- <path>`, `git restore <path>`, `git stash`, or broad formatting commands.
- Before editing, inspect the current worktree and save a read-only patch under `.git/`; treat the current file contents—not `HEAD`—as the implementation baseline.
- Stage only plan-owned changes. For already-dirty files, use `git add -p`, inspect `git diff --cached`, and leave unrelated pre-existing hunks unstaged.
- Do not add dependencies. Use the existing Vitest/jsdom and React Testing Library installation.
- Preserve existing public component prop interfaces unless an interface change is explicitly listed in a task.
- Preserve existing fonts (`Bricolage Grotesque`, `Crimson Pro`), radii (`card`, `button`, `input`), focus-visible behavior, press feedback, animation classes, and reduced-motion behavior.
- Use this exact light palette: background `#f2f3f5`, surface `#fafafb`, elevated `#ffffff`, border `#d9dde2`, text `#2c2e34`, secondary `#585f68`, tertiary `#666d77`, accent `#526b82`, accent hover `#465d71`, accent foreground `#ffffff`, success `#4b7457`, warning `#8a642b`.
- Use this exact dark palette: background `#1a1b1e`, surface `#21232a`, elevated `#292c33`, border `#383c45`, text `#e5e7ec`, secondary `#b1b5bd`, tertiary `#9aa0aa`, accent `#9fb4c7`, accent hover `#afc1d1`, accent foreground `#18212a`, success `#8fb39a`, warning `#d0ad72`.
- All normal-size semantic text/background combinations checked by `scripts/check-contrast.mjs` must meet WCAG AA `4.5:1`.
- The task row must render a non-interactive wrapper `<div>` with sibling completion and details `<button>` elements; never put one button inside another.
- The search palette must expose a named modal dialog, initial focus, Escape close, Tab/Shift+Tab focus trapping, focus restoration, a named close button, and listbox/option selection state.
- Every native TaskForm field must have a stable `id` and an associated `<label htmlFor>`; the tags input receives its `id` through `TagInput`.
- Every icon-only button directly touched by this plan must have an accessible name; decorative icons must use `aria-hidden="true"`.
- Keep changes limited to the files listed below. `src/test/setup.ts` already imports `@testing-library/jest-dom/vitest` and does not need modification.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `scripts/check-contrast.mjs` | Create | Parse `src/index.css`, lock the approved palettes, calculate WCAG ratios, and fail deterministically on drift. |
| `package.json` | Modify | Add `check:contrast` without changing dependencies. |
| `src/index.css` | Modify | Define per-theme semantic colors and Tailwind v4 semantic utility mappings while preserving fonts, radii, focus, and motion. |
| `src/components/ui/Button.tsx` | Modify | Use the semantic foreground on primary accent fills. |
| `src/components/ui/Button.test.tsx` | Create | Guard the primary button's semantic foreground utility. |
| `src/components/tasks/TaskItem.tsx` | Modify | Replace the clickable row with sibling named completion/details buttons. |
| `src/components/tasks/TaskItem.test.tsx` | Create | Guard button structure, names, state, and callback isolation. |
| `src/components/tasks/TaskFilter.tsx` | Modify | Add pressed state, labels/ids, button types, and semantic accent foreground. |
| `src/components/tasks/TaskFilter.test.tsx` | Create | Guard filter names, states, and callbacks. |
| `src/components/tasks/TagInput.tsx` | Modify | Accept an input `id` and name the remove-tag icon button. |
| `src/components/tasks/TaskForm.tsx` | Modify | Use a semantic `<form>` and associate every field label/id. |
| `src/components/tasks/TaskForm.test.tsx` | Create | Guard form naming, field associations, conditional interval labeling, and submission. |
| `src/components/search/SearchPalette.tsx` | Modify | Implement modal, focus, keyboard, close-control, combobox, listbox, and option semantics. |
| `src/components/search/SearchPalette.test.tsx` | Create | Guard dialog behavior, focus lifecycle/trap, and option navigation. |
| `src/test/setup.ts` | Read only | Existing jest-dom matcher setup; no edit required. |

---

### Task 1: Protect the Dirty Worktree

**Files:**
- Read only: all currently modified and untracked files
- Create outside worktree index: `.git/aria-accessibility-token-foundation-preexisting.patch`

**Interfaces:**
- Consumes: current uncommitted user work
- Produces: a read-only baseline patch and a verified list of dirty paths; no source changes

- [ ] **Step 1: Confirm the existing dirty state**

Run:

```bash
git --no-optional-locks status --short
```

Expected: output includes at least these dirty in-scope paths and may include additional user files:

```text
 M src/components/search/SearchPalette.tsx
 M src/components/tasks/TaskFilter.tsx
 M src/components/tasks/TaskItem.tsx
 M src/components/ui/Button.tsx
 M src/index.css
```

`src/components/tasks/TaskForm.tsx` and `package.json` may still be clean at this point. Do not make them match `HEAD`; the status output is evidence to preserve.

- [ ] **Step 2: Save the current uncommitted patch inside `.git`**

Run:

```bash
git --no-pager diff --binary > .git/aria-accessibility-token-foundation-preexisting.patch
```

Expected: no terminal output and exit code `0`.

Run:

```bash
git --no-pager diff -- src/index.css src/components/ui/Button.tsx src/components/tasks/TaskItem.tsx src/components/tasks/TaskFilter.tsx src/components/tasks/TaskForm.tsx src/components/tasks/TagInput.tsx src/components/search/SearchPalette.tsx
```

Expected: the current patch shows user work such as the blue-gray palette/focus/motion changes, `pressable` additions, larger TaskItem completion target, and SearchPalette animation classes. Preserve those behaviors while applying later steps.

- [ ] **Step 3: Verify the safety patch is not a worktree file**

Run:

```bash
git --no-optional-locks status --short
```

Expected: the same worktree paths as Step 1; `.git/aria-accessibility-token-foundation-preexisting.patch` does not appear.

No commit is created for this safety-only task.

---

### Task 2: Add Semantic Theme Tokens and the Contrast Guardrail

**Files:**
- Create: `scripts/check-contrast.mjs`
- Modify: `package.json`
- Modify: `src/index.css`

**Interfaces:**
- Consumes: `src/index.css` selectors `:root[data-theme="light"]` and `:root[data-theme="dark"]`
- Produces: npm command `npm run check:contrast`; Tailwind utilities `bg-bg`, `bg-surface`, `bg-surface-elevated`, `border-border`, `text-text`, `text-text-secondary`, `text-text-tertiary`, `bg-accent`, `hover:bg-accent-hover`, `text-accent`, `text-accent-foreground`, `text-success`, and `text-warning`

- [ ] **Step 1: Create the deterministic contrast checker**

Create `scripts/check-contrast.mjs` with exactly this content:

```js
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../src/index.css", import.meta.url), "utf8");
const minimumTextRatio = 4.5;

const expectedPalettes = {
  light: {
    bg: "#f2f3f5",
    surface: "#fafafb",
    "surface-elevated": "#ffffff",
    border: "#d9dde2",
    text: "#2c2e34",
    "text-secondary": "#585f68",
    "text-tertiary": "#666d77",
    accent: "#526b82",
    "accent-hover": "#465d71",
    "accent-foreground": "#ffffff",
    success: "#4b7457",
    warning: "#8a642b",
  },
  dark: {
    bg: "#1a1b1e",
    surface: "#21232a",
    "surface-elevated": "#292c33",
    border: "#383c45",
    text: "#e5e7ec",
    "text-secondary": "#b1b5bd",
    "text-tertiary": "#9aa0aa",
    accent: "#9fb4c7",
    "accent-hover": "#afc1d1",
    "accent-foreground": "#18212a",
    success: "#8fb39a",
    warning: "#d0ad72",
  },
};

const semanticTokens = Object.keys(expectedPalettes.light);
const surfaceTokens = ["bg", "surface", "surface-elevated"];
const textTokens = [
  "text",
  "text-secondary",
  "text-tertiary",
  "accent",
  "success",
  "warning",
];

function readThemeTokens(theme) {
  const block = css.match(
    new RegExp(`:root\\[data-theme=["']${theme}["']\\]\\s*\\{([\\s\\S]*?)\\}`),
  );

  if (!block) {
    return null;
  }

  return Object.fromEntries(
    [...block[1].matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)].map(
      ([, name, value]) => [name, value.toLowerCase()],
    ),
  );
}

function linearize(channel) {
  const normalized = channel / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const channels = [1, 3, 5].map((index) =>
    Number.parseInt(hex.slice(index, index + 2), 16),
  );
  const [red, green, blue] = channels.map(linearize);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const failures = [];
let checkedPairs = 0;

for (const [theme, expectedTokens] of Object.entries(expectedPalettes)) {
  const actualTokens = readThemeTokens(theme);

  if (!actualTokens) {
    failures.push(`${theme}: missing :root[data-theme="${theme}"] block`);
    continue;
  }

  for (const token of semanticTokens) {
    const expected = expectedTokens[token];
    const actual = actualTokens[token];
    if (actual !== expected) {
      failures.push(`${theme}: --${token} expected ${expected}, received ${actual ?? "missing"}`);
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
      const ratio = contrastRatio(
        expectedTokens[textToken],
        expectedTokens[surfaceToken],
      );
      if (ratio < minimumTextRatio) {
        failures.push(
          `${theme}: --${textToken} on --${surfaceToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
        );
      }
    }
  }

  for (const accentToken of ["accent", "accent-hover"]) {
    checkedPairs += 1;
    const ratio = contrastRatio(
      expectedTokens["accent-foreground"],
      expectedTokens[accentToken],
    );
    if (ratio < minimumTextRatio) {
      failures.push(
        `${theme}: --accent-foreground on --${accentToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error(`Contrast check failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`Contrast check passed: ${checkedPairs} pairs across 2 themes.`);
}
```

- [ ] **Step 2: Add the npm interface**

In `package.json`, replace the end of the `scripts` object with:

```json
    "tauri": "tauri",
    "test": "vitest",
    "test:run": "vitest run",
    "check:contrast": "node scripts/check-contrast.mjs"
```

Do not run `npm install`; no dependency or lockfile change is needed.

- [ ] **Step 3: Run the guardrail against the old tokens and verify failure**

Run:

```bash
npm run check:contrast
```

Expected: exit code `1`; output begins with `Contrast check failed:` and reports missing/mismatched approved semantic tokens, including `--accent-foreground`.

- [ ] **Step 4: Replace only the token declarations in `src/index.css`**

Replace the current `@theme`, light/dark selector declarations, and `@theme inline` block with the following. Do not alter the `@font-face`, focus-visible, animation, reduced-motion, scrollbar, glass, or prose sections around these blocks.

```css
@theme {
  --font-sans: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-serif: "Crimson Pro", ui-serif, Georgia, serif;
  --radius-card: 16px;
  --radius-button: 12px;
  --radius-input: 10px;
}

:root[data-theme="dark"] {
  --bg: #1a1b1e;
  --surface: #21232a;
  --surface-elevated: #292c33;
  --border: #383c45;
  --text: #e5e7ec;
  --text-secondary: #b1b5bd;
  --text-tertiary: #9aa0aa;
  --accent: #9fb4c7;
  --accent-hover: #afc1d1;
  --accent-foreground: #18212a;
  --success: #8fb39a;
  --warning: #d0ad72;
  --glass: rgba(255,255,255,0.05);
  --glass-border: rgba(255,255,255,0.08);
  --shadow: rgba(0,0,0,0.3);
}

:root[data-theme="light"] {
  --bg: #f2f3f5;
  --surface: #fafafb;
  --surface-elevated: #ffffff;
  --border: #d9dde2;
  --text: #2c2e34;
  --text-secondary: #585f68;
  --text-tertiary: #666d77;
  --accent: #526b82;
  --accent-hover: #465d71;
  --accent-foreground: #ffffff;
  --success: #4b7457;
  --warning: #8a642b;
  --glass: rgba(255,255,255,0.6);
  --glass-border: rgba(0,0,0,0.06);
  --shadow: rgba(0,0,0,0.08);
}

@theme inline {
  --color-bg: var(--bg);
  --color-surface: var(--surface);
  --color-surface-elevated: var(--surface-elevated);
  --color-border: var(--border);
  --color-text: var(--text);
  --color-text-secondary: var(--text-secondary);
  --color-text-tertiary: var(--text-tertiary);
  --color-accent: var(--accent);
  --color-accent-hover: var(--accent-hover);
  --color-accent-foreground: var(--accent-foreground);
  --color-success: var(--success);
  --color-warning: var(--warning);
}
```

`--color-accent-muted` is removed because it has no consumers and is not part of the approved palette.

- [ ] **Step 5: Run the guardrail and verify success**

Run:

```bash
npm run check:contrast
```

Expected:

```text
Contrast check passed: 40 pairs across 2 themes.
```

- [ ] **Step 6: Verify no dependency files changed**

Run:

```bash
git --no-pager diff -- package-lock.json
```

Expected: no output.

- [ ] **Step 7: Stage only this task's changes and commit**

Run:

```bash
git add scripts/check-contrast.mjs package.json
git add -p src/index.css
git --no-pager diff --cached --check
git --no-pager diff --cached -- scripts/check-contrast.mjs package.json src/index.css
```

Expected: the staged diff contains the new script, the single npm script, and only the semantic token block from `src/index.css`; it does not remove or newly stage pre-existing focus/motion/font/radius work. If unrelated hunks are staged, run `git restore --staged src/index.css`, repeat `git add -p src/index.css`, and inspect again.

Run:

```bash
GIT_EDITOR=true git commit -m "Add semantic contrast guardrails"
```

Expected: one commit is created; unrelated dirty files remain present in `git status --short`.

---

### Task 3: Make Task Rows Structurally Accessible

**Files:**
- Create: `src/components/tasks/TaskItem.test.tsx`
- Modify: `src/components/tasks/TaskItem.tsx`

**Interfaces:**
- Consumes: existing `TaskItemProps` unchanged: `task`, `onToggleComplete(id)`, `onClick(task)`, and optional `compact`
- Produces: completion button named `Mark as done`/`Mark as not done` with `aria-pressed`; details button named `Open task: <title>`; no nested buttons

- [ ] **Step 1: Write the failing TaskItem tests**

Create `src/components/tasks/TaskItem.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { TaskItem } from "./TaskItem";

const task: Task = {
  id: 7,
  title: "Write accessibility plan",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-14T09:00:00",
  project_id: null,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
};

describe("TaskItem", () => {
  it("renders sibling named buttons without nesting them", () => {
    const onToggleComplete = vi.fn();
    const onClick = vi.fn();
    const { container } = render(
      <TaskItem
        task={task}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
      />,
    );

    const completionButton = screen.getByRole("button", { name: "Mark as done" });
    const detailsButton = screen.getByRole("button", {
      name: "Open task: Write accessibility plan",
    });

    expect(container.firstElementChild?.tagName).toBe("DIV");
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(completionButton).toHaveAttribute("aria-pressed", "false");
    expect(completionButton.querySelector("button")).toBeNull();
    expect(detailsButton.querySelector("button")).toBeNull();

    fireEvent.click(detailsButton);
    expect(onClick).toHaveBeenCalledWith(task);
    expect(onToggleComplete).not.toHaveBeenCalled();

    fireEvent.click(completionButton);
    expect(onToggleComplete).toHaveBeenCalledWith(7);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("announces the completed state", () => {
    render(
      <TaskItem
        task={{ ...task, completed: 1 }}
        onToggleComplete={vi.fn()}
        onClick={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Mark as not done" }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```bash
npm run test:run -- src/components/tasks/TaskItem.test.tsx
```

Expected: `1` test file fails because the current row has only one button and no named details button.

- [ ] **Step 3: Replace the TaskItem render block**

In `src/components/tasks/TaskItem.tsx`, keep the existing props, `formatDueDate`, `parseTags`, local values, and imports. Replace the component's current `return (...)` with:

```tsx
  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-button px-3 py-3 transition-all duration-200 hover:bg-surface-elevated",
        compact && "py-2",
      )}
    >
      <button
        type="button"
        onClick={() => onToggleComplete(task.id)}
        className="mt-0.5 flex h-[28px] w-[28px] flex-shrink-0 items-center justify-center rounded-full transition-all duration-200 pressable focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1"
        aria-label={isCompleted ? "Mark as not done" : "Mark as done"}
        aria-pressed={isCompleted}
      >
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-all duration-200",
            isCompleted
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border group-hover:border-accent",
          )}
        >
          {isCompleted && (
            <Check aria-hidden="true" size={12} strokeWidth={3} />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onClick(task)}
        className="flex min-w-0 flex-1 flex-col items-start rounded-button text-left pressable"
        aria-label={`Open task: ${task.title}`}
      >
        <span
          className={cn(
            "block text-sm text-text",
            isCompleted && "text-text-tertiary line-through",
          )}
        >
          {task.title}
        </span>
        {!compact && (
          <span className="mt-1 flex flex-wrap items-center gap-2">
            {dueInfo.label && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs",
                  dueInfo.isOverdue ? "text-warning" : "text-text-tertiary",
                )}
              >
                <Calendar aria-hidden="true" size={12} strokeWidth={1.5} />
                {dueInfo.label}
              </span>
            )}
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
              >
                {tag}
              </span>
            ))}
          </span>
        )}
      </button>
    </div>
  );
```

This deliberately moves click behavior off the wrapper, retains the existing `28px` completion hit target and `pressable` behavior, and migrates the completed accent fill from `text-white` to `text-accent-foreground`.

- [ ] **Step 4: Run the test and verify success**

Run:

```bash
npm run test:run -- src/components/tasks/TaskItem.test.tsx
```

Expected: `1` test file passes and `2` tests pass.

- [ ] **Step 5: Stage only TaskItem work and commit**

Run:

```bash
git add src/components/tasks/TaskItem.test.tsx
git add -p src/components/tasks/TaskItem.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/components/tasks/TaskItem.tsx src/components/tasks/TaskItem.test.tsx
```

Expected: staged changes contain the two tests and the structural TaskItem accessibility change, while retaining the user's larger completion target and press feedback.

Run:

```bash
GIT_EDITOR=true git commit -m "Make task rows keyboard accessible"
```

Expected: one commit is created and unrelated dirty paths remain unstaged.

---

### Task 4: Repair Accent-Fill Foregrounds and Task Filter Semantics

**Files:**
- Create: `src/components/ui/Button.test.tsx`
- Modify: `src/components/ui/Button.tsx`
- Create: `src/components/tasks/TaskFilter.test.tsx`
- Modify: `src/components/tasks/TaskFilter.tsx`

**Interfaces:**
- Consumes: existing `Button` and `TaskFilter` props unchanged
- Produces: primary/selected accent fills use `text-accent-foreground`; status buttons expose `aria-pressed`; project select is named `Project`; checkbox is named `Today only`

- [ ] **Step 1: Write the failing Button and TaskFilter tests**

Create `src/components/ui/Button.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("uses the theme-aware foreground for a primary accent fill", () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass(
      "bg-accent",
      "text-accent-foreground",
    );
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass(
      "text-white",
    );
  });
});
```

Create `src/components/tasks/TaskFilter.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskFilter } from "./TaskFilter";

function renderFilter() {
  const onStatusChange = vi.fn();
  const onProjectChange = vi.fn();
  const onToggleTodayOnly = vi.fn();

  render(
    <TaskFilter
      status="active"
      onStatusChange={onStatusChange}
      projectId=""
      onProjectChange={onProjectChange}
      projects={[{ id: 3, name: "Aria" }]}
      showTodayOnly={false}
      onToggleTodayOnly={onToggleTodayOnly}
    />,
  );

  return { onStatusChange, onProjectChange, onToggleTodayOnly };
}

describe("TaskFilter", () => {
  it("names controls and exposes the selected status", () => {
    renderFilter();

    expect(screen.getByRole("group", { name: "Task status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^active$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /^all$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByLabelText("Project")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Today only" })).toBeInTheDocument();
  });

  it("forwards status, project, and today-only changes", () => {
    const callbacks = renderFilter();

    fireEvent.click(screen.getByRole("button", { name: /^completed$/i }));
    fireEvent.change(screen.getByLabelText("Project"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Today only" }));

    expect(callbacks.onStatusChange).toHaveBeenCalledWith("completed");
    expect(callbacks.onProjectChange).toHaveBeenCalledWith("3");
    expect(callbacks.onToggleTodayOnly).toHaveBeenCalledWith(true);
  });
});
```

- [ ] **Step 2: Run the tests and verify failure**

Run:

```bash
npm run test:run -- src/components/ui/Button.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: `2` test files fail because primary/selected fills still use `text-white`, status buttons lack `aria-pressed`, and the project select has no accessible label.

- [ ] **Step 3: Update the shared primary Button foreground**

In `src/components/ui/Button.tsx`, change only the primary variant value:

```tsx
    primary: "bg-accent text-accent-foreground hover:bg-accent-hover shadow-sm",
```

Retain the existing base classes, focus-visible classes, `pressable`, secondary variant, and ghost variant.

- [ ] **Step 4: Replace `TaskFilter.tsx` with the accessible implementation**

Use this complete file content:

```tsx
import { useId } from "react";
import { cn } from "../../lib/utils";

export type FilterStatus = "all" | "active" | "completed";

interface TaskFilterProps {
  status: FilterStatus;
  onStatusChange: (s: FilterStatus) => void;
  projectId: string;
  onProjectChange: (id: string) => void;
  projects: { id: number; name: string }[];
  showTodayOnly: boolean;
  onToggleTodayOnly: (v: boolean) => void;
}

export function TaskFilter({
  status,
  onStatusChange,
  projectId,
  onProjectChange,
  projects,
  showTodayOnly,
  onToggleTodayOnly,
}: TaskFilterProps) {
  const projectIdAttribute = useId();
  const todayOnlyId = useId();
  const statusOptions: FilterStatus[] = ["all", "active", "completed"];

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="group"
        aria-label="Task status"
        className="flex gap-1 rounded-button bg-surface p-1"
      >
        {statusOptions.map((statusOption) => (
          <button
            key={statusOption}
            type="button"
            onClick={() => onStatusChange(statusOption)}
            aria-pressed={status === statusOption}
            className={cn(
              "rounded-button px-3 py-1 text-xs capitalize transition-colors duration-200 pressable",
              status === statusOption
                ? "bg-accent text-accent-foreground"
                : "text-text-secondary hover:text-text",
            )}
          >
            {statusOption}
          </button>
        ))}
      </div>

      <label htmlFor={projectIdAttribute} className="sr-only">
        Project
      </label>
      <select
        id={projectIdAttribute}
        value={projectId}
        onChange={(event) => onProjectChange(event.target.value)}
        className="rounded-button border border-border bg-surface px-3 py-1.5 text-xs text-text focus:outline-none"
      >
        <option value="">All projects</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <span className="flex items-center gap-2 text-xs text-text-secondary">
        <input
          id={todayOnlyId}
          type="checkbox"
          checked={showTodayOnly}
          onChange={(event) => onToggleTodayOnly(event.target.checked)}
          className="h-4 w-4 rounded border-border accent-accent"
        />
        <label htmlFor={todayOnlyId}>Today only</label>
      </span>
    </div>
  );
}
```

- [ ] **Step 5: Run the tests and verify success**

Run:

```bash
npm run test:run -- src/components/ui/Button.test.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: `2` test files pass and `3` tests pass.

- [ ] **Step 6: Stage only this task and commit**

Run:

```bash
git add src/components/ui/Button.test.tsx src/components/tasks/TaskFilter.test.tsx
git add -p src/components/ui/Button.tsx
git add -p src/components/tasks/TaskFilter.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/components/ui/Button.tsx src/components/ui/Button.test.tsx src/components/tasks/TaskFilter.tsx src/components/tasks/TaskFilter.test.tsx
```

Expected: staged output retains the user's `pressable` classes and includes only this task's semantic foreground and filter accessibility work.

Run:

```bash
GIT_EDITOR=true git commit -m "Use accessible accent foregrounds"
```

Expected: one commit is created.

---

### Task 5: Associate Every Task Form Label and Name Tag Controls

**Files:**
- Create: `src/components/tasks/TaskForm.test.tsx`
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/tasks/TagInput.tsx`

**Interfaces:**
- Consumes: existing `TaskFormProps` unchanged
- Produces: `TagInputProps.id?: string`; named forms `Create task`/`Edit task`; associated labels for title, notes, due date/time, project, goal, tags, reminder date/time, repeat, and conditional repeat interval

- [ ] **Step 1: Write the failing TaskForm tests**

Create `src/components/tasks/TaskForm.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskForm } from "./TaskForm";

function renderTaskForm(onSave = vi.fn()) {
  render(
    <TaskForm
      projects={[{ id: 2, name: "Accessibility" }]}
      goals={[{ id: 4, title: "Ship Aria" }]}
      tagSuggestions={["focus"]}
      onSave={onSave}
      onCancel={vi.fn()}
    />,
  );

  return onSave;
}

describe("TaskForm", () => {
  it("associates every visible form control with a label", () => {
    renderTaskForm();

    expect(screen.getByRole("form", { name: "Create task" })).toBeInTheDocument();
    for (const label of [
      "Task title",
      "Notes",
      "Due date",
      "Due time",
      "Project",
      "Goal",
      "Tags",
      "Reminder date",
      "Reminder time",
      "Repeat",
    ]) {
      const control = screen.getByLabelText(label);
      expect(control).toHaveAttribute("id");
    }

    fireEvent.change(screen.getByLabelText("Repeat"), {
      target: { value: "daily" },
    });
    expect(screen.getByLabelText("Repeat interval")).toHaveAttribute("id");
  });

  it("submits labeled values and names the remove-tag icon button", () => {
    const onSave = renderTaskForm();

    fireEvent.change(screen.getByLabelText("Task title"), {
      target: { value: "  Audit controls  " },
    });
    fireEvent.change(screen.getByLabelText("Notes"), {
      target: { value: "Keyboard and screen reader pass" },
    });
    fireEvent.change(screen.getByLabelText("Project"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("Tags"), {
      target: { value: "focus" },
    });
    fireEvent.keyDown(screen.getByLabelText("Tags"), { key: "Enter" });

    expect(
      screen.getByRole("button", { name: "Remove tag focus" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Task" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Audit controls",
      notes: "Keyboard and screen reader pass",
      due_date: null,
      due_time: null,
      project_id: 2,
      goal_id: null,
      reminder_at: null,
      recurrence_rule: null,
      tags: ["focus"],
    });
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```bash
npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: `1` test file fails because the root is not a named form, labels are not associated with ids, and the tag remove icon button has no accessible name.

- [ ] **Step 3: Extend `TagInput` with the exact id interface and named remove control**

In `src/components/tasks/TagInput.tsx`, add `id` to the props:

```tsx
interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}
```

Replace the function signature with:

```tsx
export function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  placeholder = "Add tags...",
}: TagInputProps) {
```

Replace each remove-tag button with:

```tsx
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                removeTag(tag);
              }}
              className="hover:text-accent-hover"
              aria-label={`Remove tag ${tag}`}
            >
              <X aria-hidden="true" size={12} strokeWidth={2} />
            </button>
```

Add the passed id to the text input and leave all existing input behavior intact:

```tsx
        <input
          id={id}
          ref={inputRef}
          type="text"
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setShowSuggestions(true);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          placeholder={value.length === 0 ? placeholder : ""}
          className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
        />
```

Also add `type="button"` to suggestion buttons so they never submit the surrounding TaskForm:

```tsx
            <button
              key={suggestion}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                addTag(suggestion);
              }}
              className="block w-full px-3 py-2 text-left text-sm text-text hover:bg-surface"
            >
              {suggestion}
            </button>
```

Rename the map callback variable from `s` to `suggestion` in that block to match the complete snippet.

- [ ] **Step 4: Add stable ids and a form submit interface to `TaskForm`**

In `src/components/tasks/TaskForm.tsx`, change the React import to:

```tsx
import { useEffect, useId, useState } from "react";
```

Immediately inside `TaskForm`, before the state declarations, add:

```tsx
  const formId = useId();
  const fieldIds = {
    title: `${formId}-title`,
    notes: `${formId}-notes`,
    dueDate: `${formId}-due-date`,
    dueTime: `${formId}-due-time`,
    project: `${formId}-project`,
    goal: `${formId}-goal`,
    tags: `${formId}-tags`,
    reminderDate: `${formId}-reminder-date`,
    reminderTime: `${formId}-reminder-time`,
    recurrenceType: `${formId}-recurrence-type`,
    recurrenceInterval: `${formId}-recurrence-interval`,
  };
```

Keep the existing state, reminder/recurrence effects, `handleSave`, `inputClass`, and `labelClass`. Replace the complete current return block with:

```tsx
  return (
    <form
      className="space-y-4"
      aria-label={initialTask ? "Edit task" : "Create task"}
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div>
        <label htmlFor={fieldIds.title} className="sr-only">
          Task title
        </label>
        <input
          id={fieldIds.title}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Task title"
          autoFocus
          className={cn(inputClass, "text-base")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.ctrlKey) {
              event.preventDefault();
              handleSave();
            }
          }}
        />
      </div>

      <div>
        <label htmlFor={fieldIds.notes} className="sr-only">
          Notes
        </label>
        <textarea
          id={fieldIds.notes}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Notes (optional)"
          rows={2}
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.dueDate} className={labelClass}>
            Due date
          </label>
          <input
            id={fieldIds.dueDate}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={fieldIds.dueTime} className={labelClass}>
            Due time
          </label>
          <input
            id={fieldIds.dueTime}
            type="time"
            value={dueTime}
            onChange={(event) => setDueTime(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.project} className={labelClass}>
            Project
          </label>
          <select
            id={fieldIds.project}
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className={inputClass}
          >
            <option value="">None</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={fieldIds.goal} className={labelClass}>
            Goal
          </label>
          <select
            id={fieldIds.goal}
            value={goalId}
            onChange={(event) => setGoalId(event.target.value)}
            className={inputClass}
          >
            <option value="">None</option>
            {goals.map((goal) => (
              <option key={goal.id} value={goal.id}>
                {goal.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={fieldIds.tags} className={labelClass}>
          Tags
        </label>
        <TagInput
          id={fieldIds.tags}
          value={tags}
          onChange={setTags}
          suggestions={tagSuggestions}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.reminderDate} className={labelClass}>
            Reminder date
          </label>
          <input
            id={fieldIds.reminderDate}
            type="date"
            value={reminderDate}
            onChange={(event) => setReminderDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={fieldIds.reminderTime} className={labelClass}>
            Reminder time
          </label>
          <input
            id={fieldIds.reminderTime}
            type="time"
            value={reminderTime}
            onChange={(event) => setReminderTime(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.recurrenceType} className={labelClass}>
            Repeat
          </label>
          <select
            id={fieldIds.recurrenceType}
            value={recurrenceType}
            onChange={(event) =>
              setRecurrenceType(
                event.target.value as "none" | "daily" | "weekly" | "monthly",
              )
            }
            className={inputClass}
          >
            <option value="none">No repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        {recurrenceType !== "none" && (
          <div>
            <label htmlFor={fieldIds.recurrenceInterval} className={labelClass}>
              Repeat interval
            </label>
            <input
              id={fieldIds.recurrenceInterval}
              type="number"
              min="1"
              value={recurrenceInterval}
              onChange={(event) => setRecurrenceInterval(event.target.value)}
              className={inputClass}
            />
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={!title.trim()}>
          Save Task
        </Button>
      </div>
    </form>
  );
```

- [ ] **Step 5: Run the test and verify success**

Run:

```bash
npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: `1` test file passes and `2` tests pass.

- [ ] **Step 6: Run all task/UI component tests together**

Run:

```bash
npm run test:run -- src/components/ui/Button.test.tsx src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TaskForm.test.tsx
```

Expected: `4` test files pass and `7` tests pass.

- [ ] **Step 7: Stage only form/tag changes and commit**

Run:

```bash
git add src/components/tasks/TaskForm.test.tsx src/components/tasks/TaskForm.tsx src/components/tasks/TagInput.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx src/components/tasks/TagInput.tsx
```

Expected: staged output includes the stable id/label associations, semantic form submit behavior, `TagInput.id`, and named remove-tag button; no unrelated files are staged.

Run:

```bash
GIT_EDITOR=true git commit -m "Associate task form controls"
```

Expected: one commit is created.

---

### Task 6: Implement an Accessible Search Dialog and Listbox

**Files:**
- Create: `src/components/search/SearchPalette.test.tsx`
- Modify: `src/components/search/SearchPalette.tsx`

**Interfaces:**
- Consumes: existing `SearchPaletteProps` unchanged and repository function `search(query: string): Promise<SearchResult[]>`
- Produces: `role="dialog"`, `aria-modal="true"`, title `Search Aria`, focused combobox `Search everything`, listbox `Search results`, options with `aria-selected`, close button `Close search`, Escape close, focus trap, and focus restoration

- [ ] **Step 1: Write the failing SearchPalette tests**

Create `src/components/search/SearchPalette.test.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { search, type SearchResult } from "../../db/repositories/search";
import { SearchPalette } from "./SearchPalette";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
}));

const searchMock = vi.mocked(search);
const results: SearchResult[] = [
  {
    entity_type: "task",
    entity_id: 1,
    title: "Buy milk",
    snippet: "Buy <b>milk</b> today",
  },
  {
    entity_type: "note",
    entity_id: 2,
    title: "Milk alternatives",
    snippet: "Oat and almond",
  },
];

describe("SearchPalette", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names the modal, focuses on open, closes on Escape, and restores focus", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open search";
    document.body.append(trigger);
    trigger.focus();

    const onClose = vi.fn();
    const { rerender } = render(
      <SearchPalette open onClose={onClose} onNavigate={vi.fn()} />,
    );

    const dialog = screen.getByRole("dialog", { name: "Search Aria" });
    const input = screen.getByRole("combobox", { name: "Search everything" });

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(input).toHaveFocus();
    expect(screen.getByRole("button", { name: "Close search" })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <SearchPalette open={false} onClose={onClose} onNavigate={vi.fn()} />,
    );
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it("traps forward and backward focus inside the dialog", () => {
    render(<SearchPalette open onClose={vi.fn()} onNavigate={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Search Aria" });
    const input = screen.getByRole("combobox", { name: "Search everything" });
    const closeButton = screen.getByRole("button", { name: "Close search" });

    closeButton.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(input).toHaveFocus();

    input.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(closeButton).toHaveFocus();
  });

  it("exposes listbox selection and activates the keyboard-selected option", async () => {
    searchMock.mockResolvedValue(results);
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    render(
      <SearchPalette open onClose={onClose} onNavigate={onNavigate} />,
    );

    const input = screen.getByRole("combobox", { name: "Search everything" });
    fireEvent.change(input, { target: { value: "milk" } });

    await waitFor(() => expect(searchMock).toHaveBeenCalledWith("milk"));

    const listbox = screen.getByRole("listbox", { name: "Search results" });
    const options = screen.getAllByRole("option");
    expect(listbox).toBeInTheDocument();
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[1].id);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith(results[1]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```bash
npm run test:run -- src/components/search/SearchPalette.test.tsx
```

Expected: `1` test file fails because the current palette has no dialog/listbox semantics, no named close button, no focus trap, and no focus restoration.

- [ ] **Step 3: Replace `SearchPalette.tsx` with the accessible implementation**

Use this complete file content. It intentionally retains the user's `animate-fade-in` and `animate-slide-down` classes.

```tsx
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { search, type SearchResult } from "../../db/repositories/search";

interface SearchPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (result: SearchResult) => void;
}

const ENTITY_ICONS: Record<string, string> = {
  task: "✓",
  note: "📝",
  project: "📁",
  goal: "🎯",
  checkpoint: "🏔️",
  mission: "🧭",
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function SearchPalette({
  open,
  onClose,
  onNavigate,
}: SearchPaletteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const listboxId = `${titleId}-results`;
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setQuery("");
    setResults([]);
    setSelectedIndex(0);
    inputRef.current?.focus();

    return () => {
      previouslyFocusedRef.current?.focus();
    };
  }, [open]);

  const doSearch = useCallback(async () => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const nextResults = await search(query);
    setResults(nextResults);
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(doSearch, 200);
    return () => clearTimeout(timer);
  }, [doSearch]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === "Tab") {
      const focusableElements = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
      );
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) return;

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
      return;
    }

    if (event.target !== inputRef.current || results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((previous) =>
        Math.min(previous + 1, results.length - 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((previous) => Math.max(previous - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      onNavigate(results[selectedIndex]);
      onClose();
    }
  };

  if (!open) return null;

  const groupedResults = Object.entries(
    results.reduce<Record<string, SearchResult[]>>((groups, result) => {
      (groups[result.entity_type] ??= []).push(result);
      return groups;
    }, {}),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black/30 backdrop-blur-sm animate-fade-in"
        onMouseDown={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-xl glass rounded-card border border-border shadow-xl animate-slide-down"
        onKeyDown={handleKeyDown}
      >
        <h2 id={titleId} className="sr-only">
          Search Aria
        </h2>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Search
            aria-hidden="true"
            size={18}
            strokeWidth={1.5}
            className="text-text-tertiary"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search everything"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={
              results[selectedIndex] ? optionId(selectedIndex) : undefined
            }
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search everything..."
            className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-text-tertiary hover:text-text"
            aria-label="Close search"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 && query.trim() && (
            <p
              role="status"
              className="py-6 text-center text-sm text-text-tertiary"
            >
              No results found.
            </p>
          )}
          <div id={listboxId} role="listbox" aria-label="Search results">
            {groupedResults.map(([type, items]) => {
              const headingId = `${listboxId}-${type}-heading`;
              return (
                <div key={type} role="group" aria-labelledby={headingId}>
                  <p
                    id={headingId}
                    className="px-2 py-1 text-xs font-medium uppercase tracking-wide text-text-tertiary"
                  >
                    {type}s
                  </p>
                  {items.map((result) => {
                    const index = results.indexOf(result);
                    return (
                      <button
                        id={optionId(index)}
                        key={`${result.entity_type}-${result.entity_id}`}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={index === selectedIndex}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => {
                          onNavigate(result);
                          onClose();
                        }}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-button px-3 py-2 text-left transition-colors",
                          index === selectedIndex
                            ? "bg-accent/10"
                            : "hover:bg-surface-elevated",
                        )}
                      >
                        <span aria-hidden="true" className="text-sm">
                          {ENTITY_ICONS[result.entity_type] ?? "•"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-text">
                            {result.title || "Untitled"}
                          </span>
                          <span
                            className="block truncate text-xs text-text-tertiary"
                            dangerouslySetInnerHTML={{ __html: result.snippet }}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the SearchPalette tests and verify success**

Run:

```bash
npm run test:run -- src/components/search/SearchPalette.test.tsx
```

Expected: `1` test file passes and `3` tests pass.

- [ ] **Step 5: Run all newly added component tests**

Run:

```bash
npm run test:run -- src/components/ui/Button.test.tsx src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TaskForm.test.tsx src/components/search/SearchPalette.test.tsx
```

Expected: `5` test files pass and `10` tests pass.

- [ ] **Step 6: Stage only SearchPalette work and commit**

Run:

```bash
git add src/components/search/SearchPalette.test.tsx
git add -p src/components/search/SearchPalette.tsx
git --no-pager diff --cached --check
git --no-pager diff --cached -- src/components/search/SearchPalette.tsx src/components/search/SearchPalette.test.tsx
```

Expected: staged output includes modal/listbox/focus semantics and retains `animate-fade-in` and `animate-slide-down`. If unrelated pre-existing changes are staged, unstage this path and repeat interactive staging.

Run:

```bash
GIT_EDITOR=true git commit -m "Harden search palette accessibility"
```

Expected: one commit is created.

---

### Task 7: Run Plan-Level Validation and Audit the Final Diff

**Files:**
- Verify: every file listed in the File Structure section
- Do not modify: unrelated dirty user files

**Interfaces:**
- Consumes: all implementation tasks
- Produces: passing targeted tests, contrast guardrail, full test suite, production build, semantic grep audit, and a clean plan-owned staged state

- [ ] **Step 1: Run targeted accessibility tests**

Run:

```bash
npm run test:run -- src/components/ui/Button.test.tsx src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TaskForm.test.tsx src/components/search/SearchPalette.test.tsx
```

Expected: `5` test files pass, `10` tests pass, and there are zero failures.

- [ ] **Step 2: Run the contrast guardrail**

Run:

```bash
npm run check:contrast
```

Expected:

```text
Contrast check passed: 40 pairs across 2 themes.
```

- [ ] **Step 3: Run the full test suite**

Run:

```bash
npm run test:run
```

Expected: all existing repository and new component test files pass with zero failed tests.

- [ ] **Step 4: Run the production build**

Run:

```bash
npm run build
```

Expected: TypeScript exits successfully, Vite reports transformed modules and `built in ...`, and the command exits `0`.

- [ ] **Step 5: Verify selected accent fills use the semantic foreground**

Run:

```bash
grep -RIn "text-accent-foreground" src/components/ui/Button.tsx src/components/tasks/TaskItem.tsx src/components/tasks/TaskFilter.tsx
```

Expected: one match in each of the three files.

Run:

```bash
if grep -RIn "text-white" src/components/ui/Button.tsx src/components/tasks/TaskItem.tsx src/components/tasks/TaskFilter.tsx; then echo "Unexpected fixed white foreground"; exit 1; else echo "No fixed white foregrounds in selected accent fills"; fi
```

Expected:

```text
No fixed white foregrounds in selected accent fills
```

- [ ] **Step 6: Verify search ARIA contracts with grep**

Run:

```bash
grep -nE 'role="dialog"|aria-modal="true"|aria-label="Close search"|role="listbox"|role="option"|aria-selected' src/components/search/SearchPalette.tsx
```

Expected: output contains matches for all six contracts: dialog, modal, named close, listbox, option, and selected state.

- [ ] **Step 7: Verify TaskItem has exactly two explicit buttons and no wrapper click handler**

Run:

```bash
grep -nE '<button|onClick=' src/components/tasks/TaskItem.tsx
```

Expected: exactly two `<button` matches and exactly two `onClick=` matches, corresponding to completion and details; no `onClick` appears on the wrapper `<div>`.

- [ ] **Step 8: Verify form label/id wiring and named icon controls through tests plus source grep**

Run:

```bash
grep -nE 'htmlFor=|id=\{fieldIds\.|aria-label=\{`Remove tag|aria-label="Close search"' src/components/tasks/TaskForm.tsx src/components/tasks/TagInput.tsx src/components/search/SearchPalette.tsx
```

Expected: TaskForm shows matching `htmlFor`/`id` entries, TagInput shows `Remove tag`, and SearchPalette shows `Close search`.

- [ ] **Step 9: Check formatting errors and inspect remaining user changes**

Run:

```bash
git --no-pager diff --check
git --no-optional-locks status --short
git --no-pager diff --stat
```

Expected: `git diff --check` prints nothing. `git status --short` may still list unrelated pre-existing user modifications/untracked files; those changes must remain intact and must not be folded into a cleanup commit.

- [ ] **Step 10: Compare surviving unrelated work with the saved baseline**

Run:

```bash
git --no-pager diff -- src-tauri/Cargo.lock src/App.tsx src/components/goals src/components/layout src/components/notes src/components/onboarding src/components/projects src/views
```

Expected: unrelated user changes shown at the start of execution still exist. Do not alter them to make the worktree clean.

Run:

```bash
git --no-pager log -n 5 --stat --oneline
```

Expected: the five most recent plan commits correspond to semantic contrast guardrails, task-row accessibility, accessible accent foregrounds, form associations, and search accessibility. If a correction commit was necessary, it may appear in place of the oldest plan commit in this five-entry view.

- [ ] **Step 11: Create a final fix commit only if validation required plan-owned corrections**

If no corrections were needed, do not create an empty commit. If corrections were needed, stage only those exact plan-owned hunks, inspect them, and commit:

```bash
git add -p
git --no-pager diff --cached --check
git --no-pager diff --cached
GIT_EDITOR=true git commit -m "Fix accessibility validation issues"
```

Expected: either no command is needed, or one focused correction commit is created without unrelated user changes.

---

## Completion Criteria

- `src/index.css` contains exactly the approved light and dark semantic palettes and Tailwind v4 mappings, while existing fonts, radii, focus-visible rules, animation utilities, and reduced-motion rules remain intact.
- `npm run check:contrast` deterministically validates exact token values and prints `Contrast check passed: 40 pairs across 2 themes.`
- Shared primary buttons, completed task controls, and selected task filters use `text-accent-foreground`, not `text-white`.
- TaskItem has a wrapper `<div>` and exactly two sibling buttons with isolated callbacks and accessible state/names.
- TaskFilter exposes a named status group, pressed state, named project select, and named today-only checkbox.
- TaskForm is a named form and every native control has an associated label/id; TagInput receives the tags id and names each remove-tag icon button.
- SearchPalette is a named modal dialog with focus entry, Escape close, Tab trap, focus restoration, named close control, combobox/listbox linkage, and `aria-selected` options.
- Targeted tests, `npm run check:contrast`, `npm run test:run`, `npm run build`, and all grep checks pass.
- Unrelated dirty user changes remain preserved and unstaged unless they were inseparable from a now-required in-scope hunk and were explicitly verified before commit.
