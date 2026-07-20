import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { search } from "./search";

mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

describe("search repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("search returns results grouped by type", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      {
        entity_type: "task",
        entity_id: 1,
        title: "Buy groceries",
        snippet: "Buy \u0001groceries\u0002",
      },
      {
        entity_type: "note",
        entity_id: 5,
        title: "Ideas",
        snippet: "shopping \u0001groceries\u0002 list",
      },
    ]);
    const results = await search("groceries");
    expect(results).toHaveLength(2);
    expect(results[0].entity_type).toBe("task");
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("search_index MATCH"),
      expect.any(Array),
    );
  });
});
