import { open } from "@tauri-apps/plugin-dialog";
import {
  exists,
  mkdir,
  readDir,
  readTextFile,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import {
  createNote,
  getAllNotes,
  getNoteById,
  updateNote,
} from "../db/repositories/notes";
import { getProjectById } from "../db/repositories/projects";
import type { NoteUpdate } from "../db/types";

export interface ParsedNoteFrontmatter {
  title: string;
  body: string;
  ariaId: number | null;
  ariaProjectId: number | null | undefined;
}

export function sanitizeFilename(name: string): string {
  let cleaned = name.replace(/[<>:"/\\|?*]/g, "-").trim();
  if (cleaned.length > 100) cleaned = cleaned.slice(0, 100);
  if (!cleaned) cleaned = "untitled";
  return cleaned;
}

export function parseFrontmatter(content: string): ParsedNoteFrontmatter {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      title: "",
      body: content,
      ariaId: null,
      ariaProjectId: undefined,
    };
  }
  const title = match[1].match(/^title:\s*(.+)$/m)?.[1].trim() ?? "";
  const rawId = match[1].match(/^aria-id:\s*(\d+)$/m)?.[1];
  const projectMatch = match[1].match(/^aria-project-id:\s*(\d+|null)$/m)?.[1];
  return {
    title,
    body: match[2],
    ariaId: rawId ? Number(rawId) : null,
    ariaProjectId:
      projectMatch === undefined
        ? undefined
        : projectMatch === "null"
          ? null
          : Number(projectMatch),
  };
}

export async function exportNotesToFolder(): Promise<number> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || typeof selected !== "string") return 0;

  const notes = await getAllNotes();
  let count = 0;
  const used = new Set<string>();
  for (const note of notes) {
    const base = sanitizeFilename(note.title || `note-${note.id}`);
    const filename = used.has(`${base}.md`)
      ? `${base}-${note.id}.md`
      : `${base}.md`;
    used.add(filename);
    const content = `---
title: ${note.title || "Untitled"}
aria-id: ${note.id}
aria-project-id: ${note.project_id ?? "null"}
created: ${note.created_at}
updated: ${note.updated_at}
---

${note.content_markdown}`;
    await writeTextFile(`${selected}/${filename}`, content);
    count++;
  }
  return count;
}

export async function importNotesFromFolder(): Promise<number> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || typeof selected !== "string") return 0;

  let count = 0;
  const entries = await readDir(selected);
  for (const entry of entries) {
    if (entry.isFile && entry.name?.endsWith(".md")) {
      const content = await readTextFile(`${selected}/${entry.name}`);
      const parsed = parseFrontmatter(content);
      const title = parsed.title || entry.name.replace(/\.md$/, "");
      const existing =
        parsed.ariaId !== null ? await getNoteById(parsed.ariaId) : null;
      let resolvedProjectId: number | null | undefined = parsed.ariaProjectId;
      if (typeof resolvedProjectId === "number") {
        resolvedProjectId = (await getProjectById(resolvedProjectId))
          ? resolvedProjectId
          : null;
      }

      if (existing) {
        const fields: NoteUpdate = {
          title,
          content_markdown: parsed.body,
        };
        if (resolvedProjectId !== undefined) {
          fields.project_id = resolvedProjectId;
        }
        await updateNote(existing.id, fields);
      } else {
        await createNote({
          title,
          content_markdown: parsed.body,
          project_id: resolvedProjectId ?? null,
        });
      }
      count++;
    }
  }
  return count;
}
