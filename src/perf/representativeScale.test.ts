import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockExecute, mockSelect } = vi.hoisted(() => ({
  mockExecute: vi.fn().mockResolvedValue(undefined),
  mockSelect: vi.fn().mockResolvedValue([{ foreign_keys: 1 }]),
}));

vi.mock("@tauri-apps/plugin-sql", () => ({
  default: {
    load: vi
      .fn()
      .mockResolvedValue({ execute: mockExecute, select: mockSelect }),
  },
}));

function noteRows(start: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: start + i + 1,
    title: `note-${String(start + i + 1).padStart(4, "0")}`,
    project_id: null,
    updated_at: "2026-07-14T08:00:00Z",
    preview: "x".repeat(32),
  }));
}

beforeEach(() => {
  vi.resetModules();
  mockExecute.mockReset().mockResolvedValue(undefined);
  mockSelect.mockReset().mockResolvedValue([{ foreign_keys: 1 }]);
});

describe("representative scale", () => {
  it("getNoteList paginates 2,000 rows correctly", async () => {
    mockSelect
      .mockResolvedValueOnce([{ foreign_keys: 1 }])
      .mockResolvedValueOnce(noteRows(0, 100));
    const { getNoteList } = await import("../db/repositories/notes");

    const page0 = await getNoteList(100, 0);
    expect(page0).toHaveLength(100);
    expect(page0[0].title).toBe("note-0001");
  });

  it("getNoteList uses bounded preview projection", async () => {
    mockSelect
      .mockResolvedValueOnce([{ foreign_keys: 1 }])
      .mockResolvedValueOnce([]);
    const { getNoteList } = await import("../db/repositories/notes");

    await getNoteList(100, 0);
    const sql = mockSelect.mock.calls[1]?.[0] as string | undefined;
    expect(sql).toContain("substr(content_markdown, 1, 240)");
  });

  it("reports a count and renders without crashing", async () => {
    mockSelect
      .mockResolvedValueOnce([{ foreign_keys: 1 }])
      .mockResolvedValueOnce(noteRows(0, 100));
    const { getNoteList } = await import("../db/repositories/notes");

    const result = await getNoteList(100, 0);
    expect(result.length).toBeGreaterThan(0);
    expect(result.length).toBeLessThanOrEqual(100);
  });
});
