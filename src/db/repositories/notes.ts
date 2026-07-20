import { getDb } from "../index";
import type { Note, NoteInput, NoteListRow, NoteUpdate } from "../types";

export async function createNote(input: NoteInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO notes (title, content_markdown, project_id) VALUES ($1, $2, $3)",
    [input.title, input.content_markdown, input.project_id ?? null],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getNoteById(id: number): Promise<Note | null> {
  const db = await getDb();
  const rows = await db.select<Note[]>("SELECT * FROM notes WHERE id = $1", [
    id,
  ]);
  return rows[0] ?? null;
}

export async function getAllNotes(): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>("SELECT * FROM notes ORDER BY updated_at DESC");
}

export async function getNoteList(
  limit = 100,
  offset = 0,
): Promise<NoteListRow[]> {
  const db = await getDb();
  return db.select<NoteListRow[]>(
    "SELECT id, title, project_id, updated_at, substr(content_markdown, 1, 240) AS preview FROM notes ORDER BY updated_at DESC, id DESC LIMIT $1 OFFSET $2",
    [Math.min(Math.max(limit, 1), 100), Math.max(offset, 0)],
  );
}

export async function getRecentNotes(limit = 3): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes ORDER BY updated_at DESC LIMIT $1",
    [limit],
  );
}

export async function getNotesByProject(projectId: number): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes WHERE project_id = $1 ORDER BY updated_at DESC",
    [projectId],
  );
}

export async function updateNote(
  id: number,
  fields: NoteUpdate,
): Promise<void> {
  const db = await getDb();
  const entries = Object.entries(fields);
  if (entries.length === 0) return;
  const setClause = entries
    .map(([key], index) => `${key} = $${index + 2}`)
    .join(", ");
  await db.execute(
    `UPDATE notes SET ${setClause}, updated_at = datetime('now') WHERE id = $1`,
    [id, ...entries.map(([, value]) => value)],
  );
}

export async function deleteNote(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM notes WHERE id = $1", [id]);
}

export async function searchNotes(query: string): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes WHERE title LIKE $1 OR content_markdown LIKE $1 ORDER BY updated_at DESC",
    [`%${query}%`],
  );
}
