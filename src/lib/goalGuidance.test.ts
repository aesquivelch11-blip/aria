import { describe, expect, it } from "vitest";
import {
  EXAMPLE_GOALS_BY_CATEGORY,
  MISSION_CATEGORIES,
  PROXY_GOAL_CRITERIA,
  getExampleGoals,
} from "./goalGuidance";

describe("goalGuidance", () => {
  it("PROXY_GOAL_CRITERIA has 3 criteria with all fields", () => {
    expect(PROXY_GOAL_CRITERIA).toHaveLength(3);
    for (const c of PROXY_GOAL_CRITERIA) {
      expect(c.name).toBeTruthy();
      expect(c.description).toBeTruthy();
      expect(c.good).toBeTruthy();
      expect(c.bad).toBeTruthy();
    }
  });

  it("EXAMPLE_GOALS_BY_CATEGORY has entries for all default categories", () => {
    for (const cat of MISSION_CATEGORIES) {
      expect(EXAMPLE_GOALS_BY_CATEGORY[cat]).toBeDefined();
      expect(EXAMPLE_GOALS_BY_CATEGORY[cat].length).toBeGreaterThan(0);
    }
  });

  it("getExampleGoals returns array for known category", () => {
    const goals = getExampleGoals("Health");
    expect(goals.length).toBeGreaterThan(0);
  });

  it("getExampleGoals returns empty array for unknown category", () => {
    const goals = getExampleGoals("UnknownCategory");
    expect(goals).toEqual([]);
  });
});
