import { render } from "@testing-library/react";
// Drag reorder and width persistence tests (ticket 08). Real mouse-drag
// interactions aren't jsdom-testable (see grid/testUtils.ts) and AG Grid's
// row/column drag and resize are exactly that, so these tests mock
// AgGridReact to capture the props DatabaseTableCanvas builds — columnDefs,
// defaultColDef, suppressRowDrag — and call its onRowDragEnd/onColumnMoved/
// onColumnResized handlers directly with fabricated AG Grid events, the same
// shape AG Grid would pass in. This covers the translation and persistence
// logic without mounting a real grid.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ColDef,
  ColumnMovedEvent,
  ColumnResizedEvent,
  GridApi,
  RowDragEndEvent,
} from "@ag-grid-community/core";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import type { GridRowData } from "./grid/gridCells";
import { MENU_TEST_ROWS, menuTestBaseProps } from "./grid/menuTestFixtures";

const { capturedProps } = vi.hoisted(() => ({
  capturedProps: { current: null as Record<string, unknown> | null },
}));

vi.mock("@ag-grid-community/react", () => ({
  AgGridReact: (props: Record<string, unknown>) => {
    capturedProps.current = props;
    return null;
  },
}));

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

function fakeColumn(colId: string, width: number) {
  return { getColId: () => colId, getActualWidth: () => width };
}

describe("DatabaseTableCanvas drag reorder and width persistence (ticket 08)", () => {
  beforeEach(() => {
    capturedProps.current = null;
  });

  it("makes the Title column the Row-drag handle and enables Column move/resize", () => {
    render(<DatabaseTableCanvas {...menuTestBaseProps()} />);
    const props = capturedProps.current!;
    const columnDefs = props.columnDefs as ColDef<GridRowData>[];
    const titleColDef = columnDefs.find((c) => c.colId === "title")!;
    expect(titleColDef.rowDrag).toBe(true);
    expect(titleColDef.lockPosition).toBe(true);
    const defaultColDef = props.defaultColDef as ColDef<GridRowData>;
    expect(defaultColDef.resizable).toBe(true);
    expect(defaultColDef.suppressMovable).toBe(false);
  });

  it("suppresses Row drag when reordering isn't allowed", () => {
    render(
      <DatabaseTableCanvas
        {...menuTestBaseProps({ canReorderRows: false })}
      />,
    );
    expect(capturedProps.current!.suppressRowDrag).toBe(true);
  });

  it("persists a finished Column move as the new visible order, ignoring in-progress moves", () => {
    const onReorderColumns = vi.fn();
    render(
      <DatabaseTableCanvas {...menuTestBaseProps({ onReorderColumns })} />,
    );
    const onColumnMoved = capturedProps.current!.onColumnMoved as (
      event: ColumnMovedEvent<GridRowData>,
    ) => void;

    onColumnMoved({ finished: false } as ColumnMovedEvent<GridRowData>);
    expect(onReorderColumns).not.toHaveBeenCalled();

    const fakeApi = {
      getAllGridColumns: () => [
        fakeColumn("title", 240),
        fakeColumn("3", 160),
        fakeColumn("1", 160),
        fakeColumn("2", 160),
      ],
    } as unknown as GridApi<GridRowData>;
    onColumnMoved({
      finished: true,
      api: fakeApi,
    } as ColumnMovedEvent<GridRowData>);
    expect(onReorderColumns).toHaveBeenCalledWith([3, 1, 2]);
  });

  it("persists a finished ui-driven Column resize as clamped widths, ignoring programmatic resizes", () => {
    const onColumnWidthsChange = vi.fn();
    render(
      <DatabaseTableCanvas
        {...menuTestBaseProps({
          onColumnWidthsChange,
          columnWidths: { "1": 200 },
        })}
      />,
    );
    const onColumnResized = capturedProps.current!.onColumnResized as (
      event: ColumnResizedEvent<GridRowData>,
    ) => void;

    onColumnResized({
      finished: true,
      source: "api",
      columns: [fakeColumn("2", 300)],
    } as unknown as ColumnResizedEvent<GridRowData>);
    expect(onColumnWidthsChange).not.toHaveBeenCalled();

    onColumnResized({
      finished: true,
      source: "uiColumnResized",
      columns: [fakeColumn("2", 900)],
    } as unknown as ColumnResizedEvent<GridRowData>);
    expect(onColumnWidthsChange).toHaveBeenCalledWith({ "1": 200, "2": 640 });
  });

  it("persists a finished Row drag as the new Row order", () => {
    const onReorderRows = vi.fn();
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onReorderRows })} />);
    const onRowDragEnd = capturedProps.current!.onRowDragEnd as (
      event: RowDragEndEvent<GridRowData>,
    ) => void;

    const fakeApi = {
      forEachNode: (cb: (node: { data?: GridRowData }) => void) => {
        for (const row of MENU_TEST_ROWS) {
          cb({ data: { row, cellValues: new Map() } });
        }
      },
    } as unknown as GridApi<GridRowData>;
    onRowDragEnd({ api: fakeApi } as RowDragEndEvent<GridRowData>);
    expect(onReorderRows).toHaveBeenCalledWith(
      MENU_TEST_ROWS.map((row) => row.id),
    );
  });
});
