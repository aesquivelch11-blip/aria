import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute, mockSelect } from "../../test/mocks/tauri-sql";
import { reorderCheckpoints, updateCheckpoint } from "./checkpoint_goals";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("checkpoint_goals repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExecute.mockResolvedValue(undefined);
  });

  it("updates a milestone title and parent goal together", async () => {
    await updateCheckpoint(4, { title: "Run 10k", big_goal_id: 8 });

    expect(mockExecute).toHaveBeenCalledWith(
      "UPDATE checkpoint_goals SET title = $1, big_goal_id = $2 WHERE id = $3",
      ["Run 10k", 8, 4],
    );
  });

  it("writes sequential sort orders for the requested milestone order", async () => {
    await reorderCheckpoints([9, 4, 7]);

    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [0, 9],
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [1, 4],
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      3,
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [2, 7],
    );
  });
});
