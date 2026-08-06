import { formatLocalDateKey } from "../../lib/dateTime";
import { getDb } from "../index";
import type {
  DailySystem,
  DailySystemInput,
  DailySystemLog,
  DailySystemPatch,
} from "../types";

export interface DailySystemTodayRow extends DailySystem {
  level_hit: "A" | "B" | "C" | null;
}

export async function getDailySystemsWithTodayLevel(
  checkpointId: number,
  date: string,
): Promise<DailySystemTodayRow[]> {
  const db = await getDb();
  return db.select<DailySystemTodayRow[]>(
    `
    SELECT ds.*, dsl.level_hit FROM daily_systems ds
    LEFT JOIN daily_system_logs dsl ON dsl.daily_system_id = ds.id AND dsl.log_date = $2
    WHERE ds.checkpoint_goal_id = $1 AND ds.active = 1 ORDER BY ds.created_at`,
    [checkpointId, date],
  );
}

export async function getActiveDailySystemsWithTodayLevel(
  date: string,
): Promise<DailySystemTodayRow[]> {
  const db = await getDb();
  return db.select<DailySystemTodayRow[]>(
    `SELECT ds.*, dsl.level_hit FROM daily_systems ds
     LEFT JOIN daily_system_logs dsl ON dsl.daily_system_id = ds.id AND dsl.log_date = $1
     JOIN checkpoint_goals cg ON cg.id = ds.checkpoint_goal_id
     WHERE ds.active = 1 AND cg.completed = 0
     ORDER BY ds.created_at`,
    [date],
  );
}

export async function createDailySystem(
  input: DailySystemInput,
): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO daily_systems (checkpoint_goal_id, title, level_a, level_b, level_c) VALUES ($1, $2, $3, $4, $5)",
    [
      input.checkpoint_goal_id,
      input.title,
      input.level_a,
      input.level_b,
      input.level_c,
    ],
  );
  return (result as { lastInsertId: number }).lastInsertId;
}

export async function getDailySystemById(
  id: number,
): Promise<DailySystem | null> {
  const db = await getDb();
  const rows = await db.select<DailySystem[]>(
    "SELECT * FROM daily_systems WHERE id = $1",
    [id],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getDailySystemsByCheckpoint(
  checkpointId: number,
): Promise<DailySystem[]> {
  const db = await getDb();
  return db.select<DailySystem[]>(
    "SELECT * FROM daily_systems WHERE checkpoint_goal_id = $1 AND active = 1 ORDER BY created_at",
    [checkpointId],
  );
}

export async function getActiveDailySystems(): Promise<DailySystem[]> {
  const db = await getDb();
  return db.select<DailySystem[]>(
    `SELECT ds.* FROM daily_systems ds
     WHERE ds.active = 1 ORDER BY ds.created_at`,
  );
}

export async function logDailyLevel(
  systemId: number,
  logDate: string,
  level: "A" | "B" | "C",
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO daily_system_logs (daily_system_id, log_date, level_hit) VALUES ($1, $2, $3) ON CONFLICT(daily_system_id, log_date) DO UPDATE SET level_hit = $3",
    [systemId, logDate, level],
  );
}

export async function clearDailyLevel(
  systemId: number,
  logDate: string,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE daily_system_logs SET level_hit = NULL WHERE daily_system_id = $1 AND log_date = $2",
    [systemId, logDate],
  );
}

export async function getTodayLog(
  systemId: number,
): Promise<DailySystemLog | null> {
  const db = await getDb();
  const today = formatLocalDateKey();
  const rows = await db.select<DailySystemLog[]>(
    "SELECT * FROM daily_system_logs WHERE daily_system_id = $1 AND log_date = $2",
    [systemId, today],
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getLogsForDate(
  logDate: string,
): Promise<DailySystemLog[]> {
  const db = await getDb();
  return db.select<DailySystemLog[]>(
    "SELECT * FROM daily_system_logs WHERE log_date = $1 AND level_hit IS NOT NULL",
    [logDate],
  );
}

export async function getEngagedCountForDate(logDate: string): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM daily_system_logs WHERE log_date = $1 AND level_hit IS NOT NULL",
    [logDate],
  );
  return rows.length > 0 ? rows[0].count : 0;
}

export async function updateDailySystem(
  id: number,
  patch: DailySystemPatch,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.checkpoint_goal_id !== undefined) {
    sets.push(`checkpoint_goal_id = $${values.length + 2}`);
    values.push(patch.checkpoint_goal_id);
  }
  if (patch.title !== undefined) {
    sets.push(`title = $${values.length + 2}`);
    values.push(patch.title);
  }
  if (patch.level_a !== undefined) {
    sets.push(`level_a = $${values.length + 2}`);
    values.push(patch.level_a);
  }
  if (patch.level_b !== undefined) {
    sets.push(`level_b = $${values.length + 2}`);
    values.push(patch.level_b);
  }
  if (patch.level_c !== undefined) {
    sets.push(`level_c = $${values.length + 2}`);
    values.push(patch.level_c);
  }
  if (patch.active !== undefined) {
    sets.push(`active = $${values.length + 2}`);
    values.push(patch.active);
  }
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE daily_systems SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}

export async function retireDailySystem(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE daily_systems SET active = 0 WHERE id = $1", [id]);
}
