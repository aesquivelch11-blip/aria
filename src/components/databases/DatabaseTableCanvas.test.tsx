import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
// DatabaseTableCanvas tests: the grid renders the View's Rows and Columns
// with Aria's per-type display, honors persisted widths and the View sort,
// and surfaces user gestures through the workspace seam. The real AG Grid
// runs here (jsdom with layout stubs — see grid/testUtils.ts). Single-click
// editing is a plain click/key listener, so it is exercisable in jsdom; drag
// (which needs real layout) stays browser-verified per the spec's decisions.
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

// The relation cell editor reuses RelationPicker, which resolves titles and
// search results from the DB search index. Mock it so the grid relation cell
// can be driven in jsdom (ticket 05). Other cell types never touch it.
vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));
const { getSearchResultsForRefs, search } = vi.mocked(
  await import("../../db/repositories/search"),
);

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
    onRenameColumn: vi.fn(),
    onMoveColumn: vi.fn(),
    onRequestDeleteColumn: vi.fn(),
    onDuplicateRow: vi.fn(),
    onRequestDeleteRow: vi.fn(),
    onAddColumn: vi.fn(),
    onAddRow: vi.fn().mockResolvedValue(1),
    onReorderColumns: vi.fn(),
    onColumnWidthsChange: vi.fn(),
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

    // rating stars and checkbox toggles (real inputs, ticket 04)
    expect(screen.getAllByLabelText("3 of 5").length).toBe(2);
    const checkboxes = screen.getAllByRole("checkbox", {
      name: "Favourite",
    });
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[1]).not.toBeChecked();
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

// Ticket 02: single-click cell editing for text, number, and date Columns.
// jsdom has no layout engine, but AG Grid's single-click-edit mode is a plain
// click listener (no layout math involved), so it is exercisable here.
describe("DatabaseTableCanvas cell editing", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  it("opens a text editor on single click and commits on Enter", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const textCell = (await screen.findAllByText("Some text"))[0];
    await user.click(textCell);

    const input = screen.getByDisplayValue("Some text");
    await user.clear(input);
    await user.type(input, "New text");
    await user.keyboard("{Enter}");

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 1, "New text");
  });

  it("reverts a text edit on Escape without calling onCellValueChanged", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const textCell = (await screen.findAllByText("Some text"))[0];
    await user.click(textCell);

    const input = screen.getByDisplayValue("Some text");
    await user.clear(input);
    await user.type(input, "New text");
    await user.keyboard("{Escape}");

    expect(onCellValueChanged).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("New text")).not.toBeInTheDocument();
    expect((await screen.findAllByText("Some text"))[0]).toBeVisible();
  });

  it("opens a number editor on single click and commits on Enter", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const numberCell = (await screen.findAllByText("42"))[0];
    await user.click(numberCell);

    const input = screen.getByDisplayValue("42");
    await user.clear(input);
    await user.type(input, "99");
    await user.keyboard("{Enter}");

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 2, "99");
  });

  it("opens a date editor on single click and commits on Enter", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const expectedDate = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-07-30T00:00:00"));
    const dateCell = (await screen.findAllByText(expectedDate))[0];
    await user.click(dateCell);

    const input = screen.getByDisplayValue("2026-07-30");
    await user.clear(input);
    await user.type(input, "2026-08-01");
    await user.keyboard("{Enter}");

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 3, "2026-08-01");
  });

  it("surfaces a per-Cell error when the save fails", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn().mockRejectedValue(new Error("Offline"));
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const textCell = (await screen.findAllByText("Some text"))[0];
    await user.click(textCell);
    const input = screen.getByDisplayValue("Some text");
    await user.clear(input);
    await user.type(input, "New text");
    await user.keyboard("{Enter}");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAccessibleName("Couldn't save this cell: Offline");
  });

  it("reverts a number edit on Escape without committing", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const numberCell = (await screen.findAllByText("42"))[0];
    await user.click(numberCell);
    const input = screen.getByDisplayValue("42");
    await user.clear(input);
    await user.type(input, "99");
    await user.keyboard("{Escape}");

    expect(onCellValueChanged).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("99")).not.toBeInTheDocument();
    expect((await screen.findAllByText("42"))[0]).toBeVisible();
  });

  it("reverts a date edit on Escape without committing", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const expectedDate = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-07-30T00:00:00"));
    const dateCell = (await screen.findAllByText(expectedDate))[0];
    await user.click(dateCell);
    const input = screen.getByDisplayValue("2026-07-30");
    await user.clear(input);
    await user.type(input, "2026-08-01");
    await user.keyboard("{Escape}");

    expect(onCellValueChanged).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("2026-08-01")).not.toBeInTheDocument();
    expect((await screen.findAllByText(expectedDate))[0]).toBeVisible();
  });

  it("surfaces a per-Cell error when a number save fails", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn().mockRejectedValue(new Error("Offline"));
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const numberCell = (await screen.findAllByText("42"))[0];
    await user.click(numberCell);
    const input = screen.getByDisplayValue("42");
    await user.clear(input);
    await user.type(input, "99");
    await user.keyboard("{Enter}");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAccessibleName("Couldn't save this cell: Offline");
  });

  it("surfaces a per-Cell error when a date save fails", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn().mockRejectedValue(new Error("Offline"));
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const expectedDate = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-07-30T00:00:00"));
    const dateCell = (await screen.findAllByText(expectedDate))[0];
    await user.click(dateCell);
    const input = screen.getByDisplayValue("2026-07-30");
    await user.clear(input);
    await user.type(input, "2026-08-01");
    await user.keyboard("{Enter}");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAccessibleName("Couldn't save this cell: Offline");
  });

  it("opens the editor with Enter from keyboard focus", async () => {
    const user = userEvent.setup();
    render(<DatabaseTableCanvas {...baseProps()} />);

    // Select the text Cell without starting an edit (programmatic focus),
    // then Enter opens the editor — the keyboard path into editing.
    const textCell = (await screen.findAllByText("Some text"))[0];
    const gridCell = textCell.closest(".ag-cell") as HTMLElement;
    gridCell.focus();
    await user.keyboard("{Enter}");

    expect(screen.getByDisplayValue("Some text")).toBeVisible();
  });

  it("moves between Cells with arrow keys and opens the next editor on Enter", async () => {
    const user = userEvent.setup();
    render(<DatabaseTableCanvas {...baseProps()} />);

    const textCell = (await screen.findAllByText("Some text"))[0];
    const gridCell = textCell.closest(".ag-cell") as HTMLElement;
    gridCell.focus();
    await user.keyboard("{ArrowRight}");

    // Focus has moved to the next Cell (number column); Enter opens its editor.
    await user.keyboard("{Enter}");
    expect(screen.getByDisplayValue("42")).toBeVisible();
  });
});

// Ticket 03: select and multi_select popup editors. Clicking a select/multi
// Cell opens an untruncated popup listing the Column's options by label
// (never raw ids); multi_select toggles checkboxes with live chips; Enter
// commits, Escape reverts, click-outside commits.
describe("DatabaseTableCanvas select editors", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  it("opens a select popup listing option labels and commits the chosen option", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    // Click the Status Cell (select, value "done" → chip "Done").
    await user.click((await screen.findAllByText("Done"))[0]);

    // Options show labels, not raw ids ("done"/"reading" must not appear).
    expect(await screen.findByRole("option", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Reading" })).toBeInTheDocument();
    expect(screen.queryByText("reading")).not.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "Reading" }));
    expect(onCellValueChanged).toHaveBeenCalledWith(1, 4, "reading");
  });

  it("reverts a select edit on Escape without committing", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    await user.click((await screen.findAllByText("Done"))[0]);
    const option = await screen.findByRole("option", { name: "Reading" });
    await user.hover(option);
    await user.keyboard("{Escape}");

    expect(onCellValueChanged).not.toHaveBeenCalled();
    expect(screen.queryByRole("option", { name: "Reading" })).not.toBeInTheDocument();
  });

  it("commits a select edit with Enter on the highlighted option", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    await user.click((await screen.findAllByText("Done"))[0]);
    const option = await screen.findByRole("option", { name: "Reading" });
    await user.hover(option);
    await user.keyboard("{Enter}");

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 4, "reading");
  });

  it("opens a multi_select popup with checkboxes and toggles chips live", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    // Click the Tags Cell (multi_select, value ["red","green"]).
    await user.click((await screen.findAllByText("Red"))[0]);

    const red = await screen.findByRole("checkbox", { name: "Red" });
    const green = screen.getByRole("checkbox", { name: "Green" });
    expect(red).toBeChecked();
    expect(green).toBeChecked();

    // Uncheck Red: the chip row updates live.
    await user.click(red);
    expect(red).not.toBeChecked();

    await user.keyboard("{Enter}");
    expect(onCellValueChanged).toHaveBeenCalledWith(1, 5, JSON.stringify(["green"]));
  });

  it("reverts a multi_select toggle on Escape", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    await user.click((await screen.findAllByText("Red"))[0]);
    const red = await screen.findByRole("checkbox", { name: "Red" });
    await user.click(red);
    await user.keyboard("{Escape}");

    expect(onCellValueChanged).not.toHaveBeenCalled();
    expect(screen.queryByRole("checkbox", { name: "Red" })).not.toBeInTheDocument();
  });
});


// Ticket 04: checkbox, rating, url, and currency Cells. Checkbox toggles on
// click and Space and never enters edit mode; rating picks a value by
// clicking a star; url renders as a link that opens; currency formats per
// the Column's symbol and decimals config.
describe("DatabaseTableCanvas checkbox/rating/url/currency cells", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  it("toggles a checkbox on click, commits, and never enters edit mode", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const checkbox = (
      await screen.findAllByRole("checkbox", { name: "Favourite" })
    )[0];
    expect(checkbox).toBeChecked(); // row 1 holds "1"

    await user.click(checkbox);

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 6, "0");
    // The toggle is a direct renderer commit: no editor opened, the Cell
    // never entered edit mode (no text/date/number editor in the DOM).
    expect(screen.queryByDisplayValue("Some text")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rate 1 of 5" })).not.toBeInTheDocument();
  });

  it("toggles a checkbox with Space when the Cell is focused", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const checkbox = (
      await screen.findAllByRole("checkbox", { name: "Favourite" })
    )[0];
    const cellEl = checkbox.closest(".ag-cell") as HTMLElement;
    cellEl.focus();
    await user.keyboard(" ");

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 6, "0");
    expect(onCellValueChanged).toHaveBeenCalledTimes(1);
  });

  it("picks a rating by clicking a star and commits", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const rating = (await screen.getAllByLabelText("3 of 5"))[0];
    await user.click(rating); // single click opens the rating editor

    const star = screen.getByRole("button", { name: "Rate 5 of 5" });
    await user.click(star);

    expect(onCellValueChanged).toHaveBeenCalledWith(1, 9, "5");
  });

  it("renders a url Cell as a link that opens externally", async () => {
    render(<DatabaseTableCanvas {...baseProps()} />);
    const link = (await screen.findAllByRole("link", { name: /example\.com/ }))[0];
    expect(link).toHaveAttribute("href", "https://example.com/book");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("formats currency with the Column's symbol and decimals", async () => {
    render(
      <DatabaseTableCanvas
        {...baseProps({
          visibleColumns: [
            column(8, "Price", "currency", JSON.stringify({ symbol: "$", decimals: 0 })),
          ],
          cellsMap: new Map([[1, [cell(1, 8, "12.5")]]]),
        })}
      />,
    );
    expect(await screen.findByText("$13")).toBeInTheDocument();
  });
});

// Ticket 05: relation Cells. They display the target entity's human title
// (from the search index) instead of an id, open a picker from the Cell that
// commits a changed target, and render a calm empty state when unset.
describe("DatabaseTableCanvas relation cells", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
    search.mockResolvedValue([]);
    // Resolve the existing task:4 ref's title so the picker's title sync
    // settles (a `[]` resolve would loop forever re-requesting it).
    getSearchResultsForRefs.mockResolvedValue([
      {
        entity_type: "task",
        entity_id: 4,
        title: "The Great Gatsby",
        snippet: "",
      },
    ]);
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    vi.clearAllMocks();
  });

  it("shows the relation target's human title, never an id", async () => {
    render(<DatabaseTableCanvas {...baseProps()} />);
    // "The Great Gatsby" is the title for task:4; the raw id "4" and the
    // fallback "task #4" must not be rendered in the Cell.
    expect((await screen.findAllByText("The Great Gatsby")).length).toBe(2);
    expect(screen.queryByText("task #4")).not.toBeInTheDocument();
  });

  it("opens a picker from the Cell and commits a chosen target", async () => {
    const user = userEvent.setup();
    const onCellValueChanged = vi.fn();
    search.mockResolvedValue([
      {
        entity_type: "note",
        entity_id: 99,
        title: "Meeting notes",
        snippet: "",
      },
    ]);
    render(<DatabaseTableCanvas {...baseProps({ onCellValueChanged })} />);

    const relationCell = (await screen.findAllByText("The Great Gatsby"))[0];
    await user.click(relationCell);

    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "Meeting",
    );
    await user.click(
      await screen.findByRole("button", { name: "Meeting notes" }),
    );

    // The picker commits the accumulated refs through the seam: the existing
    // task:4 plus the newly chosen note:99.
    expect(onCellValueChanged).toHaveBeenCalledWith(
      1,
      10,
      JSON.stringify([
        { entity_type: "task", entity_id: 4 },
        { entity_type: "note", entity_id: 99 },
      ]),
    );
  });

  it("renders a calm empty state for an unset relation Cell", async () => {
    render(
      <DatabaseTableCanvas
        {...baseProps({
          // Only the relation column is unset on row 1; row 2 is fully empty.
          cellsMap: new Map([[1, [cell(1, 10, "")]]]),
        })}
      />,
    );
    // The unset relation Cell (col 10) falls back to the shared Empty hint.
    await screen.findAllByText("Empty");
    const relationCell = document.querySelector('.ag-cell[col-id="10"]');
    expect(relationCell).toHaveTextContent("Empty");
    // And it never shows a raw id or "unavailable #id" fallback.
    expect(relationCell).not.toHaveTextContent("#");
  });

});
