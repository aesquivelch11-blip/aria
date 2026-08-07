// Column definitions for the Databases grid: one ColDef per visible
// DatabaseColumn, formatted by the per-type display renderers. The view
// engine (databaseViews.ts) owns sorting and filtering, so the grid's own
// sort/filter UI is suppressed — the header component cycles the View sort
// through the workspace seam instead (ADR-0004).
import type { ColDef } from "@ag-grid-community/core";
import type {
  DatabaseColumn,
  DatabaseColumnConfig,
  DatabaseSortRule,
} from "../../../db/types";
import {
  DEFAULT_TITLE_WIDTH,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  TITLE_COLUMN_KEY,
  defaultColumnWidth,
} from "../../../lib/databaseViews";
import {
  CheckboxCell,
  CurrencyCell,
  DateCell,
  type GridCellParams,
  type GridRowData,
  MultiSelectCell,
  NumberCell,
  RatingCell,
  RelationCell,
  SelectCell,
  TextCell,
  TitleCell,
  UrlCell,
} from "./gridCells";
import {
  DateEditor,
  MultiSelectEditor,
  NumberEditor,
  RatingEditor,
  RelationEditor,
  SelectEditor,
  TextEditor,
} from "./gridEditors";
import { AriaHeader, type AriaHeaderParams, type SortDir } from "./gridHeader";

export const TITLE_COL_ID = TITLE_COLUMN_KEY;

function parseConfig(raw: string): DatabaseColumnConfig {
  try {
    return JSON.parse(raw) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function sortDirFor(
  sort: DatabaseSortRule[],
  columnId: number | "title",
): SortDir {
  return sort.find((rule) => rule.columnId === columnId)?.dir ?? null;
}

export function buildColumnDefs(
  visibleColumns: DatabaseColumn[],
  columnWidths: Record<string, number>,
  cellParams: GridCellParams,
  sort: DatabaseSortRule[],
  onSort: (columnId: number | "title", dir: "ASC" | "DESC" | null) => void,
): ColDef<GridRowData>[] {
  const titleWidth = columnWidths[TITLE_COLUMN_KEY] ?? DEFAULT_TITLE_WIDTH;
  const titleHeaderParams: AriaHeaderParams = {
    sortDir: sortDirFor(sort, "title"),
    onSort: (dir) => onSort("title", dir),
  };
  const defs: ColDef<GridRowData>[] = [
    {
      colId: TITLE_COL_ID,
      headerName: "Title",
      width: titleWidth,
      minWidth: MIN_COLUMN_WIDTH,
      maxWidth: MAX_COLUMN_WIDTH,
      valueGetter: (p) => p.data?.row.title ?? "",
      cellRenderer: TitleCell,
      headerComponent: AriaHeader,
      headerComponentParams: titleHeaderParams,
      // The Title column is the Row-drag handle and always stays first
      // (ticket 08); Column drag/reorder applies to the rest.
      rowDrag: true,
      lockPosition: true,
      suppressMovable: true,
    },
  ];

  visibleColumns.forEach((column, index) => {
    const columnId = String(column.id);
    const config = parseConfig(column.config);
    const params: GridCellParams = { ...cellParams, config };
    const headerParams: AriaHeaderParams = {
      sortDir: sortDirFor(sort, column.id),
      onSort: (dir) => onSort(column.id, dir),
      column,
      canMoveLeft: index > 0,
      canMoveRight: index < visibleColumns.length - 1,
    };
    let cellRenderer: ColDef<GridRowData>["cellRenderer"];
    let cellEditor: ColDef<GridRowData>["cellEditor"];
    let editable = false;
    switch (column.column_type) {
      case "text":
        cellRenderer = TextCell;
        cellEditor = TextEditor;
        editable = true;
        break;
      case "number":
        cellRenderer = NumberCell;
        cellEditor = NumberEditor;
        editable = true;
        break;
      case "date":
        cellRenderer = DateCell;
        cellEditor = DateEditor;
        editable = true;
        break;
      case "select":
        cellRenderer = SelectCell;
        cellEditor = SelectEditor;
        editable = true;
        break;
      case "multi_select":
        cellRenderer = MultiSelectCell;
        cellEditor = MultiSelectEditor;
        editable = true;
        break;
      case "checkbox":
        cellRenderer = CheckboxCell;
        break;
      case "rating":
        cellRenderer = RatingCell;
        cellEditor = RatingEditor;
        editable = true;
        break;
      case "url":
        cellRenderer = UrlCell;
        break;
      case "currency":
        cellRenderer = CurrencyCell;
        break;
      case "relation":
        cellRenderer = RelationCell;
        cellEditor = RelationEditor;
        editable = true;
        break;
      default:
        cellRenderer = TextCell;
    }
    defs.push({
      colId: columnId,
      headerName: column.name,
      width: columnWidths[columnId] ?? defaultColumnWidth(column.column_type),
      minWidth: MIN_COLUMN_WIDTH,
      maxWidth: MAX_COLUMN_WIDTH,
      valueGetter: (p) => p.data?.cellValues.get(column.id) ?? null,
      cellRenderer,
      cellRendererParams: params,
      editable,
      cellEditor,
      cellEditorParams: { config },
      // Select, multi_select, and relation editors are untruncated popup
      // panels (spec decisions 4 & 3), so the grid renders them over the
      // cell, never clipped by the row.
      cellEditorPopup:
        editable &&
        (column.column_type === "select" ||
          column.column_type === "multi_select" ||
          column.column_type === "relation"),
      // The workspace owns persistence, so editing needs a valueSetter (not a
      // store write) to give AG Grid a mutable source for its newValue. We
      // write into the row's own cellValues map; a failed save is reverted in
      // the canvas's onCellValueChanged handler.
      ...(editable
        ? {
            valueSetter: (p) => {
              p.data.cellValues.set(column.id, p.newValue);
              return true;
            },
          }
        : {}),
      headerComponent: AriaHeader,
      headerComponentParams: headerParams,
    });
  });

  return defs;
}
