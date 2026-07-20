# Notes Plan 5 — Delete-Dialog Polish & Final Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the confirm dialog (used by the note-delete flow) the visual weight its stakes deserve and align it to the design system's shadow token, then run a whole-series verification pass so all five Notes plans compose cleanly.

**Architecture:** `ConfirmDialog` is the shared modal behind note deletion. Its focus management is excellent and must not change. Only three visual details are wrong per the critique: the title is `text-base font-medium` (too light for a destructive warning), it uses a bespoke arbitrary shadow instead of the design system's `shadow-lift` token, and the scrim (`bg-bg/40`) is faint. This is a **shared** component, so the change improves every confirm dialog in the app — acceptable and beneficial while Aria is being polished surface by surface.

**Tech Stack:** React 18 + TypeScript, Tailwind CSS v4, Vitest 2 + Testing Library (jsdom).

**Prerequisite:** Run this plan last, after Notes Plans 1–4 are merged.

## Global Constraints

Identical to Notes Plan 1's "Global Constraints" — npm, `npx vitest run <path>`, `npm run check` before the final commit, defined color tokens only, `desk:` not `lg:`, Conventional Commit messages, no `git push`. Assume them here.

Additional:
- `shadow-lift` is the **only** sanctioned drop shadow (`DESIGN.md` → "Depth"). Do not introduce `shadow-lg`, `hover:shadow-lg` (banned by `check:ui-patterns`), or new arbitrary `shadow-[…]` values.
- Do not touch `ConfirmDialog`'s focus logic (the `useEffect`, `FOCUSABLE_SELECTOR`, `prevFocusRef`, key handling). Only the three visual classes named below change.

---

### Task 1: Give the confirm dialog destructive weight and the shadow-lift token

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Create: `src/components/ui/ConfirmDialog.test.tsx`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `ConfirmDialog` — same props and behavior. The title is `text-lg font-semibold`; the dialog card uses `shadow-lift`; the scrim is `bg-bg/60`.

- [ ] **Step 1: Write the failing test**

Create `src/components/ui/ConfirmDialog.test.tsx` with exactly:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it("renders the title with destructive weight", () => {
    render(
      <ConfirmDialog
        open
        title="Delete this note?"
        message="This cannot be undone."
        confirmLabel="Delete note permanently"
        cancelLabel="Keep note"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const title = screen.getByRole("heading", { name: "Delete this note?" });
    expect(title).toHaveClass("text-lg", "font-semibold");
  });

  it("uses the design-system shadow-lift on the dialog card", () => {
    render(
      <ConfirmDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByRole("dialog")).toHaveClass("shadow-lift");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/ui/ConfirmDialog.test.tsx`
Expected: FAIL — the title is currently `text-base font-medium`, and the dialog card uses `shadow-[0_20px_60px_var(--shadow-ambient)]`, not `shadow-lift`.

- [ ] **Step 3: Apply the three visual changes**

In `src/components/ui/ConfirmDialog.tsx`:

3a. The scrim. Replace:

```tsx
      className="motion-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-bg/40"
```

with:

```tsx
      className="motion-overlay-enter fixed inset-0 z-50 flex items-center justify-center bg-bg/60"
```

3b. The dialog card shadow. Replace:

```tsx
        className="motion-dialog-enter rounded-card border border-border bg-surface p-6 shadow-[0_20px_60px_var(--shadow-ambient)]"
```

with:

```tsx
        className="motion-dialog-enter rounded-card border border-border bg-surface p-6 shadow-lift"
```

3c. The title weight. Replace:

```tsx
        <h2
          id={titleId}
          className="mb-2 text-base font-medium text-text"
        >
```

with:

```tsx
        <h2
          id={titleId}
          className="mb-2 text-lg font-semibold text-text"
        >
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/ui/ConfirmDialog.test.tsx`
Expected: PASS.

- [ ] **Step 5: Confirm the delete flow still behaves**

Run: `npx vitest run src/views/NotesView.test.tsx -t "deletion"`
Expected: PASS — the real `ConfirmDialog` renders inside these tests; confirm/keep/failed-delete behavior is unaffected by the visual change.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
git commit -m "fix(ui): give the confirm dialog destructive weight and the shadow-lift token"
```

---

### Task 2: Whole-series verification gate

**Files:** none modified. This task only runs checks and records results.

- [ ] **Step 1: Run the full quality gate**

Run: `npm run check`
Expected: PASS — `tsc && vite build`, `check:contrast`, `check:ui-patterns`, `check:motion`, and `test:run` all green. If anything fails, fix it in the plan that owns the failing file before proceeding.

- [ ] **Step 2: Confirm no stray breakpoint or side-stripe regressions**

Run these greps; each must return **no** results:

```bash
grep -n "lg:" src/views/NotesView.tsx
grep -n "border-l" src/components/notes/NoteListItem.tsx
```

Expected: both empty (Plan 1 removed `lg:` from NotesView; Plan 3 removed the side-stripe).

- [ ] **Step 3: Manual browser regression (optional, requires browser tooling)**

If a browser is available, run `npm run dev`, load `http://localhost:1420`, paste the shim from Plan 1 Appendix A, click **Notes**, and confirm the full slate:

1. Open a note → the note list stays visible on the left (not a gray void), New-note `+` is inside the panel and clickable. *(Plans 1, 3)*
2. Open the "Weekly review" seeded note → the `- [ ]` / `- [x]` items render as real checkboxes; toggle one, switch notes and back → the checked state persists. *(Plan 1)*
3. Type one character into a freshly opened note → `Saving…` then `Saved` appears, and the title does not visibly shift. Switch to another note → it does not read "Saved". *(Plans 1, 2)*
4. Tab into the toolbar → focus lands once; Arrow keys move across buttons; Enter activates. At 800px width the toolbar wraps without orphaning a button. *(Plan 4)*
5. Click **Link** → the editor bar appears directly under the toolbar; **Set** is disabled until a URL is typed. *(Plan 4)*
6. Delete a note → the dialog title reads with clear weight and the scrim clearly separates it; **Keep note** / **Delete note permanently** both work; Esc cancels. *(Plan 5)*

- [ ] **Step 4: Re-score (optional, recommended)**

Re-run the Notes critique to measure the improvement: `$impeccable critique src/views/NotesView.tsx`. The prior baseline is 22/40 with 3 P0s; after Plans 1–5 the P0s and both P1s are resolved.

---

## Deliberately not doing (considered across Notes Plans 1–5)

These were evaluated and intentionally left out; each has a clear reason and a re-open trigger.

- **Exit animations for the delete dialog and link form.** Adding out-transitions requires a mount-during-exit lifecycle (delay unmount by the animation duration, keep focus management inert while closing). `ConfirmDialog`'s focus trap/restore is a noted strength; the reward (a 120ms fade on close) does not justify the regression risk on a praised component. Re-open if a dedicated, tested exit-transition primitive is added to the design system.
- **Animating task checkboxes with `motion-task-check-enter` / `-ripple`.** These classes exist but the checkbox DOM is owned by Tiptap's TaskItem node; wiring the animation cleanly needs a custom node view — too invasive for the payoff. Re-open if a custom TaskItem node view is introduced for other reasons.
- **A glow-pulse on save.** `motion-glow-pulse` renders a box-shadow ring; on a small status label it reads as odd, not delightful. The reserved-width fix (Plan 2) already removes the jiggle that made the indicator feel cheap.
- **`motion-view-enter` on the empty state.** `DESIGN.md` reserves `motion-view-enter` for full swaps *outside* `src/views/`; using it inside `NotesView` would breach that intent for a marginal gain.
- **Adopting `PageContainer` / `PageHeader` in `NotesView`.** Those wrap standard scroll pages with `space-y-6`; the Notes screen is a full-height two-pane split with its own `max-w-7xl` and no page-level title. Forcing them would fight the layout. The concrete conformance wins (the `desk:` breakpoint and the `text-lg` panel heading) were taken in Plans 1 and 3 instead.
- **Aligning the title row and prose left edges via `--editor-measure`.** A ~12px cosmetic offset between two differently-padded containers; low value, finicky, and easy to re-break. Skip unless a visible-alignment complaint arises.
- **Removing the unused `delayMs = 1000` default in `noteAutosave.ts`.** Dead default (the call site passes `700`); changing it is churn on a well-tested file (YAGNI).

## Self-Review checklist

- [ ] Dialog title is `text-lg font-semibold`, card uses `shadow-lift`, scrim is `bg-bg/60`; focus logic untouched.
- [ ] `ConfirmDialog.test.tsx` passes; NotesView deletion tests pass.
- [ ] `npm run check` passes with all five plans merged.
- [ ] Both regression greps (Step 2) return empty.
