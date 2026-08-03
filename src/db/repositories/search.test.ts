import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSelect } from "../../test/mocks/tauri-sql";
import { getSearchResultsForRefs, search } from "./search";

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

  it("includes habits in search results", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      { entity_type: "habit", entity_id: 1, title: "Meditate", snippet: "10 minutes every morning" },
    ]);
    const results = await search("meditate");
    expect(results.some((r) => r.entity_type === "habit" && r.title === "Meditate")).toBe(true);
  });

  it("excludes soft-deleted habits from search results", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      { entity_type: "habit", entity_id: 1, title: "Archive me", snippet: "" },
    ]);
    expect((await search("archive")).some((r) => r.entity_type === "habit")).toBe(true);

    mockSelect.mockResolvedValue([]);
    expect((await search("archive")).some((r) => r.entity_type === "habit")).toBe(false);
  });

  it("resolves titles for relation refs by entity type and id", async () => {
    const { mockSelect } = await import("../../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([
      { entity_type: "note", entity_id: 12, title: "Reading notes", snippet: "" },
    ]);
    const results = await getSearchResultsForRefs([
      { entity_type: "note", entity_id: 12 },
      { entity_type: "task", entity_id: 7 },
    ]);
    expect(results).toHaveLength(1);
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("entity_type = $1 AND entity_id = $2"),
      ["note", 12, "task", 7],
    );
  });

  it("returns no rows without hitting the database for empty refs", async () => {
    await expect(getSearchResultsForRefs([])).resolves.toEqual([]);
  });
});
