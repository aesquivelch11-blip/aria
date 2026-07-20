# Plan 2: NoteList / NoteListItem Fixes

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the list-item defects in `NoteListItem.tsx` and `NoteList.tsx`: stronger active-state emphasis (P2), markdown-aware preview text (P2), missing `pressable` (minor), decorative icon missing `aria-hidden` (a11y), and WCAG 2.5.3 label-in-name mismatch (a11y).

**Architecture:** Pure presentational component changes. `NoteListItem` receives `note`, `isActive`, `onClick`, `projectName`. No new files. The preview text is computed from `note.content_markdown` with a proper markdown strip (no aggressive regex). Active state uses a stronger accent tint + left border marker.

**Tech Stack:** React 18, TypeScript, Tailwind v4 tokens, Vitest + @testing-library/react.

## Global Constraints

- All colors/spacing/radii from design tokens. NEVER hardcode hex. (DESIGN.md)
- One accent; desaturated at rest, allowed to glow at meaningful moments. (DESIGN.md)
- Every interactive element: visible hover + `pressable`. (DESIGN.md)
- Active state must remain readable and not break the elevation ladder. (DESIGN.md "Depth")
- Run terminal commands prefixed with `rtk` (GUARDRAILS.md).
- After changes run `rtk npm run check` and ensure it passes.

---

### Task 1: Stronger active-note state (P2)

**Files:**
- Modify: `src/components/notes/NoteListItem.tsx:18-20` (active className)

**Interfaces:**
- Consumes: `isActive` prop (boolean), tokens `bg-accent`, `border-accent`, `text-text`, `bg-surface-elevated`.
- Produces: a clearly visible active state in a list of 10+ items.

- [ ] **Step 1: Strengthen the active-state className**

Current (lines 18-20):
```tsx
      className={`w-full rounded-button px-3 py-3 text-left transition-[background-color,border-color] duration-200 ${
        isActive ? "bg-accent/10 border border-accent/30" : "hover:bg-surface-elevated border border-transparent"
      }`}
```

New (bump tint to /15, add a 2px left accent marker for clear figure/ground; keep `pressable`):
```tsx
      className={`w-full rounded-button px-3 py-3 text-left transition-[background-color,border-color] duration-200 pressable ${
        isActive
          ? "border-l-2 border-l-accent bg-accent/15 border-y border-r border-border"
          : "border border-transparent hover:bg-surface-elevated"
      }`}
```

Note: the left border is `border-l-2 border-l-accent` (a deliberate accent marker, not a decorative side-stripe — it marks selection state, which DESIGN.md permits). The other three sides use `border-border` so the item keeps a hairline. Non-active uses `border border-transparent` to preserve layout (no shift on hover).

- [ ] **Step 2: Verify build + tests**

Run: `rtk npm run check`
Expected: exit 0. (No dedicated NoteListItem test exists; the NotesView tests render a mocked NoteList, so they are unaffected. Add a smoke test in Task 4.)

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/notes/NoteListItem.tsx
rtk git commit -m "fix(notes): stronger active-note state with left accent marker"
```

---

### Task 2: Markdown-aware preview text (P2)

**Files:**
- Modify: `src/components/notes/NoteListItem.tsx:12` (preview computation)

**Interfaces:**
- Consumes: `note.content_markdown: string`.
- Produces: a `preview: string` that strips markdown syntax without mangling legitimate punctuation (e.g. "note-taking" must stay "note-taking", not "note taking").

- [ ] **Step 1: Replace the aggressive regex with a markdown-aware strip**

Current (line 12):
```tsx
  const preview = note.content_markdown.replace(/[#*`>\-]/g, "").slice(0, 60) || "Empty note";
```

New (strip only markdown syntax, preserve readable text):
```tsx
  const preview =
    note.content_markdown
      .replace(/^#{1,6}\s+/gm, "") // headings
      .replace(/(\*\*|__)(.*?)\1/g, "$2") // bold
      .replace(/(\*|_)(.*?)\1/g, "$2") // italic
      .replace(/^>\s?/gm, "") // blockquote markers
      .replace(/^[-*+]\s+/gm, "") // list bullets
      .replace(/`([^`]+)`/g, "$1") // inline code
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> text
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "Empty note";
```

This keeps hyphens inside words (so "note-taking" survives), only removes leading `#`, `>`, `-`, `*`, `+` markers and paired emphasis delimiters.

- [ ] **Step 2: Write a failing test for the preview**

Create `src/components/notes/NoteListItem.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Note } from "../../db/types";
import { NoteListItem } from "./NoteListItem";

function makeNote(content: string): Note {
  return {
    id: 1,
    title: "T",
    content_markdown: content,
    project_id: null,
    created_at: "2026-07-14T08:00:00Z",
    updated_at: "2026-07-14T08:00:00Z",
  };
}

describe("NoteListItem preview", () => {
  it("preserves hyphens inside words", () => {
    render(<NoteListItem note={makeNote("note-taking is important")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText(/note-taking is important/)).toBeInTheDocument();
  });

  it("strips markdown emphasis without leaving artifacts", () => {
    render(<NoteListItem note={makeNote("**bold** and *italic* text")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText(/bold and italic text/)).toBeInTheDocument();
  });

  it("shows 'Empty note' for blank content", () => {
    render(<NoteListItem note={makeNote("")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText("Empty note")).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Run the new test to verify it fails before the fix**

Run: `rtk npm run test:run src/components/notes/NoteListItem.test.tsx`
Expected: the "preserves hyphens" test FAILS with the old regex (it would render "note taking is important"). After Step 1 it PASSES.

- [ ] **Step 4: Run full check**

Run: `rtk npm run check`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/notes/NoteListItem.tsx src/components/notes/NoteListItem.test.tsx
rtk git commit -m "fix(notes): markdown-aware preview text preserves punctuation"
```

---

### Task 3: Accessibility — aria-hidden icon + label-in-name (a11y)

**Files:**
- Modify: `src/components/notes/NoteListItem.tsx:23` (StickyNote icon `aria-hidden`), `:24-26` (title text — already has text, ensure accessible name matches)

**Interfaces:**
- Consumes: `lucide-react` `StickyNote` icon, `note.title`.
- Produces: decorative icon hidden from screen readers; the button's accessible name derives from its visible text (title + preview), satisfying WCAG 2.5.3.

- [ ] **Step 1: Mark the decorative icon aria-hidden**

Current (line 23):
```tsx
        <StickyNote size={14} strokeWidth={1.5} className="text-accent flex-shrink-0" />
```

New:
```tsx
        <StickyNote size={14} strokeWidth={1.5} className="text-accent flex-shrink-0" aria-hidden="true" />
```

- [ ] **Step 2: Ensure the button has an accessible label matching visible text**

The `<button>` currently has no `aria-label`, so its accessible name is computed from its text content (title + preview + date). That is correct and matches the visible text (no label-in-name mismatch). No change needed beyond confirming the title text is present. The earlier critique flagged a *toolbar* label-in-name mismatch (handled in Plan 3), not this list item. Verify the button renders `note.title || "Untitled"` as visible text (it does, line 25) — good.

- [ ] **Step 3: Verify build + tests**

Run: `rtk npm run check`
Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
rtk git add src/components/notes/NoteListItem.tsx
rtk git commit -m "fix(notes): hide decorative sticky-note icon from screen readers"
```

---

### Task 4: Smoke test for active/pressable rendering

**Files:**
- Modify: `src/components/notes/NoteListItem.test.tsx` (add a render assertion)

**Interfaces:**
- Consumes: `isActive` prop.
- Produces: a test asserting the active item gets the `border-l-accent` marker class and `pressable`.

- [ ] **Step 1: Add an active-state render test**

Append to `src/components/notes/NoteListItem.test.tsx`:
```tsx
describe("NoteListItem active state", () => {
  it("applies the accent left-border marker when active", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={true} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("border-l-accent", "pressable");
  });

  it("does not apply the accent marker when inactive", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={false} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).not.toHaveClass("border-l-accent");
  });
});
```

- [ ] **Step 2: Run the test**

Run: `rtk npm run test:run src/components/notes/NoteListItem.test.tsx`
Expected: all pass.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/notes/NoteListItem.test.tsx
rtk git commit -m "test(notes): assert active-state marker and pressable class"
```

---

## Self-Review (Plan 2)

1. **Spec coverage:** Active-state emphasis ✓ (Task 1), preview regex ✓ (Task 2), `pressable` ✓ (Task 1 adds it), `aria-hidden` icon ✓ (Task 3), label-in-name ✓ (Task 3 confirms no mismatch here; toolbar mismatch is Plan 3). All Plan-2 findings covered.
2. **Placeholder scan:** No TBD. Real code + real tests.
3. **Type consistency:** `Note` type import path `../../db/types` matches existing. `makeNote` helper consistent across tests. `isActive`/`onClick`/`projectName` props unchanged.
