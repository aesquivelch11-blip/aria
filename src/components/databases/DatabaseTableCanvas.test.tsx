import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
// DatabaseTableCanvas tests: the grid renders the View's Rows and Columns
// with Aria's per-type display, honors persisted widths and the View sort,
// and surfaces user gestures through the workspace seam. The real AG Grid
// runs here (jsdom with layout stubs — see grid/testUtils.ts); interactions
// that need real layout (single-click editing, drag) are browser-verified
// per the spec's testing decisions.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseSortRule,
} from "../../db/types";
import {
  DatabaseTableCanvas,
  type DatabaseTableCanvasProps,
} from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";

function column(
  id: number,
  name: string,
  column_type: DatabaseColumn["column_type"],
  config: string,
): DatabaseColumn {
  return {
    id,
    database_id: 1,
    name,
    column_type,
    config,
    sort_order: id,
    created_at: "2026-07-30T00:00:00Z",
  };
}

function row(id: number, title: string): DatabaseRow {
  return {
    id,
    database_id: 1,
    title,
    body: "",
    sort_order: id,
    created_at: "2026-07-30T00:00:00Z",
    updated_at: "2026-07-30T00:00:00Z",
  };
}

function cell(
  rowId: number,
  columnId: number,
  value: string | null,
): DatabaseCell {
  return {
    id: rowId * 100 + columnId,
    row_id: rowId,
    column_id: columnId,
    value,
  };
}

const TEN_TYPE_COLUMNS: DatabaseColumn[] = [
  column(1, "Notes", "text", "{}"),
  column(2, "Count", "number", "{}"),
  column(3, "Started", "date", "{}"),
  column(
    4,
    "Status",
    "select",
    JSON.stringify({
      options: [
        { id: "done", label: "Done", color: "#4d7659" },
        { id: "reading", label: "Reading", color: "" },
      ],
    }),
  ),
  column(
    5,
    "Tags",
    "multi_select",
    JSON.stringify({
      options: [
        { id: "red", label: "Red", color: "#d09a9a" },
        { id: "green", label: "Green", color: "#8fb39a" },
      ],
    }),
  ),
  column(6, "Favourite", "checkbox", "{}"),
  column(7, "Link", "url", "{}"),
  column(8, "Price", "currency", JSON.stringify({ symbol: "€", decimals: 2 })),
  column(9, "Rating", "rating", JSON.stringify({ max: 5 })),
  column(10, "Related", "relation", "{}"),
];

const TWO_ROWS: DatabaseRow[] = [row(1, "Alpha"), row(2, "Beta")];

function cellsFor(rowId: number): DatabaseCell[] {
  return [
    cell(rowId, 1, "Some text"),
    cell(rowId, 2, "42"),
    cell(rowId, 3, "2026-07-30"),
    cell(rowId, 4, "done"),
    cell(rowId, 5, JSON.stringify(["red", "green"])),
    cell(rowId, 6, rowId === 1 ? "1" : "0"),
    cell(rowId, 7, "https://example.com/book"),
    cell(rowId, 8, "12.5"),
    cell(rowId, 9, "3"),
    cell(rowId, 10, JSON.stringify([{ entity_type: "task", entity_id: 4 }])),
  ];
}

function baseProps(
  overrides: Partial<DatabaseTableCanvasProps> = {},
): DatabaseTableCanvasProps {
  return {
    tableLabel: "Books",
    relationTitles: new Map([["task:4", "The Great Gatsby"]]),
    visibleColumns: TEN_TYPE_COLUMNS,
    rows: TWO_ROWS,
    cellsMap: new Map([
      [1, cellsFor(1)],
      [2, cellsFor(2)],
    ]),
    sort: [],
    columnWidths: {},
    onSortChange: vi.fn(),
    onOpenRow: vi.fn(),
    onUpdateRowTitle: vi.fn(),
    onCellValueChanged: vi.fn(),
    onReorderRows: vi.fn(),
    onChangeType: vi.fn(),
    onEditColumnConfig: vi.fn(),
    ...overrides,
  };
}

// The workspace owns the View config, so a real header click only shows the
// next sort once the workspace has persisted it. This harness mirrors that
// round-trip so the cycle (and its indicators) can be tested in jsdom.
function StatefulCanvas(props: DatabaseTableCanvasProps) {
  const [sort, setSort] = useState<DatabaseSortRule[]>(props.sort);
  return (
    <DatabaseTableCanvas
      {...props}
      sort={sort}
      onSortChange={(next) => {
        setSort(next);
        props.onSortChange(next);
      }}
    />
  );
}

describe("DatabaseTableCanvas", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  it("renders all ten column types with their basic display", async () => {
    render(<DatabaseTableCanvas {...baseProps()} />);

    // text, number, select chip, multi-select chips, url link, relation title
    expect((await screen.findAllByText("Some text")).length).toBe(2);
    expect(screen.getAllByText("42").length).toBe(2);
    expect(screen.getAllByText("Done").length).toBe(2);
    expect(screen.getAllByText("Red").length).toBe(2);
    expect(screen.getAllByText("Green").length).toBe(2);
    const links = screen.getAllByRole("link", { name: /example\.com/ });
    expect(links[0]).toHaveAttribute("href", "https://example.com/book");
    expect(screen.getAllByText("The Great Gatsby").length).toBe(2);

    // date and currency format with the runtime locale, like the rest of Aria
    const expectedDate = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-07-30T00:00:00"));
    expect(screen.getAllByText(expectedDate).length).toBe(2);
    const expectedPrice = `${"€"}${new Intl.NumberFormat(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(12.5)}`;
    expect(screen.getAllByText(expectedPrice).length).toBe(2);

    // rating stars and checkbox visuals
    expect(screen.getAllByLabelText("3 of 5").length).toBe(2);
    const checkVisuals = document.querySelectorAll(".ag-check-visual");
    expect(checkVisuals[0]).toHaveAttribute("data-checked", "true");
    expect(checkVisuals[1]).toHaveAttribute("data-checked", "false");
  });

  it("shows the Empty hint on cells without values", async () => {
    render(
      <DatabaseTableCanvas
        {...baseProps({
          cellsMap: new Map([[1, [cell(1, 1, "only text")]]]),
        })}
      />,
    );
    expect(await screen.findByText("only text")).toBeVisible();
    expect(document.querySelectorAll(".ag-cell-empty").length).toBeGreaterThan(
      0,
    );
  });

  it("renders column widths from the View config", async () => {
    render(
      <DatabaseTableCanvas
        {...baseProps({
          columnWidths: { "2": 300, "4": 140 },
        })}
      />,
    );
    await screen.findAllByText("42");
    expect(document.querySelector('[col-id="2"]')).toHaveStyle({
      width: "300px",
    });
    expect(document.querySelector('[col-id="4"]')).toHaveStyle({
      width: "140px",
    });
  });

  it("falls back to the per-type default width when the View has none", async () => {
    render(<DatabaseTableCanvas {...baseProps()} />);
    await screen.findAllByText("42");
    // defaultColumnWidth(number) = 140
    expect(document.querySelector('[col-id="2"]')).toHaveStyle({
      width: "140px",
    });
  });

  it("cycles a column's sort asc → desc → off on header click", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(<StatefulCanvas {...baseProps({ onSortChange })} />);

    await user.click(await screen.findByRole("button", { name: "Status" }));
    expect(onSortChange).toHaveBeenLastCalledWith([
      { columnId: 4, dir: "ASC" },
    ]);

    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(onSortChange).toHaveBeenLastCalledWith([
      { columnId: 4, dir: "DESC" },
    ]);

    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(onSortChange).toHaveBeenLastCalledWith([]);
  });

  it("keeps the other rules when a new sort is chosen", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <DatabaseTableCanvas
        {...baseProps({
          sort: [{ columnId: 1, dir: "DESC" }],
          onSortChange,
        })}
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Count" }));
    expect(onSortChange).toHaveBeenLastCalledWith([
      { columnId: 2, dir: "ASC" },
      { columnId: 1, dir: "DESC" },
    ]);
  });

  it("announces the active sort direction on the header cell", async () => {
    const user = userEvent.setup();
    render(
      <StatefulCanvas
        {...baseProps({ sort: [{ columnId: 9, dir: "ASC" }] })}
      />,
    );
    await user.click(await screen.findByRole("button", { name: "Rating" }));
    expect(
      document.querySelector('[col-id="9"].ag-header-cell'),
    ).toHaveAttribute("aria-sort", "descending");
  });

  it("opens the Row panel from the title cell", async () => {
    const user = userEvent.setup();
    const onOpenRow = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onOpenRow })} />);

    await user.click(await screen.findByRole("button", { name: "Open Alpha" }));
    expect(onOpenRow).toHaveBeenCalledWith(1, expect.any(HTMLElement));
  });

  it("renames a Row from the title cell and commits on Enter", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onUpdateRowTitle })} />);

    await user.click(
      await screen.findByRole("button", { name: "Rename row: Alpha" }),
    );
    const input = screen.getByLabelText("Title of Alpha");
    await user.clear(input);
    await user.type(input, "Beta");
    await user.keyboard("{Enter}");

    expect(onUpdateRowTitle).toHaveBeenCalledWith(1, "Beta");
  });

  it("reverts a title rename on Escape", async () => {
    const user = userEvent.setup();
    const onUpdateRowTitle = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onUpdateRowTitle })} />);

    await user.click(
      await screen.findByRole("button", { name: "Rename row: Alpha" }),
    );
    const input = screen.getByLabelText("Title of Alpha");
    await user.clear(input);
    await user.type(input, "Beta");
    await user.keyboard("{Escape}");

    expect(onUpdateRowTitle).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Title of Alpha")).not.toBeInTheDocument();
  });

  it("announces the table to screen readers", async () => {
    const { container } = render(
      <DatabaseTableCanvas {...baseProps({ tableLabel: "My Books" })} />,
    );
    await screen.findAllByText("Some text");
    expect(container.querySelector("section")).toHaveAttribute(
      "aria-label",
      "My Books",
    );
  });

  it("switches the Quartz theme class when the app theme flips", async () => {
    const { container } = render(<DatabaseTableCanvas {...baseProps()} />);
    await screen.findAllByText("Some text");

    const wrapper = container.querySelector(".aria-grid");
    expect(wrapper).toHaveClass("ag-theme-quartz-dark");

    document.documentElement.setAttribute("data-theme", "light");
    await vi.waitFor(() => {
      expect(container.querySelector(".aria-grid")).toHaveClass(
        "ag-theme-quartz",
      );
    });
    expect(container.querySelector(".aria-grid")).not.toHaveClass(
      "ag-theme-quartz-dark",
    );
  });
});
