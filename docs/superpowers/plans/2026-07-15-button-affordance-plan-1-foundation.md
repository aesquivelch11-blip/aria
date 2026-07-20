# Plan 1: Button Affordance Foundation Primitives

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Plan ID:** Plan 1 of 3 (in the Button Affordance Hardening series). Plans 2 and 3 depend on this plan being completed first.

**Goal:** Create three reusable primitives (a `danger` Button variant, an `IconButton`, a `useEscapeKey` hook, and a `ConfirmDialog`) that fix the accessibility/consistency gaps identified in the audit, and that Plans 2 and 3 will consume.

**Architecture:**
- The existing `Button` component gets a new `danger` variant using the already-defined `--color-danger` token.
- `IconButton` is a new quiet icon-only button with a *required* `label` prop (mapped to `aria-label`), matching focus ring, and `pressable` micro-interaction. It is a separate component from `Button` because it has fundamentally different visual semantics (icon-only, no text, different sizing).
- `ConfirmDialog` is a controlled dialog using the same accessibility pattern as the existing `SearchPalette` (`role="dialog"`, `aria-modal="true"`, Esc-to-cancel, backdrop click cancel).
- `useEscapeKey` is a minimal hook that fires a callback on `Escape`, skipping when the user is typing in an input/textarea/select.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4 (existing tokens `--color-danger`, `--shadow-ambient`, `.pressable`), Vitest, `@testing-library/react`.

**Project context (for the executing model):**
- All commands must be prefixed with `rtk` (e.g., `rtk npm run build`, `rtk npx vitest run`).
- Tests are co-located with components (e.g., `Button.test.tsx` lives next to `Button.tsx`).
- The existing test pattern uses `import { render, screen } from "@testing-library/react"` and `import { describe, expect, it } from "vitest"`.
- Tailwind classes are checked in tests via `expect(el).toHaveClass(...)`.
- `src/components/ui/Button.tsx` already exports a `Button` with `variant: "primary" | "secondary" | "ghost"` and a `trailingIcon` prop.

---

## File Structure

| Action | Path | Responsibility |
|---|---|---|
| Modify | `src/components/ui/Button.tsx` | Add `danger` variant. |
| Modify | `src/components/ui/Button.test.tsx` | Add test for `danger` variant. |
| Create | `src/components/ui/IconButton.tsx` | Quiet icon-only button with required `label`. |
| Create | `src/components/ui/IconButton.test.tsx` | Tests for `IconButton`. |
| Create | `src/lib/useEscapeKey.ts` | `useEscapeKey(onEscape)` hook. |
| Create | `src/lib/useEscapeKey.test.tsx` | Tests for `useEscapeKey`. |
| Create | `src/components/ui/ConfirmDialog.tsx` | Calm confirm dialog. |
| Create | `src/components/ui/ConfirmDialog.test.tsx` | Tests for `ConfirmDialog`. |

---

### Task 1: Add `danger` variant to `Button`

**Files:**
- Modify: `src/components/ui/Button.tsx` (line 12-16 — the `variants` object)
- Modify: `src/components/ui/Button.test.tsx` (add a new `it` block)

- [ ] **Step 1: Read the current files**

Read `src/components/ui/Button.tsx` and `src/components/ui/Button.test.tsx` in full so you understand the existing `variants` object pattern and the test style.

- [ ] **Step 2: Add the failing test**

Append the following `it` block inside the existing `describe("Button", ...)` block in `src/components/ui/Button.test.tsx`:

```tsx
  it("applies danger classes for the danger variant", () => {
    render(<Button variant="danger">Delete</Button>);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toHaveClass("bg-danger", "text-accent-foreground");
  });
```

- [ ] **Step 3: Run the test, expect failure**

Run:
```
rtk npx vitest run src/components/ui/Button.test.tsx
```
Expected: FAIL — the test will fail because `variant="danger"` is not a valid `ButtonVariant` (TypeScript error) and/or because `bg-danger` / `text-accent-foreground` classes are not present.

- [ ] **Step 4: Update the Button type and variants object**

In `src/components/ui/Button.tsx`, make these two changes:

**Change A** — update the `ButtonVariant` type (line 3). Replace:
```tsx
type ButtonVariant = "primary" | "secondary" | "ghost";
```
with:
```tsx
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
```

**Change B** — add the `danger` entry to the `variants` object (after line 15). Replace the entire `variants` block:
```tsx
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-accent-foreground hover:bg-accent-hover shadow-[0_2px_12px_var(--shadow-ambient)]",
    secondary: "bg-surface-elevated text-text border border-border hover:bg-surface",
    ghost: "text-text-secondary hover:text-text hover:bg-surface-elevated",
  };
```
with:
```tsx
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-accent-foreground hover:bg-accent-hover shadow-[0_2px_12px_var(--shadow-ambient)]",
    secondary: "bg-surface-elevated text-text border border-border hover:bg-surface",
    ghost: "text-text-secondary hover:text-text hover:bg-surface-elevated",
    danger: "bg-danger text-accent-foreground hover:opacity-90",
  };
```

- [ ] **Step 5: Run the test, expect pass**

Run:
```
rtk npx vitest run src/components/ui/Button.test.tsx
```
Expected: All tests in `Button.test.tsx` PASS.

- [ ] **Step 6: Commit**

```
rtk git add src/components/ui/Button.tsx src/components/ui/Button.test.tsx
rtk git commit -m "feat(button): add danger variant for destructive actions"
```

---

### Task 2: Create `IconButton`

**Files:**
- Create: `src/components/ui/IconButton.tsx`
- Create: `src/components/ui/IconButton.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/components/ui/IconButton.test.tsx` with this content:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

const icon = <span data-testid="icon">X</span>;

describe("IconButton", () => {
  it("renders a button with an aria-label matching the label prop", () => {
    render(<IconButton label="Close dialog" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close dialog" });
    expect(btn).toBeInTheDocument();
  });

  it("renders the provided icon inside the button", () => {
    render(<IconButton label="Close" icon={icon} />);
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("applies ghost variant classes by default", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("text-text-tertiary", "hover:text-text");
    expect(btn).not.toHaveClass("hover:text-danger");
  });

  it("applies danger variant classes when variant='danger'", () => {
    render(<IconButton label="Delete" icon={icon} variant="danger" />);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toHaveClass("text-text-tertiary", "hover:text-danger");
  });

  it("applies the medium size by default", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("h-9", "w-9");
  });

  it("applies the small size when size='sm'", () => {
    render(<IconButton label="Close" icon={icon} size="sm" />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("h-8", "w-8");
  });

  it("forwards onClick to the button", () => {
    const handleClick = vi.fn();
    render(<IconButton label="Close" icon={icon} onClick={handleClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("always renders with type='button'", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveAttribute("type", "button");
  });
});
```

- [ ] **Step 2: Run the tests, expect failure**

Run:
```
rtk npx vitest run src/components/ui/IconButton.test.tsx
```
Expected: FAIL — module `./IconButton` cannot be resolved.

- [ ] **Step 3: Implement `IconButton`**

Create `src/components/ui/IconButton.tsx` with this content:

```tsx
import { cn } from "../../lib/utils";

type IconButtonVariant = "ghost" | "danger";
type IconButtonSize = "sm" | "md";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: React.ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}

export function IconButton({
  label,
  icon,
  variant = "ghost",
  size = "md",
  className,
  ...props
}: IconButtonProps) {
  const base =
    "inline-flex items-center justify-center rounded-button transition-colors duration-200 pressable focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface";
  const variants: Record<IconButtonVariant, string> = {
    ghost: "text-text-tertiary hover:text-text",
    danger: "text-text-tertiary hover:text-danger hover:bg-danger/10",
  };
  const sizes: Record<IconButtonSize, string> = {
    sm: "h-8 w-8",
    md: "h-9 w-9",
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {icon}
    </button>
  );
}
```

- [ ] **Step 4: Run the tests, expect pass**

Run:
```
rtk npx vitest run src/components/ui/IconButton.test.tsx
```
Expected: All 8 tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/components/ui/IconButton.tsx src/components/ui/IconButton.test.tsx
rtk git commit -m "feat(ui): add IconButton with required label and focus ring"
```

---

### Task 3: Create `useEscapeKey` hook

**Files:**
- Create: `src/lib/useEscapeKey.ts`
- Create: `src/lib/useEscapeKey.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/useEscapeKey.test.tsx` with this content:

```tsx
import { renderHook, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEscapeKey } from "./useEscapeKey";

describe("useEscapeKey", () => {
  it("calls onEscape when Escape is pressed", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("does not call onEscape for other keys", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    fireEvent.keyDown(document, { key: "Enter" });
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.keyDown(document, { key: "Tab" });
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("does not call onEscape when focus is inside an input", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it("does not call onEscape when focus is inside a textarea", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    textarea.focus();
    fireEvent.keyDown(textarea, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(textarea);
  });

  it("does not call onEscape when focus is inside a select", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const select = document.createElement("select");
    document.body.appendChild(select);
    select.focus();
    fireEvent.keyDown(select, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(select);
  });

  it("removes the listener on unmount", () => {
    const onEscape = vi.fn();
    const { unmount } = renderHook(() => useEscapeKey(onEscape));
    unmount();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests, expect failure**

Run:
```
rtk npx vitest run src/lib/useEscapeKey.test.tsx
```
Expected: FAIL — module `./useEscapeKey` cannot be resolved.

- [ ] **Step 3: Implement `useEscapeKey`**

Create `src/lib/useEscapeKey.ts` with this content:

```ts
import { useEffect } from "react";

export function useEscapeKey(onEscape: () => void): void {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      onEscape();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onEscape]);
}
```

- [ ] **Step 4: Run the tests, expect pass**

Run:
```
rtk npx vitest run src/lib/useEscapeKey.test.tsx
```
Expected: All 6 tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/lib/useEscapeKey.ts src/lib/useEscapeKey.test.tsx
rtk git commit -m "feat(lib): add useEscapeKey hook (skips when typing in inputs)"
```

---

### Task 4: Create `ConfirmDialog`

**Files:**
- Create: `src/components/ui/ConfirmDialog.tsx`
- Create: `src/components/ui/ConfirmDialog.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/components/ui/ConfirmDialog.test.tsx` with this content:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it("renders nothing when open is false", () => {
    const { container } = render(
      <ConfirmDialog
        open={false}
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders the title and message when open is true", () => {
    render(
      <ConfirmDialog
        open
        title="Delete this item?"
        message="This action cannot be undone."
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByText("Delete this item?")).toBeInTheDocument();
    expect(
      screen.getByText("This action cannot be undone.")
    ).toBeInTheDocument();
  });

  it("has role='dialog' and aria-modal='true'", () => {
    render(
      <ConfirmDialog
        open
        title="Confirm"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("uses default labels 'Delete' and 'Cancel'", () => {
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("uses custom labels when provided", () => {
    render(
      <ConfirmDialog
        open
        title="Confirm?"
        confirmLabel="Yes, remove"
        cancelLabel="Nevermind"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Nevermind" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Yes, remove" })
    ).toBeInTheDocument();
  });

  it("calls onConfirm when the confirm button is clicked", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when the cancel button is clicked", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when Escape is pressed", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("renders the confirm button with danger styling", () => {
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const confirmBtn = screen.getByRole("button", { name: "Delete" });
    expect(confirmBtn).toHaveClass("bg-danger");
  });
});
```

- [ ] **Step 2: Run the tests, expect failure**

Run:
```
rtk npx vitest run src/components/ui/ConfirmDialog.test.tsx
```
Expected: FAIL — module `./ConfirmDialog` cannot be resolved.

- [ ] **Step 3: Implement `ConfirmDialog`**

Create `src/components/ui/ConfirmDialog.tsx` with this content:

```tsx
import { useEffect } from "react";
import { Button } from "./Button";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/40"
      onMouseDown={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="rounded-card border border-border bg-surface p-6 shadow-[0_20px_60px_var(--shadow-ambient)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2
          id="confirm-title"
          className="mb-2 text-base font-medium text-text"
        >
          {title}
        </h2>
        {message && (
          <p className="mb-4 text-sm text-text-secondary">{message}</p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the tests, expect pass**

Run:
```
rtk npx vitest run src/components/ui/ConfirmDialog.test.tsx
```
Expected: All 9 tests PASS.

- [ ] **Step 5: Commit**

```
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git commit -m "feat(ui): add ConfirmDialog with Esc/backdrop cancel and danger confirm"
```

---

### Task 5: Final verification for Plan 1

- [ ] **Step 1: Run all tests**

Run:
```
rtk npm run test:run
```
Expected: All tests pass. The total count will be higher than before (new tests from Tasks 1-4). If any test fails, inspect the failure, fix it, and re-run.

- [ ] **Step 2: Run the production build**

Run:
```
rtk npm run build
```
Expected: Build succeeds. The pre-existing warnings (dynamic `googleAuth` import, chunk size >500kB, `jsdom` canvas mock stderr) are unrelated to this plan — ignore them.

- [ ] **Step 3: Commit any fixups**

If Step 1 or Step 2 required any fix, commit them:
```
rtk git add -A
rtk git commit -m "fix(button-affordance-plan-1): address verification issues"
```
If no fixups were needed, skip this step.

**Plan 1 is complete.** Proceed to Plan 2 (`2026-07-15-button-affordance-plan-2-close-pattern.md`).
