# Review-Fixes Plan 1 — Dialog Escape Containment and Focus Stability

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Escape reliably dismiss the shared confirmation dialog (today it re-opens the "Discard changes?" dialog instantly), and stop the dialog from leaking focus outside itself when its parent re-renders.

**Architecture:** Both defects live in one shared component, `src/components/ui/ConfirmDialog.tsx`. Fix 1: the dialog's Escape handler calls `preventDefault()` but not `stopPropagation()`, so the event bubbles to the document-level listener installed by `src/lib/useDiscardConfirmation.tsx`, which immediately re-opens the dialog. Fix 2: the dialog's focus-management effect depends on the `onCancel` prop, which callers pass as an inline arrow function; every parent re-render re-runs the effect and its cleanup restores focus outside the open dialog. Hold `onCancel` in a ref so the effect depends only on `open`.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library.

**Plan number:** Review-Fixes Plan 1 of 3. Each Review-Fixes plan is independent; they may run in any order, but run only one at a time.

## Global Constraints

- Work from `C:\Users\aesqu\projects\Life-tracker`. All commands run from this directory.
- Prefix every terminal command with `rtk` (e.g. `rtk npm run test:run -- <file>`). If `rtk` is unavailable, stop and report that the repository guardrail cannot be satisfied.
- The worktree may contain pre-existing user changes (e.g. `src/components/tasks/TagInput.tsx`, `src/components/tasks/TaskItem.test.tsx`). Never discard, reset, overwrite, stage, or commit files you did not change in this plan. Never use `git reset`, `git checkout --`, `git clean`, or `git add .`.
- If actual code differs from the "current code" snippets below, stop and report the mismatch. Do not improvise a different design.
- Do not change any user-visible copy, class names, or ARIA attributes other than those explicitly shown below.

---

### Task 1: Contain Escape inside ConfirmDialog

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`
- Modify: `src/lib/useDiscardConfirmation.test.tsx`

**Interfaces:**
- Consumes: `ConfirmDialog` props `{ open, title, message?, confirmLabel?, cancelLabel?, onConfirm, onCancel }` (unchanged).
- Produces: no API change. Behavior change only: a keydown event with `key === "Escape"` that reaches the dialog element no longer propagates to `document`-level listeners.

- [ ] **Step 1: Confirm the current defect location**

Open `src/components/ui/ConfirmDialog.tsx`. Inside the `useEffect`, find this exact block (currently around lines 47–52):

```ts
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }
```

If the block already contains `e.stopPropagation()`, stop and report that this task is already done.

- [ ] **Step 2: Write the failing unit test in ConfirmDialog.test.tsx**

Open `src/components/ui/ConfirmDialog.test.tsx`. It already imports from `@testing-library/react` and `vitest`; if any of `render`, `screen`, `fireEvent`, `vi`, `expect`, `it`, `describe` are missing from the imports, add them. Append this test inside the existing top-level `describe` block (or at the end of the file inside the last `describe`):

```tsx
  it("stops Escape from propagating to document listeners", () => {
    const onCancel = vi.fn();
    const documentListener = vi.fn();
    document.addEventListener("keydown", documentListener);
    try {
      render(
        <ConfirmDialog
          open
          title="Delete item?"
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );
      fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), {
        key: "Escape",
      });
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(documentListener).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", documentListener);
    }
  });
```

Note: the button name is `Cancel` because that is the component's default `cancelLabel`.

- [ ] **Step 3: Write the failing integration test in useDiscardConfirmation.test.tsx**

Open `src/lib/useDiscardConfirmation.test.tsx`. Append this test inside the existing `describe("useDiscardConfirmation", ...)` block, after the last existing test:

```tsx
  it("closes the dialog when Escape is pressed inside it and does not discard", () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={true} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("button", { name: "Keep editing" }), {
      key: "Escape",
    });

    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();
    expect(onDiscard).not.toHaveBeenCalled();
  });
```

- [ ] **Step 4: Run both test files and confirm the two new tests fail**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx src/lib/useDiscardConfirmation.test.tsx
```

Expected: exactly the two new tests FAIL. `stops Escape from propagating` fails because `documentListener` was called. `closes the dialog when Escape is pressed` fails because `Discard changes?` is still in the document (the document-level Escape listener re-opens it). All previously existing tests in both files must still pass. If a different test fails, stop and report.

- [ ] **Step 5: Implement the one-line fix**

In `src/components/ui/ConfirmDialog.tsx`, change the Escape branch from:

```ts
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }
```

to:

```ts
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
        return;
      }
```

Change nothing else in the file in this task.

- [ ] **Step 6: Run both test files and confirm everything passes**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx src/lib/useDiscardConfirmation.test.tsx
```

Expected: PASS — 15 tests in `ConfirmDialog.test.tsx` (14 existing + 1 new) and 5 tests in `useDiscardConfirmation.test.tsx` (4 existing + 1 new). If the pre-existing counts differ, that is fine as long as every test passes and both new tests ran.

- [ ] **Step 7: Commit**

```powershell
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx src/lib/useDiscardConfirmation.test.tsx
rtk git commit -m "fix: contain Escape inside confirm dialogs"
```

Expected: one commit containing exactly the three files above.

---

### Task 2: Stop focus escaping the dialog on parent re-renders

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`

**Interfaces:**
- Consumes: `ConfirmDialog` props (unchanged).
- Produces: no API change. Behavior change only: re-rendering an open dialog with a new `onCancel` function identity no longer re-runs the focus-management effect.

- [ ] **Step 1: Write the failing test**

Append to `src/components/ui/ConfirmDialog.test.tsx` (inside the same `describe` as Task 1's test). Ensure `waitFor` is imported from `@testing-library/react`; add it to the import list if missing.

```tsx
  it("keeps focus inside the dialog when the parent re-renders with a new onCancel", async () => {
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Delete item?"
        onConfirm={vi.fn()}
        onCancel={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );

    // New inline arrow = new function identity, like every real caller.
    rerender(
      <ConfirmDialog
        open
        title="Delete item?"
        onConfirm={vi.fn()}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });
```

- [ ] **Step 2: Run the file and confirm only the new test fails**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: only `keeps focus inside the dialog when the parent re-renders` FAILS (focus moved off the Cancel button because the effect cleanup restored focus to the previously focused element). Every other test passes. If a different test fails, stop and report.

- [ ] **Step 3: Hold onCancel in a ref**

In `src/components/ui/ConfirmDialog.tsx`, immediately after the line:

```ts
  const rafRef = useRef<number | null>(null);
```

add:

```ts
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
```

- [ ] **Step 4: Use the ref inside the keydown handler**

In the same file, inside `handleKeyDown`, change the Escape branch produced by Task 1 from:

```ts
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
        return;
      }
```

to:

```ts
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancelRef.current();
        return;
      }
```

- [ ] **Step 5: Narrow the effect dependency array**

Find the dependency array that closes the focus-management `useEffect`. It currently reads:

```ts
  }, [open, onCancel]);
```

Change it to:

```ts
  }, [open]);
```

Decision logic: if the array is already `[open]`, stop and report that this task is already done. If it contains dependencies other than `open` and `onCancel`, stop and report the mismatch.

- [ ] **Step 6: Run the full dialog and discard test files**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx src/lib/useDiscardConfirmation.test.tsx
```

Expected: PASS, all tests, including both tests added in Task 1 and the new focus test.

- [ ] **Step 7: Commit**

```powershell
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git commit -m "fix: keep dialog focus stable across re-renders"
```

Expected: one commit containing exactly the two files above.

---

### Task 3: Verify Plan 1 as a whole

**Files:**
- No production changes expected.

- [ ] **Step 1: Run the full frontend suite**

```powershell
rtk npm run test:run
```

Expected: all test files pass. The total test count is 273 plus the 3 tests added by this plan (276), unless other plans have already run.

- [ ] **Step 2: Run the static checks and build**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run build
```

Expected: all three exit 0.

- [ ] **Step 3: Inspect scope**

```powershell
rtk git status --short
rtk git log --oneline -3
```

Expected: the two Plan 1 commits appear; no files outside this plan's lists were changed. Pre-existing user modifications (`src/components/tasks/TagInput.tsx`, `src/components/tasks/TaskItem.test.tsx`) remain uncommitted and untouched. If anything else changed, stop and report.

## Handoff

After this plan is saved, offer these execution choices:

1. **Subagent-driven in this task:** execute each task with a fresh implementation subagent and review after every commit.
2. **Separate execution task:** open a new task in `C:\Users\aesqu\projects\Life-tracker` and use `superpowers:executing-plans` with this file.
