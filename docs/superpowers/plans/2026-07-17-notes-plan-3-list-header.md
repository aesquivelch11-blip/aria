# Notes Plan 3 — List Panel Header & Note Items (P1/P2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the list-panel header so the New-note button can never render outside its 280px column, quiet the Import/Export controls, remove the banned accent side-stripe from the active note row, clean up leaky note previews, and stop the note-title heading-level skip.

**Architecture:** The Notes list panel header packs a title, Export, Import, and New-note into one row inside a 280px grid column; its min-content width (~311px) overflows the column, pushing the New-note button off-panel and making it unclickable. Making Export/Import icon-only and giving the action group `shrink-0` removes the overflow. Separately, `NoteListItem` marks the active row with a `border-l-2 border-l-accent` side-stripe (a banned AI-slop pattern per `DESIGN.md`), leaks ordered-list numbers / `---` / code fences into previews, and renders each title as an `<h4>` (skipping `<h3>` under the panel's `<h2>`).

**Tech Stack:** React 18 + TypeScript, Tailwind CSS v4, lucide-react icons, Vitest 2 + Testing Library (jsdom).

## Global Constraints

Identical to Notes Plan 1's "Global Constraints" — npm, `npx vitest run <path>`, `npm run check` before the final commit, defined color tokens only, `desk:` not `lg:`, Conventional Commit messages, no `git push`. Assume them here.

Additional:
- Selection/active styling must use a background fill, not a side-stripe. `DESIGN.md` bans "side-stripe borders" (`border-left`/`border-right` > 1px as a colored accent). Both active and inactive states must keep the **same** border width so text does not shift on selection.

---

### Task 1: Make Import/Export quiet icon buttons with the status on its own line

**Files:**
- Modify: `src/components/notes/ImportExportButtons.tsx`
- Test: `src/components/notes/ImportExportButtons.test.tsx`

**Interfaces:**
- Consumes: `exportNotesToFolder`, `importNotesFromFolder` from `../../lib/notesPort` (unchanged).
- Produces: `ImportExportButtons` component, same prop `{ onImportComplete?: () => void }`. Contract preserved: two buttons with accessible names `"Export"` and `"Import"`; status messages `Exported N notes.` / `Export failed: …` etc., with `Export failed`/`Import failed` shown in `text-danger`.

- [ ] **Step 1: Write the failing test**

Open `src/components/notes/ImportExportButtons.test.tsx`. Add this test inside the existing `describe("ImportExportButtons errors", …)` block (after the last `it(...)`, before the closing `});`):

```tsx
  it("renders export and import as icon-only controls", () => {
    render(<ImportExportButtons />);
    expect(screen.getByRole("button", { name: "Export" })).toHaveTextContent("");
    expect(screen.getByRole("button", { name: "Import" })).toHaveTextContent("");
  });
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/notes/ImportExportButtons.test.tsx -t "icon-only"`
Expected: FAIL — the buttons currently render the visible text "Export" / "Import", so `toHaveTextContent("")` fails.

- [ ] **Step 3: Rewrite the component**

Replace the **entire contents** of `src/components/notes/ImportExportButtons.tsx` with:

```tsx
import { useState } from "react";
import { IconButton } from "../ui/IconButton";
import { Download, Upload } from "lucide-react";
import { exportNotesToFolder, importNotesFromFolder } from "../../lib/notesPort";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function ImportExportButtons({ onImportComplete }: { onImportComplete?: () => void }) {
  const [status, setStatus] = useState<string | null>(null);

  const handleExport = async () => {
    setStatus("Exporting...");
    try {
      const count = await exportNotesToFolder();
      setStatus(count > 0 ? `Exported ${count} notes.` : "Export cancelled.");
    } catch (e) {
      setStatus(`Export failed: ${errorMessage(e)}`);
    }
    setTimeout(() => setStatus(null), 3000);
  };

  const handleImport = async () => {
    setStatus("Importing...");
    try {
      const count = await importNotesFromFolder();
      setStatus(count > 0 ? `Imported ${count} notes.` : "Import cancelled.");
      if (count > 0) onImportComplete?.();
    } catch (e) {
      setStatus(`Import failed: ${errorMessage(e)}`);
    }
    setTimeout(() => setStatus(null), 3000);
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <IconButton
          label="Export"
          title="Export all notes as .md files (Obsidian-compatible)"
          onClick={handleExport}
          icon={<Download size={16} strokeWidth={1.5} />}
        />
        <IconButton
          label="Import"
          title="Import .md files from a folder"
          onClick={handleImport}
          icon={<Upload size={16} strokeWidth={1.5} />}
        />
      </div>
      {status && (
        <span
          className={
            "text-xs " +
            // ponytail: status.startsWith("Export failed"/"Import failed") is the contract
            // for distinguishing error vs info — keep in sync with both catch blocks
            (status.startsWith("Export failed") || status.startsWith("Import failed")
              ? "text-danger"
              : "text-text-tertiary")
          }
        >
          {status}
        </span>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/notes/ImportExportButtons.test.tsx`
Expected: PASS — the new icon-only test plus all pre-existing tests (readable error messages, danger color, success count).

- [ ] **Step 5: Commit**

```bash
git add src/components/notes/ImportExportButtons.tsx src/components/notes/ImportExportButtons.test.tsx
git commit -m "refactor(notes): make import/export quiet icon buttons"
```

---

### Task 2: Stop the list-panel header from overflowing and align its heading to the type scale

**Files:**
- Modify: `src/views/NotesView.tsx`
- Test: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: `ImportExportButtons` (Task 1). No new exports.
- Produces: list-panel header where the action group is `shrink-0` and the heading is `text-lg` (section-title scale per `DESIGN.md`), so the row cannot force horizontal overflow of the 280px column.

- [ ] **Step 1: Write the failing test**

Open `src/views/NotesView.test.tsx`. Add this `describe` block at the **end** of the file:

```tsx
describe("NotesView list header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue(notes);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("scales the panel heading to the section-title size", async () => {
    render(<NotesView />);
    await screen.findByText("First");
    const heading = screen.getByRole("heading", { name: "Notes" });
    expect(heading).toHaveClass("text-lg");
    expect(heading.className).not.toContain("text-xl");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/views/NotesView.test.tsx -t "scales the panel heading"`
Expected: FAIL — the heading is currently `text-xl`.

- [ ] **Step 3: Fix the header markup**

In `src/views/NotesView.tsx`, replace this exact block:

```tsx
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-text">Notes</h2>
            <div className="flex items-center gap-1">
              <ImportExportButtons onImportComplete={loadNotes} />
              <Button onClick={handleNewNote} aria-label="New note" disabled={creatingNote}>
                <Plus size={14} strokeWidth={1.5} />
              </Button>
            </div>
          </div>
```

with:

```tsx
          <div className="mb-3 flex items-start justify-between gap-2">
            <h2 className="min-w-0 truncate text-lg font-semibold text-text">Notes</h2>
            <div className="flex shrink-0 items-center gap-1">
              <ImportExportButtons onImportComplete={loadNotes} />
              <Button onClick={handleNewNote} aria-label="New note" disabled={creatingNote}>
                <Plus size={14} strokeWidth={1.5} />
              </Button>
            </div>
          </div>
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: PASS — the new test plus every pre-existing NotesView test.

- [ ] **Step 5: (Optional) confirm no overflow in the browser**

If browser tooling is available: `npm run dev`, seed with the shim from Plan 1 Appendix A, open **Notes**, then open a note. Confirm the **New note** `+` button sits fully inside the left panel and is clickable both with a note open and with none open. (This overflow is a layout property jsdom cannot measure, so this is a visual confirmation, not a unit test.)

- [ ] **Step 6: Commit**

```bash
git add src/views/NotesView.tsx src/views/NotesView.test.tsx
git commit -m "fix(notes): keep the list-panel header within its column"
```

---

### Task 3: Fill-only active marker, cleaner previews, and non-heading titles

**Files:**
- Modify: `src/components/notes/NoteListItem.tsx`
- Test: `src/components/notes/NoteListItem.test.tsx`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `NoteListItem` component, same props `{ note; isActive; onClick; projectName? }`. Active state now uses `bg-accent/15` fill with an equal-width border in both states (no side-stripe); previews strip ordered-list numbers, horizontal rules, and code fences; the title is a `<span>`, not a heading.

- [ ] **Step 1: Rewrite the active-state and preview tests, and add a title-semantics test**

Open `src/components/notes/NoteListItem.test.tsx`. **Replace** the entire existing `describe("NoteListItem active state", …)` block with:

```tsx
describe("NoteListItem active state", () => {
  it("marks the active item with an accent fill and no side-stripe", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={true} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("bg-accent/15", "pressable");
    expect(button).not.toHaveClass("border-l-accent");
    expect(button?.className).not.toContain("border-l-2");
  });

  it("does not apply the accent fill when inactive", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={false} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).not.toHaveClass("bg-accent/15");
  });
});

describe("NoteListItem preview cleanup", () => {
  it("drops ordered-list numbers, horizontal rules, and code fences", () => {
    render(
      <NoteListItem
        note={makeNote("```js\ncode\n```\n\n1. Eggs\n2. Milk\n\n---\ntrailing")}
        isActive={false}
        onClick={() => {}}
      />,
    );
    const preview = screen.getByText(/Eggs/);
    expect(preview.textContent).not.toContain("1.");
    expect(preview.textContent).not.toContain("---");
    expect(preview.textContent).not.toContain("```");
  });
});

describe("NoteListItem title semantics", () => {
  it("does not render the note title as a heading", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hi")} isActive={false} onClick={() => {}} />,
    );
    expect(container.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
  });
});
```

(Leave the existing `describe("NoteListItem preview", …)` block — hyphens, emphasis, "Empty note" — unchanged.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/notes/NoteListItem.test.tsx`
Expected: FAIL — the active item currently has `border-l-2 border-l-accent` (not `bg-accent/15`), previews keep `1.`/`---`/```` ``` ````, and the title is an `<h4>`.

- [ ] **Step 3: Rewrite the component**

Replace the **entire contents** of `src/components/notes/NoteListItem.tsx` with:

```tsx
import { StickyNote } from "lucide-react";
import type { Note } from "../../db/types";

interface NoteListItemProps {
  note: Note;
  isActive: boolean;
  onClick: () => void;
  projectName?: string;
}

export function NoteListItem({ note, isActive, onClick, projectName }: NoteListItemProps) {
  const preview =
    note.content_markdown
      .replace(/^```.*$/gm, "") // code fences
      .replace(/^#{1,6}\s+/gm, "") // headings
      .replace(/^\s*(?:---|\*\*\*|___)\s*$/gm, "") // horizontal rules
      .replace(/^\s*\d+\.\s+/gm, "") // ordered list markers
      .replace(/^[-*+]\s+/gm, "") // bullet markers
      .replace(/^>\s?/gm, "") // blockquote markers
      .replace(/(\*\*|__)(.*?)\1/g, "$2") // bold
      .replace(/(\*|_)(.*?)\1/g, "$2") // italic
      .replace(/`([^`]+)`/g, "$1") // inline code
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> text
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "Empty note";
  const date = new Date(note.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-button px-3 py-3 text-left transition-[background-color,border-color] duration-200 pressable ${
        isActive
          ? "border border-border bg-accent/15"
          : "border border-transparent hover:bg-surface-elevated"
      }`}
    >
      <div className="flex items-center gap-2">
        <StickyNote size={14} strokeWidth={1.5} className="text-accent flex-shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">
          {note.title || "Untitled"}
        </span>
        <span className="text-xs text-text-tertiary">{date}</span>
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs leading-5 text-text-secondary">
          {preview}
        </p>
        {projectName && (
          <span className="max-w-28 truncate rounded-full bg-accent/10 px-2 py-0.5 text-[11px] text-accent">
            {projectName}
          </span>
        )}
      </div>
    </button>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/notes/NoteListItem.test.tsx`
Expected: PASS — the rewritten active-state, preview-cleanup, and title-semantics tests, plus the unchanged hyphen/emphasis/"Empty note" tests.

- [ ] **Step 5: Run the full quality gate**

Run: `npm run check`
Expected: PASS — build, contrast, UI-pattern (confirms no undefined color tokens and no banned patterns), motion, and the whole suite.

- [ ] **Step 6: Commit**

```bash
git add src/components/notes/NoteListItem.tsx src/components/notes/NoteListItem.test.tsx
git commit -m "fix(notes): fill-only active marker, cleaner previews, non-heading titles"
```

---

## Self-Review checklist

- [ ] Export/Import are icon-only (aria-labels `"Export"`/`"Import"`, no visible text) and their status renders on its own line.
- [ ] The list-panel action group is `shrink-0` and the heading is `text-lg`; no `text-xl` remains in `NotesView.tsx` for the "Notes" heading.
- [ ] The active note row uses `bg-accent/15` with equal `border` width in both states and no `border-l-2`/`border-l-accent`. Verify: `grep -n "border-l" src/components/notes/NoteListItem.tsx` → no results.
- [ ] Previews drop ordered numbers, `---`, and code fences; hyphens/emphasis/"Empty note" still behave.
- [ ] The note title is a `<span>`, not a heading.
- [ ] `npm run check` passes.
