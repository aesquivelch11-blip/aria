import { ArrowDown, ArrowUp, GripVertical, MoreHorizontal, Pencil } from "lucide-react";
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
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState } from "react";
import type {
  ColumnType,
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseSortRule,
} from "../../db/types";
import { defaultColumnWidth, DEFAULT_TITLE_WIDTH, TITLE_COLUMN_KEY, mergeReorderedColumnIds } from "../../lib/databaseViews";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/IconButton";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";
import { ColumnHeader } from "./ColumnHeader";
import { ColumnResizeHandle } from "./ColumnResizeHandle";

// Free-form single-value cell types clip to one line instead of wrapping,
// so narrowing a resized column reads like a spreadsheet, not reflowed text.
const SINGLE_LINE_TYPES: Partial<Record<ColumnType, true>> = {
  text: true,
  number: true,
  date: true,
  currency: true,
  url: true,
};

type MoveDir = "up" | "down" | "left" | "right";

function nextCell(
  dir: MoveDir,
  row: DatabaseRow,
  col: DatabaseColumn,
  rows: DatabaseRow[],
  visibleColumns: DatabaseColumn[],
): { rowId: number; columnId: number } | null {
  const rowIdx = rows.findIndex((r) => r.id === row.id);
  const colIdx = visibleColumns.findIndex((c) => c.id === col.id);
  if (rowIdx < 0 || colIdx < 0) return null;

  switch (dir) {
    case "down": {
      const nextRow = rows[rowIdx + 1];
      return nextRow ? { rowId: nextRow.id, columnId: col.id } : null;
    }
    case "up": {
      const prevRow = rows[rowIdx - 1];
      return prevRow ? { rowId: prevRow.id, columnId: col.id } : null;
    }
    case "right": {
      const nextCol = visibleColumns[colIdx + 1];
      if (nextCol) return { rowId: row.id, columnId: nextCol.id };
      const nextRow = rows[rowIdx + 1];
      return nextRow
        ? { rowId: nextRow.id, columnId: visibleColumns[0].id }
        : null;
    }
    case "left": {
      const prevCol = visibleColumns[colIdx - 1];
      if (prevCol) return { rowId: row.id, columnId: prevCol.id };
      const prevRow = rows[rowIdx - 1];
      return prevRow
        ? {
            rowId: prevRow.id,
            columnId: visibleColumns[visibleColumns.length - 1].id,
          }
        : null;
    }
  }
}

export interface DatabaseTableCanvasProps {
  databaseId: number;
  viewId: number;
  tableLabel?: string;
  relationTitles?: Map<string, string>;
  columns: DatabaseColumn[];
  visibleColumns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  sort: DatabaseSortRule[];
  editingCell: { rowId: number; columnId: number } | null;
  columnWidths: Record<string, number>;
  onSortChange: (sort: DatabaseSortRule[]) => Promise<void>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onEditCell: (rowId: number, columnId: number) => void;
  onCancelCellEdit: () => void;
  onSaveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onDuplicateRow: (rowId: number) => Promise<void>;
  onUpdateRowTitle: (rowId: number, title: string) => Promise<void>;
  onRequestDeleteRow?: (row: DatabaseRow) => void;
  onRenameColumn: (columnId: number, name: string) => Promise<void>;
  onChangeType: (column: DatabaseColumn) => void;
  onEditColumnConfig: (column: DatabaseColumn) => void;
  onMoveColumn: (columnId: number, direction: -1 | 1) => Promise<void>;
  onDeleteColumn: (column: DatabaseColumn) => void;
  onResizeColumn: (key: string, width: number) => Promise<void>;
  onReorderColumns: (orderedColumnIds: number[]) => Promise<void>;
  onReorderRows: (orderedIds: number[]) => Promise<void>;
  // False when a sort, filter, or search is active: manual order only
  // applies to the full, unsorted row set (ADR-0002).
  canReorderRows: boolean;
}

// Row sortable ids are stringly "row-<id>" so they can never collide with
// the numeric column sortable ids in the shared DndContext.
const rowSortableId = (rowId: number): string => `row-${rowId}`;

function rowIdFromSortable(id: unknown): number | null {
  if (typeof id !== "string" || !id.startsWith("row-")) return null;
  const parsed = Number(id.slice(4));
  return Number.isInteger(parsed) ? parsed : null;
}

export function DatabaseTableCanvas({
  databaseId,
  viewId,
  tableLabel,
  relationTitles,
  columns,
  visibleColumns,
  rows,
  cellsMap,
  sort,
  editingCell,
  columnWidths,
  onSortChange,
  onOpenRow,
  onEditCell,
  onCancelCellEdit,
  onSaveCell,
  onDuplicateRow,
  onUpdateRowTitle,
  onRequestDeleteRow,
  onRenameColumn,
  onChangeType,
  onEditColumnConfig,
  onMoveColumn,
  onDeleteColumn,
  onResizeColumn,
  onReorderColumns,
  onReorderRows,
  canReorderRows,
}: DatabaseTableCanvasProps) {
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  // Measure the table's horizontal overflow so the edge cue only renders
  // when columns actually overflow. jsdom reports no layout (scrollWidth ===
  // clientWidth), so the cue simply never renders in tests.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the visible column set or rows change, even though only the ref is read.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => {
      setOverflowing(el.scrollWidth > el.clientWidth + 1);
    };
    check();
    el.addEventListener("scroll", check);
    return () => el.removeEventListener("scroll", check);
  }, [visibleColumns, rows]);

  // Close row menu on outside click
  useEffect(() => {
    if (rowMenuId === null) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-row-menu]")) setRowMenuId(null);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [rowMenuId]);

  // Column widths are applied optimistically: dragging updates local state
  // immediately for smooth feedback, while the persisted value (saved to
  // the view config on drag end) supplies the width on the next load.
  const [liveWidths, setLiveWidths] = useState<Record<string, number>>({});

  // Reset optimistic widths when the active view changes so stale widths
  // never ghost into another view (story 42).
  useEffect(() => {
    setLiveWidths({});
  }, [viewId]);

  function widthFor(key: string, type: ColumnType | undefined): number {
    const fallback = key === TITLE_COLUMN_KEY ? DEFAULT_TITLE_WIDTH : defaultColumnWidth(type);
    return liveWidths[key] ?? columnWidths[key] ?? fallback;
  }

  function handleResize(key: string, width: number) {
    setLiveWidths((prev) => ({ ...prev, [key]: width }));
  }

  function handleResizeEnd(key: string, width: number) {
    setLiveWidths((prev) => ({ ...prev, [key]: width }));
    void onResizeColumn(key, width);
  }

  const columnSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // One DndContext drives two SortableContexts: the header (columns) and the
  // body (rows). Row ids are string-prefixed ("row-<id>") so row and column
  // ids can never collide in the shared context.
  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    if (typeof active.id === "string" && active.id.startsWith("row-")) {
      // Manual order only applies to the full, unsorted, unfiltered set.
      if (!canReorderRows) return;
      const overId = typeof over.id === "string" ? over.id : "";
      if (!overId.startsWith("row-")) return;
      const activeRowId = rowIdFromSortable(active.id);
      const overRowId = rowIdFromSortable(overId);
      if (activeRowId === null || overRowId === null) return;
      const oldIndex = rows.findIndex((r) => r.id === activeRowId);
      const newIndex = rows.findIndex((r) => r.id === overRowId);
      if (oldIndex < 0 || newIndex < 0) return;
      void onReorderRows(arrayMove(rows.map((r) => r.id), oldIndex, newIndex));
      return;
    }

    const visibleIds = visibleColumns.map((c) => c.id);
    const oldIndex = visibleIds.indexOf(active.id as number);
    const newIndex = visibleIds.indexOf(over.id as number);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(visibleIds, oldIndex, newIndex);
    void onReorderColumns(mergeReorderedColumnIds(columns, reordered));
  }

  const titleWidth = widthFor(TITLE_COLUMN_KEY, undefined);

  const titleSortDir = sort.find((r) => r.columnId === "title")?.dir ?? null;

  function getCellVal(rowId: number, columnId: number): string | null {
    return (
      cellsMap.get(rowId)?.find((c) => c.column_id === columnId)?.value ?? null
    );
  }

  async function handleHeaderSort(columnId: number | "title", dir: "ASC" | "DESC" | null) {
    const others = sort.filter((r) => r.columnId !== columnId);
    // ponytail: onSortChange never rejects (handleUpdateViewConfig catches
    // internally and surfaces the banner), so config stays unchanged on
    // failure without needing a local catch.
    if (dir === null) {
      await onSortChange(others);
    } else {
      await onSortChange([{ columnId, dir }, ...others]);
    }
  }

  return (
    <div className="relative">
      <DndContext
        sensors={columnSensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="table-fixed border-collapse text-sm">
          <caption className="sr-only">
            {tableLabel ?? "Database rows"}
          </caption>
          <colgroup>
            <col style={{ width: titleWidth }} />
            {visibleColumns.map((col) => (
              <col key={col.id} style={{ width: widthFor(String(col.id), col.column_type) }} />
            ))}
            <col style={{ width: 32 }} />
          </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              aria-sort={
                titleSortDir === "ASC"
                  ? "ascending"
                  : titleSortDir === "DESC"
                    ? "descending"
                    : "none"
              }
              className="sticky left-0 z-10 relative border-b border-border bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-text-tertiary"
            >
              <button
                type="button"
                onClick={() => {
                  const next =
                    titleSortDir === null
                      ? "ASC"
                      : titleSortDir === "ASC"
                        ? "DESC"
                        : null;
                  void handleHeaderSort("title", next);
                }}
                className="flex items-center gap-1 text-xs font-medium text-text-tertiary hover:text-text"
              >
                <span>Title</span>
                {titleSortDir === "ASC" && (
                  <ArrowUp size={10} strokeWidth={2} className="text-accent" aria-hidden="true" />
                )}
                {titleSortDir === "DESC" && (
                  <ArrowDown size={10} strokeWidth={2} className="text-accent" aria-hidden="true" />
                )}
              </button>
              <ColumnResizeHandle
                width={titleWidth}
                onResize={(w) => handleResize(TITLE_COLUMN_KEY, w)}
                onResizeEnd={(w) => handleResizeEnd(TITLE_COLUMN_KEY, w)}
              />
            </th>
            <SortableContext
                items={visibleColumns.map((c) => c.id)}
                strategy={horizontalListSortingStrategy}
              >
                {visibleColumns.map((col, index) => (
                  <ColumnHeader
                    key={col.id}
                    column={col}
                    sortDir={
                      sort.find((r) => r.columnId === col.id)?.dir ?? null
                    }
                    onSort={(dir) => void handleHeaderSort(col.id, dir)}
                    onRename={(name) => void onRenameColumn(col.id, name)}
                    onChangeType={() => onChangeType(col)}
                    onEditConfig={() => onEditColumnConfig(col)}
                    canMoveLeft={index > 0}
                    canMoveRight={index < visibleColumns.length - 1}
                    onMoveLeft={() => void onMoveColumn(col.id, -1)}
                    onMoveRight={() => void onMoveColumn(col.id, 1)}
                    onDelete={() => onDeleteColumn(col)}
                    width={widthFor(String(col.id), col.column_type)}
                    onResize={(w) => handleResize(String(col.id), w)}
                    onResizeEnd={(w) => handleResizeEnd(String(col.id), w)}
                  />
                ))}
              </SortableContext>
            <th className="w-8 border-b border-border bg-surface-elevated" />
          </tr>
        </thead>
        <tbody>
          <SortableContext
            items={rows.map((r) => rowSortableId(r.id))}
            strategy={verticalListSortingStrategy}
          >
            {rows.map((row) => {
              return (
                <FragmentRow
                  key={row.id}
                  row={row}
                  rows={rows}
                  visibleColumns={visibleColumns}
                  rowMenuId={rowMenuId}
                  setRowMenuId={setRowMenuId}
                  getCellVal={getCellVal}
                  editingCell={editingCell}
                  relationTitles={relationTitles}
                  onOpenRow={onOpenRow}
                  onEditCell={onEditCell}
                  onCancelCellEdit={onCancelCellEdit}
                  onSaveCell={onSaveCell}
                  onDuplicateRow={onDuplicateRow}
                  onUpdateRowTitle={onUpdateRowTitle}
                  onRequestDeleteRow={onRequestDeleteRow}
                  canReorderRows={canReorderRows}
                />
              );
            })}
          </SortableContext>
        </tbody>
      </table>
      </div>
      </DndContext>
      {overflowing && (
        <div
          aria-hidden="true"
          data-table-overflow-cue
          className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent"
        />
      )}
    </div>
  );
}

function FragmentRow({
  row,
  rows,
  visibleColumns,
  rowMenuId,
  setRowMenuId,
  getCellVal,
  editingCell,
  relationTitles,
  onOpenRow,
  onEditCell,
  onCancelCellEdit,
  onSaveCell,
  onDuplicateRow,
  onUpdateRowTitle,
  onRequestDeleteRow,
  canReorderRows,
}: {
  row: DatabaseRow;
  rows: DatabaseRow[];
  visibleColumns: DatabaseColumn[];
  rowMenuId: number | null;
  setRowMenuId: (id: number | null) => void;
  getCellVal: (rowId: number, columnId: number) => string | null;
  editingCell: { rowId: number; columnId: number } | null;
  relationTitles?: Map<string, string>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onEditCell: (rowId: number, columnId: number) => void;
  onCancelCellEdit: () => void;
  onSaveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onDuplicateRow: (rowId: number) => Promise<void>;
  onUpdateRowTitle: (rowId: number, title: string) => Promise<void>;
  onRequestDeleteRow?: (row: DatabaseRow) => void;
  canReorderRows: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: rowSortableId(row.id) });

  // ponytail: row-local so a failed save keeps the owning CellEditor open
  const [cellSaveError, setCellSaveError] = useState<{
    columnId: number;
    message: string;
  } | null>(null);

  const [cellSaveStatus, setCellSaveStatus] = useState<{
    columnId: number;
    state: "saving" | "saved";
  } | null>(null);
  const savedTimer = useRef<number | null>(null);

  function beginSaving(columnId: number) {
    if (savedTimer.current !== null) {
      window.clearTimeout(savedTimer.current);
    }
    setCellSaveStatus({ columnId, state: "saving" });
  }

  function flashSaved(columnId: number) {
    setCellSaveStatus({ columnId, state: "saved" });
    if (savedTimer.current !== null) {
      window.clearTimeout(savedTimer.current);
    }
    savedTimer.current = window.setTimeout(() => setCellSaveStatus(null), 1500);
  }

  useEffect(
    () => () => {
      if (savedTimer.current !== null) {
        window.clearTimeout(savedTimer.current);
      }
    },
    [],
  );

  // Clear stale per-cell errors when the underlying value changes externally
  // (e.g. an undo restores a cell) so an error never sits next to restored data.
  const rowCellSignature = visibleColumns
    .map((col) => `${col.id}:${getCellVal(row.id, col.id)}`)
    .join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the row's cell values change externally (e.g. undo), even though only the setter is read.
  useEffect(() => {
    setCellSaveError(null);
  }, [rowCellSignature]);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(row.title);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [editingTitle]);

  async function commitTitle() {
    const trimmed = titleDraft.trim();
    setEditingTitle(false);
    if (!trimmed || trimmed === row.title) return;
    try {
      await onUpdateRowTitle(row.id, trimmed);
    } catch {
      // workspace surfaces the error banner; the row keeps its old title
    }
  }

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "group motion-sortable-item border-b border-border transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated",
        isDragging && "relative z-10 opacity-80",
      )}
    >
      <td className="sticky left-0 z-10 bg-surface-elevated px-3 py-2">
        {editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            aria-label={`Title of ${row.title || "Untitled row"}`}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void commitTitle();
              else if (e.key === "Escape") {
                setTitleDraft(row.title);
                setEditingTitle(false);
              }
            }}
            className="w-full rounded-sm border border-accent bg-surface-elevated px-1 py-0.5 text-sm font-medium text-text outline-none"
          />
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Open ${row.title}`}
              onClick={(event) => onOpenRow(row.id, event.currentTarget)}
              className="block w-full truncate text-left font-medium text-text hover:text-accent"
            >
              {row.title || "Untitled"}
            </button>
            <button
              type="button"
              aria-label={`Rename row: ${row.title || "Untitled"}`}
              onClick={() => {
                setTitleDraft(row.title);
                setEditingTitle(true);
              }}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text group-hover:opacity-100 group-focus-within:opacity-100"
            >
              <Pencil size={12} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        )}
      </td>
      {visibleColumns.map((col) => {
        const value = getCellVal(row.id, col.id);
        const isEmpty = value === null || value === "";
        const isEditingThis =
          editingCell?.rowId === row.id && editingCell?.columnId === col.id;

        return (
          <td key={col.id} className="px-3 py-2">
            {isEditingThis && col.column_type !== "checkbox" ? (
              <CellEditor
                columnType={col.column_type}
                config={col.config}
                value={value}
                onSubmit={async (v) => {
                  setCellSaveError(null);
                  beginSaving(col.id);
                  try {
                    await onSaveCell(row.id, col.id, v);
                    flashSaved(col.id);
                  } catch (err) {
                    setCellSaveStatus(null);
                    setCellSaveError({
                      columnId: col.id,
                      message: "Could not save this value. Try again.",
                    });
                    // ponytail: rethrow so the editor's awaited commit
                    // knows the save failed and does not move.
                    throw err;
                  }
                }}
                onCancel={onCancelCellEdit}
                onMove={(dir) => {
                  const next = nextCell(dir, row, col, rows, visibleColumns);
                  if (next) onEditCell(next.rowId, next.columnId);
                }}
              />
            ) : col.column_type === "url" ? (
              // biome-ignore lint/a11y/useSemanticElements: a native <button> cannot legally nest the <a> CellRenderer renders for URL values; the anchor already stops click propagation so following the link and opening the editor stay independent.
              <div
                role="button"
                tabIndex={0}
                aria-label={`Edit ${col.name} for ${row.title || "Untitled row"}`}
                onClick={() => onEditCell(row.id, col.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEditCell(row.id, col.id);
                  }
                }}
                className="block w-full truncate rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {isEmpty ? (
                  <span className="text-xs text-text-tertiary opacity-0 transition-opacity group-hover:opacity-100">
                    Empty
                  </span>
                ) : (
                  <CellRenderer
                    columnType={col.column_type}
                    config={col.config}
                    value={value}
                    showEmpty={false}
                    relationTitles={relationTitles}
                  />
                )}
              </div>
            ) : (
              <button
                type="button"
                role={
                  col.column_type === "checkbox" ? "checkbox" : undefined
                }
                aria-checked={
                  col.column_type === "checkbox" ? value === "1" : undefined
                }
                aria-label={
                  col.column_type === "checkbox"
                    ? `Toggle ${col.name} for ${row.title || "Untitled row"}`
                    : `Edit ${col.name} for ${row.title || "Untitled row"}`
                }
                onClick={() => {
                  if (col.column_type === "checkbox") {
                    void (async () => {
                      setCellSaveError(null);
                      beginSaving(col.id);
                      try {
                        await onSaveCell(
                          row.id,
                          col.id,
                          value === "1" ? "0" : "1",
                        );
                        flashSaved(col.id);
                      } catch {
                        setCellSaveStatus(null);
                        setCellSaveError({
                          columnId: col.id,
                          message: "Could not save this value. Try again.",
                        });
                      }
                    })();
                  } else {
                    onEditCell(row.id, col.id);
                  }
                }}
                className={cn("w-full text-left", SINGLE_LINE_TYPES[col.column_type] && "block truncate")}
              >
                {isEmpty && col.column_type !== "checkbox" ? (
                  <span className="text-xs text-text-tertiary opacity-0 transition-opacity group-hover:opacity-100">
                    Empty
                  </span>
                ) : (
                  <CellRenderer
                    columnType={col.column_type}
                    config={col.config}
                    value={value}
                    showEmpty={false}
                    relationTitles={relationTitles}
                  />
                )}
              </button>
            )}
            {cellSaveStatus?.columnId === col.id && (
              <p className="mt-1 text-xs text-text-tertiary" aria-live="polite">
                {cellSaveStatus.state === "saving" ? "Saving…" : "Saved"}
              </p>
            )}
            {cellSaveError?.columnId === col.id && (
              <p role="alert" className="mt-1 text-xs text-danger">
                {cellSaveError.message}
              </p>
            )}
          </td>
        );
      })}
      <td className="w-8 px-1 py-2">
        <div className="relative flex items-center justify-end gap-0.5">
          {canReorderRows && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder row: ${row.title || "Untitled"}`}
              className="flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
            >
              <GripVertical size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          <IconButton
            label="Row actions"
            icon={
              <MoreHorizontal
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            }
            size="sm"
            variant="ghost"
            aria-expanded={rowMenuId === row.id}
            aria-haspopup="menu"
            onClick={() =>
              setRowMenuId(rowMenuId === row.id ? null : row.id)
            }
          />
          {rowMenuId === row.id && (
            <div
              data-row-menu
              role="menu"
              className="absolute right-0 top-full z-20 mt-1 min-w-[120px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift"
            >
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                onClick={() => {
                  setRowMenuId(null);
                  void onDuplicateRow(row.id);
                }}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                onClick={() => {
                  setRowMenuId(null);
                  onRequestDeleteRow?.(row);
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}
