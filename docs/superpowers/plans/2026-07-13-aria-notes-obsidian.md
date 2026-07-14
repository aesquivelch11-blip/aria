# Aria Notes — Obsidian Export & Import — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Obsidian-compatible export (notes → .md files) and import (.md files → notes) so users can move notes between Aria and Obsidian.

**Architecture:** Uses Tauri's dialog plugin (@tauri-apps/plugin-dialog) for folder selection and fs plugin (@tauri-apps/plugin-fs) for file read/write. Export dumps all notes as `.md` files into a chosen folder. Import reads `.md` files from a chosen folder and creates notes. One-way, on-demand — no live sync (architecture ready for future sync adapter).

**Tech Stack:** @tauri-apps/plugin-dialog, @tauri-apps/plugin-fs, React 18

---

## Prerequisites
- Plans 1-2, 10 complete (foundation, DB schema, Notes with Tiptap editor)
- Tauri dialog and fs plugins must be installed and registered

---

## File Structure
```
src/lib/notesPort.ts, notesPort.test.ts
src/components/notes/ImportExportButtons.tsx
src/views/NotesView.tsx (modify — add buttons)
src-tauri/capabilities/default.json (modify — add dialog + fs permissions)
src-tauri/Cargo.toml (modify — add dialog + fs plugins)
src-tauri/src/lib.rs (modify — register plugins)
```

---

### Task 1: Install Tauri dialog and fs plugins

- [ ] **Step 1: Install npm packages**

Run: `npm install @tauri-apps/plugin-dialog @tauri-apps/plugin-fs`

- [ ] **Step 2: Add Rust dependencies**

In `src-tauri/Cargo.toml`, add to `[dependencies]`:

```toml
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
```

- [ ] **Step 3: Register plugins in lib.rs**

In `src-tauri/src/lib.rs`, add these plugin registrations in the `tauri::Builder::default()` chain (after the existing `.plugin(...)` calls):

```rust
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
```

- [ ] **Step 4: Add permissions to capabilities**

In `src-tauri/capabilities/default.json`, add to the `"permissions"` array:

```json
    "dialog:default",
    "dialog:allow-open",
    "fs:default",
    "fs:allow-read-text-file",
    "fs:allow-write-text-file",
    "fs:allow-read-dir",
    "fs:allow-mkdir",
    "fs:allow-exists"
```

- [ ] **Step 5: Verify Rust compiles**

Run: `cargo check` (in `src-tauri/`)
Expected: compiles without errors.

---

### Task 2: Create notesPort utilities (TDD)

**Files:** Create `src/lib/notesPort.ts`, `src/lib/notesPort.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/notesPort.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
  readDir: vi.fn(),
  writeTextFile: vi.fn(),
  mkdir: vi.fn(),
  exists: vi.fn(),
}));

vi.mock("../db/repositories/notes", () => ({
  getAllNotes: vi.fn(),
  createNote: vi.fn(),
}));

import { sanitizeFilename, parseFrontmatter } from "./notesPort";

describe("notesPort", () => {
  describe("sanitizeFilename", () => {
    it("removes invalid filename characters", () => {
      expect(sanitizeFilename("hello/world")).toBe("hello-world");
      expect(sanitizeFilename("test:file")).toBe("test-file");
      expect(sanitizeFilename("a<b>c")).toBe("a-b-c");
    });
    it("trims and limits length", () => {
      expect(sanitizeFilename("  spaces  ")).toBe("spaces");
      const long = "a".repeat(200);
      expect(sanitizeFilename(long).length).toBeLessThanOrEqual(100);
    });
    it("defaults to untitled for empty", () => {
      expect(sanitizeFilename("")).toBe("untitled");
    });
  });

  describe("parseFrontmatter", () => {
    it("parses YAML frontmatter", () => {
      const content = "---\ntitle: My Note\ndate: 2026-07-13\n---\n\nBody text";
      const result = parseFrontmatter(content);
      expect(result.title).toBe("My Note");
      expect(result.body).toBe("\nBody text");
    });
    it("returns full content as body when no frontmatter", () => {
      const content = "Just plain text";
      const result = parseFrontmatter(content);
      expect(result.title).toBe("");
      expect(result.body).toBe("Just plain text");
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/notesPort.test.ts`
Expected: FAIL — module `./notesPort` not found.

- [ ] **Step 3: Create src/lib/notesPort.ts**

```ts
import { open } from "@tauri-apps/plugin-dialog";
import { readTextFile, readDir, writeTextFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { getAllNotes, createNote } from "../db/repositories/notes";

export function sanitizeFilename(name: string): string {
  let cleaned = name.replace(/[<>:"/\\|?*]/g, "-").trim();
  if (cleaned.length > 100) cleaned = cleaned.slice(0, 100);
  if (!cleaned) cleaned = "untitled";
  return cleaned;
}

export function parseFrontmatter(content: string): { title: string; body: string } {
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!frontmatterMatch) return { title: "", body: content };

  const frontmatter = frontmatterMatch[1];
  const body = frontmatterMatch[2];
  const titleMatch = frontmatter.match(/^title:\s*(.+)$/m);
  return { title: titleMatch ? titleMatch[1].trim() : "", body };
}

export async function exportNotesToFolder(): Promise<number> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || typeof selected !== "string") return 0;

  const notes = await getAllNotes();
  let count = 0;
  for (const note of notes) {
    const filename = `${sanitizeFilename(note.title || `note-${note.id}`)}.md`;
    const filepath = `${selected}/${filename}`;
    const content = `---\ntitle: ${note.title || "Untitled"}\ncreated: ${note.created_at}\nupdated: ${note.updated_at}\n---\n\n${note.content_markdown}`;
    await writeTextFile(filepath, content);
    count++;
  }
  return count;
}

export async function importNotesFromFolder(): Promise<number> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || typeof selected !== "string") return 0;

  let count = 0;
  // Recursively read all .md files in the folder
  const entries = await readDir(selected, { recursive: true });
  for (const entry of entries) {
    if (entry.isFile && entry.name?.endsWith(".md")) {
      const content = await readTextFile(`${selected}/${entry.name}`);
      const parsed = parseFrontmatter(content);
      const title = parsed.title || entry.name.replace(/\.md$/, "");
      await createNote({ title, content_markdown: parsed.body });
      count++;
    }
  }
  return count;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/notesPort.test.ts`
Expected: PASS — all tests pass.

---

### Task 3: Create ImportExportButtons and wire into NotesView

**Files:** Create `src/components/notes/ImportExportButtons.tsx`, modify `src/views/NotesView.tsx`

- [ ] **Step 1: Create src/components/notes/ImportExportButtons.tsx`

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";
import { Download, Upload } from "lucide-react";
import { exportNotesToFolder, importNotesFromFolder } from "../../lib/notesPort";

export function ImportExportButtons({ onImportComplete }: { onImportComplete?: () => void }) {
  const [status, setStatus] = useState<string | null>(null);

  const handleExport = async () => {
    setStatus("Exporting...");
    try {
      const count = await exportNotesToFolder();
      setStatus(count > 0 ? `Exported ${count} notes.` : "Export cancelled.");
    } catch (e) {
      setStatus(`Export failed: ${e}`);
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
      setStatus(`Import failed: ${e}`);
    }
    setTimeout(() => setStatus(null), 3000);
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" onClick={handleExport} title="Export all notes as .md files (Obsidian-compatible)">
        <Download size={14} strokeWidth={1.5} /> Export
      </Button>
      <Button variant="ghost" onClick={handleImport} title="Import .md files from a folder">
        <Upload size={14} strokeWidth={1.5} /> Import
      </Button>
      {status && <span className="text-xs text-text-tertiary">{status}</span>}
    </div>
  );
}
```

- [ ] **Step 2: Wire into NotesView**

In `src/views/NotesView.tsx`, add import:

```tsx
import { ImportExportButtons } from "../components/notes/ImportExportButtons";
```

Then in the note list header area (where the "Notes" title and + button are), add the import/export buttons:

```tsx
<div className="flex items-center justify-between py-2">
  <h2 className="font-serif text-xl text-text">Notes</h2>
  <div className="flex items-center gap-2">
    <ImportExportButtons onImportComplete={loadNotes} />
    <Button onClick={handleNewNote}><Plus size={14} strokeWidth={1.5} /></Button>
  </div>
</div>
```

- [ ] **Step 3: Verify and commit**

Run: `npm run tauri dev`
Expected: Notes view has Export and Import buttons. Click Export → folder picker opens → choose a folder → all notes saved as .md files with frontmatter. Click Import → folder picker → reads .md files → creates notes.

```bash
git add -A
git commit -m "feat: notes — Obsidian-compatible export and import"
```

---

## Self-Review

**Spec coverage:**
- ✅ Export: all notes → .md files with YAML frontmatter (title, created, updated)
- ✅ Import: .md files with frontmatter → notes (title parsed from frontmatter, body as content_markdown)
- ✅ One-way, on-demand (no live sync — architecture ready for future sync adapter)
- ✅ Sanitize filenames (remove invalid characters, limit length)
- ✅ Recursive directory read for import
- ✅ Obsidian-compatible by design (standard markdown + frontmatter)
- ✅ Tests for sanitizeFilename and parseFrontmatter
