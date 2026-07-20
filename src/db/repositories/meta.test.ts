import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { deleteMeta, getMeta, setMeta } from "./meta";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("meta repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("getMeta returns value when key exists", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ value: "dark" }]);
    const result = await getMeta("theme");
    expect(result).toBe("dark");
    expect(mockSelect).toHaveBeenCalledWith(
      "SELECT value FROM _meta WHERE key = $1",
      ["theme"],
    );
  });

  it("getMeta returns null when key does not exist", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([]);
    const result = await getMeta("nonexistent");
    expect(result).toBeNull();
  });

  it("setMeta inserts or updates a value", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await setMeta("theme", "light");
    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO _meta (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = $2",
      ["theme", "light"],
    );
  });

  it("deleteMeta removes a key", async () => {
    const { mockExecute } = await import("../../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await deleteMeta("theme");
    expect(mockExecute).toHaveBeenCalledWith(
      "DELETE FROM _meta WHERE key = $1",
      ["theme"],
    );
  });
});
