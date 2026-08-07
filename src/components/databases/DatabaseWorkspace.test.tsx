import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseViewConfig } from "../../db/types";
import { DatabaseWorkspace } from "./DatabaseWorkspace";

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({
    sensor,
    options,
  })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  useDroppable: vi.fn(() => ({ isOver: false, setNodeRef: vi.fn() })),
  DndContext: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  })),
  horizontalListSortingStrategy: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
  arrayMove: (arr: number[], from: number, to: number) => {
    const copy = [...arr];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    return copy;
  },
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn(() => "") } },
}));

// The table canvas is an AG Grid wrapper; jsdom cannot drive AG Grid's own
// interactions (single-click editing, drag), so the workspace tests stub the
// grid component and fire its seam events through the captured props. The
// canvas's own rendering and behaviors are covered in
// DatabaseTableCanvas.test.tsx with the real grid.
interface FakeGridEvent {
  data: { row: { id: number }; cellValues: Map<number, string | null> };
  column: { getColId: () => string };
  newValue: string | null;
}
interface FakeRowDragEndEvent {
  api: {
    forEachNode: (
      callback: (node: { data: { row: { id: number } } }) => void,
    ) => void;
  };
}
interface GridProps {
  onCellValueChanged?: (event: FakeGridEvent) => void;
  onRowDragEnd?: (event: FakeRowDragEndEvent) => void;
  context?: {
    onUpdateRowTitle?: (rowId: number, title: string) => void;
    relationTitles?: Map<string, string>;
    onChangeType?: (column: unknown) => void;
    onEditColumnConfig?: (column: unknown) => void;
  };
}
let capturedGridProps: GridProps | null = null;

vi.mock("@ag-grid-community/react", () => ({
  AgGridReact: (props: GridProps) => {
    capturedGridProps = props;
    return <div data-testid="grid-stub" />;
  },
}));

vi.mock("../../db/repositories/databases", () => ({
  getDatabase: vi.fn(),
  getColumns: vi.fn(),
  getViews: vi.fn(),
  getRows: vi.fn(),
  getCellsForRows: vi.fn(),
  createView: vi.fn(),
  updateView: vi.fn(),
  deleteView: vi.fn(),
  duplicateView: vi.fn(),
  setDefaultView: vi.fn(),
  getLastActiveViewId: vi.fn(),
  setLastActiveViewId: vi.fn(),
  createRow: vi.fn(),
  updateRow: vi.fn(),
  upsertCell: vi.fn(),
  deleteRow: vi.fn(),
  duplicateRow: vi.fn(),
  createColumn: vi.fn(),
  updateColumn: vi.fn(),
  deleteColumn: vi.fn(),
  deleteCellsForColumn: vi.fn(),
  reorderColumns: vi.fn(),
  reorderRows: vi.fn(),
}));

vi.mock("../../db/repositories/search", () => ({
  getSearchResultsForRefs: vi.fn(),
}));

const {
  getDatabase,
  getColumns,
  getViews,
  getRows,
  getCellsForRows,
  createView,
  updateView,
  getLastActiveViewId,
  setLastActiveViewId,
} = vi.mocked(await import("../../db/repositories/databases"));
const { getSearchResultsForRefs } = vi.mocked(
  await import("../../db/repositories/search"),
);

const db = {
  id: 1,
  name: "Books",
  icon: "Book",
  sort_order: 0,
  created_at: "2026-07-30T00:00:00Z",
  updated_at: "2026-07-30T00:00:00Z",
};
const columns = [
  {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "select" as const,
    config: JSON.stringify({
      options: [{ id: "reading", label: "Reading", color: "sage" }],
    }),
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
  },
];
const views = [
  {
    id: 1,
    database_id: 1,
    name: "All items",
    view_type: "table" as const,
    config: JSON.stringify({
      visibleColumnIds: [1],
      sort: [],
      filters: [],
      groupByColumnId: null,
    }),
    is_system: 1 as const,
    is_default: 1 as const,
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
    updated_at: "2026-07-30T00:00:00Z",
  },
];
const rows = [
  {
    id: 1,
    database_id: 1,
    title: "Alpha",
    body: "",
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
    updated_at: "2026-07-30T00:00:00Z",
  },
];
const cellsMap = new Map();

beforeEach(() => {
  vi.clearAllMocks();
  capturedGridProps = null;
  getDatabase.mockResolvedValue(db);
  getColumns.mockResolvedValue(columns);
  getViews.mockResolvedValue(views);
  getRows.mockResolvedValue(rows);
  getCellsForRows.mockResolvedValue(cellsMap);
  updateView.mockResolvedValue(undefined);
  getLastActiveViewId.mockResolvedValue(null);
  setLastActiveViewId.mockResolvedValue(undefined);
});

describe("DatabaseWorkspace", () => {
  it("renders the database name and protected All items view", async () => {
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(await screen.findByRole("heading", { name: "Books" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "All items" })).toBeVisible();
  });

  it("creates and selects a new view", async () => {
    const user = userEvent.setup();
    createView.mockResolvedValue(2);
    getViews.mockResolvedValueOnce(views).mockResolvedValueOnce([
      ...views,
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "New view" }));
    await user.type(screen.getByLabelText("View name"), "Reading");
    await user.click(screen.getByRole("button", { name: "Create view" }));
    expect(createView).toHaveBeenCalledWith(
      expect.objectContaining({ database_id: 1, name: "Reading" }),
    );
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() => expect(setLastActiveViewId).toHaveBeenCalledWith(1, 2));
  });

  it("creates a board view without a group when only multi_select columns exist", async () => {
    const user = userEvent.setup();
    createView.mockResolvedValue(2);
    getColumns.mockResolvedValue([
      {
        id: 2,
        database_id: 1,
        name: "Tags",
        column_type: "multi_select" as const,
        config: "{}",
        sort_order: 1,
        created_at: "2026-07-30T00:00:00Z",
      },
    ]);
    getViews.mockResolvedValueOnce(views).mockResolvedValueOnce([
      ...views,
      {
        ...views[0],
        id: 2,
        name: "Board",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "New view" }));
    await user.type(screen.getByLabelText("View name"), "Board");
    await user.selectOptions(screen.getByLabelText("Layout"), "board");
    await user.click(screen.getByRole("button", { name: "Create view" }));
    await waitFor(() =>
      expect(createView).toHaveBeenCalledWith(
        expect.objectContaining({
          database_id: 1,
          name: "Board",
          view_type: "board",
          config: JSON.stringify({
            visibleColumnIds: [2],
            sort: [],
            filters: [],
            groupByColumnId: null,
          }),
        }),
      ),
    );
  });

  it("deletes a view only after explicit confirmation", async () => {
    const user = userEvent.setup();
    const { deleteView } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    getViews.mockResolvedValue([
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "View menu: Reading" }),
    );
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    expect(
      await screen.findByRole("heading", { name: "Delete view" }),
    ).toBeVisible();
    expect(deleteView).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteView).toHaveBeenCalledWith(2));
  });

  it("switches a view to board and clears a non-select group-by", async () => {
    const user = userEvent.setup();
    getColumns.mockResolvedValue([
      ...columns,
      {
        id: 2,
        database_id: 1,
        name: "Tags",
        column_type: "multi_select" as const,
        config: "{}",
        sort_order: 1,
        created_at: "2026-07-30T00:00:00Z",
      },
    ]);
    getViews.mockResolvedValue([
      {
        ...views[0],
        config: JSON.stringify({
          visibleColumnIds: [1, 2],
          sort: [{ columnId: 1, dir: "ASC" }],
          filters: [{ columnId: "title", operator: "is", value: "Alpha" }],
          groupByColumnId: 2,
        }),
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "View menu: All items" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    await waitFor(() =>
      expect(updateView).toHaveBeenCalledWith(1, {
        view_type: "board",
        config: JSON.stringify({
          visibleColumnIds: [1, 2],
          sort: [{ columnId: 1, dir: "ASC" }],
          filters: [{ columnId: "title", operator: "is", value: "Alpha" }],
          groupByColumnId: null,
          columnWidths: {},
        }),
      }),
    );
  });

  it("keeps a single-select group-by when switching to board", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      {
        ...views[0],
        config: JSON.stringify({
          visibleColumnIds: [1],
          sort: [],
          filters: [],
          groupByColumnId: 1,
        }),
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "View menu: All items" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    await waitFor(() =>
      expect(updateView).toHaveBeenCalledWith(1, {
        view_type: "board",
        config: JSON.stringify({
          visibleColumnIds: [1],
          sort: [],
          filters: [],
          groupByColumnId: 1,
          columnWidths: {},
        }),
      }),
    );
  });

  it("restores the remembered view on load", async () => {
    getViews.mockResolvedValue([
      views[0],
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    getLastActiveViewId.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("falls back to the default view when the remembered view is gone", async () => {
    getLastActiveViewId.mockResolvedValue(99);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    expect(
      await screen.findByRole("tab", { name: "All items" }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("remembers the active view when the user switches", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      views[0],
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("tab", { name: "Reading" }));
    await waitFor(() => expect(setLastActiveViewId).toHaveBeenCalledWith(1, 2));
  });

  it("clears the ephemeral search query when switching views", async () => {
    const user = userEvent.setup();
    getViews.mockResolvedValue([
      views[0],
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    const search = await screen.findByLabelText("Search this database");
    await user.type(search, "Beta");
    expect(search).toHaveValue("Beta");
    await user.click(screen.getByRole("tab", { name: "Reading" }));
    expect(screen.getByLabelText("Search this database")).toHaveValue("");
  });

  it("opens a deep-linked row while the remembered view stays active", async () => {
    getViews.mockResolvedValue([
      views[0],
      {
        ...views[0],
        id: 2,
        name: "Reading",
        is_system: 0,
        is_default: 0,
        sort_order: 1,
      },
    ]);
    getLastActiveViewId.mockResolvedValue(2);
    render(
      <DatabaseWorkspace databaseId={1} onBack={vi.fn()} initialRowId={1} />,
    );
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // The deep link overrides view memory: the row panel opens.
    expect(await screen.findByLabelText("Row title")).toHaveValue("Alpha");
  });

  it("shows an error and keeps the previous view when saving fails", async () => {
    const user = userEvent.setup();
    updateView.mockRejectedValue(new Error("write failed"));
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Sort" }));
    // The Sort popover should be visible; find a sort property select and change it
    const sortSelect = screen.getByLabelText("Sort column");
    await user.selectOptions(sortSelect, "1");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("write failed"),
    );
  });

  it("shows a no-results state and clears saved filters", async () => {
    const filteredView = {
      ...views[0],
      config: JSON.stringify({
        visibleColumnIds: [1],
        sort: [],
        filters: [{ columnId: "title", operator: "is", value: "Beta" }],
        groupByColumnId: null,
      } satisfies DatabaseViewConfig),
    };
    getViews.mockResolvedValue([filteredView]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    expect(await screen.findByText("No rows match this view")).toBeVisible();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Clear filters" }));
    expect(updateView).toHaveBeenCalledWith(1, {
      config: JSON.stringify({
        visibleColumnIds: [1],
        sort: [],
        filters: [],
        groupByColumnId: null,
        columnWidths: {},
      }),
    });
  });

  it("clears a temporary search that has no matches", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.type(
      await screen.findByLabelText("Search this database"),
      "Beta",
    );

    expect(screen.getByText("No rows match this view")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(
      screen.queryByText("No rows match this view"),
    ).not.toBeInTheDocument();
  });

  it("reports and closes the workspace database action menu", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    const trigger = await screen.findByRole("button", {
      name: "Database actions",
    });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("passes relation titles from the search index into the canvas", async () => {
    const relationColumn = {
      ...columns[0],
      name: "Related",
      column_type: "relation" as const,
      config: "{}",
    };
    getColumns.mockResolvedValue([relationColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([
        [
          1,
          [
            {
              id: 1,
              row_id: 1,
              column_id: 1,
              value: JSON.stringify([{ entity_type: "task", entity_id: 4 }]),
            },
          ],
        ],
      ]),
    );
    getSearchResultsForRefs.mockResolvedValue([
      {
        entity_type: "task",
        entity_id: 4,
        title: "The Great Gatsby",
        snippet: "",
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    // The canvas receives the resolved titles through its context; the cell
    // rendering of those titles is covered in DatabaseTableCanvas.test.tsx.
    await waitFor(() =>
      expect(capturedGridProps?.context?.relationTitles?.get("task:4")).toBe(
        "The Great Gatsby",
      ),
    );
  });

  it("surfaces a mutation error when adding a row fails and clears it on success", async () => {
    const user = userEvent.setup();
    const { createRow } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createRow.mockRejectedValueOnce(new Error("disk full"));
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "New row" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("disk full");

    createRow.mockResolvedValueOnce(2);
    await user.click(screen.getByRole("button", { name: "New row" }));
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
  });

  it("undoes the last cell edit from the toolbar", async () => {
    const user = userEvent.setup();
    const { upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    upsertCell.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    // Commit a cell value through the grid seam (the canvas translates the
    // grid event; the workspace runs the optimistic save path).
    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.onCellValueChanged?.({
      data: { row: { id: 1 }, cellValues: new Map([[1, "reading"]]) },
      column: { getColId: () => "1" },
      newValue: "reading",
    });

    const undo = await screen.findByRole("button", { name: "Undo cell edit" });
    expect(undo).toBeVisible();
    await user.click(undo);
    await waitFor(() => expect(upsertCell).toHaveBeenCalledWith(1, 1, null));
    expect(
      screen.queryByRole("button", { name: "Undo cell edit" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the search query after a row mutation reloads the data", async () => {
    const user = userEvent.setup();
    const { createRow } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createRow.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    const search = await screen.findByLabelText("Search this database");
    await user.type(search, "Alpha");
    expect(search).toHaveValue("Alpha");

    await user.click(screen.getByRole("button", { name: "New row" }));
    expect(screen.getByLabelText("Search this database")).toHaveValue("Alpha");
    expect(screen.getByRole("button", { name: "New row" })).toBeVisible();
  });

  it("clears the save-error banner after undo restores the value", async () => {
    const user = userEvent.setup();
    const { upsertCell, getCellsForRows } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    upsertCell.mockResolvedValueOnce(undefined);
    upsertCell.mockRejectedValueOnce(new Error("offline"));
    upsertCell.mockResolvedValue(undefined);
    getCellsForRows
      .mockResolvedValueOnce(new Map())
      .mockResolvedValueOnce(
        new Map([[1, [{ id: 2, row_id: 1, column_id: 1, value: "reading" }]]]),
      )
      .mockResolvedValue(new Map());
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    const commit = () =>
      capturedGridProps?.onCellValueChanged?.({
        data: { row: { id: 1 }, cellValues: new Map([[1, "reading"]]) },
        column: { getColId: () => "1" },
        newValue: "reading",
      });

    // 1. Successful save seeds lastCellEdit (undo becomes available).
    await screen.findByRole("button", { name: "New row" });
    commit();
    expect(
      await screen.findByRole("button", { name: "Undo cell edit" }),
    ).toBeVisible();

    // 2. A failed save shows the banner.
    commit();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");

    // 3. Undo restores the value; the banner clears. (Per-Cell save errors
    // land with the canvas editors and are covered in their ticket.)
    await user.click(screen.getByRole("button", { name: "Undo cell edit" }));
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
  });

  it("shows the type description and collects select options into the column config", async () => {
    const user = userEvent.setup();
    const { createColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createColumn.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("button", { name: "Add column" }));
    expect(screen.getByText("Free-form text or a URL.")).toBeVisible();
    await user.selectOptions(screen.getByLabelText("Type"), "select");
    expect(
      screen.getByText("One choice from a list you define."),
    ).toBeVisible();

    await user.type(screen.getByLabelText("Name"), "Status");
    await user.type(
      screen.getByLabelText("Options (one per line)"),
      "Reading\nIn Progress",
    );
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(createColumn).toHaveBeenCalledWith(
        expect.objectContaining({
          database_id: 1,
          name: "Status",
          column_type: "select",
          config: JSON.stringify({
            options: [
              { id: "reading", label: "Reading", color: "" },
              { id: "in-progress", label: "In Progress", color: "" },
            ],
          }),
        }),
      ),
    );
  });

  it("dedupes option ids when two labels slugify to the same id", async () => {
    const user = userEvent.setup();
    const { createColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createColumn.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.selectOptions(screen.getByLabelText("Type"), "select");

    await user.type(screen.getByLabelText("Name"), "Status");
    await user.type(
      screen.getByLabelText("Options (one per line)"),
      "In Progress\nIn-Progress",
    );
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(createColumn).toHaveBeenCalledWith(
        expect.objectContaining({
          config: JSON.stringify({
            options: [
              { id: "in-progress", label: "In Progress", color: "" },
              { id: "in-progress-2", label: "In-Progress", color: "" },
            ],
          }),
        }),
      ),
    );
  });

  it("collects currency symbol and decimals into the column config", async () => {
    const user = userEvent.setup();
    const { createColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createColumn.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.selectOptions(screen.getByLabelText("Type"), "currency");
    expect(screen.getByLabelText("Symbol")).toHaveValue("$");
    expect(screen.getByLabelText("Decimals")).toHaveValue(2);

    await user.type(screen.getByLabelText("Name"), "Price");
    await user.clear(screen.getByLabelText("Symbol"));
    await user.type(screen.getByLabelText("Symbol"), "€");
    await user.clear(screen.getByLabelText("Decimals"));
    await user.type(screen.getByLabelText("Decimals"), "0");
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(createColumn).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Price",
          column_type: "currency",
          config: JSON.stringify({ symbol: "€", decimals: 0 }),
        }),
      ),
    );
  });

  it("submits an empty config for plain text columns", async () => {
    const user = userEvent.setup();
    const { createColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    createColumn.mockResolvedValue(2);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Columns" }));
    await user.click(screen.getByRole("button", { name: "Add column" }));
    await user.type(screen.getByLabelText("Name"), "Notes");
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(createColumn).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Notes",
          column_type: "text",
          config: "{}",
        }),
      ),
    );
  });

  it("renames a row from the table title cell", async () => {
    const { updateRow } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateRow.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    // The title cell's rename control lives in the canvas (covered by its
    // own suite); here the workspace contract is that the canvas's context
    // callback commits through the Row update path.
    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onUpdateRowTitle?.(1, "Beta");
    await waitFor(() =>
      expect(updateRow).toHaveBeenCalledWith(1, { title: "Beta" }),
    );
  });

  it("persists a table row drag through reorderRows", async () => {
    const { reorderRows } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    reorderRows.mockResolvedValue(undefined);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    getRows.mockResolvedValue(twoRows);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    // A row drag ended with the grid's new Row order (canvas translates the
    // grid event into ordered ids; the workspace persists Manual row order).
    capturedGridProps?.onRowDragEnd?.({
      api: {
        forEachNode: (cb) => {
          cb({ data: { row: { id: 2 } } });
          cb({ data: { row: { id: 1 } } });
        },
      },
    });
    await waitFor(() => expect(reorderRows).toHaveBeenCalledWith(1, [2, 1]));
  });

  it("does not persist a row drag while a filter is active", async () => {
    const { reorderRows } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    reorderRows.mockResolvedValue(undefined);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    getRows.mockResolvedValue(twoRows);
    // A filter that keeps every row visible: the gate, not an id mismatch,
    // must be what blocks the reorder.
    getViews.mockResolvedValue([
      {
        ...views[0],
        config: JSON.stringify({
          visibleColumnIds: [1],
          sort: [],
          filters: [
            { columnId: "title", operator: "is_not_empty", value: null },
          ],
          groupByColumnId: null,
        }),
      },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.onRowDragEnd?.({
      api: {
        forEachNode: (cb) => {
          cb({ data: { row: { id: 2 } } });
          cb({ data: { row: { id: 1 } } });
        },
      },
    });
    await waitFor(() => expect(reorderRows).not.toHaveBeenCalled());
  });

  it("does not persist a row drag while a search is active", async () => {
    const user = userEvent.setup();
    const { reorderRows } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    reorderRows.mockResolvedValue(undefined);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    getRows.mockResolvedValue(twoRows);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    // "A" keeps both rows visible so the drag would succeed without the gate.
    await user.type(screen.getByLabelText("Search this database"), "A");
    expect(screen.getByLabelText("Search this database")).toHaveValue("A");
    capturedGridProps?.onRowDragEnd?.({
      api: {
        forEachNode: (cb) => {
          cb({ data: { row: { id: 2 } } });
          cb({ data: { row: { id: 1 } } });
        },
      },
    });
    await waitFor(() => expect(reorderRows).not.toHaveBeenCalled());
  });

  it("keeps board cards in manual order even when the view has a sort", async () => {
    const user = userEvent.setup();
    const boardView = {
      ...views[0],
      id: 2,
      name: "Board",
      view_type: "board" as const,
      config: JSON.stringify({
        visibleColumnIds: [1],
        sort: [{ columnId: "title", dir: "DESC" }],
        filters: [],
        groupByColumnId: 1,
      }),
    };
    getViews.mockResolvedValue([boardView]);
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Zeta" },
    ];
    getRows.mockResolvedValue(twoRows);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    const openButtons = await screen.findAllByRole("button", {
      name: /^Open: /,
    });
    expect(openButtons.map((b) => b.textContent)).toEqual(["Alpha", "Zeta"]);
  });

  it("confirms and clears cells before a lossy type change", async () => {
    const user = userEvent.setup();
    const { updateColumn, deleteCellsForColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    deleteCellsForColumn.mockResolvedValue(undefined);
    getCellsForRows.mockResolvedValue(
      new Map([[1, [{ id: 9, row_id: 1, column_id: 1, value: "reading" }]]]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onChangeType?.(columns[0]);
    await user.selectOptions(
      await screen.findByLabelText("New type"),
      "number",
    );
    await user.click(screen.getByRole("button", { name: "Change type" }));

    const dialog = await screen.findByRole("dialog", { name: "Clear values" });
    expect(dialog).toHaveTextContent("1 cell");
    await user.click(screen.getByRole("button", { name: "Clear and change" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(1, {
        column_type: "number",
      }),
    );
    expect(deleteCellsForColumn).toHaveBeenCalledWith(1);
  });

  it("changes type to text without clearing values", async () => {
    const user = userEvent.setup();
    const { updateColumn, deleteCellsForColumn } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onChangeType?.(columns[0]);
    await user.selectOptions(await screen.findByLabelText("New type"), "text");
    await user.click(screen.getByRole("button", { name: "Change type" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(1, { column_type: "text" }),
    );
    expect(deleteCellsForColumn).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Clear values" }),
    ).not.toBeInTheDocument();
  });

  it("offers relation as a change-type target", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onChangeType?.(columns[0]);
    expect(
      await screen.findByRole("option", { name: "Relation" }),
    ).toBeInTheDocument();
  });

  it("renames a select option without touching cells", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onEditColumnConfig?.(columns[0]);
    const labelInput = await screen.findByLabelText("Option label: Reading");
    await user.clear(labelInput);
    await user.type(labelInput, "Currently Reading");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          config: JSON.stringify({
            options: [{ id: "reading", label: "Currently Reading", color: "" }],
          }),
        }),
      ),
    );
    expect(upsertCell).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Update column" }),
    ).not.toBeInTheDocument();
  });

  it("deleting an in-use option clears the cell behind a confirm", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const twoOptionColumn = {
      ...columns[0],
      config: JSON.stringify({
        options: [
          { id: "reading", label: "Reading", color: "" },
          { id: "done", label: "Done", color: "" },
        ],
      }),
    };
    getColumns.mockResolvedValue([twoOptionColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([[1, [{ id: 9, row_id: 1, column_id: 1, value: "reading" }]]]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onEditColumnConfig?.(twoOptionColumn);
    await user.click(
      await screen.findByRole("button", { name: "Delete option: Reading" }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Update column",
    });
    expect(dialog).toHaveTextContent("1 cell");
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          config: JSON.stringify({
            options: [{ id: "done", label: "Done", color: "" }],
          }),
        }),
      ),
    );
    expect(upsertCell).toHaveBeenCalledWith(1, 1, null);
  });

  it("keeps a multi_select cell's remaining options when one is deleted", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const multiColumn = {
      ...columns[0],
      column_type: "multi_select" as const,
      config: JSON.stringify({
        options: [
          { id: "a", label: "A", color: "" },
          { id: "b", label: "B", color: "" },
        ],
      }),
    };
    getColumns.mockResolvedValue([multiColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([
        [
          1,
          [
            {
              id: 9,
              row_id: 1,
              column_id: 1,
              value: JSON.stringify(["a", "b"]),
            },
          ],
        ],
      ]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onEditColumnConfig?.(multiColumn);
    await user.click(
      await screen.findByRole("button", { name: "Delete option: A" }),
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("dialog", { name: "Update column" });
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(upsertCell).toHaveBeenCalledWith(1, 1, JSON.stringify(["b"])),
    );
  });

  it("blocks deleting the last select option", async () => {
    const user = userEvent.setup();
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onEditColumnConfig?.(columns[0]);
    expect(
      await screen.findByRole("button", { name: "Delete option: Reading" }),
    ).toBeDisabled();
  });

  it("shrinking the rating max clears over-max cells behind a confirm", async () => {
    const user = userEvent.setup();
    const { updateColumn, upsertCell } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateColumn.mockResolvedValue(undefined);
    upsertCell.mockResolvedValue(undefined);
    const ratingColumn = {
      ...columns[0],
      column_type: "rating" as const,
      config: JSON.stringify({ max: 5 }),
    };
    getColumns.mockResolvedValue([ratingColumn]);
    getCellsForRows.mockResolvedValue(
      new Map([[1, [{ id: 9, row_id: 1, column_id: 1, value: "5" }]]]),
    );
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);

    await screen.findByRole("button", { name: "New row" });
    capturedGridProps?.context?.onEditColumnConfig?.(ratingColumn);
    await user.clear(await screen.findByLabelText("Maximum"));
    await user.type(screen.getByLabelText("Maximum"), "3");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByRole("dialog", { name: "Update column" });
    await user.click(screen.getByRole("button", { name: "Update" }));

    await waitFor(() =>
      expect(updateColumn).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ config: JSON.stringify({ max: 3 }) }),
      ),
    );
    expect(upsertCell).toHaveBeenCalledWith(1, 1, null);
  });
});
