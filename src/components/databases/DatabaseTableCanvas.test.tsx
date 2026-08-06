import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DatabaseTableCanvas,
  type DatabaseTableCanvasProps,
} from "./DatabaseTableCanvas";
import type { Active, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";

let capturedOnDragEnd: ((event: DragEndEvent) => void) | null = null;

function activeStub(id: number): Active {
  return { id } as Active;
}
function overStub(id: number): Over {
  return { id } as Over;
}

vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({ sensor, options })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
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

const columns = [
  {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "select" as const,
    config: JSON.stringify({ options: [{ id: "done", label: "Done", color: "green" }] }),
    sort_order: 0,
    created_at: "2026-07-30T00:00:00Z",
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

const props = {
  databaseId: 1,
  viewId: 1,
  columns,
  visibleColumns: columns,
  rows,
  cellsMap: new Map(),
  sort: [],
  editingCell: null,
  columnWidths: {},
  onSortChange: vi.fn(),
  onOpenRow: vi.fn(),
  onEditCell: vi.fn(),
  onCancelCellEdit: vi.fn(),
  onSaveCell: vi.fn(),
  onDuplicateRow: vi.fn(),
  onUpdateRowTitle: vi.fn(),
  onRequestDeleteRow: vi.fn(),
  onRenameColumn: vi.fn(),
  onChangeType: vi.fn(),
  onMoveColumn: vi.fn(),
  onDeleteColumn: vi.fn(),
  onResizeColumn: vi.fn(),
  onReorderColumns: vi.fn(),
  onReorderRows: vi.fn(),
  canReorderRows: true,
  onEditColumnConfig: vi.fn(),
};

// ponytail: the canvas does not own editing state; the workspace does. This
// harness mirrors that ownership so cell-editing flows can be tested.
function StatefulCanvas(canvasProps: DatabaseTableCanvasProps) {
  const [editingCell, setEditingCell] = useState<{
    rowId: number;
    columnId: number;
  } | null>(null);
  return (
    <DatabaseTableCanvas
      {...canvasProps}
      editingCell={editingCell}
      onEditCell={(rowId, columnId) => setEditingCell({ rowId, columnId })}
      onCancelCellEdit={() => setEditingCell(null)}
    />
  );
}

describe("DatabaseTableCanvas", () => {
  it("renders the title column before visible custom properties", () => {
    render(<DatabaseTableCanvas {...props} />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers[0]).toHaveTextContent("Title");
    expect(headers[1]).toHaveTextContent("Status");
  });

  it("opens a row from its title with the trigger element", async () => {
    const user = userEvent.setup();
    render(<DatabaseTableCanvas {...props} />);
    const titleButton = screen.getByRole("button", { name: "Open Alpha" });
    await user.click(titleButton);
    expect(props.onOpenRow).toHaveBeenCalledWith(1, titleButton);
  });

  it("keeps a text cell editor open and reports a save failure", async () => {
    const user = userEvent.setup();
    const textColumn = { ...columns[0], column_type: "text" as const, config: "{}" };
    const onSaveCell = vi.fn().mockRejectedValue(new Error("offline"));
    render(
      <StatefulCanvas
        {...props}
        columns={[textColumn]}
        visibleColumns={[textColumn]}
        onSaveCell={onSaveCell}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Edit Status for Alpha" }),
    );
    await user.type(screen.getByRole("textbox"), "Done");
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save this value. Try again.",
    );
    expect(screen.getByRole("textbox")).toBeVisible();
  });

  // ponytail: jsdom cannot lay out, so scrollWidth === clientWidth and the
  // overflow cue never renders here; the true-positive case (wide tables)
  // is covered by code review of the scrollWidth/clientWidth measurement.
  it("omits the overflow cue without layout and does not show dashes for empty table cells", () => {
    const { container } = render(<DatabaseTableCanvas {...props} />);
    expect(container.querySelector("[data-table-overflow-cue]")).toBeNull();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("labels the editor-launch button with the column and row names", () => {
    const textColumn = {
      ...columns[0],
      name: "Text",
      column_type: "text" as const,
      config: "{}",
    };
    const bookRows = [{ ...rows[0], title: "Book A" }];
    render(
      <DatabaseTableCanvas
        {...props}
        columns={[textColumn]}
        visibleColumns={[textColumn]}
        rows={bookRows}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Edit Text for Book A" }),
    ).toBeVisible();
  });

  it("renders checkbox cells as checkboxes reflecting their value", () => {
    const checkColumn = {
      ...columns[0],
      column_type: "checkbox" as const,
      config: "{}",
    };
    const cellsMap = new Map([[1, [{ id: 1, row_id: 1, column_id: 1, value: "1" }]]]);
    render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkColumn]}
        visibleColumns={[checkColumn]}
        cellsMap={cellsMap}
      />,
    );
    const checkbox = screen.getByRole("checkbox", {
      name: "Toggle Status for Alpha",
    });
    expect(checkbox).toHaveAttribute("aria-checked", "true");
  });

  it("gives the table an accessible name from tableLabel", () => {
    render(<DatabaseTableCanvas {...props} tableLabel="Books — All items" />);
    expect(
      screen.getByRole("table", { name: "Books — All items" }),
    ).toBeInTheDocument();
  });

  it("reports a failed checkbox toggle without changing the checked state", async () => {
    const user = userEvent.setup();
    const checkColumn = {
      ...columns[0],
      column_type: "checkbox" as const,
      config: "{}",
    };
    const cellsMap = new Map([
      [1, [{ id: 1, row_id: 1, column_id: 1, value: "1" }]],
    ]);
    const onSaveCell = vi.fn().mockRejectedValue(new Error("offline"));
    render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkColumn]}
        visibleColumns={[checkColumn]}
        cellsMap={cellsMap}
        onSaveCell={onSaveCell}
      />,
    );
    const checkbox = screen.getByRole("checkbox", {
      name: "Toggle Status for Alpha",
    });
    await user.click(checkbox);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save this value. Try again.",
    );
    expect(checkbox).toHaveAttribute("aria-checked", "true");
  });

  it("moves the editor down on Enter after a successful save", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={new Map([[2, [{ id: 2, row_id: 2, column_id: 1, value: "Beta val" }]]])}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "New value");
    await user.keyboard("{Enter}");
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, "New value");
    expect(await screen.findByDisplayValue("Beta val")).toBeVisible();
  });

  it("moves the editor right on Tab and wraps to the next row", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={
          new Map([
            [1, [{ id: 1, row_id: 1, column_id: 2, value: "Row1 C2" }]],
            [2, [{ id: 2, row_id: 2, column_id: 1, value: "Row2 C1" }]],
          ])
        }
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "A");
    await user.keyboard("{Tab}");
    expect(await screen.findByDisplayValue("Row1 C2")).toBeVisible();
    await user.keyboard("{Tab}");
    expect(await screen.findByDisplayValue("Row2 C1")).toBeVisible();
  });

  it("keeps the editor open and does not move when the save fails", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockRejectedValue(new Error("offline"));
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "X");
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save this value. Try again.",
    );
    expect(screen.getByRole("textbox")).toHaveValue("X");
  });

  it("commits multi-select once via Apply after toggling pills", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const multiCol = {
      ...columns[0],
      name: "Tags",
      column_type: "multi_select" as const,
      config: JSON.stringify({
        options: [
          { id: "a", label: "A", color: "green" },
          { id: "b", label: "B", color: "blue" },
        ],
      }),
    };
    render(
      <StatefulCanvas
        {...props}
        columns={[multiCol]}
        visibleColumns={[multiCol]}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Tags for Alpha" }));
    await user.click(screen.getByRole("button", { name: "A" }));
    await user.click(screen.getByRole("button", { name: "B" }));
    expect(onSaveCell).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onSaveCell).toHaveBeenCalledTimes(1);
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, JSON.stringify(["a", "b"]));
  });

  it("discards the multi-select draft on Escape without saving", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const multiCol = {
      ...columns[0],
      name: "Tags",
      column_type: "multi_select" as const,
      config: JSON.stringify({
        options: [
          { id: "a", label: "A", color: "green" },
          { id: "b", label: "B", color: "blue" },
        ],
      }),
    };
    render(
      <StatefulCanvas
        {...props}
        columns={[multiCol]}
        visibleColumns={[multiCol]}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Tags for Alpha" }));
    await user.click(screen.getByRole("button", { name: "A" }));
    await user.keyboard("{Escape}");
    expect(onSaveCell).not.toHaveBeenCalled();
  });

  it("disables column move buttons at the edges", async () => {
    const user = userEvent.setup();
    const threeCols = [
      { ...columns[0], id: 1, name: "First", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Second", column_type: "number" as const, config: "{}" },
      { ...columns[0], id: 3, name: "Third", column_type: "checkbox" as const, config: "{}" },
    ];
    render(
      <DatabaseTableCanvas
        {...props}
        columns={threeCols}
        visibleColumns={threeCols}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Column menu: First" }));
    expect(screen.getByRole("button", { name: "Move left" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move right" })).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: "Column menu: Second" }),
    );
    expect(screen.getByRole("button", { name: "Move left" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Move right" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Column menu: Third" }));
    expect(screen.getByRole("button", { name: "Move left" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Move right" })).toBeDisabled();
  });

  it("persists the full column order when a visible column is dragged", () => {
    const textCol = (id: number) => ({
      id,
      database_id: 1,
      name: `Col ${id}`,
      column_type: "text" as const,
      config: "{}",
      sort_order: id,
      created_at: "2026-07-30T00:00:00Z",
    });
    const allCols = [textCol(1), textCol(2), textCol(3)];
    const onReorderColumns = vi.fn();
    render(
      <DatabaseTableCanvas
        {...props}
        columns={allCols}
        // Column 2 is hidden, to prove hidden columns stay put.
        visibleColumns={[allCols[0], allCols[2]]}
        onReorderColumns={onReorderColumns}
      />,
    );
    // Drag visible column 3 onto the slot of visible column 1.
    capturedOnDragEnd?.({
      active: activeStub(3),
      over: overStub(1),
    } as DragEndEvent);
    expect(onReorderColumns).toHaveBeenCalledWith([3, 2, 1]);
  });

  it("exposes aria-sort on a sorted column header", () => {
    render(
      <DatabaseTableCanvas
        {...props}
        sort={[{ columnId: 1, dir: "ASC" }]}
      />,
    );
    expect(
      screen.getByRole("columnheader", { name: /Status/ }),
    ).toHaveAttribute("aria-sort", "ascending");
  });

  it("sorts by title when the Title header is clicked", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(<DatabaseTableCanvas {...props} onSortChange={onSortChange} />);
    await user.click(screen.getByRole("button", { name: "Title" }));
    expect(onSortChange).toHaveBeenCalledWith([{ columnId: "title", dir: "ASC" }]);
  });

  it("shows an 'Empty' affordance hint in blank non-checkbox cells", () => {
    render(<DatabaseTableCanvas {...props} />);
    expect(screen.getByText("Empty")).toBeInTheDocument();
  });

  // ponytail: userEvent.click deadlocks under vi.useFakeTimers in this
  // environment (bare-button probe reproduced it), so follow the repo's
  // fake-timer pattern: fireEvent + act + advanceTimersByTime.
  it("shows Saving… then Saved after a checkbox toggle persists", async () => {
    vi.useFakeTimers();

    const checkboxCol = {
      id: 9,
      database_id: 1,
      name: "Done",
      column_type: "checkbox" as const,
      config: "{}",
      sort_order: 0,
      created_at: "2026-07-30T00:00:00Z",
    };
    let resolveSave: () => void = () => {};
    const onSaveCell = vi.fn(
      () => new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );

    render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkboxCol]}
        visibleColumns={[checkboxCol]}
        onSaveCell={onSaveCell}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /Toggle Done/ }));
    expect(screen.getByText("Saving…")).toBeInTheDocument();

    // Resolve the save and flush the awaited promise + flashSaved state update.
    await act(async () => {
      resolveSave();
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();

    // The "Saved" flash auto-clears after 1500 ms.
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();

    vi.useRealTimers();
  });

  it("keeps Saving… visible when a new save starts before the Saved flash clears", async () => {
    vi.useFakeTimers();

    const checkboxCol = {
      id: 9,
      database_id: 1,
      name: "Done",
      column_type: "checkbox" as const,
      config: "{}",
      sort_order: 0,
      created_at: "2026-07-30T00:00:00Z",
    };
    let resolveSave: () => void = () => {};
    const onSaveCell = vi.fn(
      () => new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );

    render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkboxCol]}
        visibleColumns={[checkboxCol]}
        onSaveCell={onSaveCell}
      />,
    );

    // First toggle resolves: "Saved" flash schedules its 1500 ms clear timer.
    fireEvent.click(screen.getByRole("checkbox", { name: /Toggle Done/ }));
    await act(async () => {
      resolveSave();
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();

    // Second toggle starts while the first flash timer is still pending.
    fireEvent.click(screen.getByRole("checkbox", { name: /Toggle Done/ }));
    expect(screen.getByText("Saving…")).toBeInTheDocument();

    // The stale flash timer must not wipe the in-flight "Saving…".
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText("Saving…")).toBeInTheDocument();

    await act(async () => {
      resolveSave();
    });
    expect(screen.getByText("Saved")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();

    vi.useRealTimers();
  });

  it("saves a cleared number cell as null", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const numCol = {
      ...columns[0],
      name: "Count",
      column_type: "number" as const,
      config: "{}",
    };
    const cellsMap = new Map([
      [1, [{ id: 1, row_id: 1, column_id: 1, value: "5" }]],
    ]);
    render(
      <StatefulCanvas
        {...props}
        columns={[numCol]}
        visibleColumns={[numCol]}
        cellsMap={cellsMap}
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Count for Alpha" }));
    await user.clear(screen.getByRole("spinbutton"));
    await user.keyboard("{Enter}");
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, null);
  });

  it("toggles checkbox cells without ever opening an editor", async () => {
    const user = userEvent.setup();
    const checkColumn = {
      ...columns[0],
      column_type: "checkbox" as const,
      config: "{}",
    };
    const { container } = render(
      <DatabaseTableCanvas
        {...props}
        columns={[checkColumn]}
        visibleColumns={[checkColumn]}
      />,
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Toggle Status for Alpha" }),
    );
    expect(container.querySelector("input")).toBeNull();
  });

  it("moves the editor down with ArrowDown", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={
          new Map([[2, [{ id: 2, row_id: 2, column_id: 1, value: "Beta val" }]]])
        }
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "X");
    await user.keyboard("{ArrowDown}");
    expect(onSaveCell).toHaveBeenCalledWith(1, 1, "X");
    expect(await screen.findByDisplayValue("Beta val")).toBeVisible();
  });

  it("moves the editor right with ArrowRight at the end of the text", async () => {
    const user = userEvent.setup();
    const onSaveCell = vi.fn().mockResolvedValue(undefined);
    const textCols = [
      { ...columns[0], id: 1, name: "Text", column_type: "text" as const, config: "{}" },
      { ...columns[0], id: 2, name: "Other", column_type: "text" as const, config: "{}" },
    ];
    const twoRows = [
      { ...rows[0], id: 1, title: "Alpha" },
      { ...rows[0], id: 2, title: "Beta" },
    ];
    render(
      <StatefulCanvas
        {...props}
        rows={twoRows}
        columns={textCols}
        visibleColumns={textCols}
        cellsMap={
          new Map([
            [1, [{ id: 1, row_id: 1, column_id: 2, value: "Row1 C2" }]],
            [2, [{ id: 2, row_id: 2, column_id: 1, value: "Row2 C1" }]],
          ])
        }
        onSaveCell={onSaveCell}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Edit Text for Alpha" }));
    await user.type(screen.getByRole("textbox"), "A");
    await user.keyboard("{ArrowRight}");
    expect(await screen.findByDisplayValue("Row1 C2")).toBeVisible();
  });

  it("renames a row title inline and saves via onUpdateRowTitle", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseTableCanvas {...props} onUpdateRowTitle={onUpdateRowTitle} />,
    );
    await user.click(screen.getByRole("button", { name: "Rename row: Alpha" }));
    const input = screen.getByLabelText("Title of Alpha");
    await user.clear(input);
    await user.type(input, "Beta");
    await user.keyboard("{Enter}");
    expect(onUpdateRowTitle).toHaveBeenCalledWith(1, "Beta");
  });

  it("cancels inline title editing on Escape", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn();
    render(
      <DatabaseTableCanvas {...props} onUpdateRowTitle={onUpdateRowTitle} />,
    );
    await user.click(screen.getByRole("button", { name: "Rename row: Alpha" }));
    await user.type(screen.getByLabelText("Title of Alpha"), "Beta");
    await user.keyboard("{Escape}");
    expect(onUpdateRowTitle).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Open Alpha" })).toBeVisible();
  });

  it("persists the row order when a row is dragged", () => {
    const twoRows = [
      { ...rows[0], id: 11, title: "Alpha" },
      { ...rows[0], id: 12, title: "Beta" },
    ];
    const onReorderRows = vi.fn();
    render(
      <DatabaseTableCanvas
        {...props}
        rows={twoRows}
        onReorderRows={onReorderRows}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Reorder row: Alpha" }),
    ).toBeVisible();
    capturedOnDragEnd?.({
      active: { id: "row-11" },
      over: { id: "row-12" },
    } as DragEndEvent);
    expect(onReorderRows).toHaveBeenCalledWith([12, 11]);
  });

  it("hides the row drag handle while a sort is applied", () => {
    render(
      <DatabaseTableCanvas
        {...props}
        sort={[{ columnId: 1, dir: "ASC" }]}
        canReorderRows={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Reorder row: Alpha" }),
    ).not.toBeInTheDocument();
  });

  it("does not reorder rows when row drag is disabled", () => {
    const twoRows = [
      { ...rows[0], id: 11, title: "Alpha" },
      { ...rows[0], id: 12, title: "Beta" },
    ];
    const onReorderRows = vi.fn();
    render(
      <DatabaseTableCanvas
        {...props}
        rows={twoRows}
        onReorderRows={onReorderRows}
        canReorderRows={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Reorder row: Alpha" }),
    ).not.toBeInTheDocument();
    capturedOnDragEnd?.({
      active: { id: "row-11" },
      over: { id: "row-12" },
    } as DragEndEvent);
    expect(onReorderRows).not.toHaveBeenCalled();
  });

  it("resets live column widths when the view changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<StatefulCanvas {...props} viewId={1} />);
    const separator = screen.getAllByRole("separator", {
      name: "Resize column",
    })[0];
    separator.focus();
    await user.keyboard("{ArrowRight}");
    expect(separator).toHaveAttribute("aria-valuenow", "256");
    rerender(<StatefulCanvas {...props} viewId={2} />);
    await waitFor(() =>
      expect(
        screen.getAllByRole("separator", { name: "Resize column" })[0],
      ).toHaveAttribute("aria-valuenow", "240"),
    );
  });
});
