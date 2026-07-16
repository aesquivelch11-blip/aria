import { getDb } from "../index";
import type { BigGoal, BigGoalInput } from "../types";

export async function createBigGoal(input: BigGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO big_goals (mission_id, title, description, who_does_this_serve) VALUES ($1, $2, $3, $4)",
    [input.mission_id, input.title, input.description, input.who_does_this_serve]
  );
  return (result as any).lastInsertId;
}

export async function getBigGoalById(id: number): Promise<BigGoal | null> {
  const db = await getDb();
  const rows = await db.select<BigGoal[]>("SELECT * FROM big_goals WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getBigGoalsByMission(missionId: number): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>("SELECT * FROM big_goals WHERE mission_id = $1 ORDER BY created_at DESC", [missionId]);
}

export async function getAllBigGoals(): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>("SELECT * FROM big_goals ORDER BY created_at DESC");
}

export async function updateBigGoal(id: number, fields: Partial<BigGoal>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE big_goals SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteBigGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM big_goals WHERE id = $1", [id]);
}
