import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { DatabaseViewConfig } from "../../db/types";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

const { search } = vi.mocked(await import("../../db/repositories/search"));

const columns = [
  { id: 1, database_id: 1, name: "Status", column_type: "select" as const, config: JSON.stringify({ options: [{ id: "done", label: "Done", color: "green" }] }), sort_order: 0, created_at: "" },
  { id: 2, database_id: 1, name: "Priority", column_type: "number" as const, config: "{}", sort_order: 1, created_at: "" },
];
const baseConfig: DatabaseViewConfig = { visibleColumnIds: [1, 2], sort: [], filters: [], groupByColumnId: null };

// Mirrors the workspace: onConfigChange commits the new config so controls
// re-render with the updated rule (the plan's filter tests depend on it).
function renderToolbar(
  props: Partial<Parameters<typeof DatabaseViewToolbar>[0]> = {},
) {
  const { config: initialConfig, onConfigChange, ...rest } = props;
  function Wrapper() {
    const [cfg, setCfg] = useState(initialConfig ?? baseConfig);
    const recordChange = onConfigChange ?? vi.fn();
    return (
      <DatabaseViewToolbar
        query=""
        onQueryChange={vi.fn()}
        viewType="table"
        columns={columns}
        config={cfg}
        onConfigChange={async (next) => {
          recordChange(next);
          setCfg(next);
        }}
        onAddRow={vi.fn()}
        onAddColumn={vi.fn()}
        onClearFilters={vi.fn()}
        canUndoCellEdit={false}
        onUndoCellEdit={vi.fn()}
        filteredRowCount={0}
        totalRowCount={0}
        {...rest}
      />
    );
  }
  return render(<Wrapper />);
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

  it("picks a select option id as the filter value", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 1, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Value"), "done");
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [expect.objectContaining({ columnId: 1, value: "done" })],
      }),
    );
  });

  it("filters a relation column by a picked entity", async () => {
    const user = userEvent.setup();
    const relationCol = {
      id: 5,
      database_id: 1,
      name: "Linked",
      column_type: "relation" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    search.mockResolvedValue([
      { entity_type: "task", entity_id: 7, title: "Run", snippet: "" },
    ]);
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, relationCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 5, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "run",
    );
    await user.click(await screen.findByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(onConfigChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: [expect.objectContaining({ columnId: 5, value: "task:7" })],
        }),
      ),
    );
  });

  it("toggles a checkbox filter value to 1", async () => {
    const user = userEvent.setup();
    const checkCol = {
      id: 6,
      database_id: 1,
      name: "Done",
      column_type: "checkbox" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, checkCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 6, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(screen.getByRole("checkbox", { name: "Value" }));
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [expect.objectContaining({ columnId: 6, value: "1" })],
      }),
    );
  });

  it("writes a date range filter from Start and End inputs", async () => {
    const user = userEvent.setup();
    const dateCol = {
      id: 7,
      database_id: 1,
      name: "Read on",
      column_type: "date" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, dateCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 7, operator: "range", value: "", value2: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.type(screen.getByLabelText("Start"), "2026-06-15");
    await user.type(screen.getByLabelText("End"), "2026-06-30");
    expect(onConfigChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: [
          expect.objectContaining({ value: "2026-06-15", value2: "2026-06-30" }),
        ],
      }),
    );
  });

  it("offers gt/lt/gte/lte on number columns and hides before/after on dates", async () => {
    const user = userEvent.setup();
    const dateCol = {
      id: 7,
      database_id: 1,
      name: "Read on",
      column_type: "date" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      columns: [...columns, dateCol],
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 2, operator: "is", value: "" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    const numberOps = Array.from(
      screen.getByLabelText("Operator").querySelectorAll("option"),
    ).map((o) => o.textContent);
    expect(numberOps).toEqual(
      expect.arrayContaining([">", "<", "≥", "≤"]),
    );
    await user.selectOptions(screen.getByLabelText("Property"), "7");
    const dateOps = Array.from(
      screen.getByLabelText("Operator").querySelectorAll("option"),
    ).map((o) => o.textContent);
    expect(dateOps).toContain("range");
    expect(dateOps).not.toContain("before");
    expect(dateOps).not.toContain("after");
  });

  it("hides the value control for is_empty and shows it for is_not_empty", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: 1, operator: "is_empty", value: null }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(screen.queryByLabelText("Value")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Operator"), "is");
    expect(screen.getByLabelText("Value")).toBeVisible();
  });

  it("resets the filter value when the column changes", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({
      onConfigChange,
      config: {
        ...baseConfig,
        filters: [{ columnId: "title", operator: "is", value: "Beta" }],
      },
    });
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.selectOptions(screen.getByLabelText("Property"), "1");
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [
          expect.objectContaining({ columnId: 1, operator: "is", value: null }),
        ],
      }),
    );
  });

  it("offers only single-select columns for board grouping", async () => {
    const user = userEvent.setup();
    const multiCol = {
      id: 3,
      database_id: 1,
      name: "Tags",
      column_type: "multi_select" as const,
      config: "{}",
      sort_order: 2,
      created_at: "",
    };
    renderToolbar({ viewType: "board", columns: [multiCol] });
    expect(
      screen.queryByRole("button", { name: "Group" }),
    ).not.toBeInTheDocument();

    renderToolbar({ viewType: "board", columns: [...columns, multiCol] });
    await user.click(screen.getByRole("button", { name: "Group" }));
    expect(screen.getByRole("button", { name: "Status" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Tags" })).not.toBeInTheDocument();
  });

  it("picks card properties for board views", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({ viewType: "board", onConfigChange });
    await user.click(screen.getByRole("button", { name: "Properties" }));
    await user.click(screen.getByLabelText("Show on cards: Status"));
    expect(onConfigChange).toHaveBeenCalledWith(
      expect.objectContaining({ cardPropertyIds: [1] }),
    );
  });

  it("removes per-view order controls but keeps visibility checkboxes", async () => {
    const user = userEvent.setup();
    const onConfigChange = vi.fn().mockResolvedValue(undefined);
    renderToolbar({ onConfigChange });
    await user.click(screen.getByRole("button", { name: "Properties" }));
    expect(
      screen.queryByRole("button", { name: /Move up/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Move down/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Priority"));
    expect(onConfigChange).toHaveBeenCalledWith({
      ...baseConfig,
      visibleColumnIds: [1],
    });
  });
});
