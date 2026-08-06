# Databases Refinement — Plan 1: Index Databases in Global Search

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make each Database findable by name in the global search palette (today only database rows are indexed, not the databases themselves).

**Architecture:** Add SQLite migration version 20 that creates FTS5 triggers (`databases_ai` / `databases_ad` / `databases_au`) keeping `search_index` in sync with the `databases` table, plus a one-time backfill. Then add the `database` entity type to the search palette icon map and the app's search-navigation switch. Navigation routing for `{ type: "database" }` already exists.

**Tech Stack:** Rust (tauri-plugin-sql migrations), SQLite FTS5, TypeScript, React, Vitest, `node:sqlite` (Node 22 built-in) for migration tests.

## Global Constraints

- Node 22; TypeScript strict mode; React 18; Vitest 2; Biome for format/lint.
- SQL migrations are **Up-only**, appended to the `vec![]` returned by `get_migrations()` in `src-tauri/src/migrations.rs`, with **strictly increasing** version numbers. The current highest version is **19**, so the new migration is **version 20**.
- `search_index` is an FTS5 virtual table with columns `(entity_type, entity_id, title, content)`. Entity type strings are lowercase singular (e.g. `note`, `task`, `database_row`). The new database entity type is the string `database`.
- Run the full JS test suite with `npm run test:run`. Run one file with `npx vitest run <path>`. Run one test by name with `npx vitest run <path> -t "<test name>"`.
- Do not run `npm run tauri build` or start the app; these plans are validated by unit tests + `npm run build` (tsc typecheck).
- After finishing a task, do not run project-wide lint/format; commit only the files the task changed.

## File Structure

- `src-tauri/src/migrations.rs` — MODIFY: append migration version 20 (triggers + backfill).
- `src/lib/databaseSearchIndex.test.ts` — CREATE: `node:sqlite` test proving the triggers + backfill index database names.
- `src/components/search/SearchPalette.tsx` — MODIFY: add `database` to the `ENTITY_ICONS` map.
- `src/components/search/SearchPalette.test.tsx` — MODIFY: add a test that a `database` result renders and is navigable.
- `src/App.tsx` — MODIFY: include `database` in the search-result navigation switch.

---

### Task 1: Migration 20 — index database names

**Files:**
- Create: `src/lib/databaseSearchIndex.test.ts`
- Modify: `src-tauri/src/migrations.rs` (insert new migration immediately after migration version 19's closing `},`, before the vec's closing `]` — currently line 785)

**Interfaces:**
- Consumes: nothing.
- Produces: `search_index` rows with `entity_type = 'database'`, `entity_id = databases.id`, `title = databases.name`, `content = databases.name`. Later plans and the search palette rely on this string `'database'`.

- [x] **Step 1: Write the failing test**

Create `src/lib/databaseSearchIndex.test.ts` with exactly this content:

```ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const { DatabaseSync } = process.getBuiltinModule(
  "node:sqlite",
) as typeof import("node:sqlite");

const MIGRATIONS_PATH = resolve(process.cwd(), "src-tauri/src/migrations.rs");

// Extract each migration's SQL block (both r#"..."# and "..." forms), in order.
function migrationSqlBlocks(source: string): string[] {
  const pattern = /sql:\s*(?:r#"([\s\S]*?)"#|"([\s\S]*?)")/g;
  const blocks: string[] = [];
  let match: RegExpExecArray | null = pattern.exec(source);
  while (match !== null) {
    blocks.push(match[1] ?? match[2] ?? "");
    match = pattern.exec(source);
  }
  return blocks;
}

function replay(blocks: string[]) {
  const db = new DatabaseSync(":memory:");
  for (const block of blocks) db.exec(block);
  return db;
}

function indexedDatabases(db: InstanceType<typeof DatabaseSync>): string[] {
  const rows = db
    .prepare("SELECT title FROM search_index WHERE entity_type = 'database'")
    .all() as { title: string }[];
  return rows.map((r) => r.title);
}

describe("database name search index", () => {
  const blocks = migrationSqlBlocks(readFileSync(MIGRATIONS_PATH, "utf8"));

  it("indexes a database by name on insert", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      expect(indexedDatabases(db)).toEqual(["Books"]);
    } finally {
      db.close();
    }
  });

  it("removes the index row on delete", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      db.exec("DELETE FROM databases WHERE name = 'Books';");
      expect(indexedDatabases(db)).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("re-indexes with the new name on update", () => {
    const db = replay(blocks);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Books', 'Book');");
      db.exec("UPDATE databases SET name = 'Reading' WHERE name = 'Books';");
      expect(indexedDatabases(db)).toEqual(["Reading"]);
    } finally {
      db.close();
    }
  });

  it("backfills databases that existed before migration 20", () => {
    // Replay every migration EXCEPT the last (migration 20), insert a database
    // while no trigger exists (so it is NOT indexed), then run migration 20 and
    // confirm the backfill statement indexed it.
    const beforeLast = blocks.slice(0, -1);
    const lastBlock = blocks[blocks.length - 1];
    const db = replay(beforeLast);
    try {
      db.exec("INSERT INTO databases (name, icon) VALUES ('Legacy', 'Book');");
      expect(indexedDatabases(db)).toEqual([]);
      db.exec(lastBlock);
      expect(indexedDatabases(db)).toEqual(["Legacy"]);
    } finally {
      db.close();
    }
  });
});
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/lib/databaseSearchIndex.test.ts`
Expected: FAIL. The first test reports `expected [] to equal [ 'Books' ]` (no `database` triggers exist yet). The backfill test also fails.

- [x] **Step 3: Add migration version 20**

In `src-tauri/src/migrations.rs`, find the end of the `vec![]`: migration version 19 ends with a `},` (currently around line 784) and the vec closes with `]` (currently line 785). Insert this new migration **between them** — after migration 19's `},`, before the `]`:

```rust
        Migration {
            version: 20,
            description: "index_database_names_in_search",
            kind: MigrationKind::Up,
            sql: "
                CREATE TRIGGER IF NOT EXISTS databases_ai AFTER INSERT ON databases BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('database', new.id, new.name, new.name);
                END;
                CREATE TRIGGER IF NOT EXISTS databases_ad AFTER DELETE ON databases BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS databases_au AFTER UPDATE ON databases BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('database', new.id, new.name, new.name);
                END;

                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'database', id, name, name FROM databases;
            ",
        },
```

- [x] **Step 4: Run the test and verify it passes**

Run: `npx vitest run src/lib/databaseSearchIndex.test.ts`
Expected: PASS (4 passed).

- [x] **Step 5: Confirm existing migration replay still passes**

Run: `npx vitest run src/lib/schemaDrift.test.ts`
Expected: PASS (unchanged). This proves migration 20 replays cleanly with every other migration.

- [x] **Step 6: Commit**

```bash
git add src/lib/databaseSearchIndex.test.ts src-tauri/src/migrations.rs
git commit -m "feat(db): index database names in global search"
```

---

### Task 2: Render and navigate `database` search results

**Files:**
- Modify: `src/components/search/SearchPalette.tsx:34-43` (the `ENTITY_ICONS` map)
- Modify: `src/components/search/SearchPalette.test.tsx` (add one test)
- Modify: `src/App.tsx:216-225` (the `onNavigate` entity-type switch)

**Interfaces:**
- Consumes: `search_index` rows with `entity_type = 'database'` from Task 1; `viewForNavigationIntent({ type: "database" })` (already returns `"databases"`); `DatabasesView` already accepts `initialDatabaseId` and calls `onInitialDatabaseHandled` (no change needed there).
- Produces: clicking/activating a `database` search result opens the Databases view with that database preselected.

- [x] **Step 1: Write the failing test**

In `src/components/search/SearchPalette.test.tsx`, add this test inside the `describe("SearchPalette", ...)` block (after the last existing test, before the closing `});`):

```ts
  it("renders and navigates a database result", async () => {
    const databaseResult: SearchResult = {
      entity_type: "database",
      entity_id: 7,
      title: "Books",
      snippet: "",
    };
    searchMock.mockResolvedValue([databaseResult]);
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<SearchPalette open onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole("combobox", { name: "Search everything" });
    fireEvent.change(input, { target: { value: "books" } });

    await waitFor(() => expect(searchMock).toHaveBeenCalledWith("books"));
    const option = await screen.findByText("Books");
    expect(option).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith(databaseResult);
  });
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/components/search/SearchPalette.test.tsx -t "renders and navigates a database result"`
Expected: FAIL. The palette maps `entity_type` to an icon via `ENTITY_ICONS[result.entity_type]`; `database` is missing, so the icon lookup is `undefined` and rendering the option throws (React cannot render `undefined` as a component), failing the test.

- [x] **Step 3: Add the `database` icon**

In `src/components/search/SearchPalette.tsx`, the `ENTITY_ICONS` map currently ends:

```ts
const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
  habit: ListChecks,
  database_row: Database,
};
```

Add a `database` entry (reuse the already-imported `Database` icon):

```ts
const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
  habit: ListChecks,
  database: Database,
  database_row: Database,
};
```

- [x] **Step 4: Run the test and verify it passes**

Run: `npx vitest run src/components/search/SearchPalette.test.tsx -t "renders and navigates a database result"`
Expected: PASS.

- [x] **Step 5: Route the `database` result in App**

In `src/App.tsx`, the search-palette `onNavigate` (lines ~215-228) currently is:

```tsx
          onNavigate={(result: SearchResult) => {
            if (
              result.entity_type === "task" ||
              result.entity_type === "note" ||
              result.entity_type === "project" ||
              result.entity_type === "database_row" ||
              result.entity_type === "habit" ||
              result.entity_type === "goal" ||
              result.entity_type === "checkpoint" ||
              result.entity_type === "mission"
            ) {
              navigateTo({ type: result.entity_type, id: result.entity_id });
            }
          }}
```

Add `database` to the condition:

```tsx
          onNavigate={(result: SearchResult) => {
            if (
              result.entity_type === "task" ||
              result.entity_type === "note" ||
              result.entity_type === "project" ||
              result.entity_type === "database" ||
              result.entity_type === "database_row" ||
              result.entity_type === "habit" ||
              result.entity_type === "goal" ||
              result.entity_type === "checkpoint" ||
              result.entity_type === "mission"
            ) {
              navigateTo({ type: result.entity_type, id: result.entity_id });
            }
          }}
```

- [x] **Step 6: Typecheck the App change**

Run: `npm run build`
Expected: PASS (no TypeScript errors). `navigateTo` accepts `{ type: "database"; id: number }` because `NavigationIntent` already includes that variant (`src/lib/navigation.ts`), and `viewForNavigationIntent` already maps it to `"databases"` (covered by `src/lib/navigation.test.ts`).

- [x] **Step 7: Commit**

```bash
git add src/components/search/SearchPalette.tsx src/components/search/SearchPalette.test.tsx src/App.tsx
git commit -m "feat(search): show and open Database results in the palette"
```

---

## Self-Review

- **Spec coverage:** Covers spec user stories 44 ("databases findable by name in global search") and the "Index database names in global search" implementation decision (ADR-0006). No folders/pins here (correctly out of scope for this plan).
- **Placeholder scan:** None — all code is verbatim.
- **Type consistency:** entity type string `'database'` is used identically in the migration, `ENTITY_ICONS`, and the App switch; `NavigationIntent` already declares `{ type: "database"; id: number }`.
- **Dependency note:** This plan blocks nothing structurally but its migration (version 20) must land before any later plan adds a migration — later plans in this batch do **not** add migrations, so 20 is the only new version. If a future plan needs a migration, it uses version 21.
