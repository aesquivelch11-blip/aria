# Plan 3: Habit Search Integration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make habits searchable from the app-wide SearchPalette (Ctrl+F). Selecting a habit from search results navigates to the Habits tab AND opens the edit form pre-populated with that habit. Habits soft-deleted via `active = 0` drop out of search automatically.

**Architecture:** Three changes:
1. **Rust migration `version: 14`** — three triggers keep `search_index` in sync with the `habits` table: insert, update (title/description), and a real `AFTER DELETE` trigger as defense in depth even though the app uses soft-delete.
2. **`SearchPalette`** — add `ListChecks` to `ENTITY_ICONS`, no other changes needed.
3. **App.tsx → HabitsView deep-link** — add a `pendingHabitIdRef` to `App.tsx`, plumbed into `HabitsView` via a prop. When search navigates to a habit, set the ref, set the view to `habits`, and `HabitsView` opens the edit form on mount when the ref is non-null.

**Tech Stack:** Rust (Tauri migrations), TypeScript (App router, SearchPalette, HabitsView), React 18, SQLite FTS5.

## Global Constraints

- The `search_index` FTS5 virtual table is defined at `src-tauri/src/migrations.rs` as `CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(entity_type, entity_id, title, content)`. **Verified to exist** — read step 1 below.
- The latest existing migration version is **13**. This plan adds migration **14**.
- The FTS5 search_index is populated by `INSERT INTO search_index(entity_type, entity_id, title, content)` triggers on source tables. Existing trigger pattern is `AFTER INSERT/UPDATE/DELETE ON <table>` blocks. Follow that pattern exactly.
- `SearchResult` type in `src/db/repositories/search.ts` already has `entity_type`, `entity_id`, `title`, `snippet` — no change needed.
- `ENTITY_ICONS` in `src/components/search/SearchPalette.tsx:21` is a `Record<string, LucideIcon>`. Add habit with `ListChecks` icon. **Verified** by reading the file in step 1.
- **The deep-link mechanism** is a `useRef<number | null>` in `App.tsx`, passed to `HabitsView` as `pendingHabitIdRef={pendingHabitIdRef}`. HabitsView checks it on mount and when pendingHabitId changes via a useEffect. When it consumes the id, it sets the ref to null.
- Run `rtk npm run check:design` and `rtk npm run check` once at the end (Rust changes are not covered by JS guardrails — a manual smoke test is required, see step 6 below).

---

## File structure

- `src-tauri/src/migrations.rs` — add migration version 14 (habit FTS5 triggers)
- `src/components/search/SearchPalette.tsx` — add `ListChecks` icon to lucide import and `ENTITY_ICONS`
- `src/App.tsx` — add `pendingHabitIdRef`, plumb through to `HabitsView`
- `src/views/HabitsView.tsx` — accept `pendingHabitIdRef`, consume on mount
- `src/db/repositories/search.test.ts` — add habit search test

### Task 1: Verify preconditions

- [ ] **Step 1: Verify the search_index schema and latest migration version**

Run: `rtk grep 'CREATE VIRTUAL TABLE.*search_index' src-tauri/src/migrations.rs`

Expected: One match. The exact line is:

```
CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(entity_type, entity_id, title, content)
```

If the match is absent or different, **stop and report** — do not guess.

Run: `rtk grep 'version: 13' src-tauri/src/migrations.rs`

Expected: At least one match. The latest existing migration is version 13. If not, **stop and report**.

- [ ] **Step 2: Verify SearchPalette's entity-type icon pattern**

Run: `rtk read src/components/search/SearchPalette.tsx | rtk grep 'ENTITY_ICONS\|entity_type'`

Expected: `ENTITY_ICONS: Record<string, LucideIcon>` with a list of types (task, note, project, etc.). The render path uses `ENTITY_ICONS[result.entity_type]` to pick an icon.

### Task 2: Add FTS5 triggers for habits in Rust

**Files:**
- Modify: `src-tauri/src/migrations.rs`

- [ ] **Step 1: Find the closing of the `vec![ ... Migration { ... }, ... ]` in `get_migrations`**

Open `src-tauri/src/migrations.rs`. Find the `pub fn get_migrations() -> Vec<Migration>` function. Find the last migration entry (the `version: 13` one). Note its closing `},` line and the `]` line that closes the `vec!`.

- [ ] **Step 2: Add migration version 14**

Insert the following block immediately BEFORE the closing `]` of the `vec!`:

```rust
    Migration {
        version: 14,
        description: "add_habit_fts5_search_triggers",
        kind: MigrationKind::Up,
        sql: r#"
            CREATE TRIGGER IF NOT EXISTS habit_search_ai
            AFTER INSERT ON habits
            BEGIN
                INSERT INTO search_index(entity_type, entity_id, title, content)
                VALUES ('habit', NEW.id, NEW.title, IFNULL(NEW.description, ''));
            END;

            CREATE TRIGGER IF NOT EXISTS habit_search_au
            AFTER UPDATE OF title, description ON habits
            BEGIN
                DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                VALUES ('habit', NEW.id, NEW.title, IFNULL(NEW.description, ''));
            END;

            CREATE TRIGGER IF NOT EXISTS habit_search_ad
            AFTER DELETE ON habits
            BEGIN
                DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
            END;

            CREATE TRIGGER IF NOT EXISTS habit_search_archive
            AFTER UPDATE OF active ON habits
            WHEN NEW.active = 0
            BEGIN
                DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
            END;
        "#,
    },
```

Trigger naming:
- `habit_search_ai` — INSERT (matches existing `task_search_ai`/`note_search_ai` convention)
- `habit_search_au` — UPDATE
- `habit_search_ad` — DELETE (defense in depth; the app uses soft-delete but a future purge must not orphan search rows)
- `habit_search_archive` — soft-delete (`active = 0`); named explicitly to clarify intent

- [ ] **Step 3: Verify Rust compiles**

Run: `rtk cargo check --manifest-path src-tauri/Cargo.toml`

Expected: Compilation succeeds. If errors, fix and re-run.

### Task 3: Add habit icon to SearchPalette

**Files:**
- Modify: `src/components/search/SearchPalette.tsx`

- [ ] **Step 1: Add `ListChecks` to the lucide import**

In `src/components/search/SearchPalette.tsx`, find the existing import block:

```ts
import {
  CheckSquare,
  Compass,
  FolderKanban,
  Mountain,
  Search,
  StickyNote,
  Target,
  X,
} from "lucide-react";
```

Replace with:

```ts
import {
  CheckSquare,
  Compass,
  FolderKanban,
  ListChecks,
  Mountain,
  Search,
  StickyNote,
  Target,
  X,
} from "lucide-react";
```

- [ ] **Step 2: Add `habit` to `ENTITY_ICONS`**

Find the `ENTITY_ICONS` constant (line ~21):

```ts
const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
};
```

Replace with:

```ts
const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
  habit: ListChecks,
};
```

The `groupedResults.map(...)` block already iterates `Object.entries(...)` and uses `ENTITY_ICONS[result.entity_type]` — no change needed there. The heading shows `{type}s` (e.g., "habits"), which is correct.

### Task 4: Add the deep-link plumbing in App.tsx

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Read App.tsx to find the search-navigation handler**

Run: `rtk read src/App.tsx | rtk grep -n 'onNavigate\|SearchPalette\|handleSearch\|switch.*entity_type'`

Identify:
- The function that handles `onNavigate(result)` from `SearchPalette`
- Where `SearchPalette` is rendered
- The `setView` setter (used to switch tabs)
- Where `HabitsView` is rendered with its existing props

- [ ] **Step 2: Add `pendingHabitIdRef`**

Add to the imports in `src/App.tsx` (it's already in `react` if `useState` is used; otherwise add):

```ts
import { useRef, useState } from "react";
```

Add a ref near the other state declarations:

```ts
const pendingHabitIdRef = useRef<number | null>(null);
```

- [ ] **Step 3: Update the search navigation handler to deep-link to habit**

Find the function that handles `onNavigate(result)`. It likely uses a `switch` on `result.entity_type`. Add a `case "habit":` (or `if (result.entity_type === "habit")`) that:

1. Sets `pendingHabitIdRef.current = result.entity_id`
2. Calls `setView("habits")` (or whatever the existing pattern is for switching to habits)

The exact pattern depends on App.tsx. Example:

```ts
const handleSearchNavigate = useCallback((result: SearchResult) => {
  switch (result.entity_type) {
    case "task":
      setView("tasks");
      break;
    case "note":
      setView("notes");
      break;
    case "habit":
      pendingHabitIdRef.current = result.entity_id;
      setView("habits");
      break;
    // ... other cases
  }
}, []);
```

Adjust the variable names (`setView` may be `navigate` or `setCurrentView`) to match the actual code.

- [ ] **Step 4: Pass `pendingHabitIdRef` to `HabitsView`**

Find the `<HabitsView />` rendering. Add the prop:

```tsx
<HabitsView pendingHabitIdRef={pendingHabitIdRef} />
```

(If the prop name in App.tsx is different, follow the existing naming convention. The prop must be a `MutableRefObject<number | null>`.)

### Task 5: Consume the deep-link in HabitsView

**Files:**
- Modify: `src/views/HabitsView.tsx`

- [ ] **Step 1: Add a `pendingHabitIdRef` prop**

In `src/views/HabitsView.tsx`, update the component signature at the top of the file (replace the existing `export function HabitsView()` line):

```ts
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";

// ...

export interface HabitsViewProps {
  pendingHabitIdRef?: MutableRefObject<number | null>;
}

export function HabitsView({ pendingHabitIdRef }: HabitsViewProps = {}) {
```

The optional default `= {}` keeps existing call sites working without changes during Plan 1/2 transitions. The deep-link only activates when the prop is passed.

- [ ] **Step 2: Add the consume effect**

Inside the component, add an effect that runs when `pendingHabitIdRef?.current` is non-null:

```ts
useEffect(() => {
  const habitId = pendingHabitIdRef?.current;
  if (habitId == null) return;
  const target = habits.find((h) => h.id === habitId);
  if (target) {
    setEditing(target);
    setFormOpen(true);
    pendingHabitIdRef!.current = null;
  }
}, [habits, pendingHabitIdRef]);
```

This runs once `habits` is loaded (after `loadData` resolves). If the habit doesn't exist (e.g., it was just deleted), the ref is cleared without opening the form.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `rtk npx tsc --noEmit`

Expected: No errors. If the `HabitsViewProps` is reported as unused, ensure no callers pass the prop today (it is optional).

### Task 6: Add a habit search test

**Files:**
- Modify: `src/db/repositories/search.test.ts`

- [ ] **Step 1: Read the existing test file**

Run: `rtk read src/db/repositories/search.test.ts`

Look at how existing tests insert data and trigger the FTS5 triggers. Tests typically use the in-memory test database.

- [ ] **Step 2: Add a habit search test**

Add to the existing `describe` block:

```ts
it("includes habits in search results when the row is inserted via the FTS5 trigger", async () => {
  const { getDb } = await import("../index");
  const db = await getDb();

  // Soft-delete any pre-existing habit rows from other tests to keep isolation.
  await db.execute("DELETE FROM habits WHERE title LIKE 'Meditate%'");

  await db.execute(
    "INSERT INTO habits (title, description, schedule_type, schedule_config) VALUES ($1, $2, $3, $4)",
    [
      "Meditate",
      "10 minutes every morning",
      "fixed",
      JSON.stringify({ days: [1, 2, 3, 4, 5] }),
    ],
  );

  const results = await search("meditate");
  expect(results.some((r) => r.entity_type === "habit" && r.title === "Meditate")).toBe(true);
});

it("removes habit from search results when soft-deleted (active = 0)", async () => {
  const { getDb } = await import("../index");
  const db = await getDb();

  await db.execute("DELETE FROM habits WHERE title LIKE 'Archive me%'");
  const insertResult = await db.execute(
    "INSERT INTO habits (title, description, schedule_type, schedule_config) VALUES ($1, $2, $3, $4)",
    ["Archive me", null, "fixed", JSON.stringify({ days: [1] })],
  );
  const insertedId = (insertResult as { lastInsertId: number }).lastInsertId;

  expect((await search("archive")).some((r) => r.entity_type === "habit")).toBe(true);

  // Soft-delete: the trigger should remove it from search_index.
  await db.execute("UPDATE habits SET active = 0 WHERE id = $1", [insertedId]);

  expect((await search("archive")).some((r) => r.entity_type === "habit")).toBe(false);
});
```

- [ ] **Step 3: Run the search tests**

Run: `rtk npm run test:run -- src/db/repositories/search.test.ts`

Expected: All tests pass, including the two new ones.

### Task 7: Run design and full checks

- [ ] **Step 1: Run the design checks**

Run: `rtk npm run check:design`

Expected: No violations.

- [ ] **Step 2: Run the full check**

Run: `rtk npm run check`

Expected: Build succeeds, all checks pass, all tests pass.

- [ ] **Step 3: Manual smoke test (Rust changes have no automated guardrail)**

The Rust migration runs on app start. To verify the FTS5 trigger:

1. Launch the dev app: `rtk npm run tauri dev`
2. Create a new habit titled "Smoke test habit" with any schedule.
3. Open the search palette (Ctrl+F), type "smoke".
4. Verify the habit appears in results with the `ListChecks` icon.
5. Click the result.
6. Verify the Habits tab opens AND the edit form for that habit opens.
7. Close the edit form, soft-delete the habit (or set `active = 0` via SQLite browser), and confirm it disappears from search.

If any step fails, **stop and report**.

- [ ] **Step 4: Commit**

```bash
rtk git add src-tauri/src/migrations.rs src/components/search/SearchPalette.tsx src/App.tsx src/views/HabitsView.tsx src/db/repositories/search.test.ts
rtk git commit -m "feat(habits): add FTS5 search triggers and deep-link to edit form"
```