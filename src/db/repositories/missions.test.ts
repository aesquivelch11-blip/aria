import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);
import { deleteMission } from "./missions";

describe("missions repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws when mission has existing big_goals", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ count: 3 }]);
    await expect(deleteMission(1)).rejects.toThrow(
      "Cannot delete mission with existing goals.",
    );
    // PRAGMA calls happen during init, but the DELETE must not be issued
    expect(mockExecute).not.toHaveBeenCalledWith(
      "DELETE FROM missions WHERE id = $1",
      [1],
    );
  });

  it("deletes mission when no big_goals exist", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ count: 0 }]);
    mockExecute.mockResolvedValue(undefined);
    await expect(deleteMission(5)).resolves.toBeUndefined();
    expect(mockSelect).toHaveBeenCalledWith(
      "SELECT COUNT(*) as count FROM big_goals WHERE mission_id = $1",
      [5],
    );
    expect(mockExecute).toHaveBeenCalledWith(
      "DELETE FROM missions WHERE id = $1",
      [5],
    );
  });
});
