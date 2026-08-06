import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: vi.fn(),
  readDir: vi.fn(),
  writeTextFile: vi.fn(),
  mkdir: vi.fn(),
  exists: vi.fn(),
}));

vi.mock("../db/repositories/notes", () => ({
  getAllNotes: vi.fn(),
  createNote: vi.fn(),
  getNoteById: vi.fn(),
  updateNote: vi.fn(),
}));

vi.mock("../db/repositories/projects", () => ({
  getProjectById: vi.fn(),
}));

import { open } from "@tauri-apps/plugin-dialog";
import type { DirEntry } from "@tauri-apps/plugin-fs";
import { readDir, readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import * as notesRepo from "../db/repositories/notes";
import * as projectsRepo from "../db/repositories/projects";
import type { Note } from "../db/types";
import {
  exportNotesToFolder,
  importNotesFromFolder,
  parseFrontmatter,
  sanitizeFilename,
} from "./notesPort";

describe("notesPort", () => {
  describe("sanitizeFilename", () => {
    it("removes invalid filename characters", () => {
      expect(sanitizeFilename("hello/world")).toBe("hello-world");
      expect(sanitizeFilename("test:file")).toBe("test-file");
      expect(sanitizeFilename("a<b>c")).toBe("a-b-c");
    });
    it("trims and limits length", () => {
      expect(sanitizeFilename("  spaces  ")).toBe("spaces");
      const long = "a".repeat(200);
      expect(sanitizeFilename(long).length).toBeLessThanOrEqual(100);
    });
    it("defaults to untitled for empty", () => {
      expect(sanitizeFilename("")).toBe("untitled");
    });
  });

  describe("parseFrontmatter", () => {
    it("parses YAML frontmatter", () => {
      const content = "---\ntitle: My Note\ndate: 2026-07-13\n---\n\nBody text";
      const result = parseFrontmatter(content);
      expect(result.title).toBe("My Note");
      expect(result.body).toBe("\nBody text");
      expect(result.ariaId).toBeNull();
    });
    it("parses CRLF frontmatter and extracts aria-id", () => {
      const content =
        "---\r\ntitle: Windows Note\r\naria-id: 7\r\n---\r\n\r\nBody";
      const result = parseFrontmatter(content);
      expect(result).toEqual({
        title: "Windows Note",
        body: "\r\nBody",
        ariaId: 7,
        ariaProjectId: undefined,
      });
    });
    it("returns full content as body when no frontmatter", () => {
      const content = "Just plain text";
      const result = parseFrontmatter(content);
      expect(result.title).toBe("");
      expect(result.body).toBe("Just plain text");
      expect(result.ariaId).toBeNull();
    });
  });

  describe("exportNotesToFolder", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("writes unique filenames for duplicate titles", async () => {
      vi.mocked(open).mockResolvedValue("/export");
      vi.mocked(notesRepo.getAllNotes).mockResolvedValue([
        {
          id: 1,
          title: "Same",
          content_markdown: "a",
          project_id: null,
          created_at: "",
          updated_at: "",
        },
        {
          id: 2,
          title: "Same",
          content_markdown: "b",
          project_id: null,
          created_at: "",
          updated_at: "",
        },
      ] as Note[]);

      const count = await exportNotesToFolder();

      expect(count).toBe(2);
      expect(writeTextFile).toHaveBeenCalledWith(
        "/export/Same.md",
        expect.any(String),
      );
      expect(writeTextFile).toHaveBeenCalledWith(
        "/export/Same-2.md",
        expect.any(String),
      );
    });
  });

  describe("importNotesFromFolder", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("updates existing note when aria-id matches", async () => {
      vi.mocked(open).mockResolvedValue("/import");
      vi.mocked(readDir).mockResolvedValue([
        { isFile: true, name: "note.md" },
      ] as unknown as DirEntry[]);
      vi.mocked(readTextFile).mockResolvedValue(
        "---\ntitle: Updated\naria-id: 7\n---\n\nNew body",
      );
      vi.mocked(notesRepo.getNoteById).mockResolvedValue({ id: 7 } as Note);

      const count = await importNotesFromFolder();

      expect(notesRepo.updateNote).toHaveBeenCalledWith(7, {
        title: "Updated",
        content_markdown: "\nNew body",
      });
      expect(notesRepo.createNote).not.toHaveBeenCalled();
      expect(count).toBe(1);
    });

    it("creates new note when aria-id is absent", async () => {
      vi.mocked(open).mockResolvedValue("/import");
      vi.mocked(readDir).mockResolvedValue([
        { isFile: true, name: "note.md" },
      ] as unknown as DirEntry[]);
      vi.mocked(readTextFile).mockResolvedValue(
        "---\ntitle: Fresh\n---\n\nBrand new body",
      );
      vi.mocked(notesRepo.getNoteById).mockResolvedValue(null);

      const count = await importNotesFromFolder();

      expect(notesRepo.createNote).toHaveBeenCalledWith({
        title: "Fresh",
        content_markdown: "\nBrand new body",
        project_id: null,
      });
      expect(count).toBe(1);
    });

    it("parses a numeric and null aria-project-id", () => {
      expect(
        parseFrontmatter(
          "---\ntitle: Linked\naria-id: 7\naria-project-id: 9\n---\nBody",
        ),
      ).toMatchObject({ ariaProjectId: 9 });
      expect(
        parseFrontmatter(
          "---\ntitle: Loose\naria-id: 8\naria-project-id: null\n---\nBody",
        ),
      ).toMatchObject({ ariaProjectId: null });
    });

    it("distinguishes old frontmatter with no project field", () => {
      expect(
        parseFrontmatter("---\ntitle: Old\naria-id: 7\n---\nBody")
          .ariaProjectId,
      ).toBeUndefined();
    });

    it("exports aria-project-id for linked and unlinked notes", async () => {
      vi.mocked(open).mockResolvedValue("/export");
      vi.mocked(notesRepo.getAllNotes).mockResolvedValue([
        {
          id: 1,
          title: "Linked",
          content_markdown: "A",
          project_id: 9,
          created_at: "",
          updated_at: "",
        },
        {
          id: 2,
          title: "Loose",
          content_markdown: "B",
          project_id: null,
          created_at: "",
          updated_at: "",
        },
      ]);

      await exportNotesToFolder();

      expect(writeTextFile).toHaveBeenCalledWith(
        "/export/Linked.md",
        expect.stringContaining("aria-project-id: 9"),
      );
      expect(writeTextFile).toHaveBeenCalledWith(
        "/export/Loose.md",
        expect.stringContaining("aria-project-id: null"),
      );
    });

    it("restores a valid project link during import", async () => {
      vi.mocked(open).mockResolvedValue("/import");
      vi.mocked(readDir).mockResolvedValue([
        { isFile: true, name: "note.md" },
      ] as never);
      vi.mocked(readTextFile).mockResolvedValue(
        "---\ntitle: Linked\naria-id: 7\naria-project-id: 9\n---\nBody",
      );
      vi.mocked(notesRepo.getNoteById).mockResolvedValue({
        id: 7,
        title: "Linked",
        content_markdown: "Old body",
        project_id: null,
        created_at: "2026-07-15T00:00:00Z",
        updated_at: "2026-07-15T00:00:00Z",
      });
      vi.mocked(projectsRepo.getProjectById).mockResolvedValue({
        id: 9,
        name: "Aria polish",
        description: "",
        goal_id: null,
        created_at: "2026-07-15T00:00:00Z",
      });

      await importNotesFromFolder();

      expect(notesRepo.updateNote).toHaveBeenCalledWith(7, {
        title: "Linked",
        content_markdown: "Body",
        project_id: 9,
      });
    });

    it("clears a missing project instead of creating a broken foreign key", async () => {
      vi.mocked(open).mockResolvedValue("/import");
      vi.mocked(readDir).mockResolvedValue([
        { isFile: true, name: "note.md" },
      ] as never);
      vi.mocked(readTextFile).mockResolvedValue(
        "---\ntitle: Missing\naria-id: 7\naria-project-id: 999\n---\nBody",
      );
      vi.mocked(notesRepo.getNoteById).mockResolvedValue({
        id: 7,
        title: "Missing",
        content_markdown: "Old body",
        project_id: 9,
        created_at: "2026-07-15T00:00:00Z",
        updated_at: "2026-07-15T00:00:00Z",
      });
      vi.mocked(projectsRepo.getProjectById).mockResolvedValue(null);

      await importNotesFromFolder();

      expect(notesRepo.updateNote).toHaveBeenCalledWith(7, {
        title: "Missing",
        content_markdown: "Body",
        project_id: null,
      });
    });
  });
});
