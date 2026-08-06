import { getDb } from "../index";
import type { CheckIn, CheckInInput } from "../types";

export async function createCheckIn(input: CheckInInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO check_ins (type, date, content_markdown) VALUES ($1, $2, $3)",
    [input.type, input.date, input.content_markdown],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getCheckInsByType(type: string): Promise<CheckIn[]> {
  const db = await getDb();
  return db.select<CheckIn[]>(
    "SELECT * FROM check_ins WHERE type = $1 ORDER BY date DESC",
    [type],
  );
}

export async function getAllCheckIns(): Promise<CheckIn[]> {
  const db = await getDb();
  return db.select<CheckIn[]>(
    "SELECT * FROM check_ins ORDER BY date DESC, created_at DESC",
  );
}

export async function deleteCheckIn(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM check_ins WHERE id = $1", [id]);
}
