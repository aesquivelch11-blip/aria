import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DatabaseViewConfig } from "../../db/types";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";

const columns = [
  { id: 1, database_id: 1, name: "Status", column_type: "select" as const, config: JSON.stringify({ options: [{ id: "done", label: "Done", color: "green" }] }), sort_order: 0, created_at: "" },
  { id: 2, database_id: 1, name: "Priority", column_type: "number" as const, config: "{}", sort_order: 1, created_at: "" },
];
const baseConfig: DatabaseViewConfig = { visibleColumnIds: [1, 2], sort: [], filters: [], groupByColumnId: null };

describe("DatabaseViewToolbar", () => {
  it("calls onQueryChange when typing in search", async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    render(<DatabaseViewToolbar query="" onQueryChange={onQueryChange} viewType="table" columns={columns} config={baseConfig} onConfigChange={vi.fn()} onAddRow={vi.fn()} onAddColumn={vi.fn()} onClearFilters={vi.fn()} />);
    await user.type(screen.getByLabelText("Search this database"), "test");
    expect(onQueryChange).toHaveBeenCalled();
  });

  it("shows Group button only for board views with select column", () => {
    const { rerender } = render(<DatabaseViewToolbar query="" onQueryChange={vi.fn()} viewType="table" columns={columns} config={baseConfig} onConfigChange={vi.fn()} onAddRow={vi.fn()} onAddColumn={vi.fn()} onClearFilters={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Group" })).not.toBeInTheDocument();
    rerender(<DatabaseViewToolbar query="" onQueryChange={vi.fn()} viewType="board" columns={columns} config={baseConfig} onConfigChange={vi.fn()} onAddRow={vi.fn()} onAddColumn={vi.fn()} onClearFilters={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Group" })).toBeVisible();
  });

  it("Title property checkbox is disabled and checked", async () => {
    const user = userEvent.setup();
    render(<DatabaseViewToolbar query="" onQueryChange={vi.fn()} viewType="table" columns={columns} config={baseConfig} onConfigChange={vi.fn()} onAddRow={vi.fn()} onAddColumn={vi.fn()} onClearFilters={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Properties" }));
    const titleCheckbox = screen.getByLabelText("Title");
    expect(titleCheckbox).toBeChecked();
    expect(titleCheckbox).toBeDisabled();
  });

  it("creates a sort rule when the displayed default sort is changed", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="table"
        columns={columns}
        config={baseConfig}
        onConfigChange={onConfigChange}
        onAddRow={vi.fn()}
        onAddColumn={vi.fn()}
        onClearFilters={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Sort" }));
    await user.selectOptions(screen.getByLabelText("Sort property"), "1");
    expect(onConfigChange).toHaveBeenCalledWith({
      ...baseConfig,
      sort: [{ columnId: 1, dir: "ASC" }],
    });
  });

  it("puts Add property inside the Properties panel", async () => {
    const user = userEvent.setup();
    const onAddColumn = vi.fn();
    render(
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="table"
        columns={columns}
        config={baseConfig}
        onConfigChange={vi.fn()}
        onAddRow={vi.fn()}
        onAddColumn={onAddColumn}
        onClearFilters={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Property" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Properties" }));
    await user.click(screen.getByRole("button", { name: "Add property" }));
    expect(onAddColumn).toHaveBeenCalledTimes(1);
  });
});
