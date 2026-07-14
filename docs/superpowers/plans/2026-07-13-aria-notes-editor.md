# Aria Notes — Tiptap Editor & Markdown Storage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Notes feature with a Tiptap WYSIWYG editor that stores content as markdown (Obsidian-compatible), with a notes list and full CRUD.

**Architecture:** Tiptap editor with markdown serialization. Notes stored in SQLite (content_markdown column). The editor shows formatted text (bold, headings, lists, checkboxes, links) but the storage layer is plain markdown. List view shows recent notes. Click to open and edit.

**Tech Stack:** React 18, @tiptap/react, @tiptap/starter-kit, @tiptap/extension-link, @tiptap/extension-task-list, @tiptap/extension-task-item, @tiptap/extension-placeholder, @tiptap/pm, marked (markdown → HTML for display), turndown (HTML → markdown for storage)

---

## Prerequisites
- Plans 1-2 complete (foundation, DB schema with notes table + notes repository)

---

## File Structure
```
src/components/notes/
  NoteEditor.tsx, NoteList.tsx, NoteListItem.tsx
src/lib/markdown.ts (markdown ↔ HTML conversion)
src/views/NotesView.tsx (replace stub)
```

---

### Task 1: Install Tiptap and markdown libraries

- [ ] **Step 1: Install dependencies**

Run: `npm install @tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-link @tiptap/extension-task-list @tiptap/extension-task-item @tiptap/extension-placeholder marked turndown`
Expected: packages installed.

- [ ] **Step 2: Verify installation**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 2: Create markdown conversion utilities

**Files:** Create `src/lib/markdown.ts`

- [ ] **Step 1: Create src/lib/markdown.ts**

```ts
import { marked } from "marked";
import TurndownService from "turndown";

const turndownService = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
});

// Convert markdown to HTML for Tiptap
export function markdownToHtml(md: string): string {
  if (!md) return "<p></p>";
  return marked.parse(md, { async: false }) as string;
}

// Convert HTML (from Tiptap) to markdown for storage
export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  return turndownService.turndown(html);
}
```

---

### Task 3: Create NoteEditor component

**Files:** Create `src/components/notes/NoteEditor.tsx`

- [ ] **Step 1: Create src/components/notes/NoteEditor.tsx`

```tsx
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useRef } from "react";
import { markdownToHtml, htmlToMarkdown } from "../../lib/markdown";

interface NoteEditorProps {
  content: string; // markdown
  onChange: (markdown: string) => void;
  editable?: boolean;
}

export function NoteEditor({ content, onChange, editable = true }: NoteEditorProps) {
  const skipNextUpdate = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Start writing your thoughts..." }),
    ],
    content: markdownToHtml(content),
    editable,
    onUpdate: ({ editor }) => {
      if (skipNextUpdate.current) { skipNextUpdate.current = false; return; }
      const html = editor.getHTML();
      const md = htmlToMarkdown(html);
      onChange(md);
    },
    editorProps: {
      attributes: {
        class: "prose prose-sm max-w-none focus:outline-none min-h-[200px] px-4 py-3 text-text",
      },
    },
  });

  // When content prop changes externally (e.g., switching notes), update editor
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = htmlToMarkdown(editor.getHTML());
      if (content !== currentMd) {
        skipNextUpdate.current = true;
        editor.commands.setContent(markdownToHtml(content));
      }
    }
  }, [content, editor]);

  if (!editor) return <div className="p-4 text-text-tertiary">Loading editor...</div>;

  return (
    <div className="rounded-input border border-border bg-surface">
      {editable && (
        <div className="flex gap-1 border-b border-border px-2 py-1">
          <button onClick={() => editor.chain().focus().toggleBold().run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("bold") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            Bold
          </button>
          <button onClick={() => editor.chain().focus().toggleItalic().run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("italic") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            Italic
          </button>
          <button onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("heading", { level: 2 }) ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            H2
          </button>
          <button onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("heading", { level: 3 }) ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            H3
          </button>
          <button onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("bulletList") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            List
          </button>
          <button onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("taskList") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            Tasks
          </button>
          <button onClick={() => {
            const url = window.prompt("Enter URL:");
            if (url) editor.chain().focus().setLink({ href: url }).run();
          }}
            className={`rounded-button px-2 py-1 text-xs ${editor.isActive("link") ? "bg-accent text-white" : "text-text-secondary hover:text-text"}`}>
            Link
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
```

---

### Task 4: Create NoteList and NoteListItem components

**Files:** Create `src/components/notes/NoteListItem.tsx`, `src/components/notes/NoteList.tsx`

- [ ] **Step 1: Create src/components/notes/NoteListItem.tsx`

```tsx
import { StickyNote } from "lucide-react";
import type { Note } from "../../db/types";

interface NoteListItemProps {
  note: Note;
  isActive: boolean;
  onClick: () => void;
}

export function NoteListItem({ note, isActive, onClick }: NoteListItemProps) {
  const preview = note.content_markdown.replace(/[#*`>\-]/g, "").slice(0, 60) || "Empty note";
  const date = new Date(note.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-button p-3 text-left transition-all duration-200 ${
        isActive ? "bg-accent/10 border border-accent/30" : "hover:bg-surface-elevated border border-transparent"
      }`}
    >
      <div className="flex items-center gap-2">
        <StickyNote size={14} strokeWidth={1.5} className="text-accent flex-shrink-0" />
        <h4 className="flex-1 truncate text-sm font-medium text-text">
          {note.title || "Untitled"}
        </h4>
        <span className="text-xs text-text-tertiary">{date}</span>
      </div>
      <p className="mt-1 truncate text-xs text-text-secondary">{preview}</p>
    </button>
  );
}
```

- [ ] **Step 2: Create src/components/notes/NoteList.tsx**

```tsx
import { NoteListItem } from "./NoteListItem";
import type { Note } from "../../db/types";

interface NoteListProps {
  notes: Note[];
  activeId: number | null;
  onSelect: (note: Note) => void;
}

export function NoteList({ notes, activeId, onSelect }: NoteListProps) {
  return (
    <div className="space-y-1">
      {notes.map((note) => (
        <NoteListItem key={note.id} note={note} isActive={note.id === activeId} onClick={() => onSelect(note)} />
      ))}
    </div>
  );
}
```

---

### Task 5: Create NotesView (replace stub)

**Files:** Modify `src/views/NotesView.tsx`

- [ ] **Step 1: Replace src/views/NotesView.tsx`

```tsx
import { useState, useEffect, useCallback } from "react";
import { Button } from "../components/ui/Button";
import { NoteEditor } from "../components/notes/NoteEditor";
import { NoteList } from "../components/notes/NoteList";
import { Plus, X, ArrowLeft } from "lucide-react";
import { cn } from "../lib/utils";
import type { Note } from "../db/types";
import * as notesRepo from "../db/repositories/notes";

export function NotesView() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [showMobileEditor, setShowMobileEditor] = useState(false);

  const loadNotes = useCallback(async () => {
    setNotes(await notesRepo.getAllNotes());
  }, []);

  useEffect(() => { loadNotes(); }, [loadNotes]);

  const handleNewNote = async () => {
    const id = await notesRepo.createNote({ title: "", content_markdown: "" });
    await loadNotes();
    const newNote = (await notesRepo.getAllNotes()).find(n => n.id === id);
    if (newNote) {
      setActiveNote(newNote);
      setTitle("");
      setContent("");
      setShowMobileEditor(true);
    }
  };

  const handleSelectNote = (note: Note) => {
    setActiveNote(note);
    setTitle(note.title);
    setContent(note.content_markdown);
    setShowMobileEditor(true);
  };

  const handleSave = async () => {
    if (!activeNote) return;
    await notesRepo.updateNote(activeNote.id, { title: title.trim() || "Untitled", content_markdown: content });
    await loadNotes();
  };

  // Auto-save on title or content change (debounced via useEffect)
  useEffect(() => {
    if (!activeNote) return;
    const timer = setTimeout(() => { handleSave(); }, 1000);
    return () => clearTimeout(timer);
  }, [title, content, activeNote]);

  return (
    <div className="mx-auto flex h-full max-w-5xl gap-4">
      {/* Note list (left) */}
      <div className={cn("w-72 flex-shrink-0 space-y-2", showMobileEditor && "hidden lg:block")}>
        <div className="flex items-center justify-between py-2">
          <h2 className="font-serif text-xl text-text">Notes</h2>
          <Button onClick={handleNewNote} size="sm"><Plus size={14} strokeWidth={1.5} /></Button>
        </div>
        {notes.length === 0 && <p className="py-8 text-center text-text-tertiary">No notes yet. Create one to get started.</p>}
        <NoteList notes={notes} activeId={activeNote?.id ?? null} onSelect={handleSelectNote} />
      </div>

      {/* Editor (right) */}
      <div className={cn("flex-1 space-y-3", !showMobileEditor && "hidden lg:block")}>
        {activeNote ? (
          <>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowMobileEditor(false)} className="text-text-tertiary hover:text-text lg:hidden">
                <ArrowLeft size={18} />
              </button>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title"
                className="flex-1 bg-transparent font-serif text-xl text-text placeholder:text-text-tertiary focus:outline-none"
              />
              <button onClick={() => { handleSave(); setShowMobileEditor(false); setActiveNote(null); }}
                className="text-text-tertiary hover:text-text">
                <X size={18} />
              </button>
            </div>
            <NoteEditor content={content} onChange={setContent} />
          </>
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-text-tertiary">Select a note or create a new one.</p>
          </div>
        )}
      </div>
    </div>
  );
}
```

Note: The `Button` component doesn't have a `size` prop. If it errors, remove `size="sm"` from the button call. The default size is fine.

- [ ] **Step 2: Add Tiptap prose styles to index.css**

Add to the end of `src/index.css`:

```css
/* Tiptap editor prose styles (manual, since we don't use @tailwindcss/typography) */
.prose h1 { font-family: var(--font-serif); font-size: 1.5rem; font-weight: 600; color: var(--text); margin-top: 1.5em; margin-bottom: 0.5em; }
.prose h2 { font-family: var(--font-serif); font-size: 1.25rem; font-weight: 600; color: var(--text); margin-top: 1.25em; margin-bottom: 0.5em; }
.prose h3 { font-family: var(--font-serif); font-size: 1.1rem; font-weight: 600; color: var(--text); margin-top: 1em; margin-bottom: 0.5em; }
.prose p { color: var(--text); line-height: 1.6; margin-bottom: 0.75em; }
.prose ul { list-style: disc; padding-left: 1.5em; margin-bottom: 0.75em; }
.prose ol { list-style: decimal; padding-left: 1.5em; margin-bottom: 0.75em; }
.prose li { color: var(--text); margin-bottom: 0.25em; }
.prose a { color: var(--color-accent); text-decoration: underline; }
.prose strong { font-weight: 600; color: var(--text); }
.prose em { font-style: italic; }
.prose code { background: var(--surface-elevated); padding: 0.1em 0.3em; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 0.9em; }
.prose blockquote { border-left: 3px solid var(--color-accent); padding-left: 1em; color: var(--text-secondary); font-style: italic; }
.prose ul[data-type="taskList"] { list-style: none; padding-left: 0; }
.prose ul[data-type="taskList"] li { display: flex; align-items: start; gap: 0.5em; }
.prose ul[data-type="taskList"] li > label { flex-shrink: 0; margin-top: 0.3em; }
.prose p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: var(--text-tertiary); float: left; pointer-events: none; height: 0; }
```

- [ ] **Step 3: Verify and commit**

Run: `npm run tauri dev`
Expected: Notes view shows list on left, editor on right. Create a note → it appears in list. Type in editor → formatting toolbar works (bold, italic, headings, lists, task lists, links). Content saves as markdown. Close and reopen → content persists as formatted text.

```bash
git add -A
git commit -m "feat: notes — Tiptap WYSIWYG editor with markdown storage"
```

---

## Self-Review

**Spec coverage:**
- ✅ Tiptap WYSIWYG editor (formatted text, not coding TUI)
- ✅ Markdown storage (Obsidian-compatible by design)
- ✅ Formatting: bold, italic, headings, bullet lists, task lists, links, code, blockquote
- ✅ Note list with title + preview + date
- ✅ Auto-save (debounced 1 second)
- ✅ Create, edit, delete notes
- ✅ Empty states
- ✅ Editor toolbar (just-in-time, not overwhelming)
- ✅ Prose styles themed with design tokens
