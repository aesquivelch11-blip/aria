# Databases Plan 4: Board View

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the board (kanban) view for databases: column grouping by a select/multi-select column, card rendering, drag-and-drop between columns, and a side panel for row detail.

**Architecture:** A horizontal-scrolling kanban board using `@dnd-kit/core` + `@dnd-kit/sortable` (same pattern as `src/components/projects/KanbanBoard.tsx`). Columns are the options of a user-selected select/multi-select column. Cards show the row's first text column as title plus up to 3 metadata values. A `DatabaseRowPanel` side panel slides in from the right for row editing.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 4, `@dnd-kit/core`, `@dnd-kit/sortable`, Lucide icons

## Global Constraints

- Prefix all terminal commands with `rtk`
- Run `npm run check` before merging
- Use existing motion tokens: `motion-sortable-item`, `shadow-lift`
- Use `rounded-button border border-border bg-surface-elevated p-3 hover:border-accent` for cards
- Sentence case for all UI copy, no exclamation points
- No hardcoded hex, no `transition-all`, no bare `rounded` classes

---

## File Structure

| File | Action | Purpose |
|---|---|---|
| `src/components/databases/DatabaseBoard.tsx` | Create | Kanban board with drag-and-drop |
| `src/components/databases/DatabaseRowPanel.tsx` | Create | Side panel for row detail |
| `src/components/databases/DatabaseTable.tsx` | Modify | Add view toggle (Table ↔ Board) |

---

### Task 1: Create DatabaseRowPanel side panel

**Files:**
- Create: `src/components/databases/DatabaseRowPanel.tsx`

**Interfaces:**
- Consumes: `DatabaseColumn`, `DatabaseCell` from `src/db/types.ts`; `CellRenderer`, `CellEditor` from sibling components
- Produces: `DatabaseRowPanel` component

- [ ] **Step 1: Create the DatabaseRowPanel component**

Create `src/components/databases/DatabaseRowPanel.tsx`:

```typescript
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DatabaseCell, DatabaseColumn } from "../../db/types";
import { Button } from "../ui/Button";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";

interface DatabaseRowPanelProps {
  columns: DatabaseColumn[];
  cells: DatabaseCell[];
  rowLabel: string;
  onSave: (cells: { columnId: number; value: string | null }[]) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onClose: () => void;
}

export function DatabaseRowPanel({
  columns,
  cells,
  rowLabel,
  onSave,
  onDelete,
  onDuplicate,
  onClose,
}: DatabaseRowPanelProps) {
  const [draft, setDraft] = useState<Map<number, string | null>>(() => {
    const map = new Map<number, string | null>();
    for (const cell of cells) {
      map.set(cell.column_id, cell.value);
    }
    return map;
  });
  const [editingCol, setEditingCol] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Focus trap and Escape to close
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Click outside to close
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [onClose]);

  function getCellValue(columnId: number): string | null {
    return draft.get(columnId) ?? null;
  }

  function handleCellChange(columnId: number, value: string | null) {
    setDraft((prev) => {
      const next = new Map(prev);
      next.set(columnId, value);
      return next;
    });
    setEditingCol(null);
  }

  function handleSave() {
    const updates = Array.from(draft.entries()).map(([columnId, value]) => ({
      columnId,
      value,
    }));
    onSave(updates);
  }

  return (
    <div
      ref={panelRef}
      className="flex h-full w-[280px] flex-col border-l border-border bg-surface"
      style={{ animation: "slideInRight 180ms var(--motion-ease-emphasized)" }}
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-text truncate">
          {rowLabel}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="pressable flex h-7 w-7 items-center justify-center rounded-button text-text-tertiary hover:text-text"
        >
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="space-y-3">
          {columns.map((col) => {
            const value = getCellValue(col.id);
            const isEditing = editingCol === col.id;

            return (
              <div key={col.id} className="space-y-1">
                <label className="text-xs font-medium text-text-tertiary">
                  {col.name}
                </label>
                {isEditing && col.column_type !== "checkbox" ? (
                  <CellEditor
                    columnType={col.column_type}
                    config={col.config}
                    value={value}
                    onSubmit={(v) => handleCellChange(col.id, v)}
                    onCancel={() => setEditingCol(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (col.column_type === "checkbox") {
                        handleCellChange(col.id, value === "1" ? "0" : "1");
                      } else {
                        setEditingCol(col.id);
                      }
                    }}
                    className="min-h-[28px] w-full rounded-sm border border-border px-2 py-1 text-left transition-colors duration-[var(--motion-duration-base)] hover:border-accent-border-hover"
                  >
                    <CellRenderer
                      columnType={col.column_type}
                      config={col.config}
                      value={value}
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onDuplicate}>
              Duplicate
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              className="text-danger"
            >
              Delete
            </Button>
          </div>
          <Button size="sm" onClick={handleSave}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/DatabaseRowPanel.tsx
rtk git commit -m "feat(db-ui): add DatabaseRowPanel side panel"
```

---

### Task 2: Create DatabaseBoard component

**Files:**
- Create: `src/components/databases/DatabaseBoard.tsx`

**Interfaces:**
- Consumes: `DatabaseColumn`, `DatabaseRow`, `DatabaseCell`, `SelectOption` from `src/db/types.ts`; `DatabaseRowPanel` from sibling; repository functions from `src/db/repositories/databases.ts`
- Produces: `DatabaseBoard` component with props `{ databaseId: number; columns: DatabaseColumn[]; rows: DatabaseRow[]; cellsMap: Map<number, DatabaseCell[]>; onRefresh: () => void }`

- [ ] **Step 1: Create the DatabaseBoard component**

Create `src/components/databases/DatabaseBoard.tsx`:

```typescript
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import * as repo from "../../db/repositories/databases";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  SelectOption,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { CellRenderer } from "./CellRenderer";
import { DatabaseRowPanel } from "./DatabaseRowPanel";

interface DatabaseBoardProps {
  databaseId: number;
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  onRefresh: () => void;
}

function parseOptions(config: string): SelectOption[] {
  try {
    const parsed = JSON.parse(config) as { options?: SelectOption[] };
    return parsed.options ?? [];
  } catch {
    return [];
  }
}

function getCellVal(
  cellsMap: Map<number, DatabaseCell[]>,
  rowId: number,
  columnId: number,
): string | null {
  return cellsMap.get(rowId)?.find((c) => c.column_id === columnId)?.value ?? null;
}

function BoardCard({
  row,
  title,
  metadata,
  onOpen,
}: {
  row: DatabaseRow;
  title: string;
  metadata: { value: string | null; columnType: string; config: string }[];
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: row.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item flex items-start gap-1 rounded-button border border-border bg-surface-elevated p-3 hover:border-accent",
        isDragging && "relative z-10 opacity-80 shadow-lift",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Reorder: ${title}`}
        className="-m-1 flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open: ${title}`}
        className="min-w-0 flex-1 text-left"
      >
        <p className="text-sm text-text truncate">{title || "Untitled"}</p>
        {metadata.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {metadata.slice(0, 3).map((m, i) => (
              <span key={i} className="text-xs text-text-tertiary">
                <CellRenderer
                  columnType={m.columnType as DatabaseColumn["column_type"]}
                  config={m.config}
                  value={m.value}
                />
              </span>
            ))}
          </div>
        )}
      </button>
    </div>
  );
}

function BoardColumn({
  label,
  color,
  count,
  rows,
  onAddRow,
  onOpenRow,
  children,
}: {
  label: string;
  color?: string;
  count: number;
  rows: { id: number }[];
  onAddRow: () => void;
  onOpenRow: (rowId: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[200px] min-w-[280px] rounded-card border border-border bg-surface p-3">
      <div className="mb-3 flex items-center gap-2">
        {color && (
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
        )}
        <h4 className="text-xs font-medium uppercase tracking-wide text-text-tertiary">
          {label}{" "}
          <span className="text-text-disabled">({count})</span>
        </h4>
      </div>
      <SortableContext
        items={rows.map((r) => r.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2">{children}</div>
      </SortableContext>
      <button
        type="button"
        onClick={onAddRow}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-button border border-dashed border-border py-2 text-xs text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:border-accent-border-hover hover:text-text"
      >
        <Plus size={12} strokeWidth={1.5} aria-hidden="true" />
        Add
      </button>
    </div>
  );
}

export function DatabaseBoard({
  databaseId,
  columns,
  rows,
  cellsMap,
  onRefresh,
}: DatabaseBoardProps) {
  const [panelRowId, setPanelRowId] = useState<number | null>(null);
  const [groupColumnId, setGroupColumnId] = useState<number | null>(null);

  // Find the first select/multi_select column for grouping
  const selectColumns = useMemo(
    () => columns.filter((c) => c.column_type === "select" || c.column_type === "multi_select"),
    [columns],
  );

  const activeGroupCol = useMemo(
    () =>
      selectColumns.find((c) => c.id === groupColumnId) ?? selectColumns[0],
    [selectColumns, groupColumnId],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  if (!activeGroupCol) {
    return (
      <EmptyState
        icon={GripVertical}
        title="No select column"
        description="Add a select or multi-select column to use board view"
      />
    );
  }

  const options = parseOptions(activeGroupCol.config);

  // Group rows by their value in the group column
  const groups = new Map<string, DatabaseRow[]>();
  groups.set("__uncategorized__", []);

  for (const opt of options) {
    groups.set(opt.id, []);
  }

  for (const row of rows) {
    const val = getCellVal(cellsMap, row.id, activeGroupCol.id);
    if (val && groups.has(val)) {
      groups.get(val)!.push(row);
    } else if (val) {
      // Option not in current config (deleted option)
      groups.set(val, [row]);
    } else {
      groups.get("__uncategorized__")!.push(row);
    }
  }

  // Remove empty uncategorized
  if (groups.get("__uncategorized__")?.length === 0) {
    groups.delete("__uncategorized__");
  }

  function getRowTitle(row: DatabaseRow): string {
    const firstTextCol = columns.find((c) => c.column_type === "text");
    if (!firstTextCol) return `Row ${row.id}`;
    return getCellVal(cellsMap, row.id, firstTextCol.id) ?? `Row ${row.id}`;
  }

  function getRowMetadata(row: DatabaseRow) {
    return columns
      .filter((c) => c.id !== activeGroupCol?.id && c.column_type !== "text")
      .slice(0, 3)
      .map((c) => ({
        value: getCellVal(cellsMap, row.id, c.id),
        columnType: c.column_type,
        config: c.config,
      }));
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const draggedRowId = Number(active.id);
    const targetGroupId = String(over.id);

    // Check if dropped on a group (column)
    if (
      targetGroupId === "__uncategorized__" ||
      options.some((o) => o.id === targetGroupId)
    ) {
      const newValue = targetGroupId === "__uncategorized__" ? null : targetGroupId;
      await repo.upsertCell(draggedRowId, activeGroupCol.id, newValue);
      onRefresh();
    }
  }

  async function handleAddRow(groupId: string) {
    const rowId = await repo.createRow(databaseId);
    if (groupId !== "__uncategorized__") {
      await repo.upsertCell(rowId, activeGroupCol.id, groupId);
    }
    onRefresh();
    setPanelRowId(rowId);
  }

  async function handleSavePanel(
    cells: { columnId: number; value: string | null }[],
  ) {
    if (panelRowId === null) return;
    await repo.bulkUpsertCells(panelRowId, cells);
    setPanelRowId(null);
    onRefresh();
  }

  async function handleDeletePanel() {
    if (panelRowId === null) return;
    await repo.deleteRow(panelRowId);
    setPanelRowId(null);
    onRefresh();
  }

  async function handleDuplicatePanel() {
    if (panelRowId === null) return;
    await repo.duplicateRow(panelRowId);
    setPanelRowId(null);
    onRefresh();
  }

  const panelRow = panelRowId !== null ? rows.find((r) => r.id === panelRowId) : null;
  const panelCells = panelRowId !== null ? cellsMap.get(panelRowId) ?? [] : [];

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-x-auto pb-2">
        {selectColumns.length > 1 && (
          <div className="mb-3 flex items-center gap-2">
            <span className="text-xs text-text-tertiary">Group by:</span>
            <select
              value={activeGroupCol.id}
              onChange={(e) => setGroupColumnId(Number(e.target.value))}
              className="rounded-sm border border-border bg-surface-elevated px-2 py-1 text-xs text-text"
            >
              {selectColumns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4">
            {Array.from(groups.entries()).map(([groupId, groupRows]) => {
              const opt = options.find((o) => o.id === groupId);
              const label = groupId === "__uncategorized__" ? "Uncategorized" : (opt?.label ?? groupId);
              const color = opt?.color;

              return (
                <BoardColumn
                  key={groupId}
                  label={label}
                  color={color}
                  count={groupRows.length}
                  rows={groupRows}
                  onAddRow={() => handleAddRow(groupId)}
                  onOpenRow={setPanelRowId}
                >
                  {groupRows.map((row) => (
                    <BoardCard
                      key={row.id}
                      row={row}
                      title={getRowTitle(row)}
                      metadata={getRowMetadata(row)}
                      onOpen={() => setPanelRowId(row.id)}
                    />
                  ))}
                </BoardColumn>
              );
            })}
          </div>
        </DndContext>
      </div>

      {panelRow && (
        <DatabaseRowPanel
          columns={columns}
          cells={panelCells}
          rowLabel={getRowTitle(panelRow)}
          onSave={handleSavePanel}
          onDelete={handleDeletePanel}
          onDuplicate={handleDuplicatePanel}
          onClose={() => setPanelRowId(null)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/DatabaseBoard.tsx
rtk git commit -m "feat(db-ui): add DatabaseBoard with drag-and-drop"
```

---

### Task 3: Add view toggle to DatabaseTable

**Files:**
- Modify: `src/components/databases/DatabaseTable.tsx`

**Interfaces:**
- Consumes: `DatabaseBoard` from `./DatabaseBoard`

- [ ] **Step 1: Add view state and toggle**

In `DatabaseTable.tsx`, add state for the view mode after the existing state declarations:

```typescript
const [viewMode, setViewMode] = useState<"table" | "board">("table");
```

- [ ] **Step 2: Add view toggle buttons**

Find the header area (the `div` with the back button and database name). Add a view toggle between the title and the action buttons:

```typescript
<div className="flex items-center gap-1 rounded-full border border-border p-0.5">
  <button
    type="button"
    onClick={() => setViewMode("table")}
    className={cn(
      "rounded-full px-3 py-1 text-xs font-medium transition-colors duration-[var(--motion-duration-base)]",
      viewMode === "table"
        ? "bg-accent text-accent-foreground"
        : "text-text-tertiary hover:text-text",
    )}
  >
    Table
  </button>
  <button
    type="button"
    onClick={() => setViewMode("board")}
    className={cn(
      "rounded-full px-3 py-1 text-xs font-medium transition-colors duration-[var(--motion-duration-base)]",
      viewMode === "board"
        ? "bg-accent text-accent-foreground"
        : "text-text-tertiary hover:text-text",
    )}
  >
    Board
  </button>
</div>
```

- [ ] **Step 3: Add conditional rendering for board view**

After the table's closing `</div>` (the `overflow-x-auto` wrapper), add the board view:

```typescript
{viewMode === "board" && (
  <DatabaseBoard
    databaseId={databaseId}
    columns={columns}
    rows={rows}
    cellsMap={cellsMap}
    onRefresh={loadData}
  />
)}
```

And wrap the existing table rendering in a condition:

```typescript
{viewMode === "table" && (
  /* existing table JSX */
)}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 5: Run the full test suite**

Run: `rtk vitest run`
Expected: All tests pass.

- [ ] **Step 6: Run the design checks**

Run: `rtk npm run check:design`
Expected: All checks pass.

- [ ] **Step 7: Commit**

```bash
rtk git add src/components/databases/DatabaseTable.tsx
rtk git commit -m "feat(db-ui): add table/board view toggle"
```

---

## Verification

After completing all tasks:

1. Run `rtk tsc` — no TypeScript errors
2. Run `rtk vitest run` — all tests pass
3. Run `rtk npm run check:design` — design contract passes
4. Table/Board toggle switches between views
5. Board view groups rows by the first select column
6. Can drag cards between board columns
7. Side panel opens on card click, allows editing, closes on Escape
8. "Uncategorized" column appears for rows without a group value
