import { getDb } from "../index";
import type { CheckpointGoal, CheckpointGoalInput } from "../types";

export async function createCheckpoint(
  input: CheckpointGoalInput,
): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO checkpoint_goals (big_goal_id, title, description, sort_order) VALUES ($1, $2, $3, $4)",
    [input.big_goal_id, input.title, input.description, input.sort_order ?? 0],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getCheckpointById(
  id: number,
): Promise<CheckpointGoal | null> {
  const db = await getDb();
  const rows = await db.select<CheckpointGoal[]>(
    "SELECT * FROM checkpoint_goals WHERE id = $1",
    [id],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getCheckpointsByBigGoal(
  bigGoalId: number,
): Promise<CheckpointGoal[]> {
  const db = await getDb();
  return db.select<CheckpointGoal[]>(
    "SELECT * FROM checkpoint_goals WHERE big_goal_id = $1 ORDER BY sort_order, created_at",
    [bigGoalId],
  );
}

export async function markCheckpointComplete(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE checkpoint_goals SET completed = 1, completed_at = datetime('now') WHERE id = $1",
    [id],
  );
}

export async function markCheckpointIncomplete(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE checkpoint_goals SET completed = 0, completed_at = NULL WHERE id = $1",
    [id],
  );
}

export async function deleteCheckpoint(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM checkpoint_goals WHERE id = $1", [id]);
}

export async function getNextIncompleteCheckpoint(
  bigGoalId: number,
): Promise<CheckpointGoal | null> {
  const db = await getDb();
  const rows = await db.select<CheckpointGoal[]>(
    "SELECT * FROM checkpoint_goals WHERE big_goal_id = $1 AND completed = 0 ORDER BY sort_order LIMIT 1",
    [bigGoalId],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function updateCheckpoint(
  id: number,
  patch: { title: string; big_goal_id: number },
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE checkpoint_goals SET title = $1, big_goal_id = $2 WHERE id = $3",
    [patch.title, patch.big_goal_id, id],
  );
}

export async function reorderCheckpoints(ids: number[]): Promise<void> {
  const db = await getDb();
  for (const [sortOrder, id] of ids.entries()) {
    await db.execute(
      "UPDATE checkpoint_goals SET sort_order = $1 WHERE id = $2",
      [sortOrder, id],
    );
  }
}
