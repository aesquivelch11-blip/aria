# Aria Database Schema & Repositories — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create all SQLite table migrations and TypeScript repository modules for the entire app — the data layer every subsequent plan builds on.

**Architecture:** Migrations defined in Rust (`src-tauri/src/migrations.rs`) and registered with tauri-plugin-sql. Repository modules in TypeScript (`src/db/repositories/`) follow the pattern from Plan 1: `getDb()` singleton → `db.select()` / `db.execute()` with `$1` parameter binding. TypeScript types in `src/db/types.ts`.

**Tech Stack:** SQLite (via tauri-plugin-sql), TypeScript, Vitest

---

## File Structure

```
src-tauri/src/migrations.rs          (modify — add all tables as migration v2)
src/db/types.ts                       (create — all entity interfaces)
src/db/repositories/
  tasks.ts, tasks.test.ts
  projects.ts
  missions.ts
  big_goals.ts
  checkpoint_goals.ts
  daily_systems.ts, daily_systems.test.ts
  anti_goals.ts
  notes.ts
  check_ins.ts
  calendar_events.ts
```

---

### Task 1: Add all table migrations

**Files:**
- Modify: `src-tauri/src/migrations.rs`

- [ ] **Step 1: Replace migrations.rs with all tables**

Replace the entire content of `src-tauri/src/migrations.rs`:

```rust
use tauri_plugin_sql::{Migration, MigrationKind};

pub fn get_migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_meta_table",
            sql: "CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_all_tables",
            sql: "
                CREATE TABLE IF NOT EXISTS tasks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    notes TEXT DEFAULT '',
                    due_date TEXT,
                    due_time TEXT,
                    completed INTEGER NOT NULL DEFAULT 0,
                    completed_at TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    project_id INTEGER,
                    goal_id INTEGER,
                    reminder_at TEXT,
                    reminder_sent INTEGER NOT NULL DEFAULT 0,
                    recurrence_rule TEXT,
                    tags TEXT DEFAULT '[]',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    kanban_status TEXT DEFAULT 'todo',
                    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
                    FOREIGN KEY (goal_id) REFERENCES big_goals(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS projects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    goal_id INTEGER,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (goal_id) REFERENCES big_goals(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS missions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    category TEXT NOT NULL DEFAULT 'Personal',
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS big_goals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    mission_id INTEGER,
                    title TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    who_does_this_serve TEXT DEFAULT '',
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS checkpoint_goals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    big_goal_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    completed INTEGER NOT NULL DEFAULT 0,
                    completed_at TEXT,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (big_goal_id) REFERENCES big_goals(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS daily_systems (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    checkpoint_goal_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    level_a TEXT NOT NULL,
                    level_b TEXT NOT NULL,
                    level_c TEXT NOT NULL,
                    active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (checkpoint_goal_id) REFERENCES checkpoint_goals(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS daily_system_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    daily_system_id INTEGER NOT NULL,
                    log_date TEXT NOT NULL,
                    level_hit TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (daily_system_id) REFERENCES daily_systems(id) ON DELETE CASCADE,
                    UNIQUE(daily_system_id, log_date)
                );

                CREATE TABLE IF NOT EXISTS anti_goals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    big_goal_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (big_goal_id) REFERENCES big_goals(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL DEFAULT '',
                    content_markdown TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS note_tags (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    note_id INTEGER NOT NULL,
                    tag TEXT NOT NULL,
                    FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS check_ins (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    type TEXT NOT NULL,
                    date TEXT NOT NULL,
                    content_markdown TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS calendar_events_cache (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    google_event_id TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    start_time TEXT NOT NULL,
                    end_time TEXT NOT NULL,
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
                CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed);
                CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
                CREATE INDEX IF NOT EXISTS idx_tasks_goal_id ON tasks(goal_id);
                CREATE INDEX IF NOT EXISTS idx_daily_system_logs_date ON daily_system_logs(log_date);
                CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at);
            ",
            kind: MigrationKind::Up,
        },
    ]
}
```

- [ ] **Step 2: Verify Rust compiles**

Run: `cargo check` (in `src-tauri/`)
Expected: compiles without errors.

- [ ] **Step 3: Run tauri dev to apply migration**

Run: `npm run tauri dev`
Expected: app launches, migration v2 runs automatically creating all tables. Close the app.

---

### Task 2: Create TypeScript types

**Files:**
- Create: `src/db/types.ts`

- [ ] **Step 1: Create src/db/types.ts**

```ts
export interface Task {
  id: number;
  title: string;
  notes: string;
  due_date: string | null;
  due_time: string | null;
  completed: 0 | 1;
  completed_at: string | null;
  created_at: string;
  project_id: number | null;
  goal_id: number | null;
  reminder_at: string | null;
  reminder_sent: 0 | 1;
  recurrence_rule: string | null;
  tags: string; // JSON array stored as string
  sort_order: number;
  kanban_status: string; // 'todo' | 'in_progress' | 'done'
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
  level_hit: 'A' | 'B' | 'C' | null;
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
  created_at: string;
  updated_at: string;
}

export interface NoteTag {
  id: number;
  note_id: number;
  tag: string;
}

export interface CheckIn {
  id: number;
  type: 'monthly' | 'annual' | 'wants_review';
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
  updated_at: string;
}

export type TaskInput = Omit<Task, 'id' | 'completed' | 'completed_at' | 'created_at' | 'reminder_sent' | 'sort_order' | 'kanban_status'>;
export type ProjectInput = Omit<Project, 'id' | 'created_at'>;
export type MissionInput = Omit<Mission, 'id' | 'created_at'>;
export type BigGoalInput = Omit<BigGoal, 'id' | 'created_at'>;
export type CheckpointGoalInput = Omit<CheckpointGoal, 'id' | 'completed' | 'completed_at' | 'created_at'>;
export type DailySystemInput = Omit<DailySystem, 'id' | 'active' | 'created_at'>;
export type AntiGoalInput = Omit<AntiGoal, 'id' | 'created_at'>;
export type NoteInput = Pick<Note, 'title' | 'content_markdown'>;
export type CheckInInput = Pick<CheckIn, 'type' | 'date' | 'content_markdown'>;
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

---

### Task 3: Create tasks repository (TDD)

**Files:**
- Create: `src/db/repositories/tasks.ts`
- Create: `src/db/repositories/tasks.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/db/repositories/tasks.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import "../test/mocks/tauri-sql";
import { createTask, getTaskById, getAllTasks, getTodaysTasks, getOverdueTasks, updateTask, completeTask, deleteTask, getTasksByProject, getTasksByGoal } from "./tasks";
import type { TaskInput } from "../types";

describe("tasks repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("createTask inserts and returns id", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue({ lastInsertId: 42 });
    const input: TaskInput = {
      title: "Buy groceries", notes: "", due_date: "2026-07-14",
      due_time: null, project_id: null, goal_id: null,
      reminder_at: null, recurrence_rule: null, tags: "[]",
    };
    const id = await createTask(input);
    expect(id).toBe(42);
    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      ["Buy groceries", "", "2026-07-14", null, null, null, null, null, "[]"]
    );
  });

  it("getTodaysTasks returns incomplete tasks with due_date = today", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ id: 1, title: "Task 1", completed: 0 }]);
    const result = await getTodaysTasks();
    expect(result).toHaveLength(1);
    expect(mockSelect).toHaveBeenCalledWith(
      expect.stringContaining("WHERE due_date = $1 AND completed = 0"),
      expect.any(Array)
    );
  });

  it("completeTask sets completed=1 and completed_at", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await completeTask(5);
    expect(mockExecute).toHaveBeenCalledWith(
      "UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1",
      [5]
    );
  });

  it("deleteTask removes by id", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await deleteTask(3);
    expect(mockExecute).toHaveBeenCalledWith("DELETE FROM tasks WHERE id = $1", [3]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/db/repositories/tasks.test.ts`
Expected: FAIL — module `./tasks` not found.

- [ ] **Step 3: Create src/db/repositories/tasks.ts**

```ts
import { getDb } from "../index";
import type { Task, TaskInput } from "../types";

export async function createTask(input: TaskInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
    [input.title, input.notes, input.due_date, input.due_time, input.project_id, input.goal_id, input.reminder_at, input.recurrence_rule, input.tags]
  );
  return (result as any).lastInsertId;
}

export async function getTaskById(id: number): Promise<Task | null> {
  const db = await getDb();
  const rows = await db.select<Task[]>("SELECT * FROM tasks WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks ORDER BY sort_order, created_at DESC");
}

export async function getTodaysTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = new Date().toISOString().split("T")[0];
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date = $1 AND completed = 0 ORDER BY sort_order",
    [today]
  );
}

export async function getOverdueTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = new Date().toISOString().split("T")[0];
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date < $1 AND completed = 0 ORDER BY due_date",
    [today]
  );
}

export async function getUpcomingTasks(): Promise<Task[]> {
  const db = await getDb();
  const today = new Date().toISOString().split("T")[0];
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE due_date > $1 AND completed = 0 ORDER BY due_date",
    [today]
  );
}

export async function getSomedayTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks WHERE due_date IS NULL AND completed = 0 ORDER BY sort_order");
}

export async function getCompletedTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks WHERE completed = 1 ORDER BY completed_at DESC");
}

export async function updateTask(id: number, fields: Partial<Task>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE tasks SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function completeTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET completed = 1, completed_at = datetime('now') WHERE id = $1", [id]);
}

export async function uncompleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET completed = 0, completed_at = NULL WHERE id = $1", [id]);
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
}

export async function getTasksByProject(projectId: number): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks WHERE project_id = $1 ORDER BY sort_order", [projectId]);
}

export async function getTasksByGoal(goalId: number): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks WHERE goal_id = $1 ORDER BY sort_order", [goalId]);
}

export async function getAllTags(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select<{ tags: string }[]>("SELECT DISTINCT tags FROM tasks WHERE tags != '[]'");
  const allTags = new Set<string>();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.tags);
      if (Array.isArray(parsed)) parsed.forEach((t) => allTags.add(t));
    } catch { /* skip malformed */ }
  }
  return Array.from(allTags).sort();
}

export async function getDueReminders(): Promise<Task[]> {
  const db = await getDb();
  const now = new Date().toISOString();
  return db.select<Task[]>(
    "SELECT * FROM tasks WHERE reminder_at <= $1 AND reminder_sent = 0 AND completed = 0 AND reminder_at IS NOT NULL",
    [now]
  );
}

export async function markReminderSent(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET reminder_sent = 1 WHERE id = $1", [id]);
}

export async function updateKanbanStatus(id: number, status: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET kanban_status = $1 WHERE id = $2", [status, id]);
}

export async function updateSortOrder(id: number, order: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE tasks SET sort_order = $1 WHERE id = $2", [order, id]);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/db/repositories/tasks.test.ts`
Expected: PASS — all tests pass.

---

### Task 4: Create remaining repositories

**Files:** Create each file below. Each follows the same pattern as tasks.ts — `getDb()`, `db.select()`, `db.execute()`, `$1` params.

- [ ] **Step 1: Create src/db/repositories/projects.ts**

```ts
import { getDb } from "../index";
import type { Project, ProjectInput } from "../types";

export async function createProject(input: ProjectInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO projects (name, description, goal_id) VALUES ($1, $2, $3)",
    [input.name, input.description, input.goal_id]
  );
  return (result as any).lastInsertId;
}

export async function getProjectById(id: number): Promise<Project | null> {
  const db = await getDb();
  const rows = await db.select<Project[]>("SELECT * FROM projects WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.select<Project[]>("SELECT * FROM projects ORDER BY created_at DESC");
}

export async function updateProject(id: number, fields: Partial<Project>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE projects SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteProject(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM projects WHERE id = $1", [id]);
}

export async function getProjectsWithTaskCount(): Promise<(Project & { task_count: number })[]> {
  const db = await getDb();
  return db.select<(Project & { task_count: number })[]>(
    `SELECT p.*, COUNT(t.id) as task_count FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id GROUP BY p.id ORDER BY p.created_at DESC`
  );
}
```

- [ ] **Step 2: Create src/db/repositories/missions.ts**

```ts
import { getDb } from "../index";
import type { Mission, MissionInput } from "../types";

export async function createMission(input: MissionInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO missions (title, description, category) VALUES ($1, $2, $3)",
    [input.title, input.description, input.category]
  );
  return (result as any).lastInsertId;
}

export async function getMissionById(id: number): Promise<Mission | null> {
  const db = await getDb();
  const rows = await db.select<Mission[]>("SELECT * FROM missions WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllMissions(): Promise<Mission[]> {
  const db = await getDb();
  return db.select<Mission[]>("SELECT * FROM missions ORDER BY created_at DESC");
}

export async function updateMission(id: number, fields: Partial<Mission>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE missions SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteMission(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM missions WHERE id = $1", [id]);
}

export async function getMissionsWithGoalCount(): Promise<(Mission & { goal_count: number })[]> {
  const db = await getDb();
  return db.select<(Mission & { goal_count: number })[]>(
    `SELECT m.*, COUNT(bg.id) as goal_count FROM missions m
     LEFT JOIN big_goals bg ON bg.mission_id = m.id GROUP BY m.id ORDER BY m.created_at DESC`
  );
}
```

- [ ] **Step 3: Create src/db/repositories/big_goals.ts**

```ts
import { getDb } from "../index";
import type { BigGoal, BigGoalInput } from "../types";

export async function createBigGoal(input: BigGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO big_goals (mission_id, title, description, who_does_this_serve) VALUES ($1, $2, $3, $4)",
    [input.mission_id, input.title, input.description, input.who_does_this_serve]
  );
  return (result as any).lastInsertId;
}

export async function getBigGoalById(id: number): Promise<BigGoal | null> {
  const db = await getDb();
  const rows = await db.select<BigGoal[]>("SELECT * FROM big_goals WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getBigGoalsByMission(missionId: number): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>("SELECT * FROM big_goals WHERE mission_id = $1 ORDER BY created_at DESC", [missionId]);
}

export async function getAllBigGoals(): Promise<BigGoal[]> {
  const db = await getDb();
  return db.select<BigGoal[]>("SELECT * FROM big_goals ORDER BY created_at DESC");
}

export async function updateBigGoal(id: number, fields: Partial<BigGoal>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE big_goals SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteBigGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM big_goals WHERE id = $1", [id]);
}
```

- [ ] **Step 4: Create src/db/repositories/checkpoint_goals.ts**

```ts
import { getDb } from "../index";
import type { CheckpointGoal, CheckpointGoalInput } from "../types";

export async function createCheckpoint(input: CheckpointGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO checkpoint_goals (big_goal_id, title, description, sort_order) VALUES ($1, $2, $3, $4)",
    [input.big_goal_id, input.title, input.description, input.sort_order ?? 0]
  );
  return (result as any).lastInsertId;
}

export async function getCheckpointById(id: number): Promise<CheckpointGoal | null> {
  const db = await getDb();
  const rows = await db.select<CheckpointGoal[]>("SELECT * FROM checkpoint_goals WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getCheckpointsByBigGoal(bigGoalId: number): Promise<CheckpointGoal[]> {
  const db = await getDb();
  return db.select<CheckpointGoal[]>(
    "SELECT * FROM checkpoint_goals WHERE big_goal_id = $1 ORDER BY sort_order, created_at",
    [bigGoalId]
  );
}

export async function markCheckpointComplete(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE checkpoint_goals SET completed = 1, completed_at = datetime('now') WHERE id = $1", [id]);
}

export async function markCheckpointIncomplete(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE checkpoint_goals SET completed = 0, completed_at = NULL WHERE id = $1", [id]);
}

export async function updateCheckpoint(id: number, fields: Partial<CheckpointGoal>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE checkpoint_goals SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteCheckpoint(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM checkpoint_goals WHERE id = $1", [id]);
}

export async function getNextIncompleteCheckpoint(bigGoalId: number): Promise<CheckpointGoal | null> {
  const db = await getDb();
  const rows = await db.select<CheckpointGoal[]>(
    "SELECT * FROM checkpoint_goals WHERE big_goal_id = $1 AND completed = 0 ORDER BY sort_order LIMIT 1",
    [bigGoalId]
  );
  return rows.length > 0 ? rows[0] : null;
}
```

- [ ] **Step 5: Create src/db/repositories/daily_systems.ts**

```ts
import { getDb } from "../index";
import type { DailySystem, DailySystemLog, DailySystemInput } from "../types";

export async function createDailySystem(input: DailySystemInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO daily_systems (checkpoint_goal_id, title, level_a, level_b, level_c) VALUES ($1, $2, $3, $4, $5)",
    [input.checkpoint_goal_id, input.title, input.level_a, input.level_b, input.level_c]
  );
  return (result as any).lastInsertId;
}

export async function getDailySystemById(id: number): Promise<DailySystem | null> {
  const db = await getDb();
  const rows = await db.select<DailySystem[]>("SELECT * FROM daily_systems WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getDailySystemsByCheckpoint(checkpointId: number): Promise<DailySystem[]> {
  const db = await getDb();
  return db.select<DailySystem[]>(
    "SELECT * FROM daily_systems WHERE checkpoint_goal_id = $1 AND active = 1 ORDER BY created_at",
    [checkpointId]
  );
}

export async function getActiveDailySystems(): Promise<DailySystem[]> {
  const db = await getDb();
  return db.select<DailySystem[]>(
    `SELECT ds.* FROM daily_systems ds
     WHERE ds.active = 1 ORDER BY ds.created_at`
  );
}

export async function logDailyLevel(systemId: number, logDate: string, level: 'A' | 'B' | 'C'): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO daily_system_logs (daily_system_id, log_date, level_hit) VALUES ($1, $2, $3) ON CONFLICT(daily_system_id, log_date) DO UPDATE SET level_hit = $3",
    [systemId, logDate, level]
  );
}

export async function clearDailyLevel(systemId: number, logDate: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE daily_system_logs SET level_hit = NULL WHERE daily_system_id = $1 AND log_date = $2",
    [systemId, logDate]
  );
}

export async function getTodayLog(systemId: number): Promise<DailySystemLog | null> {
  const db = await getDb();
  const today = new Date().toISOString().split("T")[0];
  const rows = await db.select<DailySystemLog[]>(
    "SELECT * FROM daily_system_logs WHERE daily_system_id = $1 AND log_date = $2",
    [systemId, today]
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getLogsForDate(logDate: string): Promise<DailySystemLog[]> {
  const db = await getDb();
  return db.select<DailySystemLog[]>(
    "SELECT * FROM daily_system_logs WHERE log_date = $1 AND level_hit IS NOT NULL",
    [logDate]
  );
}

export async function getEngagedCountForDate(logDate: string): Promise<number> {
  const db = await getDb();
  const rows = await db.select<{ count: number }[]>(
    "SELECT COUNT(*) as count FROM daily_system_logs WHERE log_date = $1 AND level_hit IS NOT NULL",
    [logDate]
  );
  return rows.length > 0 ? rows[0].count : 0;
}

export async function updateDailySystem(id: number, fields: Partial<DailySystem>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE daily_systems SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteDailySystem(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE daily_systems SET active = 0 WHERE id = $1", [id]);
}
```

- [ ] **Step 6: Create src/db/repositories/anti_goals.ts**

```ts
import { getDb } from "../index";
import type { AntiGoal, AntiGoalInput } from "../types";

export async function createAntiGoal(input: AntiGoalInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO anti_goals (big_goal_id, title) VALUES ($1, $2)",
    [input.big_goal_id, input.title]
  );
  return (result as any).lastInsertId;
}

export async function getAntiGoalsByBigGoal(bigGoalId: number): Promise<AntiGoal[]> {
  const db = await getDb();
  return db.select<AntiGoal[]>("SELECT * FROM anti_goals WHERE big_goal_id = $1 ORDER BY created_at", [bigGoalId]);
}

export async function deleteAntiGoal(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM anti_goals WHERE id = $1", [id]);
}
```

- [ ] **Step 7: Create src/db/repositories/notes.ts**

```ts
import { getDb } from "../index";
import type { Note, NoteInput } from "../types";

export async function createNote(input: NoteInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO notes (title, content_markdown) VALUES ($1, $2)",
    [input.title, input.content_markdown]
  );
  return (result as any).lastInsertId;
}

export async function getNoteById(id: number): Promise<Note | null> {
  const db = await getDb();
  const rows = await db.select<Note[]>("SELECT * FROM notes WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function getAllNotes(): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>("SELECT * FROM notes ORDER BY updated_at DESC");
}

export async function getRecentNotes(limit: number = 3): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>("SELECT * FROM notes ORDER BY updated_at DESC LIMIT $1", [limit]);
}

export async function updateNote(id: number, fields: Partial<Note>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k) => `${k} = $${keys.indexOf(k) + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(
    `UPDATE notes SET ${setClause}, updated_at = datetime('now') WHERE id = $1`,
    [id, ...values]
  );
}

export async function deleteNote(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM notes WHERE id = $1", [id]);
}

export async function searchNotes(query: string): Promise<Note[]> {
  const db = await getDb();
  return db.select<Note[]>(
    "SELECT * FROM notes WHERE title LIKE $1 OR content_markdown LIKE $1 ORDER BY updated_at DESC",
    [`%${query}%`]
  );
}
```

- [ ] **Step 8: Create src/db/repositories/check_ins.ts**

```ts
import { getDb } from "../index";
import type { CheckIn, CheckInInput } from "../types";

export async function createCheckIn(input: CheckInInput): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    "INSERT INTO check_ins (type, date, content_markdown) VALUES ($1, $2, $3)",
    [input.type, input.date, input.content_markdown]
  );
  return (result as any).lastInsertId;
}

export async function getCheckInsByType(type: string): Promise<CheckIn[]> {
  const db = await getDb();
  return db.select<CheckIn[]>("SELECT * FROM check_ins WHERE type = $1 ORDER BY date DESC", [type]);
}

export async function getLatestCheckInByType(type: string): Promise<CheckIn | null> {
  const db = await getDb();
  const rows = await db.select<CheckIn[]>(
    "SELECT * FROM check_ins WHERE type = $1 ORDER BY date DESC LIMIT 1", [type]
  );
  return rows.length > 0 ? rows[0] : null;
}

export async function getCheckInById(id: number): Promise<CheckIn | null> {
  const db = await getDb();
  const rows = await db.select<CheckIn[]>("SELECT * FROM check_ins WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}

export async function updateCheckIn(id: number, fields: Partial<CheckIn>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE check_ins SET ${setClause} WHERE id = $1`, [id, ...values]);
}

export async function deleteCheckIn(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM check_ins WHERE id = $1", [id]);
}
```

- [ ] **Step 9: Create src/db/repositories/calendar_events.ts**

```ts
import { getDb } from "../index";
import type { CalendarEventCache } from "../types";

export async function getCachedEventsForDate(date: string): Promise<CalendarEventCache[]> {
  const db = await getDb();
  return db.select<CalendarEventCache[]>(
    "SELECT * FROM calendar_events_cache WHERE date(start_time) = $1 ORDER BY start_time",
    [date]
  );
}

export async function getCachedEventsForDateRange(startDate: string, endDate: string): Promise<CalendarEventCache[]> {
  const db = await getDb();
  return db.select<CalendarEventCache[]>(
    "SELECT * FROM calendar_events_cache WHERE date(start_time) >= $1 AND date(start_time) <= $2 ORDER BY start_time",
    [startDate, endDate]
  );
}

export async function upsertCacheEvent(event: Omit<CalendarEventCache, 'id' | 'updated_at'>): Promise<void> {
  const db = await getDb();
  await db.execute(
    "INSERT INTO calendar_events_cache (google_event_id, title, start_time, end_time) VALUES ($1, $2, $3, $4) ON CONFLICT(google_event_id) DO UPDATE SET title = $2, start_time = $3, end_time = $4, updated_at = datetime('now')",
    [event.google_event_id, event.title, event.start_time, event.end_time]
  );
}

export async function clearCache(): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM calendar_events_cache");
}
```

---

### Task 5: Create daily_systems test (TDD)

**Files:**
- Create: `src/db/repositories/daily_systems.test.ts`

- [ ] **Step 1: Write the test**

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import "../test/mocks/tauri-sql";
import { logDailyLevel, getTodayLog, getEngagedCountForDate } from "./daily_systems";

describe("daily_systems repository", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("logDailyLevel inserts or updates log for today", async () => {
    const { mockExecute } = await import("../test/mocks/tauri-sql");
    mockExecute.mockResolvedValue(undefined);
    await logDailyLevel(1, "2026-07-13", "A");
    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO daily_system_logs (daily_system_id, log_date, level_hit) VALUES ($1, $2, $3) ON CONFLICT(daily_system_id, log_date) DO UPDATE SET level_hit = $3",
      [1, "2026-07-13", "A"]
    );
  });

  it("getTodayLog returns log for today", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ id: 1, daily_system_id: 1, log_date: "2026-07-13", level_hit: "B", created_at: "2026-07-13" }]);
    const result = await getTodayLog(1);
    expect(result).not.toBeNull();
    expect(result!.level_hit).toBe("B");
  });

  it("getEngagedCountForDate returns count", async () => {
    const { mockSelect } = await import("../test/mocks/tauri-sql");
    mockSelect.mockResolvedValue([{ count: 3 }]);
    const count = await getEngagedCountForDate("2026-07-13");
    expect(count).toBe(3);
  });
});
```

- [ ] **Step 2: Run all tests**

Run: `npx vitest run`
Expected: all tests pass (tasks + daily_systems + meta from Plan 1).

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: database schema, types, and all repositories"
```

---

## Self-Review

**Spec coverage:**
- ✅ tasks table with all fields (title, notes, due_date/time, completed, project/goal links, reminder, recurrence, tags, kanban_status, sort_order)
- ✅ projects table with goal link
- ✅ missions table with category
- ✅ big_goals table with mission link, who_does_this_serve
- ✅ checkpoint_goals table with big_goal link, completion tracking
- ✅ daily_systems table with ABC levels
- ✅ daily_system_logs table (one per day per system, UNIQUE constraint, no streaks)
- ✅ anti_goals table with big_goal link
- ✅ notes table with markdown content
- ✅ note_tags table
- ✅ check_ins table (monthly/annual/wants_review)
- ✅ calendar_events_cache table
- ✅ All TypeScript types
- ✅ All repository modules with CRUD
- ✅ Tests for tasks and daily_systems
- ✅ No priority field, no subtasks (per brief)
