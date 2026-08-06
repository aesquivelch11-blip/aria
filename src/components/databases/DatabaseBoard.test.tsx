import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatabaseBoard, resolveBoardDropGroup } from "./DatabaseBoard";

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
      />,
    );
    expect(screen.queryByText("Group by:")).not.toBeInTheDocument();
  });

  it("offers to add a select property when board grouping is unavailable", async () => {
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
      />,
    );

    await user.click(screen.getByRole("button", { name: "Add select property" }));
    expect(onAddColumn).toHaveBeenCalledTimes(1);
  });

  it("shows the empty state when only multi_select columns exist", () => {
    const multiCol = {
      id: 3,
      database_id: 1,
      name: "Tags",
      column_type: "multi_select",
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
});
