# Notes Plan 4 — Toolbar Accessibility & Link Affordance (P1/P2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the note editor's formatting toolbar keyboard-friendly and stop it wrapping badly at the default window size, and move the link editor next to its trigger so it stops appearing ~900px away.

**Architecture:** `NoteToolbar` renders 16 buttons as one flat `flex flex-wrap` row: every enabled button is a tab stop (~18 Tabs to reach the note body), keyboard users can't activate the buttons (they only handle `onMouseDown`), and at 1200px "Redo" orphans onto a second line. The fix groups the buttons into wrap-as-a-unit clusters and applies the ARIA toolbar roving-tabindex pattern with real keyboard activation. Separately, `NoteEditor`'s link form is absolutely positioned to the toolbar's far-left (`absolute left-3 top-full`) while the Link button is on the right; the fix renders it as an in-flow bar directly under the toolbar and disables **Set** until a URL is typed.

**Tech Stack:** React 18 + TypeScript, Tiptap 3, Tailwind CSS v4, Vitest 2 + Testing Library (jsdom).

**Prerequisite:** Notes Plan 1 must be merged first — it created `src/components/notes/NoteEditor.test.tsx` and configured the editor extensions, which this plan builds on.

## Global Constraints

Identical to Notes Plan 1's "Global Constraints" — npm, `npx vitest run <path>`, `npm run check` before the final commit, defined color tokens only, `desk:` not `lg:`, Conventional Commit messages, no `git push`. Assume them here.

Additional:
- **Label-in-name (WCAG 2.5.3):** a control's accessible name must contain its visible text. This plan renames the rule button's label from `"Divider"` (visible text "Rule") to `"Horizontal rule"` and shortens the code-block button's visible text from `"Block code"` to `"Block"` (label stays `"Code block"`, which contains "Block").
- Toolbar buttons keep `onMouseDown` + `preventDefault` for mouse activation (so clicking a button does not steal the editor's text selection). Keyboard activation is added via `onKeyDown` (Enter/Space). Do **not** add `onClick` — it would double-fire with `onMouseDown`.

---

### Task 1: Roving-tabindex toolbar with grouped wrapping and keyboard activation

**Files:**
- Modify: `src/components/notes/NoteToolbar.tsx`
- Test: `src/components/notes/NoteToolbar.test.tsx`

**Interfaces:**
- Consumes: a Tiptap `Editor` and an `onEditLink: () => void` callback (unchanged props).
- Produces: `NoteToolbar` — same 16 commands, but only one button (`Heading 1`) is in the tab order; Arrow/Home/End move focus among enabled buttons; Enter/Space activate. The rule button's accessible name is `"Horizontal rule"`; the code-block button's visible text is `"Block"` (accessible name unchanged: `"Code block"`).

- [ ] **Step 1: Update and extend the tests**

Open `src/components/notes/NoteToolbar.test.tsx`.

1a. In the first test (`renders every approved formatting command with an accessible name`), in the array of names, replace the string `"Divider"` with `"Horizontal rule"`. Leave every other name as-is.

1b. Add these two new `describe` blocks at the **end** of the file:

```tsx
describe("NoteToolbar keyboard access", () => {
  it("exposes a single tab stop via roving tabindex", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    const tabbable = screen
      .getAllByRole("button")
      .filter((button) => button.getAttribute("tabindex") !== "-1");
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]).toHaveAccessibleName("Heading 1");
  });

  it("activates a command when Enter is pressed on a button", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Bold" }), { key: "Enter" });
    expect(editor.chainMock.toggleBold).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/notes/NoteToolbar.test.tsx`
Expected: FAIL — `"Horizontal rule"` is not yet a button name (still "Divider"); every button is currently tabbable (no roving tabindex), so the single-tab-stop test fails; and there is no `onKeyDown` handler, so the Enter-activation test fails.

- [ ] **Step 3: Rewrite the toolbar**

Replace the **entire contents** of `src/components/notes/NoteToolbar.tsx` with:

```tsx
import { useRef } from "react";
import type { Editor } from "@tiptap/react";
import { cn } from "../../lib/utils";

interface NoteToolbarProps {
  editor: Editor;
  onEditLink: () => void;
}

interface ToolbarButtonProps {
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  hint?: string;
  tabIndex?: number;
  onRun: () => void;
}

function ToolbarButton({
  label,
  text,
  active = false,
  disabled = false,
  hint,
  tabIndex = -1,
  onRun,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      aria-pressed={active || undefined}
      disabled={disabled}
      tabIndex={tabIndex}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onRun();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!disabled) onRun();
        }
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

export function NoteToolbar({ editor, onEditLink }: NoteToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const canUndo = editor.can().chain().focus().undo().run();
  const canRedo = editor.can().chain().focus().redo().run();

  // ARIA toolbar roving tabindex: one tab stop into the toolbar, then
  // Arrow/Home/End move focus among the enabled buttons.
  // ponytail: fixed first tab stop (Heading 1); track last-focused only if triage speed ever demands it.
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [],
    );
    if (buttons.length === 0) return;
    event.preventDefault();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else if (event.key === "ArrowRight") next = current < 0 ? 0 : (current + 1) % buttons.length;
    else next = current <= 0 ? buttons.length - 1 : current - 1;
    buttons[next].focus();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Note formatting"
      onKeyDown={handleKeyDown}
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface/95 px-3 py-2"
    >
      <div className="flex items-center gap-1">
        <ToolbarButton label="Heading 1" text="H1" hint="Ctrl+Alt+1" tabIndex={0} active={editor.isActive("heading", { level: 1 })} onRun={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} />
        <ToolbarButton label="Heading 2" text="H2" hint="Ctrl+Alt+2" active={editor.isActive("heading", { level: 2 })} onRun={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
        <ToolbarButton label="Heading 3" text="H3" hint="Ctrl+Alt+3" active={editor.isActive("heading", { level: 3 })} onRun={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton label="Bold" text="B" hint="Ctrl+B" active={editor.isActive("bold")} onRun={() => editor.chain().focus().toggleBold().run()} />
        <ToolbarButton label="Italic" text="I" hint="Ctrl+I" active={editor.isActive("italic")} onRun={() => editor.chain().focus().toggleItalic().run()} />
        <ToolbarButton label="Strikethrough" text="S" active={editor.isActive("strike")} onRun={() => editor.chain().focus().toggleStrike().run()} />
        <ToolbarButton label="Inline code" text="Code" active={editor.isActive("code")} onRun={() => editor.chain().focus().toggleCode().run()} />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton label="Bullet list" text="• List" active={editor.isActive("bulletList")} onRun={() => editor.chain().focus().toggleBulletList().run()} />
        <ToolbarButton label="Numbered list" text="1. List" active={editor.isActive("orderedList")} onRun={() => editor.chain().focus().toggleOrderedList().run()} />
        <ToolbarButton label="Task list" text="Tasks" active={editor.isActive("taskList")} onRun={() => editor.chain().focus().toggleTaskList().run()} />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton label="Quote" text="Quote" active={editor.isActive("blockquote")} onRun={() => editor.chain().focus().toggleBlockquote().run()} />
        <ToolbarButton label="Code block" text="Block" active={editor.isActive("codeBlock")} onRun={() => editor.chain().focus().toggleCodeBlock().run()} />
        <ToolbarButton label="Horizontal rule" text="Rule" onRun={() => editor.chain().focus().setHorizontalRule().run()} />
        <ToolbarButton label="Edit link" text="Link" active={editor.isActive("link")} onRun={onEditLink} />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton label="Undo" text="Undo" hint="Ctrl+Z" disabled={!canUndo} onRun={() => editor.chain().focus().undo().run()} />
        <ToolbarButton label="Redo" text="Redo" hint="Ctrl+Shift+Z" disabled={!canRedo} onRun={() => editor.chain().focus().redo().run()} />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/notes/NoteToolbar.test.tsx`
Expected: PASS — the updated name list, the label-in-name test (`Numbered list` / `1. List`, unchanged), the roving-tabindex test, and the Enter-activation test.

- [ ] **Step 5: Commit**

```bash
git add src/components/notes/NoteToolbar.tsx src/components/notes/NoteToolbar.test.tsx
git commit -m "fix(notes): roving-tabindex toolbar, grouped wrapping, keyboard activation"
```

---

### Task 2: Anchor the link editor under the toolbar and disable Set until a URL is entered

**Files:**
- Modify: `src/components/notes/NoteEditor.tsx`
- Test: `src/components/notes/NoteEditor.test.tsx`

**Interfaces:**
- Consumes: `NoteToolbar` (Task 1). No new exports.
- Produces: the link editor renders as an in-flow bar directly under the toolbar (no longer absolutely positioned to a corner); its **Set** button is disabled while the URL field is empty; **Set** and **Remove** carry `pressable` + `transition-colors`. The input keeps accessible name `"Link URL"`.

- [ ] **Step 1: Extend the test file**

Open `src/components/notes/NoteEditor.test.tsx` (created in Plan 1).

1a. Update its first import line. Change:

```tsx
import { render, screen } from "@testing-library/react";
```

to:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
```

1b. Add this `describe` block at the **end** of the file:

```tsx
describe("NoteEditor link editor", () => {
  it("opens a link editor whose Set button is disabled until a url is entered", async () => {
    render(<NoteEditor content="hello" onChange={() => {}} />);
    await screen.findByLabelText("Note content");
    fireEvent.mouseDown(screen.getByRole("button", { name: "Edit link" }));
    const input = await screen.findByLabelText("Link URL");
    expect(input).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
    fireEvent.change(input, { target: { value: "https://example.com" } });
    expect(screen.getByRole("button", { name: "Set" })).toBeEnabled();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/notes/NoteEditor.test.tsx -t "link editor"`
Expected: FAIL — the current Set button has no `disabled` attribute, so `toBeDisabled()` fails on the empty field.

- [ ] **Step 3: Rewrite the link form**

In `src/components/notes/NoteEditor.tsx`, replace this exact block (the `{linkOpen && ( … )}` element):

```tsx
          {linkOpen && (
            <div className="motion-inline-form-enter absolute left-3 top-full z-20 mt-1 flex items-center gap-2 rounded-button border border-border bg-surface-elevated p-2 shadow-sm">
              <input
                autoFocus
                type="url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const url = linkUrl.trim();
                    if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }
                  if (event.key === "Escape") {
                    setLinkOpen(false);
                    setLinkUrl("");
                    editor.commands.focus();
                  }
                }}
                placeholder="https://…"
                aria-label="Link URL"
                className="w-56 rounded-input border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const url = linkUrl.trim();
                  if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button bg-accent px-2 py-1 text-xs text-accent-foreground hover:bg-accent-hover"
              >
                Set
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetLink().run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button px-2 py-1 text-xs text-text-secondary hover:text-text"
              >
                Remove
              </button>
            </div>
          )}
```

with (in-flow bar under the toolbar; Set disabled when empty; `pressable` + `transition-colors` on both buttons):

```tsx
          {linkOpen && (
            <div className="motion-inline-form-enter flex items-center gap-2 border-b border-border bg-surface-elevated px-3 py-2">
              <input
                autoFocus
                type="url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const url = linkUrl.trim();
                    if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }
                  if (event.key === "Escape") {
                    setLinkOpen(false);
                    setLinkUrl("");
                    editor.commands.focus();
                  }
                }}
                placeholder="https://…"
                aria-label="Link URL"
                className="w-56 rounded-input border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                disabled={!linkUrl.trim()}
                onClick={() => {
                  const url = linkUrl.trim();
                  if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button bg-accent px-2 py-1 text-xs text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 pressable"
              >
                Set
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetLink().run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button px-2 py-1 text-xs text-text-secondary transition-colors hover:text-text pressable"
              >
                Remove
              </button>
            </div>
          )}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/components/notes/NoteEditor.test.tsx`
Expected: PASS — the link-editor test plus the duplicate-extension test from Plan 1.

- [ ] **Step 5: Run the full quality gate**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 6: (Optional) confirm the link editor position and toolbar wrap in the browser**

If browser tooling is available: `npm run dev` + the Plan 1 shim, open a note, click **Link** — the editor bar appears directly beneath the toolbar (not off to the left). Tab into the toolbar: focus lands once, then Arrow keys move across buttons. At an 800px window width the toolbar wraps without splitting a button group or orphaning a single button.

- [ ] **Step 7: Commit**

```bash
git add src/components/notes/NoteEditor.tsx src/components/notes/NoteEditor.test.tsx
git commit -m "fix(notes): anchor the link editor under the toolbar and gate Set on input"
```

---

## Self-Review checklist

- [ ] Only `Heading 1` has `tabIndex={0}`; all other toolbar buttons default to `-1`.
- [ ] Arrow/Home/End move focus; Enter/Space activate; `onMouseDown` still present for mouse.
- [ ] Rule button label is `"Horizontal rule"`; code-block button visible text is `"Block"` (label still `"Code block"`).
- [ ] Toolbar buttons are grouped in five `flex items-center gap-1` clusters separated by the `w-px` dividers.
- [ ] Link form is in-flow under the toolbar (no `absolute`/`top-full`); Set is `disabled` when the field is empty; Set and Remove have `pressable transition-colors`.
- [ ] `npm run check` passes.
