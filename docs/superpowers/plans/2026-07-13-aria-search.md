# Aria Global Search (FTS5) & Search Palette — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build global search across tasks, notes, goals, projects, and milestones using SQLite FTS5, triggered by Ctrl+F, showing grouped results in a centered palette overlay.

**Architecture:** FTS5 virtual table mirroring key text from all entities. A Tauri command or tauri-plugin-sql query searches the FTS5 table. The search palette is a React overlay component listening for Ctrl+F globally. Results grouped by type (Task, Note, Goal, Project, Checkpoint) with click-to-navigate.

**Tech Stack:** SQLite FTS5, React 18, lucide-react, Vitest

---

## Prerequisites
- Plans 1-2 complete (foundation, DB schema, all repositories)
- tauri-plugin-sql supports FTS5 virtual tables

---

## File Structure
```
src-tauri/src/migrations.rs (modify — add FTS5 migration)
src/db/repositories/search.ts, search.test.ts
src/components/search/SearchPalette.tsx
src/App.tsx (modify — wire Ctrl+F + render palette)
```

---

### Task 1: Add FTS5 migration and triggers

**Files:** Modify `src-tauri/src/migrations.rs`

- [ ] **Step 1: Add migration v3 for FTS5**

In `src-tauri/src/migrations.rs`, add a third migration to the `vec!`:

```rust
        Migration {
            version: 3,
            description: "create_fts5_search_index",
            sql: "
                CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
                    entity_type, entity_id, title, content
                );

                -- Triggers to keep search_index in sync with tasks
                CREATE TRIGGER IF NOT EXISTS tasks_ai AFTER INSERT ON tasks BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('task', new.id, new.title, new.notes);
                END;
                CREATE TRIGGER IF NOT EXISTS tasks_ad AFTER DELETE ON tasks BEGIN
                    DELETE FROM search_index WHERE entity_type = 'task' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS tasks_au AFTER UPDATE ON tasks BEGIN
                    DELETE FROM search_index WHERE entity_type = 'task' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('task', new.id, new.title, new.notes);
                END;

                -- Triggers for notes
                CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('note', new.id, new.title, new.content_markdown);
                END;
                CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
                    DELETE FROM search_index WHERE entity_type = 'note' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
                    DELETE FROM search_index WHERE entity_type = 'note' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('note', new.id, new.title, new.content_markdown);
                END;

                -- Triggers for projects
                CREATE TRIGGER IF NOT EXISTS projects_ai AFTER INSERT ON projects BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('project', new.id, new.name, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS projects_ad AFTER DELETE ON projects BEGIN
                    DELETE FROM search_index WHERE entity_type = 'project' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS projects_au AFTER UPDATE ON projects BEGIN
                    DELETE FROM search_index WHERE entity_type = 'project' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('project', new.id, new.name, new.description);
                END;

                -- Triggers for big_goals
                CREATE TRIGGER IF NOT EXISTS big_goals_ai AFTER INSERT ON big_goals BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('goal', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS big_goals_ad AFTER DELETE ON big_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'goal' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS big_goals_au AFTER UPDATE ON big_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'goal' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('goal', new.id, new.title, new.description);
                END;

                -- Triggers for checkpoint_goals
                CREATE TRIGGER IF NOT EXISTS checkpoints_ai AFTER INSERT ON checkpoint_goals BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('checkpoint', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS checkpoints_ad AFTER DELETE ON checkpoint_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'checkpoint' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS checkpoints_au AFTER UPDATE ON checkpoint_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'checkpoint' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('checkpoint', new.id, new.title, new.description);
                END;

                -- Triggers for missions
                CREATE TRIGGER IF NOT EXISTS missions_ai AFTER INSERT ON missions BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('mission', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS missions_ad AFTER DELETE ON missions BEGIN
                    DELETE FROM search_index WHERE entity_type = 'mission' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS missions_au AFTER UPDATE ON missions BEGIN
                    DELETE FROM search_index WHERE entity_type = 'mission' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('mission', new.id, new.title, new.description);
                END;
            ",
            kind: MigrationKind::Up,
        },
```

- [ ] **Step 2: Verify Rust compiles and migration runs**

Run: `npm run tauri dev`
Expected: app launches, migration v3 runs creating FTS5 table + triggers. Close the app.

---

### Task 2: Create search repository (TDD)

**Files:** Create `src/db/repositories/search.ts`, `src/db/repositories/search.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/db/repositories/search.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import "../test/mocks/tauri-sql";
import { search } from "./search";

describe("search repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("search returns results grouped by type", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      { entity_type: "task", entity_id: 1, title: "Buy groceries", snippet: "Buy <b>groceries</b>" },
      { entity_type: "note", entity_id: 5, title: "Ideas", snippet: "shopping <b>groceries</b> list" },
    ]);
    const results = await search("groceries");
    expect(results).toHaveLength(2);
    expect(results[0].entity_type).toBe("task");
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("search_index MATCH"),
      expect.any(Array)
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/db/repositories/search.test.ts`
Expected: FAIL — module `./search` not found.

- [ ] **Step 3: Create src/db/repositories/search.ts**

```ts
import { getDb } from "../index";

export interface SearchResult {
  entity_type: string;
  entity_id: number;
  title: string;
  snippet: string;
}

export async function search(query: string): Promise<SearchResult[]> {
  if (!query.trim()) return [];
  const db = await getDb();
  // FTS5 MATCH query — escape special characters for safety
  const escapedQuery = query.replace(/["\\]/g, "").trim();
  if (!escapedQuery) return [];
  return db.select<SearchResult[]>(
    `SELECT entity_type, entity_id, title, snippet(search_index, 2, '<b>', '</b>', '...', 20) as snippet
     FROM search_index
     WHERE search_index MATCH $1
     ORDER BY rank
     LIMIT 50`,
    [escapedQuery]
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/db/repositories/search.test.ts`
Expected: PASS.

---

### Task 3: Create SearchPalette component

**Files:** Create `src/components/search/SearchPalette.tsx`

- [ ] **Step 1: Create src/components/search/SearchPalette.tsx`

```tsx
import { useState, useEffect, useRef, useCallback } from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/utils";
import { search, type SearchResult } from "../../db/repositories/search";

interface SearchPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (result: SearchResult) => void;
}

const ENTITY_ICONS: Record<string, string> = {
  task: "✓", note: "📝", project: "📁", goal: "🎯", checkpoint: "🏔️", mission: "🧭",
};

export function SearchPalette({ open, onClose, onNavigate }: SearchPaletteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setResults([]);
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const doSearch = useCallback(async () => {
    if (!query.trim()) { setResults([]); return; }
    const r = await search(query);
    setResults(r);
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(doSearch, 200);
    return () => clearTimeout(timer);
  }, [query, doSearch]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { onClose(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setSelectedIndex((p) => Math.min(p + 1, results.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setSelectedIndex((p) => Math.max(p - 1, 0)); }
    if (e.key === "Enter" && results[selectedIndex]) {
      onNavigate(results[selectedIndex]);
      onClose();
    }
  };

  if (!open) return null;

  // Group results by type
  const grouped = results.reduce((acc, r) => {
    if (!acc[r.entity_type]) acc[r.entity_type] = [];
    acc[r.entity_type].push(r);
    return acc;
  }, {} as Record<string, SearchResult[]>);

  let flatIndex = 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-xl glass rounded-card border border-border shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Search size={18} strokeWidth={1.5} className="text-text-tertiary" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search everything..."
            className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
          />
          <button onClick={onClose} className="text-text-tertiary hover:text-text"><X size={16} /></button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 && query.trim() && (
            <p className="py-6 text-center text-sm text-text-tertiary">No results found.</p>
          )}
          {Object.entries(grouped).map(([type, items]) => (
            <div key={type}>
              <p className="px-2 py-1 text-xs font-medium uppercase tracking-wide text-text-tertiary">{type}s</p>
              {items.map((r) => {
                const idx = flatIndex++;
                return (
                  <button
                    key={`${r.entity_type}-${r.entity_id}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => { onNavigate(r); onClose(); }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-button px-3 py-2 text-left transition-colors",
                      idx === selectedIndex ? "bg-accent/10" : "hover:bg-surface-elevated"
                    )}
                  >
                    <span className="text-sm">{ENTITY_ICONS[r.entity_type] ?? "•"}</span>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm text-text">{r.title || "Untitled"}</p>
                      <p className="truncate text-xs text-text-tertiary" dangerouslySetInnerHTML={{ __html: r.snippet }} />
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

---

### Task 4: Wire Ctrl+F and SearchPalette into App

**Files:** Modify `src/App.tsx`

- [ ] **Step 1: Add search palette to App**

In `src/App.tsx`, add imports:

```tsx
import { SearchPalette } from "./components/search/SearchPalette";
import type { SearchResult } from "./db/repositories/search";
```

Add state in the `App()` function:

```tsx
  const [searchOpen, setSearchOpen] = useState(false);
```

Add a global keydown listener (in a useEffect):

```tsx
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "f") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
```

Add the SearchPalette component before the closing `</ThemeProvider>`:

```tsx
      <SearchPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={(result: SearchResult) => {
          // Navigate to the entity — for v1, just switch the view
          if (result.entity_type === "task" || result.entity_type === "checkpoint") setActiveView("tasks");
          else if (result.entity_type === "note") setActiveView("notes");
          else if (result.entity_type === "project") setActiveView("projects");
          else if (result.entity_type === "goal" || result.entity_type === "mission") setActiveView("goals");
        }}
      />
```

- [ ] **Step 2: Verify and commit**

Run: `npm run tauri dev`
Expected: Press Ctrl+F → search palette appears (glassmorphism, centered, blurred backdrop). Type a query → results appear grouped by type. Arrow keys navigate, Enter selects. Click a result → navigates to the relevant view. Escape closes.

```bash
git add -A
git commit -m "feat: global search — FTS5 index, search palette, Ctrl+F"
```

---

## Self-Review

**Spec coverage:**
- ✅ Global search across tasks, notes, goals, projects, checkpoints, missions
- ✅ SQLite FTS5 (built-in, no extra dependency)
- ✅ Ctrl+F opens search palette
- ✅ Results grouped by type
- ✅ Click result to navigate to entity's view
- ✅ Debounced search (200ms)
- ✅ Keyboard navigation (arrows, enter, escape)
- ✅ Glassmorphism palette (blur, centered overlay)
- ✅ Triggers keep FTS5 index in sync with all tables
- ✅ Test for search repository
