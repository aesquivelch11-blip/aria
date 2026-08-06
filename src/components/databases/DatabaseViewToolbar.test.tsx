import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { DatabaseViewConfig } from "../../db/types";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";

const columns = [
  { id: 1, database_id: 1, name: "Status", column_type: "select" as const, config: JSON.stringify({ options: [{ id: "done", label: "Done", color: "green" }] }), sort_order: 0, created_at: "" },
  { id: 2, database_id: 1, name: "Priority", column_type: "number" as const, config: "{}", sort_order: 1, created_at: "" },
];
const baseConfig: DatabaseViewConfig = { visibleColumnIds: [1, 2], sort: [], filters: [], groupByColumnId: null };

function renderToolbar(props: Partial<Parameters<typeof DatabaseViewToolbar>[0]> = {}) {
  return render(
    <DatabaseViewToolbar
      query=""
      onQueryChange={vi.fn()}
      viewType="table"
      columns={columns}
      config={baseConfig}
      onConfigChange={vi.fn()}
      onAddRow={vi.fn()}
      onAddColumn={vi.fn()}
      onClearFilters={vi.fn()}
      canUndoCellEdit={false}
      onUndoCellEdit={vi.fn()}
      filteredRowCount={0}
      totalRowCount={0}
      {...props}
    />,
  );
}

describe("DatabaseViewToolbar", () => {
  it("calls onQueryChange when typing in search", async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    renderToolbar({ onQueryChange });
    await user.type(screen.getByLabelText("Search this database"), "test");
    expect(onQueryChange).toHaveBeenCalled();
  });

  it("shows Group button only for board views with select column", () => {
    const { rerender } = renderToolbar();
    expect(screen.queryByRole("button", { name: "Group" })).not.toBeInTheDocument();
    rerender(
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="board"
        columns={columns}
        config={baseConfig}
        onConfigChange={vi.fn()}
        onAddRow={vi.fn()}
        onAddColumn={vi.fn()}
        onClearFilters={vi.fn()}
        canUndoCellEdit={false}
        onUndoCellEdit={vi.fn()}
        filteredRowCount={0}
        totalRowCount={0}
      />,
    );
    expect(screen.getByRole("button", { name: "Group" })).toBeVisible();
  });

  it("shows 'N of M rows' when filtered, and 'M rows' when not", () => {
    const { rerender } = renderToolbar({ filteredRowCount: 3, totalRowCount: 12 });
    expect(screen.getByText("3 of 12 rows")).toBeInTheDocument();
    rerender(
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="table"
        columns={columns}
        config={baseConfig}
        onConfigChange={vi.fn()}
        onAddRow={vi.fn()}
        onAddColumn={vi.fn()}
        onClearFilters={vi.fn()}
        canUndoCellEdit={false}
        onUndoCellEdit={vi.fn()}
        filteredRowCount={12}
        totalRowCount={12}
      />,
    );
    expect(screen.getByText("12 rows")).toBeInTheDocument();
    expect(screen.queryByText("12 of 12 rows")).not.toBeInTheDocument();
    // Singular is preserved when the single row is filtered out.
    rerender(
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="table"
        columns={columns}
        config={baseConfig}
        onConfigChange={vi.fn()}
        onAddRow={vi.fn()}
        onAddColumn={vi.fn()}
        onClearFilters={vi.fn()}
        canUndoCellEdit={false}
        onUndoCellEdit={vi.fn()}
        filteredRowCount={0}
        totalRowCount={1}
      />,
    );
    expect(screen.getByText("0 of 1 row")).toBeInTheDocument();
  });

  it("Title property checkbox is disabled and checked", async () => {
    const user = userEvent.setup();
    renderToolbar();
    await user.click(screen.getByRole("button", { name: "Properties" }));
    const titleCheckbox = screen.getByLabelText("Title");
    expect(titleCheckbox).toBeChecked();
    expect(titleCheckbox).toBeDisabled();
  });

  it("creates a sort rule when the displayed default sort is changed", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({ onConfigChange });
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
    renderToolbar({ onAddColumn });

    expect(screen.queryByRole("button", { name: "Property" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Properties" }));
    await user.click(screen.getByRole("button", { name: "Add property" }));
    expect(onAddColumn).toHaveBeenCalledTimes(1);
  });

  it("renders the undo button only when canUndoCellEdit is true", () => {
    renderToolbar();
    expect(
      screen.queryByRole("button", { name: "Undo cell edit" }),
    ).not.toBeInTheDocument();
    const onUndoCellEdit = vi.fn();
    renderToolbar({ canUndoCellEdit: true, onUndoCellEdit });
    const undo = screen.getByRole("button", { name: "Undo cell edit" });
    expect(undo).toBeVisible();
    undo.click();
    expect(onUndoCellEdit).toHaveBeenCalledTimes(1);
  });

  it("shows dismissible sort and filter summary chips", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    const configWithRules: DatabaseViewConfig = {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 1, dir: "ASC" }],
      filters: [{ columnId: "title", operator: "contains", value: "Beta" }],
      groupByColumnId: null,
    };
    renderToolbar({ config: configWithRules, onConfigChange });

    expect(screen.getByText("Sorted by Status ↑")).toBeVisible();
    expect(screen.getByText(/Title contains Beta/)).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Clear Sorted by Status ↑" }),
    );
    expect(onConfigChange).toHaveBeenCalledWith({
      ...configWithRules,
      sort: [],
    });
  });

  it("clears all sort and filter rules at once", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    const configWithRules: DatabaseViewConfig = {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 1, dir: "ASC" }],
      filters: [{ columnId: "title", operator: "contains", value: "Beta" }],
      groupByColumnId: null,
    };
    renderToolbar({ config: configWithRules, onConfigChange });

    await user.click(
      screen.getByRole("button", { name: "Clear all sort and filters" }),
    );
    expect(onConfigChange).toHaveBeenCalledWith({
      ...configWithRules,
      sort: [],
      filters: [],
    });
  });

  it("debounces text filter value writes", async () => {
    vi.useFakeTimers();
    try {
      const onConfigChange = vi.fn().mockResolvedValue(undefined);
      const textConfig: DatabaseViewConfig = {
        visibleColumnIds: [1, 2],
        sort: [],
        filters: [{ columnId: "title", operator: "contains", value: "" }],
        groupByColumnId: null,
      };
      renderToolbar({ config: textConfig, onConfigChange });

      fireEvent.click(screen.getByRole("button", { name: "Filter" }));
      const input = screen.getByLabelText("Value");
      fireEvent.change(input, { target: { value: "a" } });
      fireEvent.change(input, { target: { value: "ab" } });
      expect(onConfigChange).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(onConfigChange).toHaveBeenCalledTimes(1);
      expect(onConfigChange).toHaveBeenCalledWith(
        expect.objectContaining({
          filters: [{ columnId: "title", operator: "contains", value: "ab" }],
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets the debounce timer when typing again", async () => {
    vi.useFakeTimers();
    try {
      const onConfigChange = vi.fn().mockResolvedValue(undefined);
      const textConfig: DatabaseViewConfig = {
        visibleColumnIds: [1, 2],
        sort: [],
        filters: [{ columnId: "title", operator: "contains", value: "" }],
        groupByColumnId: null,
      };
      renderToolbar({ config: textConfig, onConfigChange });

      fireEvent.click(screen.getByRole("button", { name: "Filter" }));
      const input = screen.getByLabelText("Value");
      fireEvent.change(input, { target: { value: "ab" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      fireEvent.change(input, { target: { value: "abc" } });
      expect(onConfigChange).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(onConfigChange).toHaveBeenCalledTimes(1);
      expect(onConfigChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: [
            { columnId: "title", operator: "contains", value: "abc" },
          ],
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not let a pending debounce overwrite an operator change", async () => {
    vi.useFakeTimers();
    try {
      const onConfigChange = vi.fn().mockResolvedValue(undefined);
      const textConfig: DatabaseViewConfig = {
        visibleColumnIds: [1, 2],
        sort: [],
        filters: [{ columnId: "title", operator: "contains", value: "" }],
        groupByColumnId: null,
      };
      // Mirror the workspace: onConfigChange commits the new config so the
      // FilterRow re-renders with the updated rule (the race only exists when
      // the rule prop actually changes).
      function StatefulToolbar() {
        const [cfg, setCfg] = useState(textConfig);
        return (
          <DatabaseViewToolbar
            query=""
            onQueryChange={() => {}}
            viewType="table"
            columns={columns}
            config={cfg}
            onConfigChange={async (next) => {
              onConfigChange(next);
              setCfg(next);
            }}
            onAddRow={async () => {}}
            onAddColumn={() => {}}
            onClearFilters={async () => {}}
            canUndoCellEdit={false}
            onUndoCellEdit={() => {}}
            filteredRowCount={0}
            totalRowCount={0}
          />
        );
      }
      render(<StatefulToolbar />);

      fireEvent.click(screen.getByRole("button", { name: "Filter" }));
      fireEvent.change(screen.getByLabelText("Value"), {
        target: { value: "ab" },
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      fireEvent.change(screen.getByLabelText("Operator"), {
        target: { value: "is" },
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });

      // The stale closure must not write the old operator back.
      expect(onConfigChange).not.toHaveBeenCalledWith(
        expect.objectContaining({
          filters: [
            expect.objectContaining({ operator: "contains", value: "ab" }),
          ],
        }),
      );
      expect(onConfigChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: [expect.objectContaining({ operator: "is" })],
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
