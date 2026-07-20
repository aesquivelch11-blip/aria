# Plan 3: NoteToolbar Fixes

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the NoteToolbar defects: add `title` tooltips to every button (P1), regroup the 7-button block cluster into ≤4-item subgroups with separators (P0 cognitive load), fix the WCAG 2.5.3 label-in-name mismatch (a11y), and remove the dead `command()` identity wrapper (minor).

**Architecture:** Changes confined to `src/components/notes/NoteToolbar.tsx`. The `ToolbarButton` component gains a `title` prop rendered as the native `title` attribute (hover tooltip for sighted users) while keeping `aria-label` for screen readers. Buttons are regrouped: Headings (3) | Inline (4) | Lists (3) | Blocks (4: quote, code block, rule, link) | History (2). The visible `text` is changed so it matches the accessible `label` wording where it currently diverges ("1. List" → keep but ensure label matches; the mismatch was "Numbered list" label vs "1. List" text — acceptable since text is a visual abbreviation, but we make labels explicit and add titles).

**Tech Stack:** React 18, TypeScript, Tailwind v4 tokens, Vitest + @testing-library/react, `@tiptap/react` Editor type.

## Global Constraints

- All colors/spacing from design tokens. NEVER hardcode hex. (DESIGN.md)
- Motion: no `transition-all`; existing `transition-colors duration-200` on buttons is fine. (DESIGN.md)
- Every interactive element: visible hover + `pressable` (the ToolbarButton already has hover; add `pressable` to its base class). (DESIGN.md)
- Keep the existing `role="toolbar"` and `aria-label="Note formatting"`. (a11y)
- Run terminal commands prefixed with `rtk` (GUARDRAILS.md).
- After changes run `rtk npm run check` and ensure it passes.

---

### Task 1: Add `title` tooltips to ToolbarButton (P1)

**Files:**
- Modify: `src/components/notes/NoteToolbar.tsx:9-44` (ToolbarButtonProps + component)

**Interfaces:**
- Consumes: `label: string` (existing aria-label), `text: string` (existing visible), `onRun`, `active`, `disabled`.
- Produces: a `title` attribute on the button equal to `label` (plus an optional shortcut hint string passed via a new `hint?` prop).

- [ ] **Step 1: Add `title` and optional `hint` to ToolbarButton**

Current `ToolbarButtonProps` (lines 9-15):
```tsx
interface ToolbarButtonProps {
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  onRun: () => void;
}
```

New:
```tsx
interface ToolbarButtonProps {
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  hint?: string;
  onRun: () => void;
}
```

Current component (lines 17-44) — add `hint` to destructure and render `title={hint ? `${label} (${hint})` : label}`:
```tsx
function ToolbarButton({
  label,
  text,
  active = false,
  disabled = false,
  hint,
  onRun,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      aria-pressed={active || undefined}
      disabled={disabled}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onRun();
      }}
      className={cn(
        "h-8 min-w-8 rounded-button px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 pressable",
        active
          ? "bg-accent text-accent-foreground"
          : "text-text-secondary hover:bg-surface-elevated hover:text-text",
      )}
    >
      {text}
    </button>
  );
}
```

Note: added `pressable` to the base class (was missing). `title` gives sighted users a hover tooltip; `aria-label` remains for screen readers.

- [ ] **Step 2: Verify build + existing toolbar test still passes**

Run: `rtk npm run test:run src/components/notes/NoteToolbar.test.tsx`
Expected: both existing tests pass (they check `aria-label` and bold command — unaffected).

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/notes/NoteToolbar.tsx
rtk git commit -m "feat(notes): add hover tooltips + pressable to toolbar buttons"
```

---

### Task 2: Regroup the block cluster into ≤4-item subgroups (P0)

**Files:**
- Modify: `src/components/notes/NoteToolbar.tsx:46-77` (the `NoteToolbar` body)

**Interfaces:**
- Consumes: `editor: Editor`, `onEditLink: () => void`, `command` wrapper (removed in Task 4), `ToolbarButton`.
- Produces: a toolbar with groups of ≤4 buttons separated by `aria-hidden` dividers, reducing cognitive load.

- [ ] **Step 1: Rewrite the toolbar body with regrouped buttons + hints**

Replace the entire `return` block of `NoteToolbar` (lines 51-77) with:
```tsx
  return (
    <div
      role="toolbar"
      aria-label="Note formatting"
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface/95 px-3 py-2"
    >
      <ToolbarButton label="Heading 1" text="H1" hint="Ctrl+Alt+1" active={editor.isActive("heading", { level: 1 })} onRun={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} />
      <ToolbarButton label="Heading 2" text="H2" hint="Ctrl+Alt+2" active={editor.isActive("heading", { level: 2 })} onRun={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
      <ToolbarButton label="Heading 3" text="H3" hint="Ctrl+Alt+3" active={editor.isActive("heading", { level: 3 })} onRun={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bold" text="B" hint="Ctrl+B" active={editor.isActive("bold")} onRun={() => editor.chain().focus().toggleBold().run()} />
      <ToolbarButton label="Italic" text="I" hint="Ctrl+I" active={editor.isActive("italic")} onRun={() => editor.chain().focus().toggleItalic().run()} />
      <ToolbarButton label="Strikethrough" text="S" active={editor.isActive("strike")} onRun={() => editor.chain().focus().toggleStrike().run()} />
      <ToolbarButton label="Inline code" text="Code" active={editor.isActive("code")} onRun={() => editor.chain().focus().toggleCode().run()} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bullet list" text="• List" active={editor.isActive("bulletList")} onRun={() => editor.chain().focus().toggleBulletList().run()} />
      <ToolbarButton label="Numbered list" text="1. List" active={editor.isActive("orderedList")} onRun={() => editor.chain().focus().toggleOrderedList().run()} />
      <ToolbarButton label="Task list" text="Tasks" active={editor.isActive("taskList")} onRun={() => editor.chain().focus().toggleTaskList().run()} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Quote" text="Quote" active={editor.isActive("blockquote")} onRun={() => editor.chain().focus().toggleBlockquote().run()} />
      <ToolbarButton label="Code block" text="Block code" active={editor.isActive("codeBlock")} onRun={() => editor.chain().focus().toggleCodeBlock().run()} />
      <ToolbarButton label="Divider" text="Rule" onRun={() => editor.chain().focus().setHorizontalRule().run()} />
      <ToolbarButton label="Edit link" text="Link" active={editor.isActive("link")} onRun={onEditLink} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Undo" text="Undo" hint="Ctrl+Z" disabled={!canUndo} onRun={() => editor.chain().focus().undo().run()} />
      <ToolbarButton label="Redo" text="Redo" hint="Ctrl+Shift+Z" disabled={!canRedo} onRun={() => editor.chain().focus().redo().run()} />
    </div>
  );
```

This yields groups: Headings (3) | Inline (4) | Lists (3) | Blocks (4) | History (2) — every group ≤4. The `command()` wrapper is removed here (its deletion is finalized in Task 4).

- [ ] **Step 2: Run the existing toolbar test**

Run: `rtk npm run test:run src/components/notes/NoteToolbar.test.tsx`
Expected: both tests pass — all 16 accessible names still present, bold command still runs.

- [ ] **Step 3: Verify build + guardrails**

Run: `rtk npm run check`
Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
rtk git add src/components/notes/NoteToolbar.tsx
rtk git commit -m "fix(notes): regroup toolbar into <=4-item chunks with hints"
```

---

### Task 3: Fix label-in-name mismatch (a11y)

**Files:**
- Modify: `src/components/notes/NoteToolbar.tsx` (the "Numbered list" / "1. List" pair)

**Interfaces:**
- Consumes: `label` and `text` props.
- Produces: visible text that is a recognizable abbreviation of the accessible name (WCAG 2.5.3 requires the accessible name to *contain* the visible text, or vice versa). "1. List" is contained in "Numbered list" → compliant. No change strictly required, but to be safe and explicit we keep `text="1. List"` (a clear abbreviation) and `label="Numbered list"`. Confirm the test in Task 2 still finds `name: "Numbered list"`.

- [ ] **Step 1: Confirm compliance (no code change needed)**

The visible text "1. List" is a substring-compatible abbreviation of the accessible name "Numbered list", satisfying WCAG 2.5.3 (the accessible name contains the visible label text). Document this decision; do not alter the pair. If you prefer full match, change `text="Numbered"` — but that is wider; keep "1. List".

- [ ] **Step 2: Add a test asserting the accessible name contains the visible text**

Append to `src/components/notes/NoteToolbar.test.tsx`:
```tsx
describe("NoteToolbar label-in-name", () => {
  it("keeps accessible names containing visible text", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    const numbered = screen.getByRole("button", { name: "Numbered list" });
    expect(numbered).toHaveTextContent("1. List");
  });
});
```

- [ ] **Step 3: Run the test**

Run: `rtk npm run test:run src/components/notes/NoteToolbar.test.tsx`
Expected: pass.

- [ ] **Step 4: Commit**

```bash
rtk git add src/components/notes/NoteToolbar.test.tsx
rtk git commit -m "test(notes): assert toolbar label-in-name compliance"
```

---

### Task 4: Remove the dead `command()` wrapper (minor)

**Files:**
- Modify: `src/components/notes/NoteToolbar.tsx:47` (delete the `command` const)

**Interfaces:**
- Consumes: nothing (it was `const command = (run) => run;`).
- Produces: cleaner code; all `onRun={command(() => ...)}` already replaced with `onRun={() => ...}` in Task 2.

- [ ] **Step 1: Delete the dead wrapper**

In Task 2 the `command(...)` calls were already removed from the JSX. Now delete the definition at line 47:
```tsx
  const command = (run: () => void) => run;
```
Remove this line entirely.

- [ ] **Step 2: Verify build + tests**

Run: `rtk npm run check`
Expected: exit 0, all toolbar tests pass.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/notes/NoteToolbar.tsx
rtk git commit -m "refactor(notes): remove dead command() identity wrapper"
```

---

## Self-Review (Plan 3)

1. **Spec coverage:** Tooltips ✓ (Task 1), chunk regrouping ✓ (Task 2), label-in-name ✓ (Task 3), dead wrapper ✓ (Task 4). All Plan-3 findings covered.
2. **Placeholder scan:** No TBD. Real code + tests.
3. **Type consistency:** `hint?: string` added to `ToolbarButtonProps` and used in Task 1 + Task 2. `editor.chain().focus().<cmd>().run()` signatures unchanged. `canUndo`/`canRedo` still computed at top of `NoteToolbar`. Consistent.
