import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";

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
});
