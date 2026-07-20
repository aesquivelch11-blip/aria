# Plan 2 — Notes Workspace and Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Notes into a writing-first workspace with Apple Notes-style ease, Notion-style hierarchy, Obsidian-compatible Markdown, project discovery, and project backlinks.

**Architecture:** Keep Tiptap as the rich-text editor and Markdown as the storage/export format. Split formatting controls into a focused toolbar component, keep `NotesView` responsible for loading/filtering/selection/autosave, and reuse Plan 1’s `notes.project_id` repository contract. Add project backlinks through the existing App pending-note deep-link flow.

**Tech Stack:** React 18, TypeScript, Tiptap 3, `marked`, `turndown`, Tailwind CSS v4, Vitest, Testing Library, SQLite repositories.

## Global Constraints

- Execute only after Plan 1 is complete and migration version 8 exists.
- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every shell command and every command-chain segment with `rtk`.
- Preserve pre-existing dirty files; never use reset, checkout, clean, or `git add .`.
- Do not add dependencies. Tiptap StarterKit already supplies headings, strike, ordered lists, blockquotes, code, code blocks, horizontal rules, undo, and redo.
- Editing must remain rich-text-first: never expose raw Markdown syntax as the default editor.
- Markdown remains the database and export format.
- Each note has zero or one project; do not add task links or multi-project links.
- Desktop layout: 280px note rail and flexible editor with a centered 720px reading column.
- Mobile layout: show either rail or editor; preserve the existing back control.
- Toolbar formats: H1–H3, bold, italic, strike, bullet list, ordered list, task list, quote, inline code, code block, horizontal rule, link, undo, redo.
- Defer slash commands, tables, embeds, collaborative editing, and raw-Markdown mode.
- Autosave delay is 700ms. Switching or closing a note must flush pending edits before navigation.
- Note deletion is Plan 3 scope. Do not add delete buttons in this plan.

---

## File Map

- Create `src/components/notes/NoteToolbar.tsx` — formatting command surface.
- Create `src/components/notes/NoteToolbar.test.tsx` — accessible command behavior.
- Create `src/lib/markdown.test.ts` — Markdown round-trip and paste cleanup.
- Modify `src/lib/markdown.ts` — sanitized pasted HTML helper.
- Modify `src/components/notes/NoteEditor.tsx` — toolbar integration and link popover.
- Modify `src/components/notes/NoteList.tsx` — project-name propagation.
- Modify `src/components/notes/NoteListItem.tsx` — project chip and improved preview semantics.
- Modify `src/views/NotesView.tsx` and `src/views/NotesView.test.tsx` — layout, loading, search, project filter/picker, autosave.
- Modify `src/index.css` — note-specific typography and spacing.
- Modify `src/components/projects/ProjectDetail.tsx` and test — linked notes section.
- Modify `src/views/ProjectsView.tsx` and test — pass note navigation callback.
- Modify `src/App.tsx` and test — reuse exact-note navigation from projects.

### Task 1: Harden Markdown conversion and pasted HTML

**Files:**
- Modify: `src/lib/markdown.ts`
- Create: `src/lib/markdown.test.ts`

**Interfaces:**
- Consumes: `marked` and `TurndownService`.
- Produces: `markdownToHtml`, `htmlToMarkdown`, and `sanitizePastedHtml`.

- [ ] **Step 1: Write failing conversion and sanitization tests**

Create `src/lib/markdown.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  htmlToMarkdown,
  markdownToHtml,
  sanitizePastedHtml,
} from "./markdown";

describe("Markdown conversion", () => {
  it("preserves writing structure through Markdown to HTML and back", () => {
    const markdown = [
      "# Title",
      "",
      "A paragraph with **bold**, *italic*, and [a link](https://example.com).",
      "",
      "> A quote",
      "",
      "1. First",
      "2. Second",
      "",
      "- [x] Done",
      "- [ ] Open",
      "",
      "```ts",
      "const answer = 42;",
      "```",
    ].join("\n");

    const roundTrip = htmlToMarkdown(markdownToHtml(markdown));

    expect(roundTrip).toContain("# Title");
    expect(roundTrip).toContain("**bold**");
    expect(roundTrip).toContain("*italic*");
    expect(roundTrip).toContain("[a link](https://example.com)");
    expect(roundTrip).toContain("> A quote");
    expect(roundTrip).toMatch(/1\.\s+First/);
    expect(roundTrip).toContain("[x] Done");
    expect(roundTrip).toContain("[ ] Open");
    expect(roundTrip).toContain("const answer = 42;");
  });

  it("removes pasted scripts and presentation attributes while keeping structure", () => {
    const html = [
      '<div class="WordSection" style="font-size: 30px" id="copy">',
      '<h2 style="color: red">Heading</h2>',
      '<p class="MsoNormal"><strong>Useful</strong> text</p>',
      '<a href="javascript:alert(1)" onclick="alert(2)">Unsafe link</a>',
      '<script>alert("bad")</script>',
      "</div>",
    ].join("");

    const clean = sanitizePastedHtml(html);

    expect(clean).toContain("<h2>Heading</h2>");
    expect(clean).toContain("<strong>Useful</strong>");
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("style=");
    expect(clean).not.toContain("class=");
    expect(clean).not.toContain("id=");
    expect(clean).not.toContain("onclick=");
    expect(clean).not.toContain("javascript:");
  });
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/lib/markdown.test.ts
```

Expected: FAIL because `sanitizePastedHtml` is not exported. If the task-list round-trip also fails, keep that failure; Step 3 defines the exact fix.

- [ ] **Step 3: Replace the Markdown utility**

Replace `src/lib/markdown.ts` with:

```ts
import { marked } from "marked";
import TurndownService from "turndown";

const turndownService = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
});

turndownService.addRule("taskListItem", {
  filter(node) {
    return node.nodeName === "LI" && (
      node.getAttribute("data-checked") !== null ||
      node.parentElement?.dataset.type === "taskList" ||
      node.querySelector('input[type="checkbox"]') !== null
    );
  },
  replacement(content, node) {
    const checkbox = node.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const checked =
      node.getAttribute("data-checked") === "true" ||
      checkbox?.hasAttribute("checked") === true;
    return `- [${checked ? "x" : " "}] ${content.trim()}\n`;
  },
});

export function markdownToHtml(markdown: string): string {
  if (!markdown) return "<p></p>";
  return marked.parse(markdown, { async: false }) as string;
}

export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  return turndownService.turndown(html);
}

export function sanitizePastedHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, iframe, object, embed").forEach((node) => node.remove());
  document.body.querySelectorAll("*").forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      if (
        attribute.name === "style" ||
        attribute.name === "class" ||
        attribute.name === "id" ||
        attribute.name.toLocaleLowerCase().startsWith("on")
      ) {
        element.removeAttribute(attribute.name);
      }
    }
    if (element instanceof HTMLAnchorElement) {
      const href = element.getAttribute("href") ?? "";
      if (href && !/^(https?:|mailto:|#|\/)/i.test(href)) {
        element.removeAttribute("href");
      }
    }
  });
  return document.body.innerHTML;
}
```

- [ ] **Step 4: Run the tests**

Run:

```powershell
rtk npm run test:run -- src/lib/markdown.test.ts
```

Expected: PASS. The `taskListItem` rule handles both Marked checkbox inputs and Tiptap `data-checked` task items; the exact strings `[x] Done` and `[ ] Open` must pass.

- [ ] **Step 5: Commit**

Run:

```powershell
rtk git add src/lib/markdown.ts src/lib/markdown.test.ts
rtk git diff --cached --check
rtk git commit -m "fix: preserve structured note formatting"
```

### Task 2: Extract a complete, accessible formatting toolbar

**Files:**
- Create: `src/components/notes/NoteToolbar.tsx`
- Create: `src/components/notes/NoteToolbar.test.tsx`
- Modify: `src/components/notes/NoteEditor.tsx`

**Interfaces:**
- Consumes: Tiptap `Editor` and `onEditLink(): void`.
- Produces: `NoteToolbar({ editor, onEditLink })` with a `role="toolbar"` command surface.

- [ ] **Step 1: Write the failing toolbar test**

Create `src/components/notes/NoteToolbar.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoteToolbar } from "./NoteToolbar";

function createEditor() {
  const run = vi.fn(() => true);
  const chain = {
    focus: vi.fn(() => chain),
    toggleHeading: vi.fn(() => chain),
    toggleBold: vi.fn(() => chain),
    toggleItalic: vi.fn(() => chain),
    toggleStrike: vi.fn(() => chain),
    toggleBulletList: vi.fn(() => chain),
    toggleOrderedList: vi.fn(() => chain),
    toggleTaskList: vi.fn(() => chain),
    toggleBlockquote: vi.fn(() => chain),
    toggleCode: vi.fn(() => chain),
    toggleCodeBlock: vi.fn(() => chain),
    setHorizontalRule: vi.fn(() => chain),
    undo: vi.fn(() => chain),
    redo: vi.fn(() => chain),
    run,
  };
  return {
    chain: vi.fn(() => chain),
    can: vi.fn(() => ({ chain: () => chain })),
    isActive: vi.fn(() => false),
    commands: { focus: vi.fn() },
    chainMock: chain,
  };
}

describe("NoteToolbar", () => {
  it("renders every approved formatting command with an accessible name", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);

    for (const name of [
      "Heading 1",
      "Heading 2",
      "Heading 3",
      "Bold",
      "Italic",
      "Strikethrough",
      "Bullet list",
      "Numbered list",
      "Task list",
      "Quote",
      "Inline code",
      "Code block",
      "Divider",
      "Edit link",
      "Undo",
      "Redo",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("runs the bold command and delegates link editing", () => {
    const editor = createEditor();
    const onEditLink = vi.fn();
    render(<NoteToolbar editor={editor as never} onEditLink={onEditLink} />);

    fireEvent.mouseDown(screen.getByRole("button", { name: "Bold" }));
    expect(editor.chainMock.toggleBold).toHaveBeenCalled();
    expect(editor.chainMock.run).toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole("button", { name: "Edit link" }));
    expect(onEditLink).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run and verify missing-module failure**

Run:

```powershell
rtk npm run test:run -- src/components/notes/NoteToolbar.test.tsx
```

Expected: FAIL because `NoteToolbar.tsx` does not exist.

- [ ] **Step 3: Create the toolbar**

Create `src/components/notes/NoteToolbar.tsx`:

```tsx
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
  onRun: () => void;
}

function ToolbarButton({
  label,
  text,
  active = false,
  disabled = false,
  onRun,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active || undefined}
      disabled={disabled}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onRun();
      }}
      className={cn(
        "h-8 min-w-8 rounded-button px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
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
  const command = (run: () => void) => run;
  const canUndo = editor.can().chain().focus().undo().run();
  const canRedo = editor.can().chain().focus().redo().run();

  return (
    <div
      role="toolbar"
      aria-label="Note formatting"
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface/95 px-3 py-2"
    >
      <ToolbarButton label="Heading 1" text="H1" active={editor.isActive("heading", { level: 1 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 1 }).run())} />
      <ToolbarButton label="Heading 2" text="H2" active={editor.isActive("heading", { level: 2 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 2 }).run())} />
      <ToolbarButton label="Heading 3" text="H3" active={editor.isActive("heading", { level: 3 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 3 }).run())} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bold" text="B" active={editor.isActive("bold")} onRun={command(() => editor.chain().focus().toggleBold().run())} />
      <ToolbarButton label="Italic" text="I" active={editor.isActive("italic")} onRun={command(() => editor.chain().focus().toggleItalic().run())} />
      <ToolbarButton label="Strikethrough" text="S" active={editor.isActive("strike")} onRun={command(() => editor.chain().focus().toggleStrike().run())} />
      <ToolbarButton label="Inline code" text="Code" active={editor.isActive("code")} onRun={command(() => editor.chain().focus().toggleCode().run())} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bullet list" text="• List" active={editor.isActive("bulletList")} onRun={command(() => editor.chain().focus().toggleBulletList().run())} />
      <ToolbarButton label="Numbered list" text="1. List" active={editor.isActive("orderedList")} onRun={command(() => editor.chain().focus().toggleOrderedList().run())} />
      <ToolbarButton label="Task list" text="Tasks" active={editor.isActive("taskList")} onRun={command(() => editor.chain().focus().toggleTaskList().run())} />
      <ToolbarButton label="Quote" text="Quote" active={editor.isActive("blockquote")} onRun={command(() => editor.chain().focus().toggleBlockquote().run())} />
      <ToolbarButton label="Code block" text="Block code" active={editor.isActive("codeBlock")} onRun={command(() => editor.chain().focus().toggleCodeBlock().run())} />
      <ToolbarButton label="Divider" text="Rule" onRun={command(() => editor.chain().focus().setHorizontalRule().run())} />
      <ToolbarButton label="Edit link" text="Link" active={editor.isActive("link")} onRun={onEditLink} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Undo" text="Undo" disabled={!canUndo} onRun={command(() => editor.chain().focus().undo().run())} />
      <ToolbarButton label="Redo" text="Redo" disabled={!canRedo} onRun={command(() => editor.chain().focus().redo().run())} />
    </div>
  );
}
```

- [ ] **Step 4: Run toolbar tests**

Run:

```powershell
rtk npm run test:run -- src/components/notes/NoteToolbar.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Integrate toolbar and paste cleanup into NoteEditor**

In `src/components/notes/NoteEditor.tsx`:

1. Add imports:

```ts
import { NoteToolbar } from "./NoteToolbar";
import {
  htmlToMarkdown,
  markdownToHtml,
  sanitizePastedHtml,
} from "../../lib/markdown";
```

2. Remove the old one-line `markdownToHtml/htmlToMarkdown` import.

3. Configure StarterKit exactly:

```ts
StarterKit.configure({
  heading: { levels: [1, 2, 3] },
}),
```

4. Replace `editorProps` with:

```ts
editorProps: {
  attributes: {
    class: "note-prose focus:outline-none",
    "aria-label": "Note content",
  },
  transformPastedHTML: sanitizePastedHtml,
},
```

5. Replace the old toolbar block with:

```tsx
{editable && (
  <div className="sticky top-0 z-10">
    <NoteToolbar
      editor={editor}
      onEditLink={() => {
        setLinkUrl((editor.getAttributes("link").href as string | undefined) ?? "");
        setLinkOpen((current) => !current);
      }}
    />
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
  </div>
)}
```

6. Use this outer structure:

```tsx
<div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface">
  {/* toolbar block from item 5 */}
  <div className="min-h-0 flex-1 overflow-y-auto">
    <EditorContent editor={editor} />
  </div>
</div>
```

Delete the old toolbar markup after confirming every approved command now lives in `NoteToolbar`.

- [ ] **Step 6: Run editor-adjacent tests and build**

Run:

```powershell
rtk npm run test:run -- src/components/notes/NoteToolbar.test.tsx src/lib/markdown.test.ts
rtk npm run build
```

Expected: PASS and build exit 0.

- [ ] **Step 7: Commit toolbar integration**

Run:

```powershell
rtk git add src/components/notes/NoteToolbar.tsx src/components/notes/NoteToolbar.test.tsx src/components/notes/NoteEditor.tsx
rtk git diff --cached --check
rtk git commit -m "feat: expand note formatting controls"
```

### Task 3: Build the searchable project-aware note rail

**Files:**
- Modify: `src/components/notes/NoteList.tsx`
- Modify: `src/components/notes/NoteListItem.tsx`
- Modify: `src/views/NotesView.tsx`
- Modify: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: `Note.project_id`, `projectsRepo.getAllProjects`, and `notesRepo.updateNote` from Plan 1.
- Produces: search, project filter, project picker, 700ms autosave, and improved desktop/mobile layout.

- [ ] **Step 1: Update NotesView mocks and fixtures**

In `src/views/NotesView.test.tsx`:

1. Add repository mock:

```ts
vi.mock("../db/repositories/projects", () => ({
  getAllProjects: vi.fn(),
}));
```

2. Add import:

```ts
import * as projectsRepo from "../db/repositories/projects";
```

3. Add `project_id: null` to both existing `notes` fixtures.

4. In every `beforeEach`, add:

```ts
vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([
  {
    id: 9,
    name: "Aria polish",
    description: "",
    goal_id: null,
    created_at: "2026-07-16T00:00:00Z",
  },
]);
```

5. Update the `NoteList` mock props to accept `projectNames: Record<number, string>` even if the mock does not render them.

- [ ] **Step 2: Add failing discovery and linking tests**

Append to `src/views/NotesView.test.tsx`:

```tsx
describe("NotesView discovery and project links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue([
      { ...notes[0], project_id: 9 },
      notes[1],
    ]);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([
      {
        id: 9,
        name: "Aria polish",
        description: "",
        goal_id: null,
        created_at: "2026-07-16T00:00:00Z",
      },
    ]);
  });

  it("filters notes by title or body", async () => {
    render(<NotesView />);
    await screen.findByText("First");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search notes" }), {
      target: { value: "second body" },
    });

    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("filters notes by project", async () => {
    render(<NotesView />);
    await screen.findByText("First");

    fireEvent.change(screen.getByLabelText("Filter notes by project"), {
      target: { value: "9" },
    });

    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });

  it("links the active note to one project after flushing pending edits", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("Second"));
    fireEvent.change(screen.getByLabelText("Project"), { target: { value: "9" } });

    await waitFor(() => {
      expect(notesRepo.updateNote).toHaveBeenCalledWith(2, { project_id: 9 });
    });
  });
});
```

- [ ] **Step 3: Run and verify failures**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx
```

Expected: FAIL because searchbox, filter, and Project picker do not exist.

- [ ] **Step 4: Extend NoteList contracts**

Replace `src/components/notes/NoteList.tsx` with:

```tsx
import type { Note } from "../../db/types";
import { NoteListItem } from "./NoteListItem";

interface NoteListProps {
  notes: Note[];
  activeId: number | null;
  onSelect: (note: Note) => void;
  projectNames: Record<number, string>;
}

export function NoteList({
  notes,
  activeId,
  onSelect,
  projectNames,
}: NoteListProps) {
  return (
    <div className="space-y-1">
      {notes.map((note) => (
        <NoteListItem
          key={note.id}
          note={note}
          isActive={note.id === activeId}
          projectName={note.project_id == null ? undefined : projectNames[note.project_id]}
          onClick={() => onSelect(note)}
        />
      ))}
    </div>
  );
}
```

In `src/components/notes/NoteListItem.tsx`, add `projectName?: string` to props, receive it, and replace the preview paragraph with:

```tsx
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
```

Change the note button padding from `p-3` to `px-3 py-3.5`.

- [ ] **Step 5: Add state, loading, and derived filters to NotesView**

In `src/views/NotesView.tsx`:

1. Import `Project` and the projects repository:

```ts
import type { Note, Project } from "../db/types";
import * as projectsRepo from "../db/repositories/projects";
```

2. Add state immediately after `notes` state:

```ts
const [projects, setProjects] = useState<Project[]>([]);
const [searchQuery, setSearchQuery] = useState("");
const [projectFilter, setProjectFilter] = useState("all");
```

3. In `loadNotes`, replace the single repository call with:

```ts
const [loadedNotes, loadedProjects] = await Promise.all([
  notesRepo.getAllNotes(),
  projectsRepo.getAllProjects(),
]);
setNotes(loadedNotes);
setProjects(loadedProjects);
```

4. Before the return block, add:

```ts
const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
const visibleNotes = notes.filter((note) => {
  const matchesQuery =
    normalizedQuery.length === 0 ||
    note.title.toLocaleLowerCase().includes(normalizedQuery) ||
    note.content_markdown.toLocaleLowerCase().includes(normalizedQuery);
  const matchesProject =
    projectFilter === "all" ||
    (projectFilter === "none"
      ? note.project_id === null
      : note.project_id === Number(projectFilter));
  return matchesQuery && matchesProject;
});

const projectNames = Object.fromEntries(
  projects.map((project) => [project.id, project.name]),
);
```

5. Change autosave construction to pass `700` as the second argument:

```ts
autosaveRef.current = createNoteAutosaveController(async (snapshot: NoteSaveSnapshot) => {
  setSaveStatus("saving");
  try {
    await notesRepo.updateNote(snapshot.noteId, {
      title: snapshot.title.trim() || "Untitled",
      content_markdown: snapshot.content,
    });
    setNotes((current) => current
      .map((note) => note.id === snapshot.noteId
        ? {
            ...note,
            title: snapshot.title.trim() || "Untitled",
            content_markdown: snapshot.content,
          }
        : note)
      .sort((a, b) => (
        a.id === snapshot.noteId ? -1 : b.id === snapshot.noteId ? 1 : 0
      )));
    setSaveStatus("saved");
  } catch {
    setSaveStatus("error");
    throw new Error("Couldn't save note");
  }
}, 700);
```

- [ ] **Step 6: Add project selection behavior**

Add to `NotesView`:

```ts
const handleProjectChange = async (value: string) => {
  if (!activeNote) return;
  await flushPendingSave();
  const projectId = value ? Number(value) : null;
  await notesRepo.updateNote(activeNote.id, { project_id: projectId });
  const updated = { ...activeNote, project_id: projectId };
  setActiveNote(updated);
  setNotes((current) => current.map((note) => note.id === updated.id ? updated : note));
};
```

Change new-note creation to:

```ts
const id = await notesRepo.createNote({
  title: "",
  content_markdown: "",
  project_id: null,
});
```

- [ ] **Step 7: Replace the NotesView layout markup**

Replace the successful-load return markup with this complete structure. Leave the earlier `if (loadError)` return branch in place and do not duplicate any list/editor markup after this block:

```tsx
<div className="mx-auto grid h-full max-w-7xl grid-cols-1 overflow-hidden rounded-card border border-border bg-surface lg:grid-cols-[280px_minmax(0,1fr)]">
  <aside
    aria-label="Notes list"
    className={cn(
      "min-h-0 border-border bg-surface lg:border-r",
      showMobileEditor && "hidden lg:flex",
      !showMobileEditor && "flex flex-col",
    )}
  >
    <div className="border-b border-border p-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-serif text-xl text-text">Notes</h2>
        <div className="flex items-center gap-1">
          <ImportExportButtons onImportComplete={loadNotes} />
          <Button onClick={handleNewNote} aria-label="New note">
            <Plus size={14} strokeWidth={1.5} />
          </Button>
        </div>
      </div>
      <div className="space-y-2">
        <input
          type="search"
          aria-label="Search notes"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search notes"
          className="w-full rounded-input border border-border bg-surface-elevated px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
        />
        <select
          aria-label="Filter notes by project"
          value={projectFilter}
          onChange={(event) => setProjectFilter(event.target.value)}
          className="w-full rounded-input border border-border bg-surface-elevated px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
        >
          <option value="all">All projects</option>
          <option value="none">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>{project.name}</option>
          ))}
        </select>
      </div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      {notes.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-tertiary">No notes yet. Create one to get started.</p>
      ) : visibleNotes.length === 0 ? (
        <p className="py-8 text-center text-sm text-text-tertiary">No notes match these filters.</p>
      ) : (
        <NoteList
          notes={visibleNotes}
          activeId={activeNote?.id ?? null}
          onSelect={handleSelectNote}
          projectNames={projectNames}
        />
      )}
    </div>
  </aside>

  <section
    aria-label="Note editor"
    className={cn(
      "min-h-0 bg-surface-elevated/40",
      !showMobileEditor && "hidden lg:block",
    )}
  >
    {activeNote ? (
      <div className="flex h-full min-h-0 flex-col">
        <div className="border-b border-border bg-surface px-4 py-3">
          <div className="mx-auto flex max-w-[720px] items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileEditor(false)}
              aria-label="Back to notes"
              className="rounded-button text-text-tertiary hover:text-text lg:hidden pressable"
            >
              <ArrowLeft size={18} />
            </button>
            <input
              type="text"
              value={title}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Note title"
              aria-label="Note title"
              className="min-w-0 flex-1 rounded-input bg-transparent font-serif text-2xl text-text placeholder:text-text-tertiary focus:outline-none"
            />
            <span aria-live="polite" className="text-xs text-text-tertiary">
              {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : saveStatus === "error" ? "Save failed" : ""}
            </span>
            <IconButton
              label="Close note"
              onClick={async () => {
                await flushPendingSave();
                setShowMobileEditor(false);
                setActiveNote(null);
              }}
              icon={<X size={18} />}
            />
          </div>
          <div className="mx-auto mt-2 max-w-[720px]">
            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <span>Project</span>
              <select
                aria-label="Project"
                value={activeNote.project_id?.toString() ?? ""}
                onChange={(event) => void handleProjectChange(event.target.value)}
                className="rounded-input border border-border bg-surface px-2 py-1 text-xs text-text focus:border-accent focus:outline-none"
              >
                <option value="">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col px-4 py-4 sm:px-6">
          <NoteEditor content={content} onChange={handleContentChange} />
        </div>
      </div>
    ) : (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={PenLine}
          title="Select a note"
          description="Choose a note from the list or start a new one."
          actionLabel="New note"
          onAction={handleNewNote}
        />
      </div>
    )}
  </section>
</div>
```

Remove old duplicated list/editor markup after inserting this structure.

- [ ] **Step 8: Run NotesView tests and build**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx
rtk npm run build
```

Expected: PASS. The Step-1 mock interface already accepts `projectNames`, and the production prop remains required.

- [ ] **Step 9: Commit rail and workspace behavior**

Run:

```powershell
rtk git add src/components/notes/NoteList.tsx src/components/notes/NoteListItem.tsx src/views/NotesView.tsx src/views/NotesView.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: redesign notes as a writing workspace"
```

### Task 4: Apply note-specific typographic rhythm

**Files:**
- Modify: `src/index.css`

**Interfaces:**
- Consumes: `class="note-prose"` from Task 2.
- Produces: readable 720px-column typography without affecting unrelated `.prose` consumers.

- [ ] **Step 1: Replace old `.prose` note styles**

Delete the existing block beginning `/* Tiptap editor prose styles` through the final `.prose p.is-editor-empty...` rule. Insert:

```css
/* Notes editor: rich text in the UI, Markdown in storage. */
.note-prose {
  min-height: 100%;
  padding: 2rem 2.25rem 5rem;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 1rem;
  line-height: 1.72;
  overflow-wrap: anywhere;
}

.note-prose > :first-child { margin-top: 0; }
.note-prose > :last-child { margin-bottom: 0; }
.note-prose p { margin: 0 0 0.9rem; }
.note-prose h1,
.note-prose h2,
.note-prose h3 {
  color: var(--text);
  font-family: var(--font-serif);
  font-weight: 600;
  line-height: 1.2;
  text-wrap: balance;
}
.note-prose h1 { margin: 2.25rem 0 0.8rem; font-size: 2rem; }
.note-prose h2 { margin: 1.9rem 0 0.7rem; font-size: 1.55rem; }
.note-prose h3 { margin: 1.5rem 0 0.6rem; font-size: 1.25rem; }
.note-prose ul,
.note-prose ol { margin: 0 0 1rem; padding-left: 1.6rem; }
.note-prose ul { list-style: disc; }
.note-prose ol { list-style: decimal; }
.note-prose li { margin: 0.3rem 0; padding-left: 0.15rem; }
.note-prose li > p { margin: 0; }
.note-prose a {
  color: var(--color-accent);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.18em;
}
.note-prose strong { color: var(--text); font-weight: 600; }
.note-prose em { font-style: italic; }
.note-prose s { color: var(--text-tertiary); }
.note-prose code {
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--surface-elevated);
  padding: 0.12em 0.34em;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.88em;
}
.note-prose pre {
  margin: 1.15rem 0;
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-button);
  background: var(--surface-elevated);
  padding: 1rem 1.1rem;
}
.note-prose pre code { border: 0; background: transparent; padding: 0; }
.note-prose blockquote {
  margin: 1.2rem 0;
  border-left: 3px solid var(--color-accent);
  padding: 0.2rem 0 0.2rem 1rem;
  color: var(--text-secondary);
  font-family: var(--font-serif);
  font-size: 1.08rem;
}
.note-prose hr { margin: 2rem 0; border: 0; border-top: 1px solid var(--border); }
.note-prose ul[data-type="taskList"] { list-style: none; padding-left: 0; }
.note-prose ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 0.65rem; }
.note-prose ul[data-type="taskList"] li > label { flex-shrink: 0; margin-top: 0.28rem; }
.note-prose ul[data-type="taskList"] li > div { min-width: 0; flex: 1; }
.note-prose p.is-editor-empty:first-child::before {
  content: attr(data-placeholder);
  float: left;
  height: 0;
  color: var(--text-tertiary);
  pointer-events: none;
}

@media (max-width: 640px) {
  .note-prose { padding: 1.5rem 1.25rem 4rem; }
}
```

- [ ] **Step 2: Run deterministic design checks**

Run:

```powershell
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run build
```

Expected: all exit 0.

- [ ] **Step 3: Commit typography**

Run:

```powershell
rtk git add src/index.css
rtk git diff --cached --check
rtk git commit -m "style: refine note typography and spacing"
```

### Task 5: Surface linked notes in project detail

**Files:**
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/components/projects/ProjectDetail.test.tsx`
- Modify: `src/views/ProjectsView.tsx`
- Modify: `src/views/ProjectsView.test.tsx`
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`

**Interfaces:**
- Consumes: `notesRepo.getNotesByProject(project.id)` from Plan 1 and `onOpenNote(noteId)` from App.
- Produces: project-detail Notes section that opens the exact note.

- [ ] **Step 1: Add failing ProjectDetail tests**

In `src/components/projects/ProjectDetail.test.tsx`, add:

```ts
vi.mock("../../db/repositories/notes", () => ({
  getNotesByProject: vi.fn().mockResolvedValue([
    {
      id: 44,
      title: "Project brief",
      content_markdown: "Body",
      project_id: 1,
      created_at: "2026-07-16T00:00:00Z",
      updated_at: "2026-07-16T00:00:00Z",
    },
  ]),
}));
```

Add `onOpenNote: vi.fn()` to `baseProps`. Append:

```tsx
it("renders linked notes and opens the exact note", async () => {
  await renderDetail();

  fireEvent.click(await screen.findByRole("button", { name: "Open note Project brief" }));

  expect(baseProps.onOpenNote).toHaveBeenCalledWith(44);
});
```

- [ ] **Step 2: Run and verify prop/UI failure**

Run:

```powershell
rtk npm run test:run -- src/components/projects/ProjectDetail.test.tsx
```

Expected: FAIL because `onOpenNote` is not a ProjectDetail prop and no linked-note button exists.

- [ ] **Step 3: Load and render project notes**

In `ProjectDetail.tsx`:

1. Import `StickyNote`, `Note`, and notes repository:

```ts
import { ArrowLeft, Columns3, List, Pencil, StickyNote, Trash2 } from "lucide-react";
import type { Note, Project, Task } from "../../db/types";
import * as notesRepo from "../../db/repositories/notes";
```

2. Add `onOpenNote: (noteId: number) => void` to `ProjectDetailProps` and destructure it.

3. Add state:

```ts
const [linkedNotes, setLinkedNotes] = useState<Note[]>([]);
```

4. Replace the mount effect with:

```ts
useEffect(() => {
  void loadTasks();
  void notesRepo.getNotesByProject(project.id)
    .then(setLinkedNotes)
    .catch(() => setLoadError("Couldn't load this project's tasks or notes."));
}, [project.id]);
```

5. Insert this section after the project description and before `Add Task to Project`:

```tsx
<section aria-labelledby="project-notes" className="space-y-2">
  <div className="flex items-center gap-2">
    <StickyNote size={16} strokeWidth={1.5} className="text-accent" />
    <h3 id="project-notes" className="font-serif text-lg text-text">Notes</h3>
  </div>
  {linkedNotes.length === 0 ? (
    <p className="text-sm text-text-tertiary">No notes linked to this project.</p>
  ) : (
    <div className="grid gap-2 sm:grid-cols-2">
      {linkedNotes.map((note) => (
        <button
          key={note.id}
          type="button"
          aria-label={`Open note ${note.title || "Untitled"}`}
          onClick={() => onOpenNote(note.id)}
          className="rounded-button border border-border bg-surface p-3 text-left transition-colors hover:border-accent/40 hover:bg-surface-elevated"
        >
          <span className="block truncate text-sm font-medium text-text">
            {note.title || "Untitled"}
          </span>
          <span className="mt-1 block truncate text-xs text-text-secondary">
            {note.content_markdown.replace(/[#*`>\-]/g, "").slice(0, 80) || "Empty note"}
          </span>
        </button>
      ))}
    </div>
  )}
</section>
```

- [ ] **Step 4: Thread the callback through ProjectsView and App**

Change `ProjectsView` props to:

```ts
export function ProjectsView({
  initialProjectId,
  onInitialProjectHandled,
  onOpenNote,
}: {
  initialProjectId?: number | null;
  onInitialProjectHandled?: () => void;
  onOpenNote: (noteId: number) => void;
}) {
```

Pass `onOpenNote={onOpenNote}` to `ProjectDetail`.

In `App.tsx`, change the projects view entry to:

```tsx
projects: (
  <ProjectsView
    initialProjectId={pendingProjectId}
    onInitialProjectHandled={onInitialProjectHandled}
    onOpenNote={onOpenNote}
  />
),
```

In `src/views/ProjectsView.test.tsx`, update every direct render to pass `onOpenNote={vi.fn()}`. For example:

```tsx
render(<ProjectsView onOpenNote={vi.fn()} />);
```

For a deep-link render, retain its existing props and add the required callback:

```tsx
render(
  <ProjectsView
    initialProjectId={3}
    onInitialProjectHandled={onHandled}
    onOpenNote={vi.fn()}
  />,
);
```

In `src/App.test.tsx`, replace the ProjectsView mock with:

```tsx
vi.mock("./views/ProjectsView", () => ({
  ProjectsView: ({
    initialProjectId,
    onOpenNote,
  }: {
    initialProjectId?: number | null;
    onOpenNote: (noteId: number) => void;
  }) => (
    <div>
      <p>Projects (initial: {initialProjectId ?? "none"})</p>
      <button type="button" onClick={() => onOpenNote(44)}>
        Open project note
      </button>
    </div>
  ),
}));
```

Append this test inside the existing `describe("App recent note navigation", ...)` block:

```tsx
it("hands a project-linked note id to Notes", () => {
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: "Search: project result" }));
  fireEvent.click(screen.getByRole("button", { name: "Open project note" }));

  expect(screen.getByText("Initial note: 44")).toBeInTheDocument();
});
```

This uses the existing `onOpenNote` navigation callback; do not add another routing state.

- [ ] **Step 5: Run linked-note navigation tests**

Run:

```powershell
rtk npm run test:run -- src/components/projects/ProjectDetail.test.tsx src/views/ProjectsView.test.tsx src/App.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit project backlinks**

Run:

```powershell
rtk git add src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx src/App.tsx src/App.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: surface linked notes in projects"
```

### Task 6: Plan 2 final verification

**Files:**
- Verify only

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: green Notes UX baseline for deletion and motion plans.

- [ ] **Step 1: Run focused tests**

Run:

```powershell
rtk npm run test:run -- src/lib/markdown.test.ts src/components/notes/NoteToolbar.test.tsx src/views/NotesView.test.tsx src/components/projects/ProjectDetail.test.tsx src/views/ProjectsView.test.tsx src/App.test.tsx
```

Expected: all PASS.

- [ ] **Step 2: Run full deterministic gates**

Run:

```powershell
rtk npm run check:contrast
rtk npm run check:ui-patterns
rtk npm run build
rtk npm run test:run
```

Expected: all exit 0.

- [ ] **Step 3: Manual Notes acceptance check**

Run:

```powershell
rtk npm run dev
```

At the printed local URL, verify:

```text
[ ] At 1200px width, note rail is 280px and editor content stays near 720px.
[ ] At 800px width, no horizontal page overflow appears.
[ ] On mobile-width emulation, selecting a note opens editor and Back returns to rail.
[ ] Search matches title and body without changing stored data.
[ ] Project filter shows linked notes only; No project shows unlinked notes.
[ ] Project picker links and unlinks active note.
[ ] Project detail lists linked notes and opens exact note.
[ ] Toolbar executes every approved format.
[ ] Pasted styled text keeps headings/lists but not foreign fonts/colors/classes.
[ ] Exported Markdown still opens cleanly in Obsidian.
[ ] Rapid typing followed by note switch retains final characters.
```

Stop the dev server after checking. If a check fails, fix only the owning Task 1–5 code, rerun focused tests, and amend with a new narrow commit; do not rewrite prior commits.

- [ ] **Step 4: Confirm commit sequence and dirty-tree preservation**

Run:

```powershell
rtk git log --oneline -5
rtk git status --short
```

Expected five Plan 2 commits, newest first, and unchanged unrelated dirty files. Do not create an empty verification commit.
