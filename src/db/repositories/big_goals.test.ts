import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { getGoalScreenRows } from "./big_goals";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("big_goals repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads all goal counts and the next checkpoint in one query", async () => {
    mockSelect.mockResolvedValue([
      {
        id: 3,
        mission_id: 7,
        title: "Test Goal",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-01-01T00:00:00Z",
        checkpoint_count: 2,
        anti_goal_count: 1,
        next_checkpoint_title: "Ship",
      },
    ]);
    await expect(getGoalScreenRows(7)).resolves.toEqual([
      expect.objectContaining({
        id: 3,
        checkpoint_count: 2,
        anti_goal_count: 1,
        next_checkpoint_title: "Ship",
      }),
    ]);
    const pragmaCallCount = 1;
    expect(mockSelect).toHaveBeenCalledTimes(1 + pragmaCallCount);
    expect(mockSelect.mock.calls[1][0]).toContain("COUNT(DISTINCT cg.id)");
  });
});
