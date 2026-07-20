# Review-Fixes Plan 2 — Settings Checkbox Guard and React Test-Warning Cleanup

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the three React warnings that the final review found in a green test run: a controlled-to-uncontrolled input warning in `SettingsView`, and `act(...)` warnings in `CaptureApp.test.tsx` and `ProjectDetail.test.tsx`.

**Architecture:** One tiny production guard plus test-only fixes. The Settings startup checkbox binds `checked={launchOnStartup}`, and `loadSettings` assigns `setLaunchOnStartup(await isEnabled())` directly — when the autostart plugin (or a test mock) yields `undefined`, the input flips to uncontrolled; wrap the value in `Boolean()`. The two `act(...)` warnings come from async state updates that the tests do not flush: `ProjectDetail` loads tasks on mount, and the pending-save `CaptureApp` test resolves a promise outside `act`.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library.

**Plan number:** Review-Fixes Plan 2 of 3. Each Review-Fixes plan is independent; they may run in any order, but run only one at a time.

## Global Constraints

- Work from `C:\Users\aesqu\projects\Life-tracker`. All commands run from this directory.
- Prefix every terminal command with `rtk`. If `rtk` is unavailable, stop and report that the repository guardrail cannot be satisfied.
- The worktree may contain pre-existing user changes (e.g. `src/components/tasks/TagInput.tsx`, `src/components/tasks/TaskItem.test.tsx`). Never discard, reset, overwrite, stage, or commit files you did not change in this plan. Never use `git reset`, `git checkout --`, `git clean`, or `git add .`.
- If actual code differs from the "current code" snippets below, stop and report the mismatch. Do not improvise a different design.
- Do not change any user-visible copy, class names, or ARIA attributes.

---

### Task 1: Guard the startup checkbox value in SettingsView

**Files:**
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`

**Interfaces:**
- Consumes: `isEnabled()` from `@tauri-apps/plugin-autostart` (returns `Promise<boolean>` in production, but may resolve `undefined` under mocks or plugin failure states).
- Produces: no API change. `launchOnStartup` state is always a real boolean.

- [ ] **Step 1: Confirm the current defect location**

Open `src/views/SettingsView.tsx`. Inside `loadSettings` (around lines 33–38), find this exact block:

```ts
      try {
        setLaunchOnStartup(await isEnabled());
      } catch {
        const startup = await metaRepo.getMeta("launch-on-startup");
        setLaunchOnStartup(startup === "true");
      }
```

If `Boolean(` already wraps the `isEnabled()` result, stop and report that this task is already done.

- [ ] **Step 2: Write the failing test**

Open `src/views/SettingsView.test.tsx`. Inside the `describe("SettingsView error handling", ...)` block, after the last existing test, append:

```tsx
  it("keeps the startup checkbox controlled when isEnabled resolves undefined", async () => {
    mocks.isAuthenticated.mockResolvedValue(false);
    mocks.getMeta.mockResolvedValue(null);
    mocks.autostartIsEnabled.mockResolvedValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      renderSettings();
      await waitFor(() => expect(mocks.autostartIsEnabled).toHaveBeenCalled());

      const checkbox = screen.getByRole("checkbox", {
        name: "Launch Aria on Windows startup",
      });
      expect(checkbox).not.toBeChecked();
      const printed = errorSpy.mock.calls.flat().map(String).join(" ");
      expect(printed).not.toContain("changing a controlled input to be uncontrolled");
    } finally {
      errorSpy.mockRestore();
    }
  });
```

Notes for the implementer: `mocks`, `renderSettings`, `screen`, `waitFor`, `vi`, `expect` are all already defined/imported in this file — do not redeclare them.

- [ ] **Step 3: Run the file and confirm only the new test fails**

Run:

```powershell
rtk npm run test:run -- src/views/SettingsView.test.tsx
```

Expected: only `keeps the startup checkbox controlled when isEnabled resolves undefined` FAILS, on the `not.toContain("changing a controlled input...")` assertion. All 11 pre-existing tests pass. If a different test fails, stop and report.

- [ ] **Step 4: Implement the guard**

In `src/views/SettingsView.tsx`, change:

```ts
        setLaunchOnStartup(await isEnabled());
```

to:

```ts
        setLaunchOnStartup(Boolean(await isEnabled()));
```

Change nothing else in the file.

- [ ] **Step 5: Run the file and confirm all tests pass**

```powershell
rtk npm run test:run -- src/views/SettingsView.test.tsx
```

Expected: PASS, 12 tests, and the stderr of the run no longer contains the text `changing a controlled input to be uncontrolled`.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/views/SettingsView.tsx src/views/SettingsView.test.tsx
rtk git commit -m "fix: keep startup checkbox controlled"
```

Expected: one commit containing exactly the two files above.

---

### Task 2: Remove the act(...) warning in CaptureApp.test.tsx

**Files:**
- Modify: `src/capture/CaptureApp.test.tsx`

**Interfaces:**
- Consumes: nothing new. Test-only change; `src/capture/CaptureApp.tsx` must not be modified.
- Produces: the test `does not save again while a save is pending` no longer prints a React `act(...)` warning.

- [ ] **Step 1: Locate the offending resolution**

Open `src/capture/CaptureApp.test.tsx`. In the test `it("does not save again while a save is pending", ...)` (around lines 91–113), find:

```ts
    // Resolve pending save
    resolveCreate!(41);
    await vi.waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
```

The `resolveCreate!(41)` call resolves the mocked repository promise outside `act`, so the resulting `setStatus("saved")` update triggers the warning.

- [ ] **Step 2: Add the act import**

Change the first import line of the file from:

```ts
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
```

to:

```ts
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
```

Decision logic: if `act` is already imported, keep the import as-is.

- [ ] **Step 3: Wrap the resolution in act**

Replace the block from Step 1 with:

```ts
    // Resolve pending save inside act so the resulting state update is flushed.
    await act(async () => {
      resolveCreate!(41);
    });
    await vi.waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
```

- [ ] **Step 4: Run the file and verify the warning is gone**

Run:

```powershell
rtk npm run test:run -- src/capture/CaptureApp.test.tsx
```

Expected: PASS, 5 tests. Inspect the command's stderr output: it must NOT contain the text `was not wrapped in act`. (The `Quick Capture save failed Error: db locked` stderr line from the error-path test is expected and fine.) If the warning persists, stop and report the full stderr.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/capture/CaptureApp.test.tsx
rtk git commit -m "test: flush pending capture save inside act"
```

---

### Task 3: Remove the act(...) warnings in ProjectDetail.test.tsx

**Files:**
- Modify: `src/components/projects/ProjectDetail.test.tsx`

**Interfaces:**
- Consumes: nothing new. Test-only change; `src/components/projects/ProjectDetail.tsx` must not be modified.
- Produces: no `ProjectDetail` test prints a React `act(...)` warning.

- [ ] **Step 1: Understand the cause**

`ProjectDetail` loads tasks on mount via the mocked `getTasksByProject` (which resolves `[]`). Every current test in `src/components/projects/ProjectDetail.test.tsx` is synchronous, so the state update from that resolved promise lands after the test body finishes — that is the `act(...)` warning.

- [ ] **Step 2: Add an async render helper**

Open `src/components/projects/ProjectDetail.test.tsx`. Change the first import line from:

```ts
import { render, screen, fireEvent } from "@testing-library/react";
```

to:

```ts
import { act, render, screen, fireEvent } from "@testing-library/react";
```

Then, directly below the `baseProps` definition, add:

```tsx
async function renderDetail(props = baseProps) {
  const view = render(<ProjectDetail {...props} />);
  // Flush the mount-time getTasksByProject/getAllBigGoals promises.
  await act(async () => {});
  return view;
}
```

- [ ] **Step 3: Use the helper in every test**

In each test in the file (there are 5), apply exactly this mechanical transformation:

1. Make the test callback `async`: change `it("...", () => {` to `it("...", async () => {`.
2. Replace the line `render(<ProjectDetail {...baseProps} />);` with `await renderDetail();`.

Example — the first test changes from:

```tsx
  it("invokes onEdit when Edit project is clicked", () => {
    render(<ProjectDetail {...baseProps} />);
    fireEvent.click(screen.getByRole("button", { name: /Edit project/i }));
    expect(baseProps.onEdit).toHaveBeenCalledTimes(1);
  });
```

to:

```tsx
  it("invokes onEdit when Edit project is clicked", async () => {
    await renderDetail();
    fireEvent.click(screen.getByRole("button", { name: /Edit project/i }));
    expect(baseProps.onEdit).toHaveBeenCalledTimes(1);
  });
```

Apply the same two edits to the remaining four tests. Do not change any assertion.

- [ ] **Step 4: Run the file and verify warnings are gone**

Run:

```powershell
rtk npm run test:run -- src/components/projects/ProjectDetail.test.tsx
```

Expected: PASS, 5 tests, and the command's stderr must NOT contain `was not wrapped in act`. If any warning remains, stop and report which test emitted it.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/projects/ProjectDetail.test.tsx
rtk git commit -m "test: flush project detail mount effects"
```

---

### Task 4: Verify Plan 2 as a whole

**Files:**
- No production changes expected.

- [ ] **Step 1: Run the full frontend suite and scan for the three warnings**

```powershell
rtk npm run test:run
```

Expected: all test files pass. Scan the run's stderr: it must contain none of these strings:

- `changing a controlled input to be uncontrolled`
- `An update to CaptureApp inside a test was not wrapped in act`
- `An update to ProjectDetail inside a test was not wrapped in act`

(Other stderr lines — intentional error-path logs like `Quick Capture save failed`, `Failed to apply saved capture hotkey`, and the jsdom `HTMLCanvasElement.prototype.getContext` message from ambience tests — are expected and fine.)

- [ ] **Step 2: Build**

```powershell
rtk npm run build
```

Expected: exit 0.

- [ ] **Step 3: Inspect scope**

```powershell
rtk git status --short
rtk git log --oneline -4
```

Expected: the three Plan 2 commits appear; only this plan's files changed. Pre-existing user modifications remain uncommitted and untouched.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.
