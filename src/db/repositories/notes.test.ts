import { describe, expect, it, vi } from "vitest";
import type { DatabaseClient } from "../index";

vi.mock("../index", () => ({
  getDb: vi.fn(),
}));

import { getDb } from "../index";
import {
  createNote,
  deleteNote,
  getAllNotes,
  getNoteById,
  getNoteList,
  getNotesByProject,
  updateNote,
} from "./notes";

function mockDb() {
  const execute = vi.fn();
  const select = vi.fn();
  vi.mocked(getDb).mockResolvedValue({
    execute,
    select,
  } as unknown as DatabaseClient);
  return { execute, select };
}

describe("notes repository", () => {
  it("getNoteById returns a note when found", async () => {
    const { select } = mockDb();
    select.mockResolvedValue([
      { id: 7, title: "Found", content_markdown: "body" },
    ]);
    const note = await getNoteById(7);
    expect(select).toHaveBeenCalledWith(
      "SELECT * FROM notes WHERE id = $1",
      [7],
    );
    expect(note).toEqual({ id: 7, title: "Found", content_markdown: "body" });
  });

  it("getNoteById returns null when not found", async () => {
    const { select } = mockDb();
    select.mockResolvedValue([]);
    const note = await getNoteById(99);
    expect(note).toBeNull();
  });

  it("updateNote sets updated_at", async () => {
    const { execute } = mockDb();
    await updateNote(7, { title: "Updated", content_markdown: "New body" });
    expect(execute).toHaveBeenCalledWith(
      "UPDATE notes SET title = $2, content_markdown = $3, updated_at = datetime('now') WHERE id = $1",
      [7, "Updated", "New body"],
    );
  });

  it("createNote writes an optional project id", async () => {
    const { execute } = mockDb();
    execute.mockResolvedValue({ lastInsertId: 42 });

    const id = await createNote({
      title: "Project brief",
      content_markdown: "Body",
      project_id: 9,
    });

    expect(execute).toHaveBeenCalledWith(
      "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
      ["Project brief", "Body", 9],
    );
    expect(id).toBe(42);
  });

  it("createNote stores null when project id is omitted", async () => {
    const { execute } = mockDb();
    execute.mockResolvedValue({ lastInsertId: 43 });

    await createNote({ title: "Loose note", content_markdown: "Body" });

    expect(execute).toHaveBeenCalledWith(
      "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
      ["Loose note", "Body", null],
    );
  });

  it("gets notes linked to one project", async () => {
    const { select } = mockDb();
    select.mockResolvedValue([]);

    await getNotesByProject(9);

    expect(select).toHaveBeenCalledWith(
      "SELECT * FROM notes WHERE project_id = $1 ORDER BY updated_at DESC",
      [9],
    );
  });

  it("updateNote can unlink a project", async () => {
    const { execute } = mockDb();

    await updateNote(7, { project_id: null });

    expect(execute).toHaveBeenCalledWith(
      "UPDATE notes SET project_id = $2, updated_at = datetime('now') WHERE id = $1",
      [7, null],
    );
  });

  it("selects list fields and a bounded preview, never full markdown", async () => {
    const { select } = mockDb();
    select.mockResolvedValue([]);
    await getNoteList(100, 0);
    expect(select.mock.calls[0][0]).toContain(
      "substr(content_markdown, 1, 240) AS preview",
    );
    expect(select.mock.calls[0][0]).not.toMatch(/SELECT \*/);
  });
});
