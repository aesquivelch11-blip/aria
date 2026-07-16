export const BACKUP_TABLES = {
  _meta: { allowed: ["key", "value"], required: ["key", "value"] },
  missions: { allowed: ["id", "title", "description", "category", "created_at"], required: ["id", "title", "category"] },
  big_goals: { allowed: ["id", "mission_id", "title", "description", "who_does_this_serve", "created_at"], required: ["id", "title"] },
  checkpoint_goals: { allowed: ["id", "big_goal_id", "title", "description", "completed", "completed_at", "sort_order", "created_at"], required: ["id", "big_goal_id", "title"] },
  daily_systems: { allowed: ["id", "checkpoint_goal_id", "title", "level_a", "level_b", "level_c", "active", "created_at"], required: ["id", "checkpoint_goal_id", "title", "level_a", "level_b", "level_c"] },
  daily_system_logs: { allowed: ["id", "daily_system_id", "log_date", "level_hit", "created_at"], required: ["id", "daily_system_id", "log_date"] },
  anti_goals: { allowed: ["id", "big_goal_id", "title", "created_at"], required: ["id", "big_goal_id", "title"] },
  projects: { allowed: ["id", "name", "description", "goal_id", "created_at"], required: ["id", "name"] },
  notes: {
    allowed: ["id", "title", "content_markdown", "project_id", "created_at", "updated_at"],
    required: ["id", "title", "content_markdown"],
  },
  check_ins: { allowed: ["id", "type", "date", "content_markdown", "created_at"], required: ["id", "type", "date"] },
  tasks: { allowed: ["id", "title", "notes", "due_date", "due_time", "completed", "completed_at", "created_at", "project_id", "goal_id", "reminder_at", "reminder_sent", "recurrence_rule", "tags", "sort_order", "kanban_status", "recurrence_source_task_id"], required: ["id", "title", "completed"] },
} as const;

export interface ValidatedBackup {
  version: 1 | 2;
  data: Partial<Record<keyof typeof BACKUP_TABLES, Record<string, unknown>[]>>;
}

export function validateBackup(value: unknown): ValidatedBackup {
  if (typeof value !== "object" || value === null) {
    throw new Error("Invalid Aria backup: expected an object");
  }
  const obj = value as Record<string, unknown>;
  if (obj.version !== 1 && obj.version !== 2) {
    throw new Error("Invalid Aria backup: unsupported version");
  }
  if (typeof obj.data !== "object" || obj.data === null) {
    throw new Error("Invalid Aria backup: missing data");
  }
  const data = obj.data as Record<string, unknown>;
  const validated: ValidatedBackup["data"] = {};
  for (const [tableName, rows] of Object.entries(data)) {
    if (!(tableName in BACKUP_TABLES)) {
      throw new Error(`Invalid Aria backup: unknown table "${tableName}"`);
    }
    if (!Array.isArray(rows)) {
      throw new Error(`Invalid Aria backup: "${tableName}" must be an array`);
    }
    const tableDef = BACKUP_TABLES[tableName as keyof typeof BACKUP_TABLES];
    const allowed = tableDef.allowed as readonly string[];
    for (const [index, row] of rows.entries()) {
      if (typeof row !== "object" || row === null || Array.isArray(row)) {
        throw new Error(`Invalid Aria backup: row ${index} in "${tableName}" must be a plain object`);
      }
      if (Object.getPrototypeOf(row) !== Object.prototype) {
        throw new Error(`Invalid Aria backup: row ${index} in "${tableName}" must be a plain object`);
      }
      for (const column of Object.keys(row)) {
        if (!allowed.includes(column)) {
          throw new Error(`Invalid Aria backup: unknown column "${column}" in "${tableName}"`);
        }
      }
      for (const required of tableDef.required) {
        if (!(required in row)) {
          throw new Error(`Invalid Aria backup: missing required column "${required}" in "${tableName}"`);
        }
      }
    }
    validated[tableName as keyof typeof BACKUP_TABLES] = rows as Record<string, unknown>[];
  }
  return { version: obj.version as 1 | 2, data: validated };
}
