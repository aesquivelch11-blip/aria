# Databases Plan 3: Table View

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the table view for databases: typed cell renderers, inline cell editing, keyboard navigation, sort/filter, row expansion, row CRUD, and column management.

**Architecture:** A `<table>` element with sticky first column and header. Cells render based on column type. Click-to-edit inline. Row expansion via accordion. Column management via header dropdown menus. Uses existing Aria components (`Button`, `IconButton`, `ConfirmDialog`, `TextInput`, `SelectInput`).

**Tech Stack:** React 18, TypeScript, Tailwind CSS 4, `@dnd-kit/core` + `@dnd-kit/sortable` (for column reorder), Lucide icons

## Global Constraints

- Prefix all terminal commands with `rtk`
- Run `npm run check` before merging
- Use existing components from `src/components/ui/`
- Use `motion-disclosure-enter` for row expansion
- Use `motion-sortable-item` for column drag reorder
- Sentence case for all UI copy, no exclamation points
- No hardcoded hex, no `transition-all`, no bare `rounded` classes
- Numbers use `tabular-nums` and right alignment
- Use `rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent` for select pills

---

## File Structure

| File | Action | Purpose |
|---|---|---|
| `src/components/databases/DatabaseTable.tsx` | Create | Main table component with cell rendering |
| `src/components/databases/CellRenderer.tsx` | Create | Renders cell value based on column type |
| `src/components/databases/CellEditor.tsx` | Create | Inline edit mode for each cell type |
| `src/components/databases/ColumnHeader.tsx` | Create | Column header with sort + dropdown menu |
| `src/components/databases/RowExpansion.tsx` | Create | Expanded row panel with full form |
| `src/components/databases/SortFilterBar.tsx` | Create | Active sort/filter chips |
| `src/views/DatabasesView.tsx` | Modify | Replace placeholder detail with DatabaseTable |

---

### Task 1: Create CellRenderer component

**Files:**
- Create: `src/components/databases/CellRenderer.tsx`

**Interfaces:**
- Consumes: `DatabaseColumn`, `DatabaseCell`, `ColumnType`, `SelectOption`, `DatabaseColumnConfig` from `src/db/types.ts`
- Produces: `CellRenderer` component

- [ ] **Step 1: Create the CellRenderer component**

Create `src/components/databases/CellRenderer.tsx`:

```typescript
import { ExternalLink, Star } from "lucide-react";
import type { ColumnType, DatabaseColumnConfig, SelectOption } from "../../db/types";
import { cn } from "../../lib/utils";

interface CellRendererProps {
  columnType: ColumnType;
  config: string; // JSON
  value: string | null;
}

function parseConfig(config: string): DatabaseColumnConfig {
  try {
    return JSON.parse(config) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function SelectPills({
  options,
  selectedIds,
}: {
  options: SelectOption[];
  selectedIds: string[];
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {selectedIds.map((id) => {
        const opt = options.find((o) => o.id === id);
        if (!opt) return null;
        return (
          <span
            key={id}
            className="rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
          >
            {opt.label}
          </span>
        );
      })}
    </div>
  );
}

function RatingDots({ value, max }: { value: number; max: number }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-2 w-2 rounded-full",
            i < value ? "bg-accent" : "border border-border",
          )}
        />
      ))}
    </div>
  );
}

export function CellRenderer({
  columnType,
  config,
  value,
}: CellRendererProps) {
  if (value === null || value === "") {
    return <span className="text-xs text-text-tertiary">—</span>;
  }

  const cfg = parseConfig(config);

  switch (columnType) {
    case "text":
      return <span className="text-sm text-text">{value}</span>;

    case "number":
      return (
        <span className="text-sm tabular-nums text-text">{value}</span>
      );

    case "date": {
      if (!value) return <span className="text-xs text-text-tertiary">—</span>;
      const d = new Date(`${value}T00:00:00`);
      return (
        <span className="text-sm text-text">
          {d.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      );
    }

    case "select": {
      const opt = cfg.options?.find((o) => o.id === value);
      if (!opt) return <span className="text-xs text-text-tertiary">—</span>;
      return (
        <span className="rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent">
          {opt.label}
        </span>
      );
    }

    case "multi_select": {
      let ids: string[] = [];
      try {
        ids = JSON.parse(value) as string[];
      } catch {
        // empty
      }
      return <SelectPills options={cfg.options ?? []} selectedIds={ids} />;
    }

    case "checkbox":
      return (
        <span
          className={cn(
            "flex h-4 w-4 items-center justify-center rounded-full border-2",
            value === "1"
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border",
          )}
        >
          {value === "1" && (
            <span className="text-[8px] text-accent-foreground">✓</span>
          )}
        </span>
      );

    case "url":
      return (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-accent underline underline-offset-2 hover:text-accent-hover"
          onClick={(e) => e.stopPropagation()}
        >
          {new URL(value).hostname}
          <ExternalLink size={10} strokeWidth={1.5} aria-hidden="true" />
        </a>
      );

    case "currency": {
      const num = Number(value);
      if (isNaN(num)) return <span className="text-sm text-text">{value}</span>;
      return (
        <span className="text-sm tabular-nums text-text">
          {cfg.symbol ?? "$"}
          {num.toFixed(cfg.decimals ?? 2)}
        </span>
      );
    }

    case "rating": {
      const num = Number(value);
      const max = cfg.max ?? 5;
      if (isNaN(num)) return <RatingDots value={0} max={max} />;
      return <RatingDots value={num} max={max} />;
    }

    default:
      return <span className="text-sm text-text">{value}</span>;
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/CellRenderer.tsx
rtk git commit -m "feat(db-ui): add CellRenderer for typed cell display"
```

---

### Task 2: Create CellEditor component

**Files:**
- Create: `src/components/databases/CellEditor.tsx`

**Interfaces:**
- Consumes: `ColumnType`, `DatabaseColumnConfig`, `SelectOption` from `src/db/types.ts`
- Produces: `CellEditor` component

- [ ] **Step 1: Create the CellEditor component**

Create `src/components/databases/CellEditor.tsx`:

```typescript
import { useEffect, useRef, useState } from "react";
import type { ColumnType, DatabaseColumnConfig, SelectOption } from "../../db/types";
import { cn } from "../../lib/utils";

interface CellEditorProps {
  columnType: ColumnType;
  config: string;
  value: string | null;
  onSubmit: (value: string | null) => void;
  onCancel: () => void;
}

function parseConfig(config: string): DatabaseColumnConfig {
  try {
    return JSON.parse(config) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function TextEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <input
      ref={ref}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onSubmit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSubmit(draft);
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function NumberEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <input
      ref={ref}
      type="number"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onSubmit(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onSubmit(draft);
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-right text-sm tabular-nums text-text outline-none"
    />
  );
}

function DateEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.showPicker?.();
  }, []);

  return (
    <input
      ref={ref}
      type="date"
      value={value}
      onChange={(e) => onSubmit(e.target.value)}
      onBlur={() => onSubmit(value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function SelectEditor({
  value,
  options,
  onSubmit,
  onCancel,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <select
      ref={ref}
      value={value}
      onChange={(e) => onSubmit(e.target.value)}
      onBlur={() => onCancel()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    >
      <option value="">None</option>
      {options.map((opt) => (
        <option key={opt.id} value={opt.id}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function MultiSelectEditor({
  value,
  options,
  onSubmit,
  onCancel,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  let selected: string[] = [];
  try {
    selected = JSON.parse(value) as string[];
  } catch {
    // empty
  }

  function toggle(id: string) {
    const next = selected.includes(id)
      ? selected.filter((s) => s !== id)
      : [...selected, id];
    onSubmit(JSON.stringify(next));
  }

  return (
    <div className="rounded-sm border border-accent bg-surface-elevated p-2">
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => toggle(opt.id)}
            className={cn(
              "rounded-full px-2 py-0.5 text-xs transition-colors duration-[var(--motion-duration-base)]",
              selected.includes(opt.id)
                ? "bg-accent-surface-selected text-accent"
                : "border border-border text-text-tertiary hover:border-accent-border-hover",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-end">
        <button
          type="button"
          onClick={() => onSubmit(JSON.stringify(selected))}
          className="text-xs text-accent hover:text-accent-hover"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function CheckboxEditor({
  value,
  onSubmit,
}: {
  value: string;
  onSubmit: (v: string) => void;
}) {
  onSubmit(value === "1" ? "0" : "1");
  return null;
}

function RatingEditor({
  value,
  max,
  onSubmit,
}: {
  value: string;
  max: number;
  onSubmit: (v: string) => void;
}) {
  const current = Number(value) || 0;

  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onSubmit(String(i + 1))}
          className={cn(
            "h-5 w-5 rounded-full transition-colors duration-[var(--motion-duration-base)]",
            i < current
              ? "bg-accent"
              : "border border-border hover:border-accent-border-hover",
          )}
          aria-label={`${i + 1} of ${max}`}
        />
      ))}
    </div>
  );
}

export function CellEditor({
  columnType,
  config,
  value,
  onSubmit,
  onCancel,
}: CellEditorProps) {
  const cfg = parseConfig(config);
  const safeValue = value ?? "";

  switch (columnType) {
    case "text":
    case "url":
      return (
        <TextEditor value={safeValue} onSubmit={onSubmit} onCancel={onCancel} />
      );

    case "number":
    case "currency":
      return (
        <NumberEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "date":
      return (
        <DateEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "select":
      return (
        <SelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "multi_select":
      return (
        <MultiSelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "checkbox":
      return <CheckboxEditor value={safeValue} onSubmit={onSubmit} />;

    case "rating":
      return (
        <RatingEditor
          value={safeValue}
          max={cfg.max ?? 5}
          onSubmit={onSubmit}
        />
      );

    default:
      return (
        <TextEditor value={safeValue} onSubmit={onSubmit} onCancel={onCancel} />
      );
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/CellEditor.tsx
rtk git commit -m "feat(db-ui): add CellEditor for inline cell editing"
```

---

### Task 3: Create ColumnHeader component

**Files:**
- Create: `src/components/databases/ColumnHeader.tsx`

**Interfaces:**
- Consumes: `DatabaseColumn` from `src/db/types.ts`
- Produces: `ColumnHeader` component

- [ ] **Step 1: Create the ColumnHeader component**

Create `src/components/databases/ColumnHeader.tsx`:

```typescript
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Hash,
  Calendar,
  CheckSquare,
  List,
  Link,
  DollarSign,
  Star,
  Type,
  Check,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ColumnType, DatabaseColumn } from "../../db/types";
import { cn } from "../../lib/utils";

const TYPE_ICONS: Record<ColumnType, typeof Type> = {
  text: Type,
  number: Hash,
  date: Calendar,
  select: List,
  multi_select: List,
  checkbox: Check,
  url: Link,
  currency: DollarSign,
  rating: Star,
};

type SortDir = "ASC" | "DESC" | null;

interface ColumnHeaderProps {
  column: DatabaseColumn;
  sortDir: SortDir;
  onSort: (dir: SortDir) => void;
  onRename: (name: string) => void;
  onChangeType: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onDelete: () => void;
}

export function ColumnHeader({
  column,
  sortDir,
  onSort,
  onRename,
  onChangeType,
  onMoveLeft,
  onMoveRight,
  onDelete,
}: ColumnHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(column.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const Icon = TYPE_ICONS[column.column_type] ?? Type;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  function handleSortClick() {
    if (sortDir === null) onSort("ASC");
    else if (sortDir === "ASC") onSort("DESC");
    else onSort(null);
  }

  function commitRename() {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== column.name) {
      onRename(trimmed);
    } else {
      setDraft(column.name);
    }
    setEditing(false);
  }

  return (
    <th
      scope="col"
      className="group border-b border-border bg-surface-elevated px-3 py-2 text-left"
    >
      <div className="flex items-center gap-1.5" ref={menuRef}>
        <Icon
          size={12}
          strokeWidth={1.5}
          className="shrink-0 text-text-tertiary"
          aria-hidden="true"
        />

        {editing ? (
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename();
              if (e.key === "Escape") {
                setDraft(column.name);
                setEditing(false);
              }
            }}
            className="min-w-0 flex-1 rounded-sm border border-accent bg-surface px-1 py-0.5 text-xs font-medium text-text outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={handleSortClick}
            className="flex min-w-0 flex-1 items-center gap-1 text-xs font-medium text-text-tertiary hover:text-text"
          >
            <span className="truncate">{column.name}</span>
            {sortDir === "ASC" && (
              <ArrowUp
                size={10}
                strokeWidth={2}
                className="shrink-0 text-accent"
                aria-hidden="true"
              />
            )}
            {sortDir === "DESC" && (
              <ArrowDown
                size={10}
                strokeWidth={2}
                className="shrink-0 text-accent"
                aria-hidden="true"
              />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={`Column menu: ${column.name}`}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text group-hover:opacity-100"
        >
          <ChevronDown size={12} strokeWidth={1.5} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="absolute top-full left-0 z-30 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                setEditing(true);
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onChangeType();
              }}
            >
              Change type
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onMoveLeft();
              }}
            >
              Move left
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onMoveRight();
              }}
            >
              Move right
            </button>
            <div className="my-1 border-t border-border" />
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
            >
              Delete column
            </button>
          </div>
        )}
      </div>
    </th>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/ColumnHeader.tsx
rtk git commit -m "feat(db-ui): add ColumnHeader with sort and menu"
```

---

### Task 4: Create RowExpansion component

**Files:**
- Create: `src/components/databases/RowExpansion.tsx`

**Interfaces:**
- Consumes: `DatabaseColumn`, `DatabaseCell`, `CellRenderer`, `CellEditor` from sibling components
- Produces: `RowExpansion` component

- [ ] **Step 1: Create the RowExpansion component**

Create `src/components/databases/RowExpansion.tsx`:

```typescript
import { useState } from "react";
import type { DatabaseCell, DatabaseColumn } from "../../db/types";
import { Button } from "../ui/Button";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";

interface RowExpansionProps {
  columns: DatabaseColumn[];
  cells: DatabaseCell[];
  onSave: (cells: { columnId: number; value: string | null }[]) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onClose: () => void;
}

export function RowExpansion({
  columns,
  cells,
  onSave,
  onDelete,
  onDuplicate,
  onClose,
}: RowExpansionProps) {
  const [draft, setDraft] = useState<Map<number, string | null>>(() => {
    const map = new Map<number, string | null>();
    for (const cell of cells) {
      map.set(cell.column_id, cell.value);
    }
    return map;
  });
  const [editingCol, setEditingCol] = useState<number | null>(null);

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
    <td colSpan={columns.length + 2} className="border-b border-border px-0 py-0">
      <div className="motion-disclosure-enter border-l-2 border-accent bg-surface px-6 py-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                        handleCellChange(
                          col.id,
                          value === "1" ? "0" : "1",
                        );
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

        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onDuplicate}>
              Duplicate
            </Button>
            <Button variant="ghost" size="sm" onClick={onDelete} className="text-danger">
              Delete row
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave}>
              Save
            </Button>
          </div>
        </div>
      </div>
    </td>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/RowExpansion.tsx
rtk git commit -m "feat(db-ui): add RowExpansion for inline row editing"
```

---

### Task 5: Create SortFilterBar component

**Files:**
- Create: `src/components/databases/SortFilterBar.tsx`

**Interfaces:**
- Produces: `SortFilterBar` component

- [ ] **Step 1: Create the SortFilterBar component**

Create `src/components/databases/SortFilterBar.tsx`:

```typescript
import { X } from "lucide-react";

interface SortFilterBarProps {
  sortLabel: string | null;
  filterLabels: string[];
  onClearSort: () => void;
  onClearFilter: (index: number) => void;
  onClearAll: () => void;
}

export function SortFilterBar({
  sortLabel,
  filterLabels,
  onClearSort,
  onClearFilter,
  onClearAll,
}: SortFilterBarProps) {
  if (!sortLabel && filterLabels.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs text-text-tertiary">
      {sortLabel && (
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2 py-0.5">
          {sortLabel}
          <button
            type="button"
            onClick={onClearSort}
            aria-label="Clear sort"
            className="ml-0.5 rounded-full p-0.5 hover:bg-surface"
          >
            <X size={10} strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      )}
      {filterLabels.map((label, i) => (
        <span
          key={i}
          className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2 py-0.5"
        >
          {label}
          <button
            type="button"
            onClick={() => onClearFilter(i)}
            aria-label={`Clear filter: ${label}`}
            className="ml-0.5 rounded-full p-0.5 hover:bg-surface"
          >
            <X size={10} strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      ))}
      {(sortLabel || filterLabels.length > 0) && (
        <button
          type="button"
          onClick={onClearAll}
          className="text-text-tertiary hover:text-text"
        >
          Clear all
        </button>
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
rtk git add src/components/databases/SortFilterBar.tsx
rtk git commit -m "feat(db-ui): add SortFilterBar for active filters"
```

---

### Task 6: Create DatabaseTable — the main table component

**Files:**
- Create: `src/components/databases/DatabaseTable.tsx`

**Interfaces:**
- Consumes: `CellRenderer`, `CellEditor`, `ColumnHeader`, `RowExpansion`, `SortFilterBar` from sibling components; all repository functions from `src/db/repositories/databases.ts`
- Produces: `DatabaseTable` component with props `{ databaseId: number; onBack: () => void }`

- [ ] **Step 1: Create the DatabaseTable component**

Create `src/components/databases/DatabaseTable.tsx`:

```typescript
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  GripVertical,
  MoreHorizontal,
  Plus,
  Table2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as repo from "../../db/repositories/databases";
import type {
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { IconButton } from "../ui/IconButton";
import { InlineForm } from "../ui/InlineForm";
import { TextInput, SelectInput } from "../ui/InputField";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";
import { ColumnHeader } from "./ColumnHeader";
import { RowExpansion } from "./RowExpansion";
import { SortFilterBar } from "./SortFilterBar";

type SortState = { columnId: number; dir: "ASC" | "DESC" };

interface DatabaseTableProps {
  databaseId: number;
  onBack: () => void;
}

export function DatabaseTable({
  databaseId,
  onBack,
}: DatabaseTableProps) {
  const [database, setDatabase] = useState<Database | null>(null);
  const [columns, setColumns] = useState<DatabaseColumn[]>([]);
  const [rows, setRows] = useState<DatabaseRow[]>([]);
  const [cellsMap, setCellsMap] = useState<Map<number, DatabaseCell[]>>(
    new Map(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedRowId, setExpandedRowId] = useState<number | null>(null);
  const [editingCell, setEditingCell] = useState<{
    rowId: number;
    columnId: number;
  } | null>(null);
  const [sort, setSort] = useState<SortState | null>(null);
  const [showAddColumn, setShowAddColumn] = useState(false);
  const [deletingColumn, setDeletingColumn] = useState<DatabaseColumn | null>(
    null,
  );
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [db, cols, rws] = await Promise.all([
        repo.getDatabase(databaseId),
        repo.getColumns(databaseId),
        repo.getRows(databaseId),
      ]);
      if (!db) throw new Error("Database not found");
      setDatabase(db);
      setColumns(cols);
      setRows(rws);

      if (rws.length > 0) {
        const cellMap = await repo.getCellsForRows(rws.map((r) => r.id));
        setCellsMap(cellMap);
      } else {
        setCellsMap(new Map());
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load database",
      );
    } finally {
      setLoading(false);
    }
  }, [databaseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sorted rows
  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const sorted = [...rows].sort((a, b) => {
      const aCells = cellsMap.get(a.id) ?? [];
      const bCells = cellsMap.get(b.id) ?? [];
      const aCell = aCells.find((c) => c.column_id === sort.columnId);
      const bCell = bCells.find((c) => c.column_id === sort.columnId);
      const aVal = aCell?.value ?? "";
      const bVal = bCell?.value ?? "";
      const cmp = aVal.localeCompare(bVal, undefined, { numeric: true });
      return sort.dir === "ASC" ? cmp : -cmp;
    });
    return sorted;
  }, [rows, sort, cellsMap]);

  // Row CRUD
  async function handleAddRow() {
    const id = await repo.createRow(databaseId);
    await loadData();
    setExpandedRowId(id);
  }

  async function handleDeleteRow(rowId: number) {
    await repo.deleteRow(rowId);
    setExpandedRowId(null);
    await loadData();
  }

  async function handleDuplicateRow(rowId: number) {
    await repo.duplicateRow(rowId);
    await loadData();
  }

  async function handleSaveRow(
    cells: { columnId: number; value: string | null }[],
  ) {
    if (expandedRowId === null) return;
    await repo.bulkUpsertCells(expandedRowId, cells);
    setExpandedRowId(null);
    await loadData();
  }

  // Cell CRUD
  async function handleCellSave(rowId: number, columnId: number, value: string | null) {
    await repo.upsertCell(rowId, columnId, value);
    setEditingCell(null);
    await loadData();
  }

  // Column CRUD
  async function handleAddColumn(name: string, columnType: string) {
    await repo.createColumn({
      database_id: databaseId,
      name,
      column_type: columnType as DatabaseColumn["column_type"],
    });
    setShowAddColumn(false);
    await loadData();
  }

  async function handleRenameColumn(columnId: number, name: string) {
    await repo.updateColumn(columnId, { name });
    await loadData();
  }

  async function handleDeleteColumn(column: DatabaseColumn) {
    await repo.deleteCellsForColumn(column.id);
    await repo.deleteColumn(column.id);
    setDeletingColumn(null);
    await loadData();
  }

  async function handleMoveColumn(columnId: number, direction: -1 | 1) {
    const idx = columns.findIndex((c) => c.id === columnId);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= columns.length) return;
    const newOrder = [...columns];
    [newOrder[idx], newOrder[targetIdx]] = [newOrder[targetIdx], newOrder[idx]];
    await repo.reorderColumns(
      databaseId,
      newOrder.map((c) => c.id),
    );
    await loadData();
  }

  function getCellVal(rowId: number, columnId: number): string | null {
    const cells = cellsMap.get(rowId);
    return cells?.find((c) => c.column_id === columnId)?.value ?? null;
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="motion-skeleton h-10 rounded bg-surface-elevated"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return <LoadErrorNotice message={error} onRetry={loadData} />;
  }

  const COLUMN_TYPE_OPTIONS = [
    { value: "text", label: "Text" },
    { value: "number", label: "Number" },
    { value: "date", label: "Date" },
    { value: "select", label: "Select" },
    { value: "multi_select", label: "Multi-select" },
    { value: "checkbox", label: "Checkbox" },
    { value: "url", label: "URL" },
    { value: "currency", label: "Currency" },
    { value: "rating", label: "Rating" },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onBack}>
            ← Back
          </Button>
          <h2 className="text-lg font-semibold text-text">
            {database?.name}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAddColumn(true)}
          >
            <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
            Column
          </Button>
          <Button size="sm" onClick={handleAddRow}>
            <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
            Row
          </Button>
        </div>
      </div>

      <SortFilterBar
        sortLabel={
          sort
            ? `Sorted: ${columns.find((c) => c.id === sort.columnId)?.name} ${sort.dir === "ASC" ? "↑" : "↓"}`
            : null
        }
        filterLabels={[]}
        onClearSort={() => setSort(null)}
        onClearFilter={() => {}}
        onClearAll={() => setSort(null)}
      />

      {showAddColumn && (
        <AddColumnForm
          onSubmit={handleAddColumn}
          onCancel={() => setShowAddColumn(false)}
        />
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={Table2}
          title="No rows yet"
          description="Add your first row to get started"
          actionLabel="Add row"
          onAction={handleAddRow}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-8 border-b border-border bg-surface-elevated" />
                {columns.map((col) => (
                  <ColumnHeader
                    key={col.id}
                    column={col}
                    sortDir={sort?.columnId === col.id ? sort.dir : null}
                    onSort={(dir) =>
                      setSort(dir ? { columnId: col.id, dir } : null)
                    }
                    onRename={(name) => handleRenameColumn(col.id, name)}
                    onChangeType={() => {}}
                    onMoveLeft={() => handleMoveColumn(col.id, -1)}
                    onMoveRight={() => handleMoveColumn(col.id, 1)}
                    onDelete={() => setDeletingColumn(col)}
                  />
                ))}
                <th className="w-8 border-b border-border bg-surface-elevated" />
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row) => {
                const isExpanded = expandedRowId === row.id;
                const rowCells = cellsMap.get(row.id) ?? [];

                return (
                  <>
                    <tr
                      key={row.id}
                      className={cn(
                        "group border-b border-border transition-colors duration-[var(--motion-duration-base)]",
                        isExpanded
                          ? "bg-surface"
                          : "hover:bg-surface-elevated",
                      )}
                    >
                      <td className="sticky left-0 z-10 bg-surface-elevated px-1 py-2">
                        <div className="relative">
                          <IconButton
                            label={`Row actions`}
                            icon={
                              <MoreHorizontal
                                size={14}
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                            }
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setRowMenuId(
                                rowMenuId === row.id ? null : row.id,
                              )
                            }
                          />
                          {rowMenuId === row.id && (
                            <div className="absolute left-0 top-full z-20 mt-1 min-w-[120px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
                              <button
                                type="button"
                                className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                                onClick={() => {
                                  setRowMenuId(null);
                                  handleDuplicateRow(row.id);
                                }}
                              >
                                Duplicate
                              </button>
                              <button
                                type="button"
                                className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                                onClick={() => {
                                  setRowMenuId(null);
                                  handleDeleteRow(row.id);
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      {columns.map((col, colIdx) => {
                        const value = getCellVal(row.id, col.id);
                        const isEditingThis =
                          editingCell?.rowId === row.id &&
                          editingCell?.columnId === col.id;

                        return (
                          <td
                            key={col.id}
                            className={cn(
                              "px-3 py-2",
                              colIdx === 0 &&
                                "sticky left-8 z-10 bg-inherit",
                            )}
                          >
                            {isEditingThis && col.column_type !== "checkbox" ? (
                              <CellEditor
                                columnType={col.column_type}
                                config={col.config}
                                value={value}
                                onSubmit={(v) =>
                                  handleCellSave(row.id, col.id, v)
                                }
                                onCancel={() => setEditingCell(null)}
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  if (col.column_type === "checkbox") {
                                    handleCellSave(
                                      row.id,
                                      col.id,
                                      value === "1" ? "0" : "1",
                                    );
                                  } else if (colIdx === 0) {
                                    setExpandedRowId(
                                      isExpanded ? null : row.id,
                                    );
                                  } else {
                                    setEditingCell({
                                      rowId: row.id,
                                      columnId: col.id,
                                    });
                                  }
                                }}
                                className="w-full text-left"
                              >
                                <CellRenderer
                                  columnType={col.column_type}
                                  config={col.config}
                                  value={value}
                                />
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="w-8" />
                    </tr>
                    {isExpanded && (
                      <tr key={`${row.id}-expanded`}>
                        <RowExpansion
                          columns={columns}
                          cells={rowCells}
                          onSave={handleSaveRow}
                          onDelete={() => handleDeleteRow(row.id)}
                          onDuplicate={() => handleDuplicateRow(row.id)}
                          onClose={() => setExpandedRowId(null)}
                        />
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {deletingColumn && (
        <ConfirmDialog
          title="Delete column"
          message={`Delete ${deletingColumn.name}? All values in this column will be removed.`}
          confirmLabel="Delete"
          onConfirm={() => handleDeleteColumn(deletingColumn)}
          onCancel={() => setDeletingColumn(null)}
          dangerous
        />
      )}
    </div>
  );
}

function AddColumnForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (name: string, type: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState("text");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), type);
  }

  return (
    <InlineForm
      title="Add column"
      onClose={onCancel}
      closeLabel="Cancel add column"
      headerAction={
        <Button onClick={handleSubmit} disabled={!name.trim()}>
          Add
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Name"
          value={name}
          onChange={setName}
          placeholder="Column name"
          autoFocus
        />
        <SelectInput
          label="Type"
          value={type}
          onChange={setType}
          options={[
            { value: "text", label: "Text" },
            { value: "number", label: "Number" },
            { value: "date", label: "Date" },
            { value: "select", label: "Select" },
            { value: "multi_select", label: "Multi-select" },
            { value: "checkbox", label: "Checkbox" },
            { value: "url", label: "URL" },
            { value: "currency", label: "Currency" },
            { value: "rating", label: "Rating" },
          ]}
        />
      </form>
    </InlineForm>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/DatabaseTable.tsx
rtk git commit -m "feat(db-ui): add DatabaseTable component"
```

---

### Task 7: Implement column type change with data-loss warning

**Files:**
- Modify: `src/components/databases/DatabaseTable.tsx`

**Interfaces:**
- Consumes: `updateColumn` from `src/db/repositories/databases.ts`; `ConfirmDialog` from `src/components/ui/ConfirmDialog`

- [ ] **Step 1: Add type change state and handler**

In `DatabaseTable.tsx`, add state for the column being type-changed:

```typescript
const [changingTypeCol, setChangingTypeCol] = useState<DatabaseColumn | null>(null);
```

- [ ] **Step 2: Create the handleTypeChange function**

Add this function after the existing column CRUD handlers:

```typescript
async function handleTypeChange(columnId: number, newType: string) {
  const col = columns.find((c) => c.id === columnId);
  if (!col) return;

  // Types that can lose data when converting from certain source types
  const lossyConversions = new Set([
    "text->checkbox",
    "text->number",
    "text->date",
    "number->checkbox",
    "number->date",
    "date->checkbox",
    "date->number",
    "select->checkbox",
    "select->number",
    "multi_select->checkbox",
    "multi_select->number",
    "url->checkbox",
    "url->number",
    "currency->checkbox",
    "rating->checkbox",
  ]);

  const conversionKey = `${col.column_type}->${newType}`;
  if (lossyConversions.has(conversionKey)) {
    setChangingTypeCol({ ...col, column_type: newType as ColumnType });
  } else {
    await repo.updateColumn(columnId, { column_type: newType as ColumnType });
    await loadData();
  }
}

async function confirmTypeChange() {
  if (!changingTypeCol) return;
  await repo.updateColumn(changingTypeCol.id, {
    column_type: changingTypeCol.column_type,
  });
  setChangingTypeCol(null);
  await loadData();
}
```

- [ ] **Step 3: Wire the onChangeType prop in ColumnHeader**

In the `DatabaseTable` JSX, find the `ColumnHeader` rendering and update the `onChangeType` prop:

```typescript
onChangeType={() => setChangingTypeCol(col)}
```

- [ ] **Step 4: Add a type change form**

When `changingTypeCol` is set, show an `InlineForm` with a type selector. After the existing `showAddColumn` form block, add:

```typescript
{changingTypeCol && (
  <InlineForm
    title={`Change type: ${changingTypeCol.name}`}
    onClose={() => setChangingTypeCol(null)}
    closeLabel="Cancel type change"
    headerAction={
      <Button onClick={confirmTypeChange}>Change type</Button>
    }
  >
    <div className="space-y-3">
      <p className="text-sm text-text-tertiary">
        Changing from {columns.find((c) => c.id === changingTypeCol.id)?.column_type} to {changingTypeCol.column_type} may clear values that can't convert.
      </p>
      <SelectInput
        label="New type"
        value={changingTypeCol.column_type}
        onChange={(val) =>
          setChangingTypeCol({ ...changingTypeCol, column_type: val as ColumnType })
        }
        options={[
          { value: "text", label: "Text" },
          { value: "number", label: "Number" },
          { value: "date", label: "Date" },
          { value: "select", label: "Select" },
          { value: "multi_select", label: "Multi-select" },
          { value: "checkbox", label: "Checkbox" },
          { value: "url", label: "URL" },
          { value: "currency", label: "Currency" },
          { value: "rating", label: "Rating" },
        ]}
      />
    </div>
  </InlineForm>
)}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
rtk git add src/components/databases/DatabaseTable.tsx
rtk git commit -m "feat(db-ui): add column type change with data-loss warning"
```

---

### Task 8: Wire DatabaseTable into DatabasesView

**Files:**
- Modify: `src/views/DatabasesView.tsx`

**Interfaces:**
- Consumes: `DatabaseTable` from `src/components/databases/DatabaseTable`

- [ ] **Step 1: Import DatabaseTable**

Add the import at the top of `DatabasesView.tsx`:

```typescript
import { DatabaseTable } from "../components/databases/DatabaseTable";
```

- [ ] **Step 2: Replace the placeholder detail view**

Find the early return block that renders the placeholder detail view (the one with "Database detail view coming in Plan 3"). Replace it with:

```typescript
if (selectedDatabaseId !== null) {
  return (
    <PageContainer>
      <DatabaseTable
        databaseId={selectedDatabaseId}
        onBack={() => setSelectedDatabaseId(null)}
      />
    </PageContainer>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 4: Run the full test suite**

Run: `rtk vitest run`
Expected: All tests pass.

- [ ] **Step 5: Run the design checks**

Run: `rtk npm run check:design`
Expected: All checks pass.

- [ ] **Step 6: Commit**

```bash
rtk git add src/views/DatabasesView.tsx
rtk git commit -m "feat(view): wire DatabaseTable into DatabasesView"
```

---

## Verification

After completing all tasks:

1. Run `rtk tsc` — no TypeScript errors
2. Run `rtk vitest run` — all tests pass
3. Run `rtk npm run check:design` — design contract passes
4. Clicking a database card opens the table view
5. Can add columns (text, number, date, select, etc.)
6. Can add rows and edit cells inline
7. Can sort by column headers
8. Can expand rows to see all fields
9. Can delete/duplicate rows
10. Can rename, reorder, and delete columns
