# Databases Feature — Design Spec

> **Date**: 2026-07-29
> **Branch**: aria-redesign
> **Status**: Draft — awaiting user review

## Summary

A flexible, user-defined database system for Aria. Users create databases with custom columns, populate them with rows, and view data as either a table or a board. Standalone feature in v1 (no cross-linking to tasks, notes, or goals). Not Notion — stays within Aria's calm, premium aesthetic.

## Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Views | Table + Board | Table is universal; Board is the natural second mode. Calendar/gallery deferred. |
| Column types | Text, Number, Date, Select, Multi-select, Checkbox, URL, Currency, Rating | Extended set minus Assignee. Aria is personal, not team software. |
| Cross-linking | None in v1 | Keeps scope tight. Relations deferred. |
| Navigation | New sidebar tab "Databases" → Library → Detail | Same pattern as Projects. Clean separation, easy to find. |
| Data model | EAV (Entity-Attribute-Value) | Shared tables, no ALTER TABLE for column changes. |
| Database icons | Lucide icon picker (~20 curated icons) | Consistent with Aria's visual vocabulary. No emoji. |

---

## 1. Data Model

### Tables

Four new SQLite tables, plus indexes and FTS5 triggers. Added as migration 17.

```sql
CREATE TABLE databases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'Database',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE database_columns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  column_type TEXT NOT NULL CHECK(column_type IN (
    'text','number','date','select','multi_select',
    'checkbox','url','currency','rating'
  )),
  config TEXT NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE database_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE database_cells (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  row_id INTEGER NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE,
  column_id INTEGER NOT NULL REFERENCES database_columns(id) ON DELETE CASCADE,
  value TEXT,
  UNIQUE(row_id, column_id)
);
```

### Indexes

```sql
CREATE INDEX idx_database_columns_db ON database_columns(database_id, sort_order);
CREATE INDEX idx_database_rows_db ON database_rows(database_id, sort_order);
CREATE INDEX idx_database_cells_row ON database_cells(row_id);
CREATE INDEX idx_database_cells_col ON database_cells(column_id);
```

### Column config JSON shapes

| Type | Config |
|---|---|
| `select` / `multi_select` | `{ "options": [{ "id": "uuid", "label": "To read", "color": "sage" }] }` |
| `currency` | `{ "symbol": "$", "decimals": 2 }` |
| `rating` | `{ "max": 5 }` |
| All others | `{}` |

All cell values stored as TEXT in `database_cells.value`. Dates as ISO strings, numbers as numeric strings, booleans as `"1"`/`"0"`, multi-select as JSON array string, currency/rating as numeric strings. The column type tells the UI how to parse and render.

### FTS5 integration

Migration 17 adds triggers that sync `database_cells` changes to the existing `search_index` FTS5 table with `entity_type = 'database_row'`. The first text column value becomes the search title; other cell values become the search content. Same trigger pattern as tasks, notes, projects, etc.

---

## 2. Repository Layer

New file: `src/db/repositories/databases.ts`

Functions (same pattern as existing repositories):

| Function | Purpose |
|---|---|
| `getAllDatabases()` | List all databases with row/column counts |
| `getDatabase(id)` | Single database with columns |
| `createDatabase(input)` | Insert database + return it |
| `updateDatabase(id, patch)` | Update name/icon/sort_order |
| `deleteDatabase(id)` | Cascade delete (rows, cells, columns, FTS) |
| `duplicateDatabase(id)` | Copy structure (columns), no rows |
| `getColumns(databaseId)` | List columns for a database |
| `createColumn(input)` | Insert column |
| `updateColumn(id, patch)` | Update name/type/config/sort_order |
| `deleteColumn(id)` | Cascade delete cells for this column |
| `reorderColumns(databaseId, orderedIds)` | Batch update sort_order |
| `getRows(databaseId, options)` | Fetch rows with sort/filter/pagination |
| `createRow(databaseId)` | Insert row + return it |
| `updateRowSort(databaseId, orderedIds)` | Batch update sort_order |
| `deleteRow(id)` | Cascade delete cells |
| `duplicateRow(id)` | Copy row + all cells |
| `getCells(rowId)` | All cells for a row |
| `upsertCell(rowId, columnId, value)` | Insert or update a cell value |
| `bulkUpsertCells(rowId, cells)` | Batch upsert (for row edit form save) |

Types added to `src/db/types.ts`: `Database`, `DatabaseColumn`, `DatabaseRow`, `DatabaseCell`, plus Input/Patch variants. `DatabaseColumnConfig` union type for the JSON config shapes. `ColumnType` enum.

---

## 3. Sidebar & Library View

### Sidebar entry

New item in `Sidebar.tsx` between Habits and Settings. Icon: `Database` from Lucide. Label: "Databases". Lazy-loaded view.

### Library view (`DatabasesView.tsx`)

- `PageContainer` with `roomy` width
- `PageHeader`: title "Databases", right-aligned "+ New database" primary button
- Grid of `InteractiveCard` cards: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4`
- Each card shows:
  - Lucide icon (from database's `icon` field, rendered at `text-2xl`)
  - Database name (`text-lg font-semibold`)
  - Row count + column count (`text-xs text-text-tertiary`): "12 rows · 5 columns"
  - Last updated: "Updated 2 days ago"
- Last card in grid: "+ New database" — dashed border, `Plus` icon + "New database" label

**Create database form** (InlineForm):
- Name: `TextInput`, required, placeholder: "e.g., Books, Subscriptions"
- Icon: Icon picker — small grid of ~20 curated Lucide icons (Book, Utensils, Car, Heart, Wallet, Music, Film, Plane, Pill, Shirt, Gift, Dumbbell, ShoppingCart, Tv, Coffee, PawPrint, Briefcase, GraduationCap, Palette, Wrench). Default: `Database`. Selected icon gets `bg-accent-surface-selected border-accent` treatment.
- Header action: "Create" primary button

**States:**

| State | Behavior |
|---|---|
| Loading | 3 skeleton cards |
| Empty | `EmptyState`: `Database` icon, "No databases yet", "Create your first database to start tracking anything", "Create database" CTA |
| Error | `LoadErrorNotice` with retry |

---

## 4. Table View

**Composition**: Compare surface. Stable scanning lanes, sort/filter, dense but organized.

### Header

- Database icon + name (click to edit inline, same as project name editing)
- View toggle: Table | Board (pill-style, same as Calendar's today/week/month)
- Right-aligned: "+ Add column" (ghost), "+ New row" (primary)
- `PageHeader` pattern: title first, actions beside

### Table structure

Real `<table>` element (same as HabitGrid).

- **Sticky first column**: identity column (first text column, or row number if none). `sticky left-0 z-10 bg-surface-elevated`. Right-edge `shadow-lift` signals more content.
- **Sticky header row**: column names fixed on vertical scroll. Each header shows name + small type icon (12px, `text-text-tertiary`).
- **Cell density**: `px-3 py-2`, `text-sm`. Numbers right-aligned with `tabular-nums`. Dates formatted with `toLocaleDateString`. Select as colored pills (`rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs`). Checkboxes use Aria's existing checkbox style.

### Cell rendering by type

| Type | Display | Edit mode |
|---|---|---|
| Text | Inline text | `<input>` with `bg-surface-elevated border-accent` |
| Number | Right-aligned `tabular-nums` | `<input type="number">` right-aligned |
| Date | Formatted date | Date picker (existing) |
| Select | Colored pill | Dropdown of options |
| Multi-select | Multiple pills | Multi-select dropdown |
| Checkbox | Aria checkbox | Toggle on click |
| URL | Muted underline link | Click navigates; edit via cell edit mode |
| Currency | Formatted with symbol, right-aligned | `<input type="number">` |
| Rating | Filled/unfilled dots (not stars) | Click dots to set |

### Cell editing

Click a cell to edit inline. Tab moves to next cell. Enter confirms and moves down. Escape cancels. Spreadsheet-like keyboard flow.

### Column header interactions

- Click name: sort (asc → desc → none). Small arrow indicator on active sort column.
- Hover reveals dropdown chevron. Menu: Rename, Change type, Move left/right, Delete.
- **Rename**: inline edit (header becomes input, Enter/Escape)
- **Change type**: opens type selector. Data-loss warning via `ConfirmDialog` if values can't convert.
- **Reorder**: Move left/right from menu, or drag header (horizontal `@dnd-kit` sortable)
- **Delete**: `ConfirmDialog` — "Delete [column name]? All values in this column will be removed." Irreversible, confirm is correct.

### Row interactions

- **Hover**: `bg-surface-elevated`, kebab appears at right edge
- **Kebab menu**: Duplicate, Delete
- **Row expansion**: Click first column cell to expand inline (accordion). Expanded panel spans full table width, shows all fields in two-column form layout. "Duplicate" and "Delete row" buttons at bottom. Click identity cell again or Escape to collapse.
- **Row delete**: Undo toast (not confirm) — "Row deleted" with "Undo" button, 5-second window
- **Row duplicate**: Confirmation toast, new row appears below

### Sort & filter bar

Above table, visible only when active. Shows sort ("Sorted by: Name ↑") and filters ("Status: Reading") as dismissible chips. "Clear all" resets. Hidden when no sort/filter active.

### States

| State | Behavior |
|---|---|
| Idle | Table with data, clean rows, muted headers |
| Hover | Row `bg-surface-elevated`, kebab appears |
| Active/selected | Expanded row: `border-l-2 border-accent` |
| Focus | Global `:focus-visible` accent outline on cells, Tab-navigable |
| Loading | 3-5 skeleton rows (shimmer bars per column) |
| Empty | `EmptyState`: `Table2` icon, "No rows yet", "Add your first row to get started", "+ New row" CTA |
| Error | `LoadErrorNotice` with retry |
| Disabled | — |
| Overflow | Horizontal scroll, sticky first column, right-edge shadow |

### Motion

- Row expansion: `motion-disclosure-enter`
- Row insertion: stagger at bottom
- Row deletion: 220ms fade out
- Cell edit: instant (product, not brand)
- Sort change: instant reorder

---

## 5. Board View

**Composition**: Operate surface. Direct manipulation, drag-and-drop, grouping.

### Activation

- Requires a select or multi-select column. First select column is default grouping.
- User can pick a different select column via dropdown in the header.
- If no select column exists: Board tab disabled with tooltip "Add a select column to use board view"
- Rows without a value in the grouping column go into "Uncategorized" column at the end.

### Layout

Horizontal scroll container (`overflow-x-auto`). Grid: `grid-cols-N` with `min-w-[280px]` per column. At Tauri 800px minimum, 3 columns visible, scroll for more.

### Column header

- Option's colored dot (same color system as select pills)
- Option label
- Row count in muted: `(4)`
- Kebab menu: Rename option, Change color, Delete option (rows move to Uncategorized)

### Row cards

Same visual language as KanbanBoard: `rounded-button border border-border bg-surface-elevated p-3 hover:border-accent`.

Card content:
- Title: first text column value
- Metadata: up to 3 other column values (by column order). Long text truncates. Numbers `tabular-nums`. Dates formatted. Multi-select: first 2 pills + "+N".

### Drag and drop

`@dnd-kit` (same as KanbanBoard, TaskList).
- Move between columns: changes select column value
- Reorder within column: sets board-specific sort order
- Pickup: `motion-sortable-item`, `opacity-80`, `shadow-lift`, `z-10`
- Drop target: `border-accent bg-accent-surface-subtle` on hover

### Adding rows

"+ Add" ghost button at bottom of each column. Creates row with that option pre-filled, opens expanded edit form.

### Row detail — side panel

Clicking a card opens a `DatabaseRowPanel` — a new side panel component (not InlineForm, not DialogSurface). Slides in from right, 280px wide, `bg-surface`, `border-l border-border`. Shows all fields in form layout. Closes on Escape or click outside. 180ms slide from right with `ease-emphasized`, 120ms close. The panel keeps focus trapped while open and returns focus to the triggering card on close.

### States

| State | Behavior |
|---|---|
| Idle | Columns with cards |
| Hover | Card `hover:border-accent`, column drop-target on drag |
| Active/dragging | Card lifts: `shadow-lift`, `opacity-80`, peers shift |
| Focus | Cards focusable, keyboard drag via `sortableKeyboardCoordinates` |
| Loading | 3 skeleton columns, each 2-3 shimmer cards |
| Empty | Empty column: dashed border + "No items". All empty: `EmptyState` with `Columns3` icon |
| Error | `LoadErrorNotice` above board |
| Disabled | Board tab disabled (no select column), tooltip |
| Overflow | H-scroll + card vertical scroll (>8 cards per column) |

### Motion

- Card move between columns: instant
- Peer reorder: `motion-sortable-item`
- Column add/remove: `motion-disclosure-enter`
- Side panel open: 180ms slide from right, `ease-emphasized`
- Side panel close: 120ms

### Keyboard

Tab between cards. Enter opens side panel. Arrows within column. Escape closes panel. Space to pick up/drop for keyboard drag.

---

## 6. Database & Column Management

### Editing a database

Name and icon editable inline in page header. Kebab menu: Duplicate database, Delete database.

- **Duplicate**: copies structure (columns), no rows. Name: "(copy)" suffix. Toast confirmation.
- **Delete**: `ConfirmDialog` — "Delete [database name] and all its rows? This can't be undone." Irreversible, confirm is correct.

### Creating a column

"+ Add column" opens `InlineForm`:
- Name: `TextInput`, required
- Type: `SelectInput` (Text, Number, Date, Select, Multi-select, Checkbox, URL, Currency, Rating)
- Type-specific config (conditional):
  - Select/Multi-select: Editable option list with colored dots, drag to reorder, "+ Add option"
  - Currency: Symbol selector ($, €, £, ¥) + decimal places
  - Rating: Max selector (3, 5, 10)
  - Others: no extra config

### Select option management

- Add: "+ Add option" at end of list
- Rename: click label to edit inline
- Color: click dot → 8-color swatch from Aria's category palette
- Reorder: drag
- Delete: rows using that option move to "No value"

### Column type conversion

When changing type, if values can't convert, `ConfirmDialog` warns: "Changing from [old] to [new] will clear values that can't convert. Continue?" with "Convert" action.

---

## 7. Search Integration

Database rows feed into existing FTS5 `search_index`:
- `entity_type = 'database_row'`
- Title: first text column value
- Content: other cell values concatenated

`SearchPalette` gets a new result type. Clicking navigates to Databases view, opens the database, highlights the row. Same deep-link pattern as notes/tasks.

---

## 8. Type System

Additions to `src/db/types.ts`:

```typescript
type ColumnType = 'text' | 'number' | 'date' | 'select' | 'multi_select'
  | 'checkbox' | 'url' | 'currency' | 'rating';

interface SelectOption {
  id: string;
  label: string;
  color: string;
}

interface DatabaseColumnConfig {
  options?: SelectOption[];  // select, multi_select
  symbol?: string;           // currency
  decimals?: number;         // currency
  max?: number;              // rating
}

interface Database {
  id: number;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DatabaseColumn {
  id: number;
  database_id: number;
  name: string;
  column_type: ColumnType;
  config: string;  // JSON.stringify(DatabaseColumnConfig)
  sort_order: number;
  created_at: string;
}

interface DatabaseRow {
  id: number;
  database_id: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DatabaseCell {
  id: number;
  row_id: number;
  column_id: number;
  value: string | null;
}
```

Plus Input/Patch variants following existing convention.

---

## 9. Design Tokens & Aria Consistency

All existing tokens apply without modification:

| Element | Token usage |
|---|---|
| Table bg | `bg-surface` |
| Sticky column/header | `bg-surface-elevated` |
| Row hover | `hover:bg-surface-elevated` |
| Cell borders | `border-b border-border` |
| Header text | `text-xs font-medium text-text-tertiary` |
| Cell text | `text-sm text-text` |
| Numbers | `tabular-nums` right-aligned |
| Select pills | `rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent` |
| Rating dots | Filled: `bg-accent`, Unfilled: `border border-border` |
| Card (board) | `rounded-button border border-border bg-surface-elevated p-3 hover:border-accent` |
| Drag elevation | `shadow-lift` |
| Sort arrow | `text-accent` (active), `text-text-tertiary` (inactive) |
| Focus | Global `:focus-visible` accent outline |

No new tokens needed. No hardcoded hex. No bare `rounded` classes. No `transition-all`.

---

## 10. Motion Contract

All motion uses existing named classes:

| Event | Class/behavior |
|---|---|
| Row expand/collapse | `motion-disclosure-enter` |
| New row insertion | Stagger animation (no `animation-delay`, use JS stagger) |
| Row delete | 220ms fade (custom, same duration as task completion) |
| Cell edit mode | Instant |
| Sort reorder | Instant |
| Card drag | `motion-sortable-item` |
| Side panel open | 180ms slide, `ease-emphasized` |
| Side panel close | 120ms |
| InlineForm open | `motion-inline-form-enter` |
| View toggle (Table↔Board) | `motion-route-enter` on the content swap |

All respect `prefers-reduced-motion`.

---

## 11. Copy

| Context | Text |
|---|---|
| Empty library | "No databases yet" / "Create your first database to start tracking anything" |
| Empty table | "No rows yet" / "Add your first row to get started" |
| Empty board column | "No items" |
| No select column (board) | "Add a select column to use board view" |
| Column delete confirm | "Delete [name]? All values in this column will be removed." |
| Database delete confirm | "Delete [name] and all its rows? This can't be undone." |
| Type change warning | "Changing from [old] to [new] will clear values that can't convert. Continue?" |
| Row delete toast | "Row deleted" / "Undo" |
| Duplicate toast | "[name] duplicated" |
| Loading database | "Loading [name]..." |
| Loading rows | "Loading rows..." |
| Search result type | "Database" (badge on result) |

No exclamation points. Sentence case. One verb per button. Errors name the problem and suggest recovery.

---

## 12. Implementation Areas

1. **Database layer**: Migration 17, types, repository functions
2. **Library view**: Sidebar entry, `DatabasesView.tsx`, create database form, icon picker
3. **Table view**: `DatabaseTable.tsx`, typed cell renderers, inline editing, sort/filter, row expansion, column management
4. **Board view**: `DatabaseBoard.tsx`, column grouping, card rendering, drag-and-drop, `DatabaseRowPanel.tsx` side panel
5. **Search integration**: FTS5 triggers, SearchPalette result type
6. **Backup/restore**: Add new tables to export/import system

---

## Open Questions

None. All decisions made during brainstorming.
