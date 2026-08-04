import { MoreHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseSortRule,
} from "../../db/types";
import { IconButton } from "../ui/IconButton";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";
import { ColumnHeader } from "./ColumnHeader";

export interface DatabaseTableCanvasProps {
  databaseId: number;
  columns: DatabaseColumn[];
  visibleColumns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  sort: DatabaseSortRule[];
  editingCell: { rowId: number; columnId: number } | null;
  onSortChange: (sort: DatabaseSortRule[]) => Promise<void>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onEditCell: (rowId: number, columnId: number) => void;
  onCancelCellEdit: () => void;
  onSaveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onDuplicateRow: (rowId: number) => Promise<void>;
  onRequestDeleteRow?: (row: DatabaseRow) => void;
  onRenameColumn: (columnId: number, name: string) => Promise<void>;
  onChangeType: (column: DatabaseColumn) => void;
  onMoveColumn: (columnId: number, direction: -1 | 1) => Promise<void>;
  onDeleteColumn: (column: DatabaseColumn) => void;
}

export function DatabaseTableCanvas({
  columns,
  visibleColumns,
  rows,
  cellsMap,
  sort,
  editingCell,
  onSortChange,
  onOpenRow,
  onEditCell,
  onCancelCellEdit,
  onSaveCell,
  onDuplicateRow,
  onRequestDeleteRow,
  onRenameColumn,
  onChangeType,
  onMoveColumn,
  onDeleteColumn,
}: DatabaseTableCanvasProps) {
  const [rowMenuId, setRowMenuId] = useState<number | null>(null);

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

  function getCellVal(rowId: number, columnId: number): string | null {
    return (
      cellsMap.get(rowId)?.find((c) => c.column_id === columnId)?.value ?? null
    );
  }

  async function handleHeaderSort(columnId: number, dir: "ASC" | "DESC" | null) {
    const others = sort.filter((r) => r.columnId !== columnId);
    if (dir === null) {
      try {
        await onSortChange(others);
      } catch {
        // config stays unchanged on failure
      }
    } else {
      try {
        await onSortChange([{ columnId, dir }, ...others]);
      } catch {
        // config stays unchanged on failure
      }
    }
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 border-b border-border bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-text-tertiary"
            >
              Title
            </th>
            {visibleColumns.map((col) => (
              <ColumnHeader
                key={col.id}
                column={col}
                sortDir={
                  sort.find((r) => r.columnId === col.id)?.dir ?? null
                }
                onSort={(dir) => void handleHeaderSort(col.id, dir)}
                onRename={(name) => void onRenameColumn(col.id, name)}
                onChangeType={() => onChangeType(col)}
                onMoveLeft={() => void onMoveColumn(col.id, -1)}
                onMoveRight={() => void onMoveColumn(col.id, 1)}
                onDelete={() => onDeleteColumn(col)}
              />
            ))}
            <th className="w-8 border-b border-border bg-surface-elevated" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            return (
              <FragmentRow
                key={row.id}
                row={row}
                visibleColumns={visibleColumns}
                rowMenuId={rowMenuId}
                setRowMenuId={setRowMenuId}
                getCellVal={getCellVal}
                editingCell={editingCell}
                onOpenRow={onOpenRow}
                onEditCell={onEditCell}
                onCancelCellEdit={onCancelCellEdit}
                onSaveCell={onSaveCell}
                onDuplicateRow={onDuplicateRow}
                onRequestDeleteRow={onRequestDeleteRow}
              />
            );
          })}
        </tbody>
      </table>
      </div>
      <div
        aria-hidden="true"
        data-table-overflow-cue
        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent"
      />
    </div>
  );
}

function FragmentRow({
  row,
  visibleColumns,
  rowMenuId,
  setRowMenuId,
  getCellVal,
  editingCell,
  onOpenRow,
  onEditCell,
  onCancelCellEdit,
  onSaveCell,
  onDuplicateRow,
  onRequestDeleteRow,
}: {
  row: DatabaseRow;
  visibleColumns: DatabaseColumn[];
  rowMenuId: number | null;
  setRowMenuId: (id: number | null) => void;
  getCellVal: (rowId: number, columnId: number) => string | null;
  editingCell: { rowId: number; columnId: number } | null;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onEditCell: (rowId: number, columnId: number) => void;
  onCancelCellEdit: () => void;
  onSaveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onDuplicateRow: (rowId: number) => Promise<void>;
  onRequestDeleteRow?: (row: DatabaseRow) => void;
}) {
  // ponytail: row-local so a failed save keeps the owning CellEditor open
  const [cellSaveError, setCellSaveError] = useState<string | null>(null);

  return (
    <tr className="group border-b border-border transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated">
      <td className="sticky left-0 z-10 bg-surface-elevated px-3 py-2">
        <button
          type="button"
          aria-label={`Open ${row.title}`}
          onClick={(event) => onOpenRow(row.id, event.currentTarget)}
          className="w-full text-left font-medium text-text hover:text-accent"
        >
          {row.title || "Untitled"}
        </button>
      </td>
      {visibleColumns.map((col) => {
        const value = getCellVal(row.id, col.id);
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
                  try {
                    await onSaveCell(row.id, col.id, v);
                  } catch {
                    setCellSaveError("Could not save this value. Try again.");
                  }
                }}
                onCancel={onCancelCellEdit}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (col.column_type === "checkbox") {
                    void onSaveCell(row.id, col.id, value === "1" ? "0" : "1");
                  } else {
                    onEditCell(row.id, col.id);
                  }
                }}
                className="w-full text-left"
              >
                <CellRenderer
                  columnType={col.column_type}
                  config={col.config}
                  value={value}
                  showEmpty={false}
                />
              </button>
            )}
            {isEditingThis && cellSaveError && (
              <p role="alert" className="mt-1 text-xs text-danger">
                {cellSaveError}
              </p>
            )}
          </td>
        );
      })}
      <td className="w-8 px-1 py-2">
        <div className="relative">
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
