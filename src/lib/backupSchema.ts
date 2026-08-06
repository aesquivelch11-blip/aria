import type {
  BackupData,
  BackupTableName,
  KanbanStatus,
  SqliteBoolean,
} from "../db/types";
import { parseRecurrenceRule } from "./recurrence";

export const BACKUP_TABLES = {
  _meta: { allowed: ["key", "value"], required: ["key", "value"] },
  missions: {
    allowed: ["id", "title", "description", "category", "created_at"],
    required: ["id", "title", "category"],
  },
  big_goals: {
    allowed: [
      "id",
      "mission_id",
      "title",
      "description",
      "who_does_this_serve",
      "created_at",
    ],
    required: ["id", "title"],
  },
  checkpoint_goals: {
    allowed: [
      "id",
      "big_goal_id",
      "title",
      "description",
      "completed",
      "completed_at",
      "sort_order",
      "created_at",
    ],
    required: ["id", "big_goal_id", "title"],
  },
  daily_systems: {
    allowed: [
      "id",
      "checkpoint_goal_id",
      "title",
      "level_a",
      "level_b",
      "level_c",
      "active",
      "created_at",
    ],
    required: [
      "id",
      "checkpoint_goal_id",
      "title",
      "level_a",
      "level_b",
      "level_c",
    ],
  },
  daily_system_logs: {
    allowed: ["id", "daily_system_id", "log_date", "level_hit", "created_at"],
    required: ["id", "daily_system_id", "log_date"],
  },
  anti_goals: {
    allowed: ["id", "big_goal_id", "title", "created_at"],
    required: ["id", "big_goal_id", "title"],
  },
  projects: {
    allowed: ["id", "name", "description", "goal_id", "created_at"],
    required: ["id", "name"],
  },
  notes: {
    allowed: [
      "id",
      "title",
      "content_markdown",
      "project_id",
      "created_at",
      "updated_at",
    ],
    required: ["id", "title", "content_markdown"],
  },
  check_ins: {
    allowed: ["id", "type", "date", "content_markdown", "created_at"],
    required: ["id", "type", "date"],
  },
  tasks: {
    allowed: [
      "id",
      "title",
      "notes",
      "due_date",
      "due_time",
      "completed",
      "completed_at",
      "created_at",
      "project_id",
      "goal_id",
      "reminder_at",
      "reminder_sent",
      "recurrence_rule",
      "tags",
      "sort_order",
      "kanban_status",
      "recurrence_source_task_id",
    ],
    required: ["id", "title", "completed"],
  },
  habits: {
    allowed: [
      "id",
      "title",
      "description",
      "schedule_type",
      "schedule_config",
      "created_at",
      "active",
      "paused_until",
    ],
    required: ["id", "title", "schedule_type", "schedule_config"],
  },
  habit_logs: {
    allowed: ["id", "habit_id", "log_date", "done", "created_at"],
    required: ["id", "habit_id", "log_date"],
  },
  habit_skips: {
    allowed: ["habit_id", "skip_date", "created_at"],
    required: ["habit_id", "skip_date"],
  },
  calendar_entries: {
    allowed: [
      "id",
      "google_event_id",
      "title",
      "notes",
      "start_time",
      "end_time",
      "date_key",
      "end_date_key",
      "all_day",
      "attendees_json",
      "meet_requested",
      "meet_url",
      "sync_status",
      "sync_error",
      "created_at",
      "updated_at",
      "deleted_at",
    ],
    required: ["id", "title", "start_time", "end_time", "date_key"],
  },
  databases: {
    allowed: ["id", "name", "icon", "sort_order", "created_at", "updated_at"],
    required: ["id", "name"],
  },
  database_views: {
    allowed: ["id", "database_id", "name", "view_type", "config", "is_system", "is_default", "sort_order", "created_at", "updated_at"],
    required: ["id", "database_id", "name", "view_type"],
  },
  database_columns: {
    allowed: [
      "id",
      "database_id",
      "name",
      "column_type",
      "config",
      "sort_order",
      "created_at",
    ],
    required: ["id", "database_id", "name", "column_type"],
  },
  database_rows: {
    allowed: ["id", "database_id", "title", "body", "sort_order", "created_at", "updated_at"],
    required: ["id", "database_id"],
  },
  database_cells: {
    allowed: ["id", "row_id", "column_id", "value"],
    required: ["id", "row_id", "column_id"],
  },
} as const;

export interface ValidatedBackup {
  version: 1 | 2;
  data: BackupData;
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}(?:T| )\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})?$/;
const has = (row: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(row, key);
const fail = (message: string): never => {
  throw new Error(`Invalid Aria backup: ${message}`);
};
function dateKey(value: unknown, path: string): string {
  if (typeof value !== "string") fail(`${path} must be YYYY-MM-DD`);
  const str = value as string;
  const match = DATE_KEY.exec(str);
  if (match === null) {
    fail(`${path} must be YYYY-MM-DD`);
    return "" as never;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const actual = new Date(Date.UTC(year, month - 1, day));
  if (
    actual.getUTCFullYear() !== year ||
    actual.getUTCMonth() !== month - 1 ||
    actual.getUTCDate() !== day
  )
    fail(`${path} must be a real calendar date`);
  return str;
}
function timestamp(value: unknown, path: string): string {
  if (
    typeof value !== "string" ||
    !TIMESTAMP.test(value) ||
    Number.isNaN(Date.parse(value.replace(" ", "T")))
  )
    fail(`${path} must be a timestamp`);
  return value as string;
}
function id(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0)
    fail(`${path} must be a positive integer`);
  return value as number;
}
function sqliteBoolean(value: unknown, path: string): SqliteBoolean {
  if (value !== 0 && value !== 1) fail(`${path} must be 0 or 1`);
  return value as SqliteBoolean;
}
function nullableId(value: unknown, path: string): number | null {
  return value === null ? null : id(value, path);
}

const TEXT_FIELDS = new Set([
  "title",
  "notes",
  "description",
  "name",
  "content_markdown",
  "who_does_this_serve",
  "category",
  "level_a",
  "level_b",
  "level_c",
  "schedule_config",
  "schedule_type",
]);

const TIMESTAMP_FIELDS = new Set([
  "created_at",
  "updated_at",
  "completed_at",
  "reminder_at",
]);

const KANBAN_VALUES = new Set<KanbanStatus>(["todo", "in_progress", "done"]);
const CHECK_IN_TYPES = new Set(["monthly", "annual", "wants_review"]);
const LEVEL_HIT_VALUES = new Set(["A", "B", "C"]);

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
  const validated: Record<string, Record<string, unknown>[]> = {};

  // First pass: structural checks + per-row field matrix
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
        throw new Error(
          `Invalid Aria backup: row ${index} in "${tableName}" must be a plain object`,
        );
      }
      if (Object.getPrototypeOf(row) !== Object.prototype) {
        throw new Error(
          `Invalid Aria backup: row ${index} in "${tableName}" must be a plain object`,
        );
      }
      for (const column of Object.keys(row)) {
        if (!allowed.includes(column)) {
          throw new Error(
            `Invalid Aria backup: unknown column "${column}" in "${tableName}"`,
          );
        }
      }
      for (const required of tableDef.required) {
        if (!(required in row)) {
          throw new Error(
            `Invalid Aria backup: missing required column "${required}" in "${tableName}"`,
          );
        }
      }

      // --- field-level semantic validation ---
      if (tableName !== "_meta") {
        const rowObj = row as Record<string, unknown>;
        const prefix = `${tableName}[${index}]`;

        if (has(rowObj, "id")) id(rowObj.id, `${prefix}.id`);

        for (const tf of TIMESTAMP_FIELDS) {
          if (has(rowObj, tf)) timestamp(rowObj[tf], `${prefix}.${tf}`);
        }

        for (const textField of TEXT_FIELDS) {
          if (has(rowObj, textField) && typeof rowObj[textField] !== "string") {
            fail(`${prefix}.${textField} must be a string`);
          }
        }
      }

      // Table-specific validations
      const rowObj = row as Record<string, unknown>;
      const prefix = `${tableName}[${index}]`;

      switch (tableName) {
        case "tasks": {
          if (has(rowObj, "completed"))
            sqliteBoolean(rowObj.completed, `${prefix}.completed`);
          if (has(rowObj, "due_date")) {
            if (rowObj.due_date !== null)
              dateKey(rowObj.due_date, `${prefix}.due_date`);
          }
          if (has(rowObj, "due_time")) {
            if (
              rowObj.due_time !== null &&
              (typeof rowObj.due_time !== "string" ||
                !/^(\d{2}):(\d{2})$/.test(rowObj.due_time))
            ) {
              fail(`${prefix}.due_time must be HH:MM or null`);
            }
          }
          if (has(rowObj, "reminder_sent"))
            sqliteBoolean(rowObj.reminder_sent, `${prefix}.reminder_sent`);
          if (
            has(rowObj, "kanban_status") &&
            !KANBAN_VALUES.has(rowObj.kanban_status as KanbanStatus)
          ) {
            fail(
              `${prefix}.kanban_status must be one of "todo", "in_progress", "done"`,
            );
          }
          if (has(rowObj, "tags")) {
            try {
              const parsed = JSON.parse(rowObj.tags as string);
              if (
                !Array.isArray(parsed) ||
                parsed.some((t: unknown) => typeof t !== "string")
              ) {
                fail(`${prefix}.tags must be a valid JSON array of strings`);
              }
            } catch {
              fail(`${prefix}.tags must be a valid JSON string`);
            }
          }
          if (has(rowObj, "recurrence_rule")) {
            if (
              rowObj.recurrence_rule !== null &&
              parseRecurrenceRule(rowObj.recurrence_rule as string) === null
            ) {
              fail(`${prefix}.recurrence_rule is invalid`);
            }
            if (rowObj.recurrence_rule !== null && !has(rowObj, "due_date")) {
              fail(`${prefix} has recurrence_rule but no due_date`);
            }
            if (rowObj.recurrence_rule !== null && rowObj.due_date === null) {
              fail(`${prefix} has recurrence_rule but due_date is null`);
            }
          }
          if (has(rowObj, "recurrence_source_task_id")) {
            nullableId(
              rowObj.recurrence_source_task_id,
              `${prefix}.recurrence_source_task_id`,
            );
          }
          break;
        }
        case "checkpoint_goals": {
          if (has(rowObj, "big_goal_id"))
            id(rowObj.big_goal_id, `${prefix}.big_goal_id`);
          if (has(rowObj, "completed"))
            sqliteBoolean(rowObj.completed, `${prefix}.completed`);
          break;
        }
        case "daily_systems": {
          if (has(rowObj, "checkpoint_goal_id"))
            id(rowObj.checkpoint_goal_id, `${prefix}.checkpoint_goal_id`);
          if (has(rowObj, "active"))
            sqliteBoolean(rowObj.active, `${prefix}.active`);
          break;
        }
        case "daily_system_logs": {
          if (has(rowObj, "daily_system_id"))
            id(rowObj.daily_system_id, `${prefix}.daily_system_id`);
          if (has(rowObj, "log_date"))
            dateKey(rowObj.log_date, `${prefix}.log_date`);
          if (
            has(rowObj, "level_hit") &&
            rowObj.level_hit !== null &&
            !LEVEL_HIT_VALUES.has(rowObj.level_hit as string)
          ) {
            fail(`${prefix}.level_hit must be "A", "B", "C", or null`);
          }
          break;
        }
        case "habits": {
          if (has(rowObj, "active"))
            sqliteBoolean(rowObj.active, `${prefix}.active`);
          break;
        }
        case "habit_logs": {
          if (has(rowObj, "habit_id"))
            id(rowObj.habit_id, `${prefix}.habit_id`);
          if (has(rowObj, "log_date"))
            dateKey(rowObj.log_date, `${prefix}.log_date`);
          if (has(rowObj, "done"))
            sqliteBoolean(rowObj.done, `${prefix}.done`);
          break;
        }
        case "habit_skips": {
          if (has(rowObj, "habit_id"))
            id(rowObj.habit_id, `${prefix}.habit_id`);
          if (has(rowObj, "skip_date"))
            dateKey(rowObj.skip_date, `${prefix}.skip_date`);
          break;
        }
        case "check_ins": {
          if (
            has(rowObj, "type") &&
            !CHECK_IN_TYPES.has(rowObj.type as string)
          ) {
            fail(
              `${prefix}.type must be "monthly", "annual", or "wants_review"`,
            );
          }
          if (has(rowObj, "date")) dateKey(rowObj.date, `${prefix}.date`);
          break;
        }
        case "anti_goals": {
          if (has(rowObj, "big_goal_id"))
            id(rowObj.big_goal_id, `${prefix}.big_goal_id`);
          break;
        }
        case "big_goals": {
          if (has(rowObj, "mission_id"))
            nullableId(rowObj.mission_id, `${prefix}.mission_id`);
          break;
        }
        case "projects": {
          if (has(rowObj, "goal_id"))
            nullableId(rowObj.goal_id, `${prefix}.goal_id`);
          break;
        }
        case "notes": {
          if (has(rowObj, "project_id"))
            nullableId(rowObj.project_id, `${prefix}.project_id`);
          break;
        }
        case "calendar_entries": {
          if (has(rowObj, "date_key"))
            dateKey(rowObj.date_key, `${prefix}.date_key`);
          if (has(rowObj, "end_date_key") && rowObj.end_date_key !== null)
            dateKey(rowObj.end_date_key, `${prefix}.end_date_key`);
          if (has(rowObj, "start_time"))
            timestamp(rowObj.start_time, `${prefix}.start_time`);
          if (has(rowObj, "end_time"))
            timestamp(rowObj.end_time, `${prefix}.end_time`);
          if (has(rowObj, "created_at"))
            timestamp(rowObj.created_at, `${prefix}.created_at`);
          if (has(rowObj, "updated_at"))
            timestamp(rowObj.updated_at, `${prefix}.updated_at`);
          if (has(rowObj, "deleted_at") && rowObj.deleted_at !== null)
            timestamp(rowObj.deleted_at, `${prefix}.deleted_at`);
          if (has(rowObj, "all_day"))
            sqliteBoolean(rowObj.all_day, `${prefix}.all_day`);
          if (has(rowObj, "meet_requested"))
            sqliteBoolean(rowObj.meet_requested, `${prefix}.meet_requested`);
          if (has(rowObj, "google_event_id") && rowObj.google_event_id !== null) {
            if (typeof rowObj.google_event_id !== "string" || rowObj.google_event_id === "") {
              fail(`${prefix}.google_event_id must be non-empty string or null`);
            }
          }
          if (has(rowObj, "meet_url") && rowObj.meet_url !== null) {
            if (typeof rowObj.meet_url !== "string") {
              fail(`${prefix}.meet_url must be a string or null`);
            }
          }
          if (has(rowObj, "sync_status")) {
            const validStatuses = ["pending", "synced", "failed", "deleting"];
            if (!validStatuses.includes(rowObj.sync_status as string)) {
              fail(`${prefix}.sync_status must be one of pending, synced, failed, deleting`);
            }
          }
          if (has(rowObj, "attendees_json")) {
            const raw = rowObj.attendees_json as string;
            try {
              const parsed = JSON.parse(raw);
              if (
                !Array.isArray(parsed) ||
                parsed.some((a: unknown) => typeof a !== "string")
              ) {
                fail(`${prefix}.attendees_json must be a JSON array of email strings`);
              }
            } catch {
              fail(`${prefix}.attendees_json must be a valid JSON string`);
            }
          }
          break;
        }
        case "missions":
        case "_meta":
          // handled by structural checks or common validations
          break;
      }
    }
    validated[tableName] = rows as Record<string, unknown>[];
  }

  // Second pass: cross-row reference validation on raw data
  const rawData = data as Record<string, Record<string, unknown>[]>;

  const ids = (table: string): Set<number> =>
    new Set(
      (rawData[table] ?? [])
        .filter((r) => typeof r.id === "number")
        .map((r) => r.id as number),
    );

  const bigGoalIds = ids("big_goals");
  const checkPointGoalIds = ids("checkpoint_goals");
  const dailySystemIds = ids("daily_systems");
  const habitIds = ids("habits");
  const taskIds = ids("tasks");
  const missionIds = ids("missions");
  const projectIds = ids("projects");

  const requiredFK = (
    value: number,
    parents: Set<number>,
    path: string,
    parentTable: string,
  ) => {
    if (!parents.has(value))
      fail(`${path} references missing ${parentTable} id ${value}`);
  };
  const optionalFK = (
    row: Record<string, unknown>,
    key: string,
    parents: Set<number>,
  ) => {
    if (typeof row[key] === "number" && !parents.has(row[key] as number))
      row[key] = null;
  };

  // Required FK checks
  for (const [i, row] of (rawData.checkpoint_goals ?? []).entries()) {
    if (typeof row.id === "number")
      requiredFK(
        row.big_goal_id as number,
        bigGoalIds,
        `checkpoint_goals[${i}].big_goal_id`,
        "big_goals",
      );
  }
  for (const [i, row] of (rawData.daily_systems ?? []).entries()) {
    if (typeof row.id === "number")
      requiredFK(
        row.checkpoint_goal_id as number,
        checkPointGoalIds,
        `daily_systems[${i}].checkpoint_goal_id`,
        "checkpoint_goals",
      );
  }
  for (const [i, row] of (rawData.daily_system_logs ?? []).entries()) {
    if (typeof row.id === "number")
      requiredFK(
        row.daily_system_id as number,
        dailySystemIds,
        `daily_system_logs[${i}].daily_system_id`,
        "daily_systems",
      );
  }
  for (const [i, row] of (rawData.habit_logs ?? []).entries()) {
    if (typeof row.id === "number")
      requiredFK(
        row.habit_id as number,
        habitIds,
        `habit_logs[${i}].habit_id`,
        "habits",
      );
  }
  for (const [i, row] of (rawData.habit_skips ?? []).entries()) {
    requiredFK(
      row.habit_id as number,
      habitIds,
      `habit_skips[${i}].habit_id`,
      "habits",
    );
  }
  for (const [i, row] of (rawData.anti_goals ?? []).entries()) {
    if (typeof row.id === "number")
      requiredFK(
        row.big_goal_id as number,
        bigGoalIds,
        `anti_goals[${i}].big_goal_id`,
        "big_goals",
      );
  }
  for (const [i, row] of (rawData.tasks ?? []).entries()) {
    if (typeof row.recurrence_source_task_id === "number") {
      requiredFK(
        row.recurrence_source_task_id,
        taskIds,
        `tasks[${i}].recurrence_source_task_id`,
        "tasks",
      );
    }
  }

  // Optional FK checks
  for (const row of rawData.big_goals ?? [])
    optionalFK(row, "mission_id", missionIds);
  for (const row of rawData.projects ?? [])
    optionalFK(row, "goal_id", missionIds);
  for (const row of rawData.notes ?? [])
    optionalFK(row, "project_id", projectIds);
  for (const row of rawData.tasks ?? []) {
    optionalFK(row, "project_id", projectIds);
    optionalFK(row, "goal_id", missionIds);
  }

  // Duplicate tracking
  const seenPairs = new Set<string>();
  for (const [i, row] of (rawData.daily_system_logs ?? []).entries()) {
    if (
      typeof row.daily_system_id === "number" &&
      typeof row.log_date === "string"
    ) {
      const pair = `${row.daily_system_id}:${row.log_date}`;
      if (seenPairs.has(pair))
        fail(
          `daily_system_logs[${i}].(daily_system_id, log_date) is used more than once`,
        );
      seenPairs.add(pair);
    }
  }

  const seenHabitPairs = new Set<string>();
  for (const [i, row] of (rawData.habit_logs ?? []).entries()) {
    if (
      typeof row.habit_id === "number" &&
      typeof row.log_date === "string"
    ) {
      const pair = `${row.habit_id}:${row.log_date}`;
      if (seenHabitPairs.has(pair))
        fail(
          `habit_logs[${i}].(habit_id, log_date) is used more than once`,
        );
      seenHabitPairs.add(pair);
    }
  }

  const seenSkipPairs = new Set<string>();
  for (const [i, row] of (rawData.habit_skips ?? []).entries()) {
    if (
      typeof row.habit_id === "number" &&
      typeof row.skip_date === "string"
    ) {
      const pair = `${row.habit_id}:${row.skip_date}`;
      if (seenSkipPairs.has(pair))
        fail(
          `habit_skips[${i}].(habit_id, skip_date) is used more than once`,
        );
      seenSkipPairs.add(pair);
    }
  }

  const seenRecurrence = new Set<number>();
  for (const [i, row] of (rawData.tasks ?? []).entries()) {
    if (typeof row.recurrence_source_task_id === "number") {
      if (seenRecurrence.has(row.recurrence_source_task_id))
        fail(
          `tasks recurrence_source_task_id ${row.recurrence_source_task_id} is used more than once`,
        );
      seenRecurrence.add(row.recurrence_source_task_id);
    }
  }

  return { version: obj.version as 1 | 2, data: validated as BackupData };
}
