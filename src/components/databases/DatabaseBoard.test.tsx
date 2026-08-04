import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
        onAddRow={vi.fn()}
        onOpenRow={vi.fn()}
        onMoveCell={vi.fn()}
      />,
    );
    expect(screen.queryByText("Group by:")).not.toBeInTheDocument();
  });
});
