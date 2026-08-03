# Database Tab Redesign

> Date: 2026-07-30  
> Branch: `aria-redesign`  
> Status: Approved

## Summary

Redesign the database detail tab as a calm, Notion-like record workspace instead of a spreadsheet with extra controls. The database remains useful for scanning and inline editing, but each row becomes a first-class record with a title, long-form body, typed properties, and links to existing Aria items.

The redesign keeps the current Table and Board capabilities, adds user-created saved views, and uses one shared side-panel record editor across both layouts. It does not add gallery or calendar views in this pass.

## User Direction

- Balance row scanning/editing, detailed records, and status/category organization.
- Use a side panel as the primary row-detail experience.
- Support saved views rather than only a Table/Board toggle.
- Add a long-form notes/body area to rows.
- Let rows link to existing notes, tasks, projects, goals, checkpoints, and missions.
- Keep the interface understandable by progressively disclosing advanced controls.

## Design Decisions

| Area | Decision | Reason |
|---|---|---|
| Workspace model | Property workspace | Makes the database feel like a collection of records without losing table scanning. |
| Detail interaction | Shared right-side record panel | Preserves context and works for both Table and Board. |
| Saved views | User-created views with a protected `All items` default | Provides Notion-like flexibility without requiring configuration before use. |
| View configuration | Per-view layout, filters, sort, grouping, and visible properties | Lets one database support multiple workflows. |
| Row identity | Dedicated `title` field | Gives every record a stable identity independent of custom columns. |
| Long-form content | Dedicated `body` field in Markdown | Adds context without turning every table cell into an editor. |
| Links | `relation` property type with one or more Aria entity references | Connects databases to existing app data without duplicating it. |
| Editing | Immediate property updates and debounced body autosave | Matches a Notion-like workflow while keeping edits recoverable. |
| Responsive layout | No persistent view rail; panel becomes a sheet | Avoids a dense three-pane layout at the 800px Tauri minimum. |
| Scope | Table and Board only | Leaves room for later views without expanding the first redesign. |

## Surface Structure

### Database header

The detail route remains inside `DatabasesView` and uses the existing `PageContainer` pattern.

- Back navigation, database icon, editable database name, and row count appear on the left.
- `New` is the single primary action.
- Duplicate and delete move into one database overflow menu.

### Saved-view strip

The header is followed by named view tabs.

- Every database has a protected `All items` table view.
- `New view` creates a named Table or Board view from the current configuration.
- A view menu supports rename, duplicate, set as default, and delete.
- Tabs may scroll horizontally when the window is narrow.

### View toolbar

The selected view exposes a compact toolbar with:

- Search
- Filter
- Sort
- Group
- Properties
- New row

Controls open a popover or sheet only when used. Active filters and sorts appear as dismissible chips. The toolbar does not expose every column-management action at all times.

Search filters the current database temporarily and is not stored in the saved view.

### Data canvas

The selected view renders either a readable table or board.

- The table keeps inline editing for quick property changes.
- Clicking the title opens the record panel.
- The board keeps drag-and-drop grouping and uses the same record panel.
- The title property remains visible even when other properties are hidden.

### Record panel

The shared record panel is the primary detail surface.

- Desktop width: approximately 360–420px, sized to the available window.
- Narrow windows: full-width sheet with the same content order.
- Header: editable title, created/updated metadata, close button, and overflow actions.
- Body: grouped properties, long-form body editor, linked items, and row actions.
- Escape and close dismiss the panel after pending body saves flush.
- Focus is trapped while open and returns to the triggering row on close.

## Record Model

### Row fields

Migration 19 extends `database_rows` with:

```sql
title TEXT NOT NULL DEFAULT '',
body TEXT NOT NULL DEFAULT ''
```

The title is always rendered first and cannot be deleted or hidden. The body stores Markdown and uses the existing note editor conventions.

### Custom properties

Existing EAV columns remain the custom property system. Add `relation` to `ColumnType`.

Relation config stores allowed target types, for example:

```json
{
  "targets": ["note", "task", "project", "goal", "checkpoint", "mission"]
}
```

Relation cell values store a JSON array of stable entity references:

```json
[
  { "entity_type": "note", "entity_id": 12 }
]
```

The relation picker searches existing FTS results, renders selected items as pills, and allows one or more references. Missing targets remain visible as unavailable references with a remove action.

### Existing-row migration

The next database migration adds `title` and `body` with safe defaults. It then backfills each row title from the first text property in column order. Rows without a text property receive `Row <id>`. Existing cell values remain unchanged.

## Saved Views

Add a `database_views` table:

```sql
CREATE TABLE database_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  view_type TEXT NOT NULL CHECK(view_type IN ('table', 'board')),
  config TEXT NOT NULL DEFAULT '{}',
  is_system INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

`config` stores the view-specific JSON shape:

- `visibleColumnIds`
- `sort`
- `filters`
- `groupByColumnId`

Filter and sort rules may target the dedicated `title` field or a custom column id. The filter shape starts with AND rules such as `Status is Reading` or `Due date is before today`. The storage format can support grouped conditions later without changing the view surface. A view stores one primary sort and an optional secondary sort.

The first database view is `All items`, a table with an empty configuration and `is_system = 1`. Migration 19 creates it for existing databases, and `createDatabase` creates it for new databases in the same transaction. It is protected from deletion. Additional views start from the current view so users can save a useful variation without rebuilding it. The repository keeps exactly one default view per database.

## Component Architecture

Split the current `DatabaseTable` responsibilities into these boundaries:

- `DatabaseWorkspace`: loads the database, columns, views, rows, and cells; owns selected view, active row, mutations, and errors.
- `DatabaseViewTabs`: selects and manages saved views.
- `DatabaseViewToolbar`: search, filter, sort, group, properties, and new-row controls.
- `DatabaseCanvas`: chooses the table or board renderer.
- `DatabaseRecordPanel`: shared record editor for Table and Board.
- `RelationPicker`: searches and selects existing Aria entities.
- Existing `CellRenderer` and `CellEditor`: remain the typed-property display and editing primitives.
- `DatabaseBoard`: keeps grouping and drag-and-drop behavior but delegates record editing to `DatabaseRecordPanel`.

The current inline row expansion and board-specific panel are replaced by the shared panel. This removes two competing detail patterns.

The body editor should reuse `NoteEditor` and the existing Markdown conversion and autosave behavior. Title and body edits share one serialized debounce snapshot. If the current note autosave controller cannot accept database rows directly, extract only the smallest generic save-controller seam needed for the same serialized debounce, flush, retry, and dispose guarantees.

## Data Flow

1. `DatabaseWorkspace` loads the database shell, columns, saved views, rows, and cells through repository functions.
2. The active view derives visible columns, filtered rows, sorted rows, and board groups from the loaded state.
3. View changes persist through `database_views` repository functions and update local state after success.
4. Title and body edits schedule a serialized debounced write; typed-property edits persist through cell repository functions.
5. A relation selection stores entity references in the relation cell and refreshes the row display without duplicating the target entity.
6. Search deep links resolve a database-row result to its database and row, open the database tab, select the correct view, and open the record panel.

The current repository limit of 500 rows remains an explicit loading boundary for the first pass. If the workspace reaches that boundary, the canvas shows a clear load-more affordance rather than silently hiding records. Pagination can be expanded later without changing the view model.

## Error and Empty States

- Workspace loading: skeleton header, tabs, toolbar, and canvas rows/cards.
- Workspace load failure: existing `LoadErrorNotice` with retry.
- No databases: existing library `EmptyState`.
- No rows: canvas `EmptyState` with `New row`.
- No visible rows after filtering: explain the active filters and offer `Clear filters`.
- Body autosave failure: persistent `Could not save` status with `Retry`; newer typing replaces stale failed snapshots.
- View persistence failure: keep the last valid view active and show a recoverable action error.
- Missing relation target: unavailable pill with remove action.
- Destructive database and column operations: confirmation dialog. Row deletion: undo toast where the repository can safely restore it.

## Responsive and Accessibility Behavior

- Use intrinsic wrapping and horizontal scrolling before adding structural breakpoints.
- Keep the first/title column sticky in the table and show a subtle edge cue when more columns continue off-screen.
- Make view tabs horizontally scrollable and let toolbar controls wrap.
- Convert the record panel to a full-height sheet below the desktop threshold.
- Keep interactive targets keyboard reachable with the existing global focus ring.
- Support keyboard opening, editing, Escape-to-close, and focus return for the record panel.
- Preserve reduced-motion behavior through existing named motion classes.
- Avoid adding a persistent sidebar or second independent scroll region at the 800px minimum window.

## Search and Backup

Update database-row FTS triggers, including row title/body update triggers, to use the dedicated title and body plus custom property values. Existing global search results should continue to show database rows, but navigation must carry both database id and row id so it opens the correct record.

Add `database_views` to backup table types, validation, export order, import order, and restore tests. Update database row validation for `title` and `body`, while accepting older backups that omit the new fields and supplying their defaults. Relation values remain ordinary validated cell strings; the relation picker validates references at use time.

## Testing Plan

- Migration tests verify title/body defaults, title backfill, relation column support, saved-view creation, and FTS updates.
- Repository tests cover row title/body updates, view CRUD, relation cell encoding, duplication, deletion, and backup round trips.
- Pure tests cover filter and sort evaluation, view config parsing, and missing relation references.
- Component tests cover creating and switching views, view configuration, table-to-panel and board-to-panel opening, body autosave status, relation selection, and database-row deep links.
- Accessibility tests cover focus trap/return, keyboard view and row actions, Escape behavior, and reduced motion.
- Responsive verification covers the 800px minimum Tauri window, normal desktop width, and narrow record sheet behavior.

## Scope Boundaries

Included:

- Property-workspace layout
- Saved Table and Board views
- Dedicated row title and body
- Shared record side panel
- Relation properties for existing Aria entities
- Search deep-link correction
- Backup and restore support

Deferred:

- Gallery view
- Calendar view
- Cross-database relations
- Complex OR filter groups
- Rich database templates
- Full row virtualization beyond the existing load-more boundary

## Acceptance Criteria

- A user can open a database and understand the database name, current view, available records, and primary action without seeing a wall of spreadsheet controls.
- A user can create, rename, duplicate, select, configure, and delete saved views without losing the protected `All items` view.
- A user can scan and edit properties in a table, organize records in a board, and open either view into the same side-panel editor.
- A record has a dedicated title, long-form body, typed properties, and links to existing Aria items.
- Body changes autosave with visible status and retry behavior.
- Existing database rows, cells, search results, exports, and backups remain usable after migration.
- The experience remains usable at the app's 800px minimum window and in the narrow record sheet layout.
