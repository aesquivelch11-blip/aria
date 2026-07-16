import { getDb } from "../index";
import type { Mission, MissionInput } from "../types";

export async function createMission(input: MissionInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO missions (title, description, category) VALUES ($1, $2, $3)",
    [input.title, input.description, input.category]
  );
  return (result as any).lastInsertId;
}

export async function getAllMissions(): Promise<Mission[]> {
  const db = await getDb();
  return db.select<Mission[]>("SELECT * FROM missions ORDER BY created_at DESC");
}

export async function updateMission(id: number, fields: Partial<Mission>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE missions SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteMission(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM missions WHERE id = $1", [id]);
}

export async function getMissionsWithGoalCount(): Promise<(Mission & { goal_count: number })[]> {
  const db = await getDb();
  return db.select<(Mission & { goal_count: number })[]>(
    `SELECT m.*, COUNT(bg.id) as goal_count FROM missions m
     LEFT JOIN big_goals bg ON bg.mission_id = m.id GROUP BY m.id ORDER BY m.created_at DESC`
  );
}
