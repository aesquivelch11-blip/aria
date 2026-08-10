import { describe, expect, it } from "vitest";
import { viewForNavigationIntent } from "./navigation";

describe("navigation intents", () => {
  it.each([
    ["note", "notes"],
    ["task", "tasks"],
    ["project", "projects"],
    ["goal", "goals"],
    ["checkpoint", "goals"],
    ["mission", "goals"],
    ["habit", "habits"],
    ["database", "databases"],
    ["database_row", "databases"],
  ] as const)("routes %s to %s", (type, view) => {
    expect(viewForNavigationIntent({ type, id: 1 })).toBe(view);
  });

  it("routes a calendar handoff to the calendar view", () => {
    expect(
      viewForNavigationIntent({ type: "calendar", date: "2026-07-16" }),
    ).toBe("calendar");
  });
});
