import {
  addLocalDays,
  formatLocalDateKey,
  localDateBoundsToUtcIso,
} from "../../lib/dateTime";
import { getNextOccurrence, parseRecurrenceRule } from "../../lib/recurrence";
import { getDb, withTransaction } from "../index";
import type { DatabaseClient } from "../index";
import type { Task, TaskInput, TaskPatch } from "../types";

export interface TaskCompletionOptions {
  kanbanStatus?: string;
}

export async function createTask(input: TaskInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
    [
      input.title,
      input.notes,
      input.due_date,
      input.due_time,
      input.project_id,
      input.goal_id,
      input.reminder_at,
      input.recurrence_rule,
      input.tags,
    ],
  );
  return (result as unknown as { lastInsertId: number }).lastInsertId;
}

export async function getTaskById(id: number): Promise<Task | null> {
  const db = await getDb();
  const rows = await db.select<Task[]>("SELECT * FROM tasks WHERE id = $1", [
    id,
  ]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks ORDER BY sort_order, created_at DESC",
  );
}

export async function getTodaysTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = formatLocalDateKey();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date = $1 AND completed = 0 ORDER BY sort_order",
    [today],
  );
}

export async function getTomorrowsTasks(): Promise<Task[]> {
  const db = await getDb();
  const tomorrow = formatLocalDateKey(addLocalDays(new Date(), 1));
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date = $1 AND completed = 0 ORDER BY sort_order",
    [tomorrow],
  );
}

export async function getOverdueTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = formatLocalDateKey();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date < $1 AND completed = 0 ORDER BY due_date",
    [today],
  );
}

export async function getUpcomingTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = formatLocalDateKey();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date > $1 AND completed = 0 ORDER BY due_date",
    [today],
  );
}

export async function getSomedayTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date IS NULL AND completed = 0 ORDER BY sort_order",
  );
}

export async function getCompletedTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE completed = 1 ORDER BY completed_at DESC",
  );
}

export async function updateTask(id: number, patch: TaskPatch): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.title !== undefined) {
    sets.push(`title = $${values.length + 2}`);
    values.push(patch.title);
  }
  if (patch.notes !== undefined) {
    sets.push(`notes = $${values.length + 2}`);
    values.push(patch.notes);
  }
  if (patch.due_date !== undefined) {
    sets.push(`due_date = $${values.length + 2}`);
    values.push(patch.due_date);
  }
  if (patch.due_time !== undefined) {
    sets.push(`due_time = $${values.length + 2}`);
    values.push(patch.due_time);
  }
  if (patch.project_id !== undefined) {
    sets.push(`project_id = $${values.length + 2}`);
    values.push(patch.project_id);
  }
  if (patch.goal_id !== undefined) {
    sets.push(`goal_id = $${values.length + 2}`);
    values.push(patch.goal_id);
  }
  if (patch.reminder_at !== undefined) {
    sets.push(`reminder_at = $${values.length + 2}`);
    values.push(patch.reminder_at);
  }
  if (patch.recurrence_rule !== undefined) {
    sets.push(`recurrence_rule = $${values.length + 2}`);
    values.push(patch.recurrence_rule);
  }
  if (patch.tags !== undefined) {
    sets.push(`tags = $${values.length + 2}`);
    values.push(patch.tags);
  }
  if (patch.sort_order !== undefined) {
    sets.push(`sort_order = $${values.length + 2}`);
    values.push(patch.sort_order);
  }
  if (patch.kanban_status !== undefined) {
    sets.push(`kanban_status = $${values.length + 2}`);
    values.push(patch.kanban_status);
  }
  if (sets.length)
    await (await getDb()).execute(
      `UPDATE tasks SET ${sets.join(", ")} WHERE id = $1`,
      [id, ...values],
    );
}

async function insertNextOccurrence(
  database: DatabaseClient,
  source: Task,
  dueDate: string,
) {
  await database.execute(
    `INSERT OR IGNORE INTO tasks
      (title, notes, due_date, due_time, project_id, goal_id, reminder_at,
       recurrence_rule, tags, recurrence_source_task_id)
     VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, $9)`,
    [
      source.title,
      source.notes,
      dueDate,
      source.due_time,
      source.project_id,
      source.goal_id,
      source.recurrence_rule,
      source.tags,
      source.id,
    ],
  );
}

export async function completeTask(
  id: number,
  options: TaskCompletionOptions = {},
): Promise<void> {
  await withTransaction(async (database) => {
    const rows = await database.select<Task[]>(
      "SELECT * FROM tasks WHERE id = $1",
      [id],
    );
    const source = rows[0];
    if (!source || source.completed === 1) return;

    if (options.kanbanStatus === undefined) {
      await database.execute(
        "UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1",
        [id],
      );
    } else {
      await database.execute(
        "UPDATE tasks SET completed = 1, completed_at = datetime('now'), kanban_status = $2 WHERE id = $1",
        [id, options.kanbanStatus],
      );
    }
    const rule = parseRecurrenceRule(source.recurrence_rule);
    const nextDate = source.due_date
      ? getNextOccurrence(rule, source.due_date)
      : null;
    if (nextDate) await insertNextOccurrence(database, source, nextDate);
  });
}

export async function uncompleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET completed = 0, completed_at = NULL WHERE id = $1",
    [id],
  );
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
}

export async function getTasksByProject(projectId: number): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE project_id = $1 ORDER BY sort_order",
    [projectId],
  );
}

export async function getTasksByGoal(goalId: number): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE goal_id = $1 ORDER BY sort_order",
    [goalId],
  );
}

export async function getAllTags(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ tags: string }[]>(
    "SELECT DISTINCT tags FROM tasks WHERE tags != '[]'",
  );
  const allTags = new Set<string>();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.tags);
      if (Array.isArray(parsed)) {
        for (const t of parsed) allTags.add(t);
      }
    } catch {
      /* skip malformed */
    }
  }
  return Array.from(allTags).sort();
}

export async function getDueReminders(limit = 50): Promise<Task[]> {
  const db = await getDb();
  const now = new Date().toISOString();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE reminder_at <= $1 AND reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL ORDER BY reminder_at LIMIT $2",
    [now, limit],
  );
}

export async function getDueReminderPreview(
  limit: number,
  date?: string,
): Promise<Pick<Task, "id" | "title" | "reminder_at">[]> {
  const db = await getDb();
  const now = new Date().toISOString();
  if (!date) {
    return db.select<Pick<Task, "id" | "title" | "reminder_at">[]>(
      "SELECT id, title, reminder_at FROM tasks WHERE reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL AND reminder_at > $1 ORDER BY reminder_at LIMIT $2",
      [now, limit],
    );
  }
  const { timeMin, timeMax } = localDateBoundsToUtcIso(date);
  return db.select<Pick<Task, "id" | "title" | "reminder_at">[]>(
    "SELECT id, title, reminder_at FROM tasks WHERE reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL AND reminder_at > $1 AND reminder_at >= $2 AND reminder_at < $3 ORDER BY reminder_at LIMIT $4",
    [now, timeMin, timeMax, limit],
  );
}

export async function getDueReminderCount(date?: string): Promise<number> {
  const db = await getDb();
  const now = new Date().toISOString();
  if (!date) {
    const rows = await db.select<{ count: number }[]>(
      "SELECT COUNT(*) as count FROM tasks WHERE reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL AND reminder_at > $1",
      [now],
    );
    return rows[0].count;
  }
  const { timeMin, timeMax } = localDateBoundsToUtcIso(date);
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM tasks WHERE reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL AND reminder_at > $1 AND reminder_at >= $2 AND reminder_at < $3",
    [now, timeMin, timeMax],
  );
  return rows[0].count;
}

export async function claimDueReminder(
  id: number,
  nowIso: string,
): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute(
    "UPDATE tasks SET reminder_sent = 1 WHERE id = $1 AND reminder_sent = 0 AND completed = 0 AND reminder_at <= $2",
    [id, nowIso],
  );
  return Number((result as { rowsAffected?: number }).rowsAffected ?? 0) === 1;
}

export async function resetReminderClaim(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE tasks SET reminder_sent = 0 WHERE id = $1 AND reminder_sent = 1",
    [id],
  );
}

export async function markReminderSent(id: number): Promise<void> {
  await withTransaction((db) =>
    db
      .execute("UPDATE tasks SET reminder_sent = 1 WHERE id = $1", [id])
      .then(() => undefined),
  );
}

export async function normalizeLegacyReminderTimestamps(): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ id: number; reminder_at: string }[]>(
    "SELECT id, reminder_at FROM tasks WHERE reminder_at IS NOT NULL",
  );
  for (const row of rows) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(row.reminder_at)) {
      const normalized = new Date(row.reminder_at).toISOString();
      await db.execute("UPDATE tasks SET reminder_at = $1 WHERE id = $2", [
        normalized,
        row.id,
      ]);
    }
  }
}

export async function updateKanbanStatus(
  id: number,
  status: string,
): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET kanban_status = $1 WHERE id = $2", [
    status,
    id,
  ]);
}

export async function updateSortOrder(
  id: number,
  order: number,
): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET sort_order = $1 WHERE id = $2", [
    order,
    id,
  ]);
}

export async function updateTaskOrder(taskIds: number[]): Promise<void> {
  if (taskIds.length === 0) return;

  const cases = taskIds
    .map((_, index) => `WHEN $${index * 2 + 1} THEN $${index * 2 + 2}`)
    .join(" ");
  const ids = taskIds.map((_, index) => `$${index * 2 + 1}`).join(", ");
  const parameters = taskIds.flatMap((id, index) => [id, index]);
  const db = await getDb();
  await db.execute(
    `UPDATE tasks SET sort_order = CASE id ${cases} ELSE sort_order END WHERE id IN (${ids})`,
    parameters,
  );
}
