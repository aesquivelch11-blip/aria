import { getDb } from "../index";
import type { Project, ProjectInput } from "../types";

export async function createProject(input: ProjectInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO projects (name, description, goal_id) VALUES ($1, $2, $3)",
    [input.name, input.description, input.goal_id]
  );
  return (result as any).lastInsertId;
}

export async function getProjectById(id: number): Promise<Project | null> {
  const db = await getDb();
  const rows = await db.select<Project[]>("SELECT * FROM projects WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.select<Project[]>("SELECT * FROM projects ORDER BY created_at DESC");
}

export async function updateProject(id: number, fields: Partial<Project>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE projects SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM projects WHERE id = $1", [id]);
}

export async function getProjectsWithTaskCount(): Promise<(Project & { task_count: number; completed_task_count: number })[]> {
  const db = await getDb();
  return db.select<(Project & { task_count: number; completed_task_count: number })[]>(
    `SELECT p.*, COUNT(t.id) as task_count,
            COALESCE(SUM(t.completed), 0) as completed_task_count
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id GROUP BY p.id ORDER BY p.created_at DESC`
  );
}
