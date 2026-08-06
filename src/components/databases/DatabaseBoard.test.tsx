import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatabaseBoard, resolveBoardDropGroup } from "./DatabaseBoard";
import type { Active, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { waitFor } from "@testing-library/react";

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

describe("resolveBoardDropGroup", () => {
  const groups = new Map([
    ["__uncategorized__", [{ id: 1 }]],
    ["reading", [{ id: 2 }]],
    ["done", []],
  ]);

  it("uses a board-column droppable id directly", () => {
    expect(resolveBoardDropGroup(groups, "done")).toBe("done");
  });

  it("maps a card target back to the group containing it", () => {
    expect(resolveBoardDropGroup(groups, 2)).toBe("reading");
  });

  it("resolves numeric card IDs when a group shares the string ID", () => {
    const collidingGroups = new Map([
      ["2", [{ id: 3 }]],
      ["reading", [{ id: 2 }]],
    ]);

    expect(resolveBoardDropGroup(collidingGroups, 2)).toBe("reading");
  });

  it("returns null for an unrelated drop target", () => {
    expect(resolveBoardDropGroup(groups, "missing")).toBeNull();
  });
});

describe("DatabaseBoard", () => {
  it("does not render a second Group by selector", () => {
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[
          { id: 1, database_id: 1, name: "Status", column_type: "select", config: JSON.stringify({ options: [{ id: "reading", label: "Reading", color: "sage" }] }), sort_order: 0, created_at: "" },
          { id: 2, database_id: 1, name: "Stage", column_type: "select", config: JSON.stringify({ options: [] }), sort_order: 1, created_at: "" },
        ]}
        rows={[]}
        cellsMap={new Map()}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.queryByText("Group by:")).not.toBeInTheDocument();
  });

  it("offers to add a select column when board grouping is unavailable", async () => {
    const user = userEvent.setup();
    const onAddColumn = vi.fn();
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[{ id: 1, database_id: 1, name: "Amount", column_type: "number", config: "{}", sort_order: 0, created_at: "" }]}
        rows={[]}
        cellsMap={new Map()}
        groupColumnId={null}
        onRefresh={vi.fn()}
        onAddColumn={onAddColumn}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Add select column" }));
    expect(onAddColumn).toHaveBeenCalledTimes(1);
  });

  it("shows the empty state when only multi_select columns exist", () => {
    const multiCol = {
      id: 3,
      database_id: 1,
      name: "Tags",
      column_type: "multi_select" as const,
      config: JSON.stringify({ options: [] }),
      sort_order: 0,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[multiCol]}
        rows={[]}
        cellsMap={new Map()}
        groupColumnId={3}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("Add a select column to use board view")).toBeVisible();
  });

  const selectCol = {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "select" as const,
    config: JSON.stringify({
      options: [
        { id: "reading", label: "Reading", color: "sage" },
        { id: "done", label: "Done", color: "green" },
      ],
    }),
    sort_order: 0,
    created_at: "",
  };
  const row = (id: number, title: string) => ({
    id,
    database_id: 1,
    title,
    body: "",
    sort_order: id,
    created_at: "",
    updated_at: "",
  });
  const cell = (rowId: number, columnId: number, value: string) => ({
    id: rowId * 10 + columnId,
    row_id: rowId,
    column_id: columnId,
    value,
  });

  it("persists within-column card order via onReorderRows", async () => {
    const onReorderRows = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha"), row(2, "Beta")]}
        cellsMap={
          new Map([
            [1, [cell(1, 1, "reading")]],
            [2, [cell(2, 1, "reading")]],
          ])
        }
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={onReorderRows}
      />,
    );
    capturedOnDragEnd?.({ active: { id: 1 }, over: { id: 2 } } as DragEndEvent);
    await waitFor(() => expect(onReorderRows).toHaveBeenCalledWith([2, 1]));
  });

  it("writes the group cell when a card is dragged between columns", async () => {
    const onMoveCell = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 1, "reading")]]])}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={onMoveCell}
        onReorderRows={vi.fn()}
      />,
    );
    capturedOnDragEnd?.({ active: { id: 1 }, over: { id: "done" } } as DragEndEvent);
    await waitFor(() => expect(onMoveCell).toHaveBeenCalledWith(1, 1, "done"));
  });

  it("renders cardPropertyIds and skips empty cells", () => {
    const textCol = {
      id: 2,
      database_id: 1,
      name: "Notes",
      column_type: "text" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const emptyCol = {
      id: 3,
      database_id: 1,
      name: "Empty",
      column_type: "text" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol, textCol, emptyCol]}
        visibleColumns={[selectCol, textCol, emptyCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 2, "Some notes")]]])}
        groupColumnId={1}
        cardPropertyIds={[3, 2]}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("Some notes")).toBeVisible();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("falls back to the first three non-empty properties", () => {
    const textCol = {
      id: 2,
      database_id: 1,
      name: "Notes",
      column_type: "text" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const emptyCol = {
      id: 3,
      database_id: 1,
      name: "Empty",
      column_type: "text" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const numCol = {
      id: 4,
      database_id: 1,
      name: "Rating",
      column_type: "number" as const,
      config: "{}",
      sort_order: 3,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol, textCol, emptyCol, numCol]}
        visibleColumns={[selectCol, textCol, emptyCol, numCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 4, "42")]]])}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("42")).toBeVisible();
  });

  it("renders relation card cells with resolved titles", () => {
    const relationCol = {
      id: 2,
      database_id: 1,
      name: "Linked",
      column_type: "relation" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol, relationCol]}
        visibleColumns={[selectCol, relationCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={
          new Map([
            [
              1,
              [
                cell(1, 1, "reading"),
                cell(
                  1,
                  2,
                  JSON.stringify([{ entity_type: "task", entity_id: 4 }]),
                ),
              ],
            ],
          ])
        }
        groupColumnId={1}
        cardPropertyIds={[2]}
        relationTitles={new Map([["task:4", "The Great Gatsby"]])}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByText("The Great Gatsby")).toBeVisible();
    expect(screen.queryByText("task #4")).not.toBeInTheDocument();
  });

  it("keeps the card grip draggable but marks it gated when reordering is off", () => {
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 1, "reading")]]])}
        groupColumnId={1}
        canReorderRows={false}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    // The grip remains (cross-column moves still work) but signals the gate.
    const grip = screen.getByRole("button", {
      name: /clear filters and search to reorder/i,
    });
    expect(grip).toBeVisible();
    expect(grip).toHaveClass("opacity-40");
  });

  it("shows a plain grip label when reordering is enabled", () => {
    render(
      <DatabaseBoard
        databaseId={1}
        columns={[selectCol]}
        rows={[row(1, "Alpha")]}
        cellsMap={new Map([[1, [cell(1, 1, "reading")]]])}
        groupColumnId={1}
        onRefresh={vi.fn()}
        onAddColumn={vi.fn()}
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
        onReorderRows={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Move: Alpha" })).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: /clear filters and search to reorder/i,
      }),
    ).not.toBeInTheDocument();
  });
});
