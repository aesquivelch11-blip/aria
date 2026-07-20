import { getDb } from "../index";
import type { BigGoal, BigGoalInput, BigGoalPatch } from "../types";

export interface GoalScreenRow extends BigGoal {
  checkpoint_count: number;
  anti_goal_count: number;
  next_checkpoint_title: string | null;
}

export async function getGoalScreenRows(
  missionId: number,
): Promise<GoalScreenRow[]> {
  const db = await getDb();
  return db.select<GoalScreenRow[]>(
    `
    SELECT bg.*, COUNT(DISTINCT cg.id) AS checkpoint_count,
      COUNT(DISTINCT ag.id) AS anti_goal_count,
      (SELECT title FROM checkpoint_goals next
       WHERE next.big_goal_id = bg.id AND next.completed = 0
       ORDER BY next.target_date IS NULL, next.target_date, next.created_at LIMIT 1) AS next_checkpoint_title
    FROM big_goals bg
    LEFT JOIN checkpoint_goals cg ON cg.big_goal_id = bg.id
    LEFT JOIN anti_goals ag ON ag.big_goal_id = bg.id
    WHERE bg.mission_id = $1 GROUP BY bg.id ORDER BY bg.created_at DESC`,
    [missionId],
  );
}

export async function createBigGoal(input: BigGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO big_goals (mission_id, title, description, who_does_this_serve) VALUES ($1, $2, $3, $4)",
    [
      input.mission_id,
      input.title,
      input.description,
      input.who_does_this_serve,
    ],
  );
  return (result as any).lastInsertId;
}

export async function getBigGoalById(id: number): Promise<BigGoal | null> {
  const db = await getDb();
  const rows = await db.select<BigGoal[]>(
    "SELECT * FROM big_goals WHERE id = $1",
    [id],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getBigGoalsByMission(
  missionId: number,
): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>(
    "SELECT * FROM big_goals WHERE mission_id = $1 ORDER BY created_at DESC",
    [missionId],
  );
}

export async function getAllBigGoals(): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>(
    "SELECT * FROM big_goals ORDER BY created_at DESC",
  );
}

export async function updateBigGoal(
  id: number,
  patch: BigGoalPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.mission_id !== undefined) {
    sets.push(`mission_id = $${values.length + 2}`);
    values.push(patch.mission_id);
  }
  if (patch.title !== undefined) {
    sets.push(`title = $${values.length + 2}`);
    values.push(patch.title);
  }
  if (patch.description !== undefined) {
    sets.push(`description = $${values.length + 2}`);
    values.push(patch.description);
  }
  if (patch.who_does_this_serve !== undefined) {
    sets.push(`who_does_this_serve = $${values.length + 2}`);
    values.push(patch.who_does_this_serve);
  }
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE big_goals SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}

export async function deleteBigGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM big_goals WHERE id = $1", [id]);
}
