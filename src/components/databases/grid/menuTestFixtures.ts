import { vi } from "vitest";
import type { DatabaseCell, DatabaseColumn, DatabaseRow } from "../../../db/types";
import type { DatabaseTableCanvasProps } from "../DatabaseTableCanvas";

// Shared fixture for the ⋮ menu test files (ticket 06). Split across several
// small files (see DatabaseTableCanvas.*Menu*.test.tsx) rather than one big
// suite: this dev machine's Vitest worker runs out of heap somewhere around
// the third full AG Grid + jsdom mount doing menu/portal interaction in a
// single process (varies run to run — a resource ceiling, not a code bug;
// each subset passes reliably in isolation). Keep new menu tests to ~2 per
// file rather than growing one of these.
function column(
  id: number,
  name: string,
  column_type: DatabaseColumn["column_type"],
): DatabaseColumn {
  return {
    id,
    database_id: 1,
    name,
    column_type,
    config: "{}",
    sort_order: id,
    created_at: "2026-07-30T00:00:00Z",
  };
}

export const MENU_TEST_COLUMNS: DatabaseColumn[] = [
  column(1, "Notes", "text"),
  column(2, "Status", "select"),
  column(3, "Related", "relation"),
];

export const MENU_TEST_ROWS: DatabaseRow[] = [
  {
    id: 1,
    database_id: 1,
    title: "Alpha",
    body: "",
    sort_order: 1,
    created_at: "2026-07-30T00:00:00Z",
    updated_at: "2026-07-30T00:00:00Z",
  },
];

export const MENU_TEST_CELLS: Map<number, DatabaseCell[]> = new Map([[1, []]]);

export function menuTestBaseProps(
  overrides: Partial<DatabaseTableCanvasProps> = {},
): DatabaseTableCanvasProps {
  return {
    tableLabel: "Books",
    relationTitles: new Map(),
    visibleColumns: MENU_TEST_COLUMNS,
    rows: MENU_TEST_ROWS,
    cellsMap: MENU_TEST_CELLS,
    sort: [],
    columnWidths: {},
    onSortChange: vi.fn(),
    onOpenRow: vi.fn(),
    onUpdateRowTitle: vi.fn(),
    onCellValueChanged: vi.fn(),
    onReorderRows: vi.fn(),
    onChangeType: vi.fn(),
    onEditColumnConfig: vi.fn(),
    onRenameColumn: vi.fn(),
    onMoveColumn: vi.fn(),
    onRequestDeleteColumn: vi.fn(),
    onDuplicateRow: vi.fn(),
    onRequestDeleteRow: vi.fn(),
    onAddColumn: vi.fn(),
    onAddRow: vi.fn().mockResolvedValue(1),
    onReorderColumns: vi.fn(),
    onColumnWidthsChange: vi.fn(),
    ...overrides,
  };
}
