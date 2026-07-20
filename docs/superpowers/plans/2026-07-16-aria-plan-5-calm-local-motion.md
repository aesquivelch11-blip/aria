# Plan 5 — Calm Local Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Aria’s motion feel crafted and responsive while keeping movement calm, local to the interaction, and fully respectful of reduced-motion preferences.

**Architecture:** Keep motion CSS-only and extend the existing motion vocabulary in `src/index.css`; do not add an animation dependency. Remove the remaining whole-view Home fade, add separate overlay/dialog motion, animate only the selected note editor and newly opened goal disclosures, and enforce the policy with a deterministic source checker.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, CSS keyframes/transitions, Vitest 2, Testing Library, Node.js ESM, Vite 5

## Global Constraints

- This is Plan 5. Execute Plans 1, 2, 3, and 4 first.
- Plan 2 must already provide the redesigned Notes workspace, `NoteToolbar`, and `.note-prose` styles.
- Plan 3 must already provide `ConfirmDialog.busy?: boolean`.
- Plan 4 must already provide all goal-hierarchy deletion controls and dialogs.
- Preserve every data, deletion, autosave, focus-management, keyboard, and responsive behavior introduced by Plans 1–4.
- Do not add Framer Motion, React Transition Group, GSAP, or any other dependency.
- Use CSS keyframes and explicit CSS transition properties only. Never add `transition-all`.
- Durations must be exactly 120ms, 180ms, or 220ms. No animation delay, stagger, bounce, elastic easing, parallax, or whole-view entrance animation.
- SearchPalette may retain its local backdrop fade. Application views must not use `animate-fade-in`.
- Spatial motion must be no more than 8px translation and 1.5% scale.
- Under `prefers-reduced-motion: reduce`, remove translation, scale, rotation, and ripple. A short opacity-only fade of at most 80ms is allowed.
- Do not animate destructive deletion before the repository operation. Deletion must remain immediate after confirmation.
- The repository may already be dirty. Never run `git reset`, `git restore`, `git checkout`, or `git clean`.
- Inspect the file-specific diff before editing a dirty file. Stage only the exact paths listed in each task.
- Every shell command in this plan is prefixed with `rtk`. If adding a chained command during execution, prefix every segment with `rtk`.

---

## File Map and Plan Contracts

Files created:

- `scripts/check-motion-contract.mjs` — verifies required motion tokens/classes, reduced-motion coverage, and the absence of view-level fades.

Files modified:

- `package.json` — adds `check:motion` and includes it in the aggregate `check` script.
- `src/index.css` — owns durations, easing, keyframes, local motion utilities, and reduced-motion overrides.
- `src/views/HomeView.tsx` — removes the remaining whole-view fade.
- `src/views/HomeView.test.tsx` — locks the no-view-fade contract.
- `src/components/ui/ConfirmDialog.tsx` — applies separate overlay and dialog entrance classes.
- `src/components/ui/ConfirmDialog.test.tsx` — locks dialog class placement.
- `src/views/NotesView.tsx` — keys and animates only the active editor panel.
- `src/views/NotesView.test.tsx` — verifies editor-local motion.
- `src/views/GoalsView.tsx` — adds accessible goal disclosure state and local entrance/icon motion.
- `src/views/GoalsView.test.tsx` — verifies goal disclosure semantics and classes.
- `src/components/goals/CheckpointList.tsx` — adds accessible daily-system disclosure state and local entrance/icon motion.
- `src/components/goals/CheckpointList.test.tsx` — verifies checkpoint disclosure semantics and classes.

Interfaces produced:

```text
npm script: check:motion
CSS classes: motion-overlay-enter
             motion-dialog-enter
             motion-inline-form-enter
             motion-note-editor-enter
             motion-disclosure-enter
             motion-disclosure-icon
CSS selector: .motion-disclosure-icon[data-open="true"]
```

Do not create a generic React animation wrapper. The small class vocabulary above is the complete abstraction for this plan.

### Task 1: Add an enforceable motion contract and motion tokens

**Files:**
- Create: `scripts/check-motion-contract.mjs`
- Modify: `package.json`
- Modify: `src/index.css`

**Interfaces:**
- Consumes: existing `src/index.css` motion utilities and `scripts/check-ui-patterns.mjs`.
- Produces: `rtk npm run check:motion` plus the six CSS classes listed in the file map.

- [ ] **Step 1: Record the baseline**

Run:

```powershell
rtk git status --short
rtk git diff -- src/index.css package.json src/views/HomeView.tsx src/views/HomeView.test.tsx
rtk grep "animate-fade-in" src
```

Expected:

- The status may show unrelated user changes; keep them intact.
- The grep shows `animate-fade-in` in `src/views/HomeView.tsx`, its test, SearchPalette, and `src/index.css`.
- SearchPalette and the CSS definition are allowed; the Home view and its test will be changed in Task 2.

- [ ] **Step 2: Create the failing contract checker**

Create `scripts/check-motion-contract.mjs` with this complete content:

```js
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cssPath = path.join(root, "src", "index.css");
const viewsPath = path.join(root, "src", "views");

const css = await readFile(cssPath, "utf8");
const failures = [];

const requiredCss = [
  "--motion-duration-fast: 120ms;",
  "--motion-duration-base: 180ms;",
  "--motion-duration-slow: 220ms;",
  "--motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);",
  "--motion-ease-emphasized: cubic-bezier(0.16, 1, 0.3, 1);",
  ".motion-overlay-enter",
  ".motion-dialog-enter",
  ".motion-inline-form-enter",
  ".motion-note-editor-enter",
  ".motion-disclosure-enter",
  ".motion-disclosure-icon",
  '.motion-disclosure-icon[data-open="true"]',
];

for (const snippet of requiredCss) {
  if (!css.includes(snippet)) failures.push(`src/index.css is missing: ${snippet}`);
}

if (/animation-delay\s*:/.test(css)) {
  failures.push("src/index.css must not use animation-delay");
}

const reducedStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
const notesStart = css.indexOf("/* Notes editor:", reducedStart);
const reducedBlock = reducedStart === -1
  ? ""
  : css.slice(reducedStart, notesStart === -1 ? css.length : notesStart);

for (const selector of [
  ".motion-overlay-enter",
  ".motion-dialog-enter",
  ".motion-inline-form-enter",
  ".motion-note-editor-enter",
  ".motion-disclosure-enter",
  ".motion-disclosure-icon",
]) {
  if (!reducedBlock.includes(selector)) {
    failures.push(`reduced-motion block is missing: ${selector}`);
  }
}

for (const entry of await readdir(viewsPath, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith(".tsx") || entry.name.includes(".test.")) continue;
  const file = path.join(viewsPath, entry.name);
  const source = await readFile(file, "utf8");
  if (source.includes("animate-fade-in")) {
    failures.push(`src/views/${entry.name} uses prohibited whole-view animate-fade-in`);
  }
}

if (failures.length > 0) {
  console.error("Motion contract check failed:");
  for (const failure of failures.sort()) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log("Motion contract check passed.");
}
```

- [ ] **Step 3: Add the package script**

In `package.json`, add this entry after `check:ui-patterns`:

```json
"check:motion": "node scripts/check-motion-contract.mjs",
```

Replace the current aggregate `check` value with:

```json
"check": "npm run build && npm run check:contrast && npm run check:ui-patterns && npm run check:motion && npm run test:run"
```

Do not change dependencies or `package-lock.json`.

- [ ] **Step 4: Run the checker and verify the red state**

Run:

```powershell
rtk npm run check:motion
```

Expected: exit code 1 with `Motion contract check failed:`. Diagnostics must include missing motion tokens/classes and `src/views/HomeView.tsx uses prohibited whole-view animate-fade-in`.

- [ ] **Step 5: Replace the motion section in `src/index.css`**

Inside the existing `@theme` block, immediately after `--ease-drawer`, add:

```css
  --motion-duration-fast: 120ms;
  --motion-duration-base: 180ms;
  --motion-duration-slow: 220ms;
  --motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --motion-ease-emphasized: cubic-bezier(0.16, 1, 0.3, 1);
```

Replace the complete block beginning `/* ── Purposeful motion system` and ending immediately before the Notes editor/prose comment with this block. In the post-Plan-2 file, that ending comment is `/* Notes editor: rich text in the UI, Markdown in storage. */`.

```css
/* ── Purposeful motion system ─────────────────────────────────────── */

@keyframes aria-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes aria-dialog-enter {
  from { opacity: 0; transform: translateY(-6px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes aria-inline-form-enter {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes aria-note-editor-enter {
  from { opacity: 0; transform: translateX(8px); }
  to { opacity: 1; transform: translateX(0); }
}

@keyframes aria-disclosure-enter {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes aria-task-check-enter {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes aria-task-check-ripple {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 45%, transparent); }
  to { box-shadow: 0 0 0 14px color-mix(in srgb, var(--accent) 0%, transparent); }
}

.animate-fade-in,
.motion-overlay-enter {
  animation: aria-fade-in var(--motion-duration-base) var(--motion-ease-standard) both;
}

.motion-dialog-enter {
  animation: aria-dialog-enter var(--motion-duration-slow) var(--motion-ease-emphasized) both;
}

.motion-inline-form-enter {
  animation: aria-inline-form-enter var(--motion-duration-base) var(--motion-ease-standard) both;
}

.motion-note-editor-enter {
  animation: aria-note-editor-enter var(--motion-duration-base) var(--motion-ease-standard) both;
}

.motion-disclosure-enter {
  animation: aria-disclosure-enter var(--motion-duration-base) var(--motion-ease-standard) both;
}

.motion-disclosure-icon {
  transition: transform var(--motion-duration-base) var(--motion-ease-standard);
}

.motion-disclosure-icon[data-open="true"] {
  transform: rotate(90deg);
}

.motion-task-check-enter {
  animation: aria-task-check-enter var(--motion-duration-fast) var(--motion-ease-standard) both;
}

.motion-task-check-ripple {
  animation: aria-task-check-ripple 220ms var(--motion-ease-emphasized) both;
}

.motion-sidebar-width {
  transition: width var(--motion-duration-slow) var(--ease-drawer), padding var(--motion-duration-slow) var(--ease-drawer);
}

.motion-sidebar-label {
  transition: opacity var(--motion-duration-base) var(--motion-ease-standard), max-width var(--motion-duration-slow) var(--ease-drawer);
}

.pressable {
  transition: transform var(--motion-duration-fast) var(--ease-out), opacity var(--motion-duration-fast) var(--ease-out);
  will-change: transform;
}

.pressable:active {
  transform: scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .animate-fade-in,
  .motion-overlay-enter,
  .motion-dialog-enter,
  .motion-inline-form-enter,
  .motion-note-editor-enter,
  .motion-disclosure-enter,
  .motion-task-check-enter {
    animation: aria-fade-in 80ms linear both !important;
    transform: none !important;
  }

  .motion-task-check-ripple {
    animation: none !important;
  }

  .motion-sidebar-width,
  .motion-sidebar-label,
  .motion-disclosure-icon {
    transition: none !important;
    transform: none !important;
  }

  .pressable:active {
    transform: none;
  }

  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

Do not change the note typography block that follows it.

- [ ] **Step 6: Verify the checker still fails for only the Home view**

Run:

```powershell
rtk npm run check:motion
```

Expected: exit code 1. The missing-token and missing-class diagnostics are gone. The remaining diagnostic is `src/views/HomeView.tsx uses prohibited whole-view animate-fade-in`.

- [ ] **Step 7: Commit the checker and CSS vocabulary**

Run:

```powershell
rtk git add scripts/check-motion-contract.mjs package.json src/index.css
rtk git diff --cached --check
rtk git diff --cached
rtk git commit -m "style: define calm local motion contract"
```

Expected: one commit containing exactly the three listed paths. The new checker is intentionally still red until Task 2.

### Task 2: Remove the remaining whole-view fade

**Files:**
- Modify: `src/views/HomeView.tsx`
- Modify: `src/views/HomeView.test.tsx`

**Interfaces:**
- Consumes: `check:motion` from Task 1.
- Produces: no `animate-fade-in` use in any `src/views/*.tsx` production file.

- [ ] **Step 1: Change the existing test to the required no-fade contract**

In `src/views/HomeView.test.tsx`, replace this test:

```tsx
it("home-grid has animate-fade-in and no translate/blur class", async () => {
  render(<HomeView onOpenNote={vi.fn()} />);

  const grid = await screen.findByTestId("home-grid");
  expect(grid).toHaveClass("animate-fade-in");
  expect(grid.className).not.toMatch(/translate|blur/);
});
```

with:

```tsx
it("renders the Home grid without whole-view entrance motion", async () => {
  render(<HomeView onOpenNote={vi.fn()} />);

  const grid = await screen.findByTestId("home-grid");
  expect(grid).not.toHaveClass("animate-fade-in");
  expect(grid.className).not.toMatch(/motion-.*-enter|translate|blur/);
});
```

- [ ] **Step 2: Run the test and verify failure**

Run:

```powershell
rtk npm run test:run -- src/views/HomeView.test.tsx
```

Expected: FAIL because `home-grid` still has `animate-fade-in`.

- [ ] **Step 3: Remove only the Home grid fade class**

In `src/views/HomeView.tsx`, find the element with `data-testid="home-grid"`. Change:

```tsx
className="animate-fade-in grid grid-cols-1 gap-6 xl:grid-cols-10"
```

to:

```tsx
className="grid grid-cols-1 gap-6 xl:grid-cols-10"
```

Do not change the grid, child order, responsive columns, or any Home data flow.

- [ ] **Step 4: Verify tests and policy pass**

Run:

```powershell
rtk npm run test:run -- src/views/HomeView.test.tsx
rtk npm run check:motion
```

Expected: the Home test passes and the checker prints `Motion contract check passed.`.

- [ ] **Step 5: Commit**

Run:

```powershell
rtk git add src/views/HomeView.tsx src/views/HomeView.test.tsx
rtk git diff --cached --check
rtk git commit -m "style: remove whole-view Home fade"
```

### Task 3: Apply separate overlay and dialog entrance motion

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`

**Interfaces:**
- Consumes: Plan 3 `ConfirmDialog` including `busy?: boolean`.
- Produces: `motion-overlay-enter` on the backdrop and `motion-dialog-enter` on the dialog surface.

- [ ] **Step 1: Add the failing class-placement test**

Append this test inside the existing `describe("ConfirmDialog", ...)` block:

```tsx
it("animates the overlay and dialog as separate local layers", () => {
  render(
    <ConfirmDialog
      open
      title="Delete note?"
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    />,
  );

  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveClass("motion-dialog-enter");
  expect(dialog.parentElement).toHaveClass("motion-overlay-enter");
  expect(dialog.parentElement).not.toHaveClass("motion-dialog-enter");
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: FAIL because neither class is present.

- [ ] **Step 3: Apply the classes without changing dialog behavior**

In `src/components/ui/ConfirmDialog.tsx`, change the outer backdrop class from:

```tsx
className="fixed inset-0 z-50 flex items-center justify-center bg-bg/40"
```

to:

```tsx
className="motion-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-bg/40"
```

Change the dialog surface class from:

```tsx
className="rounded-card border border-border bg-surface p-6 shadow-[0_20px_60px(var(--shadow-ambient))]"
```

to:

```tsx
className="motion-dialog-enter rounded-card border border-border bg-surface p-6 shadow-[0_20px_60px_var(--shadow-ambient)]"
```

Use that exact class string. Do not alter `role`, `aria-modal`, focus trapping, focus restoration, busy-state blocking, Escape handling, or callbacks.

- [ ] **Step 4: Verify and commit**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
rtk npm run check:motion
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git diff --cached --check
rtk git commit -m "style: add layered confirmation motion"
```

Expected: tests pass, the motion checker passes, and the commit contains only the dialog files.

### Task 4: Animate only the selected note editor

**Files:**
- Modify: `src/views/NotesView.tsx`
- Modify: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: Plan 2 redesigned workspace and `activeNote: Note | null`.
- Produces: keyed editor-local entrance via `motion-note-editor-enter`; no list-rail or whole-workspace entrance.

- [ ] **Step 1: Add a failing editor-local test**

Append this test to the Notes workspace describe block in `src/views/NotesView.test.tsx`. Use the existing `notesRepo` mock and the existing two-note fixture from that file.

```tsx
it("animates only the newly selected editor panel", async () => {
  render(<NotesView />);

  fireEvent.click(await screen.findByText("Second"));

  const editorRegion = screen.getByRole("region", { name: "Note editor" });
  const activePanel = editorRegion.querySelector('[data-note-id="2"]');
  expect(activePanel).toHaveClass("motion-note-editor-enter");
  expect(editorRegion).not.toHaveClass("animate-fade-in", "motion-note-editor-enter");
  expect(screen.getByRole("complementary", { name: "Notes list" })).not.toHaveClass(
    "animate-fade-in",
    "motion-note-editor-enter",
  );
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx
```

Expected: FAIL because no element has `data-note-id="2"` or `motion-note-editor-enter`.

- [ ] **Step 3: Key and label the active editor wrapper**

In the Plan-2 `NotesView` markup, find this wrapper inside `activeNote ? (`:

```tsx
<div className="flex h-full min-h-0 flex-col">
```

Replace it with:

```tsx
<div
  key={activeNote.id}
  data-note-id={activeNote.id}
  className="motion-note-editor-enter flex h-full min-h-0 flex-col"
>
```

The `key` intentionally remounts the editor panel after `handleSelectNote` flushes the previous note. Do not put the motion class on the outer grid, notes rail, or editor `<section>`.

- [ ] **Step 4: Verify behavior and commit**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx src/components/notes/NoteToolbar.test.tsx src/lib/noteAutosave.test.ts
rtk npm run check:motion
rtk git add src/views/NotesView.tsx src/views/NotesView.test.tsx
rtk git diff --cached --check
rtk git commit -m "style: add local note selection motion"
```

Expected: all targeted tests pass. Autosave tests must remain green; no note data may be lost when switching.

### Task 5: Add accessible local motion to goal disclosures

**Files:**
- Modify: `src/views/GoalsView.tsx`
- Modify: `src/views/GoalsView.test.tsx`
- Modify: `src/components/goals/CheckpointList.tsx`
- Modify: `src/components/goals/CheckpointList.test.tsx`

**Interfaces:**
- Consumes: `expandedGoalId` in GoalsView and `expandedId` in CheckpointList.
- Produces: `aria-expanded`, `aria-controls`, deterministic content IDs, a rotating chevron, and entrance motion on only newly mounted disclosure content.

- [ ] **Step 1: Add the failing goal disclosure test**

Append this test to `src/views/GoalsView.test.tsx`:

```tsx
it("exposes and locally animates goal disclosure state", async () => {
  vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
    {
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-16T00:00:00Z",
    },
  ]);

  render(<GoalsView />);

  const toggle = await screen.findByRole("button", { name: "Show checkpoints" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveAttribute("aria-controls", "goal-details-9");

  fireEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(document.getElementById("goal-details-9")).toHaveClass("motion-disclosure-enter");
  expect(toggle.querySelector(".motion-disclosure-icon")).toHaveAttribute("data-open", "true");
});
```

- [ ] **Step 2: Add the failing checkpoint disclosure test**

Append this test to `src/components/goals/CheckpointList.test.tsx`:

```tsx
it("exposes and locally animates daily-system disclosure state", async () => {
  render(<CheckpointList bigGoalId={9} />);

  const toggle = await screen.findByRole("button", { name: "Show daily systems" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveAttribute("aria-controls", "checkpoint-systems-1");

  fireEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(document.getElementById("checkpoint-systems-1")).toHaveClass("motion-disclosure-enter");
  expect(toggle.querySelector(".motion-disclosure-icon")).toHaveAttribute("data-open", "true");
});
```

- [ ] **Step 3: Run both tests and verify failures**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx
```

Expected: FAIL because `aria-expanded`, `aria-controls`, IDs, and motion classes do not exist.

- [ ] **Step 4: Implement the big-goal disclosure markup**

In `src/views/GoalsView.tsx`, add `ChevronRight` to the existing `lucide-react` import. Preserve `Trash2`, `Plus`, `X`, `Target`, `Pencil`, and any other post-Plan-4 icons.

Replace the existing Show/Hide checkpoints button and conditional content with this complete block:

```tsx
<button
  type="button"
  aria-expanded={expandedGoalId === g.id}
  aria-controls={`goal-details-${g.id}`}
  onClick={() => setExpandedGoalId(expandedGoalId === g.id ? null : g.id)}
  className="ml-2 mt-1 inline-flex items-center gap-1 text-xs text-accent hover:text-accent-hover"
>
  <ChevronRight
    aria-hidden="true"
    size={14}
    data-open={expandedGoalId === g.id ? "true" : "false"}
    className="motion-disclosure-icon"
  />
  {expandedGoalId === g.id ? "Hide checkpoints" : "Show checkpoints"}
</button>
{expandedGoalId === g.id && (
  <div
    id={`goal-details-${g.id}`}
    className="motion-disclosure-enter mt-2 space-y-4"
  >
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">
        Checkpoints
      </h4>
      <CheckpointList bigGoalId={g.id} />
    </div>
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">
        Guardrails
      </h4>
      <AntiGoalList bigGoalId={g.id} />
    </div>
  </div>
)}
```

Do not change goal edit/delete controls or the `setExpandedGoalId` state model.

- [ ] **Step 5: Implement the checkpoint disclosure markup**

In `src/components/goals/CheckpointList.tsx`, add `ChevronRight` to the existing `lucide-react` import. Preserve `Trash2`, `Check`, `Circle`, `Plus`, `X`, and any other post-Plan-4 icons.

Replace the existing Show/Hide daily systems button with:

```tsx
<button
  type="button"
  aria-expanded={expandedId === cp.id}
  aria-controls={`checkpoint-systems-${cp.id}`}
  onClick={() => setExpandedId(expandedId === cp.id ? null : cp.id)}
  className="mt-1 inline-flex items-center gap-1 text-xs text-accent hover:text-accent-hover"
>
  <ChevronRight
    aria-hidden="true"
    size={14}
    data-open={expandedId === cp.id ? "true" : "false"}
    className="motion-disclosure-icon"
  />
  {expandedId === cp.id ? "Hide daily systems" : "Show daily systems"}
</button>
```

Replace the existing conditional daily-system wrapper with:

```tsx
{expandedId === cp.id && (
  <div
    id={`checkpoint-systems-${cp.id}`}
    className="motion-disclosure-enter ml-7 mt-3"
  >
    <DailySystemList checkpointId={cp.id} />
  </div>
)}
```

Do not move the Plan-4 delete IconButton inside the disclosure toggle.

- [ ] **Step 6: Verify and commit**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx
rtk npm run check:motion
rtk npm run check:ui-patterns
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx
rtk git diff --cached --check
rtk git commit -m "style: refine goal disclosure motion"
```

Expected: all commands exit 0 and only the four listed files are committed.

### Task 6: Verify Plan 5 in normal and reduced-motion modes

**Files:**
- Verify only. Do not create a commit when no source correction is needed.

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: automated and manual evidence that motion is local, calm, and accessible.

- [ ] **Step 1: Run all deterministic design checks**

Run:

```powershell
rtk npm run check:motion
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected:

```text
Motion contract check passed.
UI pattern check passed.
The contrast checker exits 0.
```

- [ ] **Step 2: Run all motion-adjacent tests**

Run:

```powershell
rtk npm run test:run -- src/views/HomeView.test.tsx src/components/ui/ConfirmDialog.test.tsx src/views/NotesView.test.tsx src/components/notes/NoteToolbar.test.tsx src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx
rtk npm run build
```

Expected: Vitest exits 0 for every listed file; TypeScript and Vite build exit 0.

- [ ] **Step 3: Start the desktop app for normal-motion verification**

Run:

```powershell
rtk npm run tauri -- dev
```

Expected: Vite starts on port 1420 and the Aria desktop window opens. Complete this checklist:

```text
[ ] Navigating among Home, Goals, Projects, Tasks, Notes, Calendar, and Settings does not fade or slide the entire view.
[ ] Opening a delete confirmation softly fades the backdrop and moves/scales only the dialog by a barely visible amount.
[ ] Opening and closing the dialog never changes initial Cancel focus, Tab trapping, Escape handling, or focus restoration.
[ ] Selecting a note animates only the new editor panel; the 280px rail stays still.
[ ] Typing, formatting, autosave, note switching, and project linking remain correct.
[ ] Opening a goal’s checkpoints rotates its chevron and animates only the revealed details.
[ ] Opening a checkpoint’s daily systems rotates its chevron and animates only the revealed systems.
[ ] Closing either disclosure is immediate except for the short chevron rotation; content does not linger or intercept clicks.
[ ] No motion bounces, overshoots, staggers, or delays.
```

- [ ] **Step 4: Verify reduced motion**

In Windows Settings, enable **Accessibility → Visual effects → Animation effects: Off**. Restart the Aria dev window if the media query does not update immediately. Repeat the dialog, note selection, goal disclosure, checkpoint disclosure, task completion, and Sidebar expansion interactions.

Expected:

```text
[ ] Dialog, note, and disclosure translation/scale are gone.
[ ] Disclosure chevrons do not rotate through an animated transition.
[ ] Task ripple is absent.
[ ] Any remaining entrance feedback is opacity-only and effectively immediate.
[ ] Focus outlines and keyboard operation are unchanged.
```

Restore the user’s original Windows Animation effects setting after verification. Stop the dev process.

- [ ] **Step 5: Inspect final state**

Run:

```powershell
rtk git diff --check
rtk git status --short
rtk git log -n 6 --oneline
```

Expected: `git diff --check` prints nothing; unrelated pre-existing dirty entries remain; recent history shows the five Plan-5 feature commits. Do not make an empty verification commit.
