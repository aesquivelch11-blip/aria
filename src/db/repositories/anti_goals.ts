import { getDb } from "../index";
import type { AntiGoal, AntiGoalInput } from "../types";

export async function createAntiGoal(input: AntiGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO anti_goals (big_goal_id, title) VALUES ($1, $2)",
    [input.big_goal_id, input.title],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getAntiGoalsByBigGoal(
  bigGoalId: number,
): Promise<AntiGoal[]> {
  const db = await getDb();
  return db.select<AntiGoal[]>(
    "SELECT * FROM anti_goals WHERE big_goal_id = $1 ORDER BY created_at",
    [bigGoalId],
  );
}

export async function deleteAntiGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM anti_goals WHERE id = $1", [id]);
}
