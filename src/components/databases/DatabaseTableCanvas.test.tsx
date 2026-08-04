import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DatabaseTableCanvas,
  type DatabaseTableCanvasProps,
} from "./DatabaseTableCanvas";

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
  columns,
  visibleColumns: columns,
  rows,
  cellsMap: new Map(),
  sort: [],
  editingCell: null,
  onSortChange: vi.fn(),
  onOpenRow: vi.fn(),
  onEditCell: vi.fn(),
  onCancelCellEdit: vi.fn(),
  onSaveCell: vi.fn(),
  onDuplicateRow: vi.fn(),
  onRequestDeleteRow: vi.fn(),
  onRenameColumn: vi.fn(),
  onChangeType: vi.fn(),
  onMoveColumn: vi.fn(),
  onDeleteColumn: vi.fn(),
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
    const { container } = render(
      <StatefulCanvas
        {...props}
        columns={[textColumn]}
        visibleColumns={[textColumn]}
        onSaveCell={onSaveCell}
      />,
    );

    await user.click(container.querySelectorAll("td button")[1]);
    await user.type(screen.getByRole("textbox"), "Done");
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save this value. Try again.",
    );
    expect(screen.getByRole("textbox")).toBeVisible();
  });

  it("renders a continuation cue and does not show dashes for empty table cells", () => {
    const { container } = render(<DatabaseTableCanvas {...props} />);
    expect(container.querySelector("[data-table-overflow-cue]")).not.toBeNull();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });
});
