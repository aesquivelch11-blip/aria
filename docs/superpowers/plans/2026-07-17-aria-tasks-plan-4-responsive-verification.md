# Plan 4 — Tasks Responsive Quality and Final Verification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the task form adapt to its actual available width, remove critique-run residue, verify every Tasks interaction and design contract, then rerun the complete Impeccable critique without claiming a score unsupported by browser evidence.

**Architecture:** Use intrinsic CSS grid sizing inside `TaskForm`; avoid viewport-only breakpoints because the 800px Tauri window can still leave roughly 512px of main content beside the expanded sidebar. Keep footer actions wrapping naturally. Finish with automated contracts, detector output, valid 1200×800 and 800×600 interaction captures, and a fresh dual-agent Impeccable critique.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2, Testing Library, Tailwind CSS 4, Vite 5, Tauri 2, Impeccable 3.9.1.

## Global Constraints

- Plans 1, 2, and 3 must be complete and green before this plan starts.
- Tauri default viewport: 1200×800. Tauri minimum viewport: 800×600.
- A 390px phone layout is not a release requirement. Do not add mobile navigation or redesign the app shell.
- Form pairs must respond to their container width, not only viewport width.
- Add no dependency. Do not introduce a container-query plugin.
- Preserve `PageContainer`, `PageHeader`, Card padding, focus outline, color tokens, and motion vocabulary from `DESIGN.md`.
- Run visual checks only against a valid Tasks render. Reject error pages and blank pages.
- Never claim 40/40 unless a complete post-change Impeccable critique has valid browser evidence and scores every heuristic 4/4.
- Prefix every shell command with `rtk`; stage exact files only; preserve unrelated dirty files.

---

## File Structure

- Modify `src/components/tasks/TaskForm.tsx`: intrinsic pair grids and wrapping footer actions.
- Modify `src/components/tasks/TaskForm.test.tsx`: responsive class contract.
- Verify `src/views/TasksView.tsx`, all `src/components/tasks/*`, `src/index.css`, `DESIGN.md`, and design guardrails.
- Remove only the two known temporary browser-profile directories created by the failed critique run; no source file deletion.
- Write no new production abstraction.

### Task 1: Make form pairs respond to available content width

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/tasks/TaskForm.test.tsx`

**Interfaces:**
- Produces: intrinsic `repeat(auto-fit, minmax(min(100%, 14rem), 1fr))` pair layout.
- Footer produces natural wrapping without viewport breakpoints.

- [ ] **Step 1: Add failing responsive-contract assertions**

Append inside `describe("TaskForm", ...)`:

```ts
it("uses intrinsic pair grids and wrapping actions", () => {
  renderTaskForm();

  const dueDate = screen.getByLabelText("Due date");
  const dueGrid = dueDate.parentElement?.parentElement;
  expect(dueGrid).toHaveClass(
    "grid",
    "gap-3",
    "[grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]",
  );

  const saveButton = screen.getByRole("button", { name: "Save Task" });
  const footer = saveButton.parentElement?.parentElement;
  expect(footer).toHaveClass("flex-wrap", "justify-between");
  expect(saveButton.parentElement).toHaveClass("ml-auto", "flex-wrap");

  openTaskDetails();
  const project = screen.getByLabelText("Project");
  expect(project.parentElement?.parentElement).toHaveClass(
    "[grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]",
  );
});
```

- [ ] **Step 2: Run TaskForm tests and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: FAIL because pair grids still use fixed `grid-cols-2` and footer actions do not wrap.

- [ ] **Step 3: Define one local intrinsic-grid class**

In `src/components/tasks/TaskForm.tsx`, immediately after `labelClass`, add:

```ts
const pairGridClass =
  "grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]";
```

Replace every remaining:

```tsx
className="grid grid-cols-2 gap-3"
```

with:

```tsx
className={pairGridClass}
```

There must be exactly four replacements: due date/time, project/goal, reminder date/time, and recurrence type/interval.

- [ ] **Step 4: Make the footer wrap naturally**

Replace the footer wrapper class with:

```tsx
className="flex flex-wrap items-center justify-between gap-3 pt-2"
```

Replace the cancel/save wrapper class with:

```tsx
className="ml-auto flex flex-wrap justify-end gap-2"
```

Keep Delete on the left and Cancel/Save on the right when space permits. At smaller content widths, wrapping must preserve Delete first and Save last in DOM/tab order.

- [ ] **Step 5: Run TaskForm tests and build**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
rtk npm run build
```

Expected: PASS. Tailwind must compile the arbitrary grid-template property without warning.

- [ ] **Step 6: Commit intrinsic form layout**

Run:

```powershell
rtk git add src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: adapt task form to available width"
```

### Task 2: Run the complete automated Tasks quality gate

**Files:**
- Verify only.

**Interfaces:**
- Consumes: every output from Plans 1–4.
- Produces: green test, build, contrast, UI-pattern, and motion baseline.

- [ ] **Step 1: Run every Tasks-focused test file**

Run:

```powershell
rtk npm run test:run -- src/db/repositories/tasks.test.ts src/components/tasks/taskOrdering.test.ts src/components/tasks/TaskList.test.tsx src/components/tasks/TaskItem.test.tsx src/components/tasks/TaskFilter.test.tsx src/components/tasks/TagInput.test.tsx src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx
```

Expected: all eight test files PASS. Fix only regressions caused by Plans 1–4.

- [ ] **Step 2: Run the full project gate**

Run:

```powershell
rtk npm run check
```

Expected sequence:

1. TypeScript and Vite build PASS.
2. Contrast check PASS.
3. UI pattern check PASS.
4. Motion contract check PASS.
5. Full Vitest suite PASS.

If an unrelated pre-existing failure appears, record the exact command and failure. Do not edit an unrelated subsystem to force green.

- [ ] **Step 3: Run Impeccable's deterministic detector on the exact target**

Run:

```powershell
rtk node C:\Users\aesqu\.agents\skills\impeccable\scripts\detect.mjs --json src\views\TasksView.tsx src\components\tasks
```

Expected output:

```json
[]
```

Expected exit code: 0. Any non-empty array means the deterministic gate is not complete; read each reported file and line, fix only genuine Tasks findings, rerun the focused tests, then rerun this detector until it prints `[]`.

- [ ] **Step 4: Check every accepted finding mechanically**

Run each command separately:

```powershell
rtk grep 'grid-cols-2' src/components/tasks/TaskForm.tsx
rtk grep 'shadow-\[' src/components/tasks
rtk grep 'uppercase tracking-wide' src/views/TasksView.tsx
rtk grep 'style=.*transition' src/components/tasks/TaskList.tsx
rtk grep 'motion-disclosure-enter' src/components/tasks/TaskForm.tsx src/components/tasks/TagInput.tsx
rtk grep 'motion-sortable-item' src/components/tasks/TaskList.tsx src/index.css DESIGN.md scripts/check-motion-contract.mjs
```

Expected:

- First four greps return zero matches and may exit 1; that is success.
- `motion-disclosure-enter` prints one production match in TaskForm and one in TagInput.
- `motion-sortable-item` prints matches in all four named files.

### Task 3: Remove only failed-critique browser residue

**Files:**
- Delete directory: `.tmp-chrome-profile-07162353`
- Delete directory: `.tmp-edge-profile-07162354`

**Interfaces:**
- Produces: clean removal of temporary browser profiles created by the prior failed critique.
- Does not touch: source, user data, app database, screenshots, or any other temporary directory.

- [ ] **Step 1: Resolve and validate exact targets**

Run:

```powershell
rtk proxy powershell.exe -NoProfile -Command '& { Resolve-Path -LiteralPath ".tmp-chrome-profile-07162353"; Resolve-Path -LiteralPath ".tmp-edge-profile-07162354" }'
```

Expected: both resolved paths begin exactly with:

```text
C:\Users\aesqu\projects\Life-tracker\
```

If either path resolves outside that directory, stop and do not delete anything. If a path does not exist, treat it as already clean and omit that path from Step 2.

- [ ] **Step 2: Delete the validated profile directories**

Run one PowerShell process with literal paths:

```powershell
rtk proxy powershell.exe -NoProfile -Command '& { Remove-Item -LiteralPath ".tmp-chrome-profile-07162353" -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath ".tmp-edge-profile-07162354" -Recurse -Force -ErrorAction SilentlyContinue }'
```

Expected: command exits 0.

- [ ] **Step 3: Verify deletion**

Run:

```powershell
rtk proxy powershell.exe -NoProfile -Command '& { Test-Path -LiteralPath ".tmp-chrome-profile-07162353"; Test-Path -LiteralPath ".tmp-edge-profile-07162354" }'
```

Expected output:

```text
False
False
```

These directories were untracked test residue, so do not create a commit.

### Task 4: Validate the rendered Tasks surface at shipped viewport sizes

**Files:**
- Verify only; create screenshots only in the Codex visualization directory, never inside the repository.

**Interfaces:**
- Produces: valid screenshots for idle, hover, keyboard focus, expanded details, tag suggestions, and minimum-window layout.

- [ ] **Step 1: Start a local runtime without installing anything**

Run:

```powershell
rtk npm run dev -- --host 127.0.0.1 --port 4173
```

Expected: Vite remains running and prints a local URL containing `http://127.0.0.1:4173/`.

If the web runtime cannot load Tauri data, stop Vite and run:

```powershell
rtk npm run tauri -- dev
```

Expected: the Aria desktop window opens. Do not install dependencies or alter Tauri configuration to make visualization work.

- [ ] **Step 2: Reject invalid rendering before assessment**

Open a fresh browser/app session at Tasks. Confirm all three statements:

1. The page title `Tasks` is visible.
2. Either a task list or the Aria empty state is visible.
3. The URL/window is not `chrome-error://chromewebdata/`, an error page, or a blank body.

If any statement fails, stop visual scoring and record `browser evidence unavailable`; do not capture or score an error page.

- [ ] **Step 3: Capture the 1200×800 state matrix**

Set viewport/window to 1200×800. Capture these labeled states to `C:\Users\aesqu\.codex\visualizations\2026\07\17\019f6e22-7ba5-7960-9a42-2dcdfd87129b`:

1. `tasks-final-desktop-idle-1200x800.png`: Tasks idle state.
2. `tasks-final-desktop-hover-1200x800.png`: pointer over a task row and its reorder handle.
3. `tasks-final-desktop-form-1200x800.png`: New Task form with secondary details collapsed.
4. `tasks-final-desktop-expanded-1200x800.png`: secondary details expanded.
5. `tasks-final-desktop-tag-focus-1200x800.png`: keyboard-visible focus on TagInput with suggestions open.

For the TagInput capture, use keyboard Tab navigation so `:focus-visible` is active; do not use a mouse-only focus.

Expected visual acceptance:

- One accent focus outline surrounds the complete TagInput.
- No second outline appears inside it.
- Suggestions use Aria elevated surface and `shadow-lift`.
- Reorder handle is visible at rest and visually separate from Complete/Open actions.
- Group headings use sentence case and show counts.
- Empty state never shares the screen with an empty group card.

- [ ] **Step 4: Capture the 800×600 minimum-window matrix**

Set viewport/window to 800×600. Capture:

1. `tasks-final-minimum-idle-800x600.png`.
2. `tasks-final-minimum-form-800x600.png` with secondary details expanded.

Expected visual acceptance:

- No horizontal page scrollbar.
- Form controls remain at least 14rem wide when paired; otherwise they become one column.
- Native date/time/select text is not clipped.
- Delete, Cancel, and Save remain visible and wrap without overlap.
- Page header and New Task action remain readable.

- [ ] **Step 5: Verify interaction semantics manually**

Using existing tasks only, verify:

1. Completed disables and clears Today-only.
2. Completed overdue tasks use neutral metadata color.
3. Reorder starts only from the handle; pressing Complete or Open never begins drag.
4. Keyboard focus reaches the reorder handle and DnD Kit announces sortable instructions.
5. More details can close and reopen without clearing entered values.
6. Switching between two existing tasks resets every field to the newly selected task.

Do not create persistent QA tasks in the user's database. If fewer than two tasks exist, rely on automated reset/reorder tests for items 3 and 6 and mark those two manual checks unavailable.

- [ ] **Step 6: Stop the runtime**

Stop the yielded Vite cell or close the Tauri dev process that this task started. Verify port 4173 is no longer serving the page. Do not terminate unrelated Node or Tauri processes.

### Task 5: Rerun the complete Impeccable critique and record the honest score

**Files:**
- Read: `C:\Users\aesqu\.agents\skills\impeccable\SKILL.md`
- Read: `C:\Users\aesqu\.agents\skills\impeccable\reference\critique.md`
- Read: `DESIGN.md`
- Target: `src/views/TasksView.tsx` and `src/components/tasks`

**Interfaces:**
- Produces: formal dual-agent critique, valid screenshot evidence, detector result, heuristic score, cognitive-load result, persona findings, snapshot, and trend.

- [ ] **Step 1: Load the complete critique protocol**

Read both Impeccable files completely. Do not rely on conversation history or this plan's summary for rubric details.

Expected: protocol requires isolated Assessment A and Assessment B, deterministic detector evidence, browser evidence for this viewable target, ten Nielsen scores, cognitive load, personas, run notes, and snapshot persistence.

- [ ] **Step 2: Run two isolated assessments**

Use two fresh subagents with no shared findings:

- Assessment A: design-director review of the valid rendered Tasks surface and direct source, using `DESIGN.md`; return AI-slop verdict, all ten heuristic scores, cognitive-load checklist, emotional journey, Alex/Sam/Riley red flags, strengths, and 3–5 priority issues.
- Assessment B: run the exact detector command from Task 2, inspect the valid Tasks render at 1200×800 and 800×600, verify idle/hover/focus/expanded states, and return labeled screenshot evidence plus deterministic findings.

Do not show Assessment B to Assessment A before both are complete.

- [ ] **Step 3: Synthesize and persist exactly as the protocol requires**

Expected report requirements:

- First line declares dual-agent provenance.
- Detector result is `[]`.
- No browser screenshot is an error page.
- Priority findings distinguish target defects from cross-component dependencies.
- Snapshot is written under `.impeccable/critique/` and trend is read.
- Run notes state browser visibility, overlay status, cleanup, detector, and snapshot status.

- [ ] **Step 4: Apply the score decision rule**

Decision logic:

- **40/40 with no P0–P3 findings:** record that the Tasks target reached the requested perfect score.
- **36–39 with only P3 findings:** record the exact remaining P3 items; do not round to 40.
- **Below 36 or any P0–P2:** stop. Record each file/line and the failed heuristic. Do not broaden beyond Tasks or invent another redesign without user approval.
- **Browser or detector unavailable:** record `formal score unverified`; do not reuse prior screenshots and do not claim improvement numerically.

### Task 6: Final handoff and scope verification

**Files:**
- Verify only.

**Interfaces:**
- Produces: execution-ready handoff with commits, tests, screenshots, critique score, and explicit blockers.

- [ ] **Step 1: Run final project status and history**

Run:

```powershell
rtk git status --short
rtk git log --oneline -12
```

Expected:

- Source changes from Plans 1–4 are committed in small task commits.
- Screenshot files live outside the repository.
- Temporary browser-profile directories are absent.
- Unrelated pre-existing dirty files remain unchanged.

- [ ] **Step 2: Report exact completion evidence**

The handoff must list:

1. Every commit hash and subject created by Plans 1–4.
2. Focused test command and pass count.
3. `rtk npm run check` result.
4. Detector output.
5. Absolute paths to valid screenshots.
6. Formal Impeccable score or the exact reason it remains unverified.

Do not create an empty final-verification commit.
