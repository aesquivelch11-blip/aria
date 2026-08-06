import { getDb } from "../index";
import type { Mission, MissionInput, MissionPatch } from "../types";

export async function createMission(input: MissionInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO missions (title, description, category) VALUES ($1, $2, $3)",
    [input.title, input.description, input.category],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getAllMissions(): Promise<Mission[]> {
  const db = await getDb();
  return db.select<Mission[]>(
    "SELECT * FROM missions ORDER BY created_at DESC",
  );
}

export async function updateMission(
  id: number,
  patch: MissionPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.title !== undefined) {
    sets.push(`title = $${values.length + 2}`);
    values.push(patch.title);
  }
  if (patch.description !== undefined) {
    sets.push(`description = $${values.length + 2}`);
    values.push(patch.description);
  }
  if (patch.category !== undefined) {
    sets.push(`category = $${values.length + 2}`);
    values.push(patch.category);
  }
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE missions SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}

export async function deleteMission(id: number): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM big_goals WHERE mission_id = $1",
    [id],
  );
  if (rows[0].count > 0) {
    throw new Error("Cannot delete mission with existing goals.");
  }
  await db.execute("DELETE FROM missions WHERE id = $1", [id]);
}

export async function getMissionsWithGoalCount(): Promise<
  (Mission & { goal_count: number })[]
> {
  const db = await getDb();
  return db.select<(Mission & { goal_count: number })[]>(
    `SELECT m.*, COUNT(bg.id) as goal_count FROM missions m
     LEFT JOIN big_goals bg ON bg.mission_id = m.id GROUP BY m.id ORDER BY m.created_at DESC`,
  );
}
