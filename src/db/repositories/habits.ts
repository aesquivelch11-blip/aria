import { getDb } from "../index";
import type {
  Habit,
  HabitInput,
  HabitLog,
  HabitPatch,
} from "../types";

export async function createHabit(input: HabitInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO habits (title, description, schedule_type, schedule_config, active, paused_until) VALUES ($1, $2, $3, $4, $5, $6)",
    [
      input.title,
      input.description ?? null,
      input.schedule_type,
      input.schedule_config,
      input.active ?? 1,
      input.paused_until ?? null,
    ],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getHabit(id: number): Promise<Habit | null> {
  const db = await getDb();
  const rows = await db.select<Habit[]>("SELECT * FROM habits WHERE id = $1", [
    id,
  ]);
  return rows.length > 0 ? rows[0] : null;
}

export async function listActiveHabits(): Promise<Habit[]> {
  const db = await getDb();
  return db.select<Habit[]>(
    "SELECT * FROM habits WHERE active = 1 ORDER BY created_at",
  );
}

export async function updateHabit(
  id: number,
  patch: HabitPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (col: string, val: unknown) => {
    sets.push(`${col} = $${values.length + 2}`);
    values.push(val);
  };
  if (patch.title !== undefined) add("title", patch.title);
  if (patch.description !== undefined) add("description", patch.description);
  if (patch.schedule_type !== undefined)
    add("schedule_type", patch.schedule_type);
  if (patch.schedule_config !== undefined)
    add("schedule_config", patch.schedule_config);
  if (patch.active !== undefined) add("active", patch.active);
  if (patch.paused_until !== undefined) add("paused_until", patch.paused_until);
  if (sets.length === 0) return;
  await (await getDb()).execute(
    `UPDATE habits SET ${sets.join(", ")} WHERE id = $1`,
    [id, ...values],
  );
}

export async function deleteHabit(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE habits SET active = 0 WHERE id = $1", [id]);
}

export async function logHabitDone(
  habitId: number,
  logDate: string,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO habit_logs (habit_id, log_date, done) VALUES ($1, $2, 1) ON CONFLICT(habit_id, log_date) DO UPDATE SET done = 1",
    [habitId, logDate],
  );
}

export async function clearHabitLog(
  habitId: number,
  logDate: string,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE habit_logs SET done = 0 WHERE habit_id = $1 AND log_date = $2",
    [habitId, logDate],
  );
}

export async function getLogs(
  habitId: number,
  from: string,
  to: string,
): Promise<HabitLog[]> {
  const db = await getDb();
  return db.select<HabitLog[]>(
    "SELECT * FROM habit_logs WHERE habit_id = $1 AND log_date BETWEEN $2 AND $3 ORDER BY log_date",
    [habitId, from, to],
  );
}

export async function getActiveHabitLogs(
  from: string,
  to: string,
): Promise<HabitLog[]> {
  return (await getDb()).select<HabitLog[]>(
    `SELECT habit_logs.*
     FROM habit_logs
     INNER JOIN habits ON habits.id = habit_logs.habit_id
     WHERE habits.active = 1
       AND habit_logs.log_date BETWEEN $1 AND $2
     ORDER BY habit_logs.habit_id, habit_logs.log_date`,
    [from, to],
  );
}

export async function addSkipDate(habitId: number, skipDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT OR IGNORE INTO habit_skips (habit_id, skip_date) VALUES ($1, $2)",
    [habitId, skipDate],
  );
}

export async function removeSkipDate(habitId: number, skipDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "DELETE FROM habit_skips WHERE habit_id = $1 AND skip_date = $2",
    [habitId, skipDate],
  );
}

export async function getSkipDates(habitId: number): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ skip_date: string }[]>(
    "SELECT skip_date FROM habit_skips WHERE habit_id = $1 ORDER BY skip_date",
    [habitId],
  );
  return rows.map((r) => r.skip_date);
}

export async function getSkipDatesForHabits(
  habitIds: number[],
): Promise<Map<number, Set<string>>> {
  if (habitIds.length === 0) return new Map();
  const db = await getDb();
  const placeholders = habitIds.map((_, i) => `$${i + 1}`).join(", ");
  const rows = await db.select<{ habit_id: number; skip_date: string }[]>(
    `SELECT habit_id, skip_date FROM habit_skips WHERE habit_id IN (${placeholders}) ORDER BY habit_id, skip_date`,
    habitIds,
  );
  const result = new Map<number, Set<string>>();
  for (const row of rows) {
    const dates = result.get(row.habit_id) ?? new Set<string>();
    dates.add(row.skip_date);
    result.set(row.habit_id, dates);
  }
  return result;
}
