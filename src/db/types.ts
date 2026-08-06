export type SqliteBoolean = 0 | 1;
export type CalendarSyncStatus = "pending" | "synced" | "failed" | "deleting";
export type KanbanStatus = "todo" | "in_progress" | "done";

export interface Task {
  id: number;
  title: string;
  notes: string;
  due_date: string | null;
  due_time: string | null;
  completed: SqliteBoolean;
  completed_at: string | null;
  created_at: string;
  project_id: number | null;
  goal_id: number | null;
  reminder_at: string | null;
  reminder_sent: SqliteBoolean;
  recurrence_rule: string | null;
  tags: string; // JSON array stored as string
  sort_order: number;
  kanban_status: KanbanStatus;
  recurrence_source_task_id: number | null;
}

export interface Project {
  id: number;
  name: string;
  description: string;
  goal_id: number | null;
  created_at: string;
}

export interface Mission {
  id: number;
  title: string;
  description: string;
  category: string;
  created_at: string;
}

export interface BigGoal {
  id: number;
  mission_id: number | null;
  title: string;
  description: string;
  who_does_this_serve: string;
  created_at: string;
}

export interface CheckpointGoal {
  id: number;
  big_goal_id: number;
  title: string;
  description: string;
  completed: 0 | 1;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
}

export interface DailySystem {
  id: number;
  checkpoint_goal_id: number;
  title: string;
  level_a: string;
  level_b: string;
  level_c: string;
  active: 0 | 1;
  created_at: string;
}

export interface DailySystemLog {
  id: number;
  daily_system_id: number;
  log_date: string;
  level_hit: "A" | "B" | "C" | null;
  created_at: string;
}

export type HabitScheduleType = "fixed" | "frequency";

export interface HabitFixedConfig {
  days: number[]; // 0=Sun ... 6=Sat
}

export interface HabitFrequencyConfig {
  per: "week" | "days";
  count: number;
  every?: number; // for per:"days"
}

export interface Habit {
  id: number;
  title: string;
  description: string | null;
  schedule_type: HabitScheduleType;
  schedule_config: string; // JSON: HabitFixedConfig | HabitFrequencyConfig
  created_at: string;
  active: 0 | 1;
  /**
   * Inclusive boundary date (YYYY-MM-DD). Dates strictly after this are not
   * scheduled. NULL = not paused.
   */
  paused_until: string | null;
}

export interface HabitLog {
  id: number;
  habit_id: number;
  log_date: string; // YYYY-MM-DD
  done: 0 | 1;
  created_at: string;
}

export interface HabitSkip {
  habit_id: number;
  skip_date: string;
  created_at: string;
}

export interface AntiGoal {
  id: number;
  big_goal_id: number;
  title: string;
  created_at: string;
}

export interface Note {
  id: number;
  title: string;
  content_markdown: string;
  project_id: number | null;
  created_at: string;
  updated_at: string;
}

export type NoteListRow = Pick<
  Note,
  "id" | "title" | "project_id" | "updated_at"
> & {
  preview: string;
};

export interface NoteTag {
  id: number;
  note_id: number;
  tag: string;
}

export interface CheckIn {
  id: number;
  type: "monthly" | "annual" | "wants_review";
  date: string;
  content_markdown: string;
  created_at: string;
}

export interface CalendarEventCache {
  id: number;
  google_event_id: string;
  title: string;
  start_time: string;
  end_time: string;
  date_key: string;
  all_day: 0 | 1;
  notes: string;
  attendees_json: string;
  meet_url: string | null;
  end_date_key: string | null;
  updated_at: string;
}

export interface CalendarSyncState {
  date_key: string;
  synced_at: string;
}

export interface CalendarEntry {
  id: number;
  google_event_id: string | null;
  title: string;
  notes: string;
  start_time: string;
  end_time: string;
  date_key: string;
  end_date_key: string | null;
  all_day: SqliteBoolean;
  attendees_json: string;
  meet_requested: SqliteBoolean;
  meet_url: string | null;
  sync_status: CalendarSyncStatus;
  sync_error: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export type CalendarEntryInput = Omit<
  CalendarEntry,
  "id" | "created_at" | "updated_at"
>;

export type CalendarEntryPatch = Partial<
  Pick<
    CalendarEntry,
    | "title" | "notes" | "start_time" | "end_time" | "date_key" | "end_date_key"
    | "all_day" | "attendees_json" | "meet_requested" | "meet_url"
    | "google_event_id" | "sync_status" | "sync_error" | "deleted_at"
  >
>;

export interface CalendarSyncCoverage {
  start_date_key: string;
  end_date_key: string;
  time_zone: string;
  synced_at: string;
  complete: SqliteBoolean;
}

export type TaskPatch = Pick<
  Partial<Task>,
  | "title"
  | "notes"
  | "due_date"
  | "due_time"
  | "project_id"
  | "goal_id"
  | "reminder_at"
  | "recurrence_rule"
  | "tags"
  | "sort_order"
  | "kanban_status"
>;
export type ProjectPatch = Pick<
  Partial<Project>,
  "name" | "description" | "goal_id"
>;
export type MissionPatch = Pick<
  Partial<Mission>,
  "title" | "description" | "category"
>;
export type BigGoalPatch = Pick<
  Partial<BigGoal>,
  "mission_id" | "title" | "description" | "who_does_this_serve"
>;
export type DailySystemPatch = Pick<
  Partial<DailySystem>,
  "checkpoint_goal_id" | "title" | "level_a" | "level_b" | "level_c" | "active"
>;

export type HabitPatch = Partial<
  Pick<Habit, "title" | "description" | "schedule_type" | "schedule_config" | "active" | "paused_until">
>;
export type HabitInput = Omit<Habit, "id" | "created_at" | "active" | "paused_until"> & {
  active?: 0 | 1;
  paused_until?: string | null;
};

export type TaskInput = Omit<
  Task,
  | "id"
  | "completed"
  | "completed_at"
  | "created_at"
  | "reminder_sent"
  | "sort_order"
  | "kanban_status"
  | "recurrence_source_task_id"
> & {
  recurrence_source_task_id?: number | null;
};
export type ProjectInput = Omit<Project, "id" | "created_at">;
export type MissionInput = Omit<Mission, "id" | "created_at">;
export type BigGoalInput = Omit<BigGoal, "id" | "created_at">;
export type CheckpointGoalInput = Omit<
  CheckpointGoal,
  "id" | "completed" | "completed_at" | "created_at"
>;
export type DailySystemInput = Omit<
  DailySystem,
  "id" | "active" | "created_at"
>;
export type AntiGoalInput = Omit<AntiGoal, "id" | "created_at">;
export type NoteInput = Pick<Note, "title" | "content_markdown"> & {
  project_id?: number | null;
};

export type NoteUpdate = Partial<
  Pick<Note, "title" | "content_markdown" | "project_id">
>;
export type CheckInInput = Pick<CheckIn, "type" | "date" | "content_markdown">;

// ── Databases ────────────────────────────────────────────────────────────

export type ColumnType =
  | "text"
  | "number"
  | "date"
  | "select"
  | "multi_select"
  | "checkbox"
  | "url"
  | "currency"
  | "rating"
  | "relation";

export interface SelectOption {
  id: string;
  label: string;
  color: string;
}

export type RelationTargetType = "note" | "task" | "project" | "goal" | "checkpoint" | "mission";

export interface RelationRef {
  entity_type: RelationTargetType;
  entity_id: number;
}

export interface DatabaseColumnConfig {
  options?: SelectOption[]; // select, multi_select
  symbol?: string; // currency
  decimals?: number; // currency
  max?: number; // rating
  targets?: RelationTargetType[]; // relation
}

export type DatabaseViewType = "table" | "board";

export type DatabaseFilterOperator =
  | "is"
  | "is_not"
  | "contains"
  | "is_empty"
  | "is_not_empty"
  | "gt"
  | "lt"
  | "gte"
  | "lte"
  | "range"
  // Retained for backward compatibility with views saved before the range
  // operator existed. The toolbar no longer offers these.
  | "before"
  | "after";

export interface DatabaseFilterRule {
  columnId: number | "title";
  operator: DatabaseFilterOperator;
  value: string | null;
  // End bound for the `range` operator (date columns). Optional so every other
  // operator and every previously-saved rule parses unchanged.
  value2?: string | null;
}

export interface DatabaseSortRule {
  columnId: number | "title";
  dir: "ASC" | "DESC";
}

export interface DatabaseViewConfig {
  visibleColumnIds: number[];
  sort: DatabaseSortRule[];
  filters: DatabaseFilterRule[];
  groupByColumnId: number | null;
  // Board only: which columns show on a card, in order. Undefined means the
  // board falls back to the first few non-empty properties.
  cardPropertyIds?: number[];
  // Column widths in px, keyed by column id (as a string) or "title" for
  // the sticky title column. Optional so older saved views parse cleanly.
  columnWidths?: Record<string, number>;
}

export interface DatabaseView {
  id: number;
  database_id: number;
  name: string;
  view_type: DatabaseViewType;
  config: string;
  is_system: 0 | 1;
  is_default: 0 | 1;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Database {
  id: number;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DatabaseColumn {
  id: number;
  database_id: number;
  name: string;
  column_type: ColumnType;
  config: string; // JSON.stringify(DatabaseColumnConfig)
  sort_order: number;
  created_at: string;
}

export interface DatabaseRow {
  id: number;
  database_id: number;
  title: string;
  body: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DatabaseCell {
  id: number;
  row_id: number;
  column_id: number;
  value: string | null;
}

export type DatabaseInput = Omit<
  Database,
  "id" | "sort_order" | "created_at" | "updated_at"
>;

export type DatabasePatch = Partial<
  Pick<Database, "name" | "icon" | "sort_order">
>;

export type DatabaseColumnInput = Omit<
  DatabaseColumn,
  "id" | "sort_order" | "created_at"
>;

export type DatabaseColumnPatch = Partial<
  Pick<DatabaseColumn, "name" | "column_type" | "config" | "sort_order">
>;

export type DatabaseRowPatch = Partial<Pick<DatabaseRow, "title" | "body" | "sort_order">>;
export type DatabaseViewInput = Pick<DatabaseView, "database_id" | "name" | "view_type" | "config">;
export type DatabaseViewPatch = Partial<Pick<DatabaseView, "name" | "view_type" | "config" | "is_default" | "sort_order">>;

export type BackupTableName =
  | "_meta"
  | "missions"
  | "big_goals"
  | "checkpoint_goals"
  | "daily_systems"
  | "daily_system_logs"
  | "anti_goals"
  | "projects"
  | "notes"
  | "check_ins"
  | "tasks"
  | "habits"
  | "habit_logs"
  | "habit_skips"
  | "calendar_entries"
  | "databases"
  | "database_views"
  | "database_columns"
  | "database_rows"
  | "database_cells";

export type BackupData = Partial<{
  [K in BackupTableName]: BackupRowByTable[K][];
}>;

export type BackupRowByTable = {
  _meta: { key: string; value: string };
  missions: Partial<Mission>;
  big_goals: Partial<BigGoal>;
  checkpoint_goals: Partial<CheckpointGoal>;
  daily_systems: Partial<DailySystem>;
  daily_system_logs: Partial<DailySystemLog>;
  anti_goals: Partial<AntiGoal>;
  projects: Partial<Project>;
  notes: Partial<Note>;
  check_ins: Partial<CheckIn>;
  tasks: Partial<Task>;
  habits: Partial<Habit>;
  habit_logs: Partial<HabitLog>;
  habit_skips: Partial<HabitSkip>;
  calendar_entries: Partial<CalendarEntry>;
  databases: Partial<Database>;
  database_views: Partial<DatabaseView>;
  database_columns: Partial<DatabaseColumn>;
  database_rows: Partial<DatabaseRow>;
  database_cells: Partial<DatabaseCell>;
};
