import { describe, expect, it } from "vitest";
import { resolveBoardDropGroup } from "./DatabaseBoard";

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
