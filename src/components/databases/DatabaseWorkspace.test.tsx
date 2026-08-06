import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DatabaseViewConfig } from "../../db/types";
import type { Active, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { DatabaseWorkspace } from "./DatabaseWorkspace";

let capturedOnDragEnd: ((event: DragEndEvent) => void) | null = null;

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  useDroppable: vi.fn(() => ({ isOver: false, setNodeRef: vi.fn() })),
  DndContext: (props: { children: ReactNode; onDragEnd?: (e: DragEndEvent) => void }) => {
    capturedOnDragEnd = props.onDragEnd ?? null;
    return <>{props.children}</>;
  },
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
  createRow: vi.fn(),
  updateRow: vi.fn(),
  upsertCell: vi.fn(),
  deleteRow: vi.fn(),
  duplicateRow: vi.fn(),
  createColumn: vi.fn(),
  updateColumn: vi.fn(),
  deleteColumn: vi.fn(),
  reorderColumns: vi.fn(),
  reorderRows: vi.fn(),
}));

const {
  getDatabase,
  getColumns,
  getViews,
  getRows,
  getCellsForRows,
  createView,
  updateView,
} = vi.mocked(await import("../../db/repositories/databases"));

const db = { id: 1, name: "Books", icon: "Book", sort_order: 0, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" };
const columns = [{ id: 1, database_id: 1, name: "Status", column_type: "select" as const, config: JSON.stringify({ options: [{ id: "reading", label: "Reading", color: "sage" }] }), sort_order: 0, created_at: "2026-07-30T00:00:00Z" }];
const views = [{ id: 1, database_id: 1, name: "All items", view_type: "table" as const, config: JSON.stringify({ visibleColumnIds: [1], sort: [], filters: [], groupByColumnId: null }), is_system: 1 as const, is_default: 1 as const, sort_order: 0, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" }];
const rows = [{ id: 1, database_id: 1, title: "Alpha", body: "", sort_order: 0, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" }];
const cellsMap = new Map();

beforeEach(() => {
  vi.clearAllMocks();
  getDatabase.mockResolvedValue(db);
  getColumns.mockResolvedValue(columns);
  getViews.mockResolvedValue(views);
  getRows.mockResolvedValue(rows);
  getCellsForRows.mockResolvedValue(cellsMap);
  updateView.mockResolvedValue(undefined);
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
      { ...views[0], id: 2, name: "Reading", is_system: 0, is_default: 0, sort_order: 1 },
    ]);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "New view" }));
    await user.type(screen.getByLabelText("View name"), "Reading");
    await user.click(screen.getByRole("button", { name: "Create view" }));
    expect(createView).toHaveBeenCalledWith(expect.objectContaining({ database_id: 1, name: "Reading" }));
    expect(await screen.findByRole("tab", { name: "Reading" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows an error and keeps the previous view when saving fails", async () => {
    const user = userEvent.setup();
    updateView.mockRejectedValue(new Error("write failed"));
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Sort" }));
    // The Sort popover should be visible; find a sort property select and change it
    const sortSelect = screen.getByLabelText("Sort property");
    await user.selectOptions(sortSelect, "1");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("write failed"));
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

    expect(await screen.findByText("No records match this view")).toBeVisible();
    await userEvent.setup().click(
      screen.getByRole("button", { name: "Clear filters" }),
    );
    expect(updateView).toHaveBeenCalledWith(1, {
      config: JSON.stringify({
        visibleColumnIds: [1],
        sort: [],
        filters: [],
        groupByColumnId: null,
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

    expect(screen.getByText("No records match this view")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(
      screen.queryByText("No records match this view"),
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

  it("renames a row from the table title cell", async () => {
    const user = userEvent.setup();
    const { updateRow } = vi.mocked(
      await import("../../db/repositories/databases"),
    );
    updateRow.mockResolvedValue(undefined);
    render(<DatabaseWorkspace databaseId={1} onBack={vi.fn()} />);
    await user.click(
      await screen.findByRole("button", { name: "Rename row: Alpha" }),
    );
    await user.clear(screen.getByLabelText("Title of Alpha"));
    await user.type(screen.getByLabelText("Title of Alpha"), "Beta");
    await user.keyboard("{Enter}");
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
    expect(await screen.findByRole("button", { name: "Open Alpha" })).toBeVisible();
    capturedOnDragEnd?.({
      active: { id: "row-1" },
      over: { id: "row-2" },
    } as DragEndEvent);
    await waitFor(() =>
      expect(reorderRows).toHaveBeenCalledWith(1, [2, 1]),
    );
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
});
