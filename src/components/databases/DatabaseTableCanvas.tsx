import { ClientSideRowModelModule } from "@ag-grid-community/client-side-row-model";
import {
  type CellValueChangedEvent,
  type ColumnMovedEvent,
  type ColumnResizedEvent,
  CommunityFeaturesModule,
  type RowDragEndEvent,
} from "@ag-grid-community/core";
import { AgGridReact } from "@ag-grid-community/react";
// Databases table canvas — a dumb AG Grid wrapper (spec decision 2).
//
// The workspace owns The store, repo calls, view engine, and dialogs; this
// component only renders what it is given: Rows already sorted/filtered by
// the view engine, visible Columns, cell values, the View's sort and column
// widths. User gestures surface back through the seam callbacks below. The
// workspace never imports AG Grid; this module is the only place the two
// meet.
//
// The grid chunk (AG Grid + this module) is imported only by the lazy
// Databases route, so it never loads at app startup (spec decision 10).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseSortRule,
} from "../../db/types";
import { clampColumnWidth, TITLE_COLUMN_KEY } from "../../lib/databaseViews";
import { buildColumnDefs } from "./grid/columnDefs";
import type { GridContext, GridRowData } from "./grid/gridCells";
import type { GridApi } from "@ag-grid-community/core";
import { EdgePlusButtons } from "./grid/gridEdgeButtons";
import { nextSortRules } from "./grid/gridHeader";
import type { ColumnType } from "../../db/types";
import "./grid/AriaGridTheme.css";
import "@ag-grid-community/styles/ag-grid.css";
import "@ag-grid-community/styles/ag-theme-quartz.css";
import "@ag-grid-community/styles/ag-theme-quartz-no-font.css";

export interface DatabaseTableCanvasProps {
  /** Used for the region label that announces the table to screen readers. */
  tableLabel?: string;
  /** Entity titles for relation cells (search index; see CONTEXT.md). */
  relationTitles: Map<string, string>;
  /** The View's visible Columns, in View order. */
  visibleColumns: DatabaseColumn[];
  /** Rows already sorted/filtered by the view engine. */
  rows: DatabaseRow[];
  /** All cell values, keyed by row id. */
  cellsMap: Map<number, DatabaseCell[]>;
  /** The View's sort rules (view engine owns sort; ADR-0004). */
  sort: DatabaseSortRule[];
  /** Persisted per-column widths from the View config. */
  columnWidths: Record<string, number>;
  /** Header click cycles a column's sort; the workspace persists the View. */
  onSortChange: (sort: DatabaseSortRule[]) => void;
  /** Title click opens the Row panel. */
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  /** Title rename commits through the Row update path. */
  onUpdateRowTitle: (rowId: number, title: string) => void;
  /** A committed Cell edit; the workspace runs the optimistic save path. */
  onCellValueChanged: (
    rowId: number,
    columnId: number,
    value: string | null,
  ) => void | Promise<void>;
  /** A Row drag ended with the grid's new Row order (Manual row order). */
  onReorderRows: (orderedIds: number[]) => void;
  /**
   * Row dragging is disabled (ticket 08, ADR-0002) whenever the View's sort,
   * filters, or search would make a manual drag misleading. Defaults true.
   */
  canReorderRows?: boolean;
  /** A Column drag finished with the grid's new visible Column order (global; ADR-0007). */
  onReorderColumns: (orderedVisibleIds: number[]) => void;
  /** A Column resize handle drag finished; persists to the View config. */
  onColumnWidthsChange: (widths: Record<string, number>) => void;
  /**
   * Column and Row menu intents (ticket 06). The dialogs onChangeType and
   * onEditColumnConfig open are workspace-owned.
   */
  onChangeType: (column: DatabaseColumn) => void;
  onEditColumnConfig: (column: DatabaseColumn) => void;
  onRenameColumn: (column: DatabaseColumn, name: string) => void;
  onMoveColumn: (column: DatabaseColumn, direction: "left" | "right") => void;
  onRequestDeleteColumn: (column: DatabaseColumn) => void;
  onDuplicateRow: (rowId: number) => void;
  onRequestDeleteRow: (row: DatabaseRow) => void;
  /**
   * Edge "+" affordances (ticket 07). onAddRow resolves with the new Row's
   * id so the grid can focus its Title Cell for immediate typing.
   */
  onAddColumn: (type: ColumnType) => void;
  onAddRow: () => Promise<number | undefined>;
}

/** Quartz theme class follows the app's [data-theme] attribute. */
function useGridThemeClass(): string {
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme !== "light",
  );
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setDark(root.dataset.theme !== "light");
    });
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return dark ? "ag-theme-quartz-dark" : "ag-theme-quartz";
}

export function DatabaseTableCanvas({
  tableLabel,
  relationTitles,
  visibleColumns,
  rows,
  cellsMap,
  sort,
  columnWidths,
  onSortChange,
  onOpenRow,
  onUpdateRowTitle,
  onCellValueChanged,
  onReorderRows,
  canReorderRows = true,
  onReorderColumns,
  onColumnWidthsChange,
  onChangeType,
  onEditColumnConfig,
  onRenameColumn,
  onMoveColumn,
  onRequestDeleteColumn,
  onDuplicateRow,
  onRequestDeleteRow,
  onAddColumn,
  onAddRow,
}: DatabaseTableCanvasProps) {
  const themeClass = useGridThemeClass();
  const gridApiRef = useRef<GridApi<GridRowData> | null>(null);
  // Per-Cell save failures, keyed `${rowId}:${columnId}`; rendered by the cell
  // renderers (ticket 02). Cleared whenever a new edit commits for the Cell.
  const [cellErrors, setCellErrors] = useState<Record<string, string>>({});
  // Keeps the Column "+" ghost button revealed while its type picker is
  // open, even after the pointer leaves the header (ticket 07).
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);

  const rowData = useMemo<GridRowData[]>(
    () =>
      rows.map((row) => ({
        row,
        cellValues: new Map(
          (cellsMap.get(row.id) ?? []).map((cell) => [
            cell.column_id,
            cell.value,
          ]),
        ),
      })),
    [rows, cellsMap],
  );

  const cellErrorsMap = useMemo(
    () => new Map(Object.entries(cellErrors)),
    [cellErrors],
  );

  const context = useMemo<GridContext>(
    () => ({
      relationTitles,
      onOpenRow,
      onUpdateRowTitle,
      onChangeType,
      onEditColumnConfig,
      onRenameColumn,
      onMoveColumn,
      onRequestDeleteColumn,
      onDuplicateRow,
      onRequestDeleteRow,
      onCellValueChanged,
      cellErrors: cellErrorsMap,
    }),
    [
      relationTitles,
      onOpenRow,
      onUpdateRowTitle,
      onChangeType,
      onEditColumnConfig,
      onRenameColumn,
      onMoveColumn,
      onRequestDeleteColumn,
      onDuplicateRow,
      onRequestDeleteRow,
      onCellValueChanged,
      cellErrorsMap,
    ],
  );

  const handleSort = useCallback(
    (columnId: number | "title", dir: "ASC" | "DESC" | null) => {
      onSortChange(nextSortRules(sort, columnId, dir));
    },
    [sort, onSortChange],
  );

  const columnDefs = useMemo(
    () =>
      buildColumnDefs(
        visibleColumns,
        columnWidths,
        { relationTitles, config: {} },
        sort,
        handleSort,
      ),
    [visibleColumns, columnWidths, relationTitles, sort, handleSort],
  );

  const onCellValueChangedEvent = useCallback(
    (event: CellValueChangedEvent<GridRowData>) => {
      const columnId = event.column.getColId();
      if (columnId === TITLE_COLUMN_KEY) return;
      const parsedColumnId = Number(columnId);
      if (!Number.isInteger(parsedColumnId)) return;
      const rowId = event.data.row.id;
      const errorKey = `${rowId}:${parsedColumnId}`;
      // A fresh commit clears any previous failure for this Cell.
      setCellErrors((prev) => {
        if (!(errorKey in prev)) return prev;
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
      const result = onCellValueChanged(
        rowId,
        parsedColumnId,
        event.newValue ?? null,
      );
      // The workspace surfaces failed saves in its banner too; per-Cell the
      // error stays visible on the Cell via cellErrors (ticket 02).
      Promise.resolve(result).catch((err: unknown) => {
        // A later commit for the same Cell supersedes this one: only revert
        // and flag the error if this Cell still holds the value that failed.
        if (event.data.cellValues.get(parsedColumnId) !== event.newValue) return;
        const message =
          err instanceof Error ? err.message : "Something went wrong";
        // Revert the optimistic valueSetter so the Cell shows its stored value,
        // and keep the failure visible on the Cell itself.
        event.data.cellValues.set(parsedColumnId, event.oldValue ?? null);
        setCellErrors((prev) => ({ ...prev, [errorKey]: message }));
        gridApiRef.current?.refreshCells({
          rowNodes: [event.node],
          columns: [columnId],
        });
      });
    },
    [onCellValueChanged],
  );

  const onRowDragEndEvent = useCallback(
    (event: RowDragEndEvent<GridRowData>) => {
      const orderedIds: number[] = [];
      event.api.forEachNode((node) => {
        if (node.data) orderedIds.push(node.data.row.id);
      });
      onReorderRows(orderedIds);
    },
    [onReorderRows],
  );

  const onColumnMovedEvent = useCallback(
    (event: ColumnMovedEvent<GridRowData>) => {
      if (!event.finished) return;
      const orderedVisibleIds = event.api
        .getAllGridColumns()
        .map((column) => column.getColId())
        .filter((colId) => colId !== TITLE_COLUMN_KEY)
        .map(Number)
        .filter((id) => Number.isInteger(id));
      onReorderColumns(orderedVisibleIds);
    },
    [onReorderColumns],
  );

  const onColumnResizedEvent = useCallback(
    (event: ColumnResizedEvent<GridRowData>) => {
      if (!event.finished || event.source !== "uiColumnResized") return;
      if (!event.columns || event.columns.length === 0) return;
      const next = { ...columnWidths };
      for (const column of event.columns) {
        next[column.getColId()] = clampColumnWidth(column.getActualWidth());
      }
      onColumnWidthsChange(next);
    },
    [columnWidths, onColumnWidthsChange],
  );

  return (
    <section
      aria-label={tableLabel ?? "Database rows"}
      className={`${themeClass} aria-grid aria-grid-edge absolute inset-0 ${
        columnPickerOpen ? "ag-edge-col-open" : ""
      }`}
    >
      <AgGridReact<GridRowData>
        modules={[CommunityFeaturesModule, ClientSideRowModelModule]}
        rowData={rowData}
        columnDefs={columnDefs}
        getRowId={(params) => String(params.data.row.id)}
        context={context}
        onGridReady={(params) => {
          gridApiRef.current = params.api;
        }}
        defaultColDef={{
          sortable: false,
          filter: false,
          resizable: true,
          suppressMovable: false,
          editable: false,
        }}
        singleClickEdit
        rowHeight={40}
        headerHeight={44}
        animateRows
        rowDragManaged
        suppressRowDrag={!canReorderRows}
        onCellValueChanged={onCellValueChangedEvent}
        onRowDragEnd={onRowDragEndEvent}
        onColumnMoved={onColumnMovedEvent}
        onColumnResized={onColumnResizedEvent}
      />
      <EdgePlusButtons
        gridApiRef={gridApiRef}
        onAddColumn={onAddColumn}
        onAddRow={onAddRow}
        onPickerOpenChange={setColumnPickerOpen}
      />
    </section>
  );
}
