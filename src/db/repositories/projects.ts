import { getDb } from "../index";
import type { Project, ProjectInput, ProjectPatch } from "../types";

export async function createProject(input: ProjectInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO projects (name, description, goal_id) VALUES ($1, $2, $3)",
    [input.name, input.description, input.goal_id],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getProjectById(id: number): Promise<Project | null> {
  const db = await getDb();
  const rows = await db.select<Project[]>(
    "SELECT * FROM projects WHERE id = $1",
    [id],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.select<Project[]>(
    "SELECT * FROM projects ORDER BY created_at DESC",
  );
}

export async function updateProject(
  id: number,
  patch: ProjectPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.name !== undefined) {
    sets.push(`name = $${values.length + 2}`);
    values.push(patch.name);
  }
  if (patch.description !== undefined) {
    sets.push(`description = $${values.length + 2}`);
    values.push(patch.description);
  }
  if (patch.goal_id !== undefined) {
    sets.push(`goal_id = $${values.length + 2}`);
    values.push(patch.goal_id);
  }
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE projects SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM projects WHERE id = $1", [id]);
}

export async function getProjectsWithTaskCount(): Promise<
  (Project & { task_count: number; completed_task_count: number })[]
> {
  const db = await getDb();
  return db.select<
    (Project & { task_count: number; completed_task_count: number })[]
  >(
    `SELECT p.*, COUNT(t.id) as task_count,
            COALESCE(SUM(t.completed), 0) as completed_task_count
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id GROUP BY p.id ORDER BY p.created_at DESC`,
  );
}
