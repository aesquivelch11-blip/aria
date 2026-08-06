import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Hash,
  Calendar,
  CheckSquare,
  List,
  Link,
  Link2,
  DollarSign,
  Star,
  Type,
  Check,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ColumnType, DatabaseColumn } from "../../db/types";
import { cn } from "../../lib/utils";
import { ColumnResizeHandle } from "./ColumnResizeHandle";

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
  relation: Link2,
};

type SortDir = "ASC" | "DESC" | null;

interface ColumnHeaderProps {
  column: DatabaseColumn;
  sortDir: SortDir;
  onSort: (dir: SortDir) => void;
  onRename: (name: string) => void;
  onChangeType: () => void;
  onEditConfig: () => void;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onDelete: () => void;
  width: number;
  onResize: (width: number) => void;
  onResizeEnd: (width: number) => void;
}

export function ColumnHeader({
  column,
  sortDir,
  onSort,
  onRename,
  onChangeType,
  onEditConfig,
  canMoveLeft,
  canMoveRight,
  onMoveLeft,
  onMoveRight,
  onDelete,
  width,
  onResize,
  onResizeEnd,
}: ColumnHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(column.name);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const Icon = TYPE_ICONS[column.column_type] ?? Type;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id });

  const ariaSort =
    sortDir === "ASC" ? "ascending" : sortDir === "DESC" ? "descending" : "none";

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
      ref={setNodeRef}
      scope="col"
      aria-sort={ariaSort}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group relative border-b border-border bg-surface-elevated px-3 py-2 text-left",
        isDragging && "z-20 opacity-80",
      )}
    >
      <div className="flex items-center gap-1.5" ref={menuRef}>
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder column: ${column.name}`}
          className="flex shrink-0 cursor-grab items-center text-text-tertiary hover:text-text active:cursor-grabbing"
        >
          <Icon size={12} strokeWidth={1.5} aria-hidden="true" />
        </button>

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
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <ChevronDown size={12} strokeWidth={1.5} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute top-full left-0 z-30 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift"
          >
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
                onEditConfig();
              }}
            >
              Edit config
            </button>
            <button
              type="button"
              disabled={!canMoveLeft}
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface disabled:opacity-40"
              onClick={() => {
                setMenuOpen(false);
                onMoveLeft();
              }}
            >
              Move left
            </button>
            <button
              type="button"
              disabled={!canMoveRight}
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface disabled:opacity-40"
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
      <ColumnResizeHandle width={width} onResize={onResize} onResizeEnd={onResizeEnd} />
    </th>
  );
}
