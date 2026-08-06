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
        Migration {
            version: 3,
            description: "create_fts5_search_index",
            sql: "
                CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
                    entity_type, entity_id, title, content
                );

                -- Triggers to keep search_index in sync with tasks
                CREATE TRIGGER IF NOT EXISTS tasks_ai AFTER INSERT ON tasks BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('task', new.id, new.title, new.notes);
                END;
                CREATE TRIGGER IF NOT EXISTS tasks_ad AFTER DELETE ON tasks BEGIN
                    DELETE FROM search_index WHERE entity_type = 'task' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS tasks_au AFTER UPDATE ON tasks BEGIN
                    DELETE FROM search_index WHERE entity_type = 'task' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('task', new.id, new.title, new.notes);
                END;

                -- Triggers for notes
                CREATE TRIGGER IF NOT EXISTS notes_ai AFTER INSERT ON notes BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('note', new.id, new.title, new.content_markdown);
                END;
                CREATE TRIGGER IF NOT EXISTS notes_ad AFTER DELETE ON notes BEGIN
                    DELETE FROM search_index WHERE entity_type = 'note' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS notes_au AFTER UPDATE ON notes BEGIN
                    DELETE FROM search_index WHERE entity_type = 'note' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('note', new.id, new.title, new.content_markdown);
                END;

                -- Triggers for projects
                CREATE TRIGGER IF NOT EXISTS projects_ai AFTER INSERT ON projects BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('project', new.id, new.name, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS projects_ad AFTER DELETE ON projects BEGIN
                    DELETE FROM search_index WHERE entity_type = 'project' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS projects_au AFTER UPDATE ON projects BEGIN
                    DELETE FROM search_index WHERE entity_type = 'project' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('project', new.id, new.name, new.description);
                END;

                -- Triggers for big_goals
                CREATE TRIGGER IF NOT EXISTS big_goals_ai AFTER INSERT ON big_goals BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('goal', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS big_goals_ad AFTER DELETE ON big_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'goal' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS big_goals_au AFTER UPDATE ON big_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'goal' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('goal', new.id, new.title, new.description);
                END;

                -- Triggers for checkpoint_goals
                CREATE TRIGGER IF NOT EXISTS checkpoints_ai AFTER INSERT ON checkpoint_goals BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('checkpoint', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS checkpoints_ad AFTER DELETE ON checkpoint_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'checkpoint' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS checkpoints_au AFTER UPDATE ON checkpoint_goals BEGIN
                    DELETE FROM search_index WHERE entity_type = 'checkpoint' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('checkpoint', new.id, new.title, new.description);
                END;

                -- Triggers for missions
                CREATE TRIGGER IF NOT EXISTS missions_ai AFTER INSERT ON missions BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('mission', new.id, new.title, new.description);
                END;
                CREATE TRIGGER IF NOT EXISTS missions_ad AFTER DELETE ON missions BEGIN
                    DELETE FROM search_index WHERE entity_type = 'mission' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS missions_au AFTER UPDATE ON missions BEGIN
                    DELETE FROM search_index WHERE entity_type = 'mission' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('mission', new.id, new.title, new.description);
                END;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "drop_unused_note_tags",
            sql: "DROP TABLE IF EXISTS note_tags;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "add_recurring_source_identity",
            sql: "
                ALTER TABLE tasks ADD COLUMN recurrence_source_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
                CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_recurrence_source
                ON tasks(recurrence_source_task_id)
                WHERE recurrence_source_task_id IS NOT NULL;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "backfill_fts_search_index",
            sql: "
                DELETE FROM search_index;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'task', id, title, notes FROM tasks;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'note', id, title, content_markdown FROM notes;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'project', id, name, description FROM projects;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'goal', id, title, description FROM big_goals;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'checkpoint', id, title, description FROM checkpoint_goals;
                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'mission', id, title, description FROM missions;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_calendar_day_and_all_day",
            sql: "
                ALTER TABLE calendar_events_cache ADD COLUMN date_key TEXT;
                ALTER TABLE calendar_events_cache ADD COLUMN all_day INTEGER NOT NULL DEFAULT 0;
                UPDATE calendar_events_cache SET date_key = substr(start_time, 1, 10) WHERE date_key IS NULL;
                CREATE INDEX IF NOT EXISTS idx_calendar_events_date_key ON calendar_events_cache(date_key);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "link_notes_to_projects",
            sql: "
                ALTER TABLE notes
                ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL;
                CREATE INDEX IF NOT EXISTS idx_notes_project_id ON notes(project_id);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "add_calendar_sync_state",
            sql: "
                CREATE TABLE IF NOT EXISTS calendar_sync_state (
                    date_key TEXT PRIMARY KEY,
                    synced_at TEXT NOT NULL
                );
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "make_calendar_cache_identity_day_scoped",
            sql: "
                CREATE TABLE calendar_events_cache_v10 (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    google_event_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    start_time TEXT NOT NULL,
                    end_time TEXT NOT NULL,
                    date_key TEXT NOT NULL,
                    all_day INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                    UNIQUE(google_event_id, date_key)
                );
                INSERT INTO calendar_events_cache_v10
                  (id, google_event_id, title, start_time, end_time, date_key, all_day, updated_at)
                SELECT id, google_event_id, title, start_time, end_time,
                       COALESCE(date_key, substr(start_time, 1, 10)),
                       COALESCE(all_day, 0), updated_at
                  FROM calendar_events_cache;
                DROP TABLE calendar_events_cache;
                ALTER TABLE calendar_events_cache_v10 RENAME TO calendar_events_cache;
                CREATE INDEX idx_calendar_events_date_key
                  ON calendar_events_cache(date_key);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "performance_bounded_read_indexes",
            sql: r#"
                CREATE INDEX IF NOT EXISTS idx_tasks_due_reminder_pending
                  ON tasks(reminder_at) WHERE reminder_at IS NOT NULL AND reminder_sent = 0 AND completed = 0;
                CREATE INDEX IF NOT EXISTS idx_daily_systems_checkpoint_active
                  ON daily_systems(checkpoint_goal_id, created_at) WHERE active = 1;
                CREATE INDEX IF NOT EXISTS idx_daily_logs_system_date
                  ON daily_system_logs(daily_system_id, log_date);
                CREATE INDEX IF NOT EXISTS idx_big_goals_mission_created
                  ON big_goals(mission_id, created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_notes_updated_id
                  ON notes(updated_at DESC, id DESC);
            "#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "create_habits_tables",
            sql: "
                CREATE TABLE IF NOT EXISTS habits (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT,
                    schedule_type TEXT NOT NULL,
                    schedule_config TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    active INTEGER NOT NULL DEFAULT 1
                );

                CREATE TABLE IF NOT EXISTS habit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    habit_id INTEGER NOT NULL,
                    log_date TEXT NOT NULL,
                    done INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
                    UNIQUE(habit_id, log_date)
                );

                CREATE INDEX IF NOT EXISTS idx_habit_logs_habit_date
                  ON habit_logs(habit_id, log_date);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "add_calendar_user_entries",
            sql: r#"
                CREATE TABLE calendar_entries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    google_event_id TEXT,
                    title TEXT NOT NULL,
                    notes TEXT NOT NULL DEFAULT '',
                    start_time TEXT NOT NULL,
                    end_time TEXT NOT NULL,
                    date_key TEXT NOT NULL,
                    end_date_key TEXT,
                    all_day INTEGER NOT NULL DEFAULT 0,
                    attendees_json TEXT NOT NULL DEFAULT '[]',
                    meet_requested INTEGER NOT NULL DEFAULT 0,
                    meet_url TEXT,
                    sync_status TEXT NOT NULL DEFAULT 'pending',
                    sync_error TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                    deleted_at TEXT
                );
                CREATE UNIQUE INDEX idx_calendar_entries_google_id
                  ON calendar_entries(google_event_id)
                  WHERE google_event_id IS NOT NULL;
                CREATE INDEX idx_calendar_entries_range
                  ON calendar_entries(start_time, end_time);
                CREATE INDEX idx_calendar_entries_date_key
                  ON calendar_entries(date_key);
                ALTER TABLE calendar_events_cache ADD COLUMN notes TEXT NOT NULL DEFAULT '';
                ALTER TABLE calendar_events_cache ADD COLUMN attendees_json TEXT NOT NULL DEFAULT '[]';
                ALTER TABLE calendar_events_cache ADD COLUMN meet_url TEXT;
                ALTER TABLE calendar_events_cache ADD COLUMN end_date_key TEXT;
                UPDATE calendar_events_cache
                  SET end_date_key = end_time
                  WHERE all_day = 1;
                CREATE TABLE calendar_sync_coverage (
                    start_date_key TEXT NOT NULL,
                    end_date_key TEXT NOT NULL,
                    time_zone TEXT NOT NULL,
                    synced_at TEXT NOT NULL,
                    complete INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (start_date_key, end_date_key, time_zone)
                );
                CREATE INDEX idx_calendar_sync_coverage_synced
                  ON calendar_sync_coverage(synced_at);
            "#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "add_habit_fts5_search_triggers",
            kind: MigrationKind::Up,
            sql: r#"
                CREATE TRIGGER IF NOT EXISTS habit_search_ai
                AFTER INSERT ON habits
                BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('habit', NEW.id, NEW.title, IFNULL(NEW.description, ''));
                END;

                CREATE TRIGGER IF NOT EXISTS habit_search_au
                AFTER UPDATE OF title, description ON habits
                BEGIN
                    DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('habit', NEW.id, NEW.title, IFNULL(NEW.description, ''));
                END;

                CREATE TRIGGER IF NOT EXISTS habit_search_ad
                AFTER DELETE ON habits
                BEGIN
                    DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
                END;

                CREATE TRIGGER IF NOT EXISTS habit_search_archive
                AFTER UPDATE OF active ON habits
                WHEN NEW.active = 0
                BEGIN
                    DELETE FROM search_index WHERE entity_type = 'habit' AND entity_id = OLD.id;
                END;
            "#,
        },
        Migration {
            version: 15,
            description: "add_habit_skips_table",
            kind: MigrationKind::Up,
            sql: r#"
                CREATE TABLE IF NOT EXISTS habit_skips (
                    habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
                    skip_date TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                    PRIMARY KEY (habit_id, skip_date)
                );
            "#,
        },
        Migration {
            version: 16,
            description: "add_habit_paused_until",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE habits ADD COLUMN paused_until TEXT;
            "#,
        },
        Migration {
            version: 17,
            description: "create_databases_tables",
            kind: MigrationKind::Up,
            sql: r#"
                CREATE TABLE IF NOT EXISTS databases (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    icon TEXT NOT NULL DEFAULT 'Database',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS database_columns (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    column_type TEXT NOT NULL CHECK(column_type IN ('text','number','date','select','multi_select','checkbox','url','currency','rating')),
                    config TEXT NOT NULL DEFAULT '{}',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS database_rows (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE IF NOT EXISTS database_cells (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    row_id INTEGER NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE,
                    column_id INTEGER NOT NULL REFERENCES database_columns(id) ON DELETE CASCADE,
                    value TEXT,
                    UNIQUE(row_id, column_id)
                );

                CREATE INDEX IF NOT EXISTS idx_database_columns_db ON database_columns(database_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_database_rows_db ON database_rows(database_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_database_cells_row ON database_cells(row_id);
                CREATE INDEX IF NOT EXISTS idx_database_cells_col ON database_cells(column_id);
            "#,
        },
        Migration {
            version: 18,
            description: "add_database_fts5_triggers",
            sql: "
                CREATE TRIGGER IF NOT EXISTS database_cells_ai AFTER INSERT ON database_cells
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row',
                        NEW.row_id,
                        COALESCE(
                            (SELECT c.value FROM database_cells c
                             JOIN database_columns col ON c.column_id = col.id
                             WHERE c.row_id = NEW.row_id AND col.column_type = 'text'
                             ORDER BY col.sort_order LIMIT 1),
                            'Row ' || NEW.row_id
                        ),
                        (SELECT GROUP_CONCAT(c.value, ' ')
                         FROM database_cells c
                         WHERE c.row_id = NEW.row_id AND c.value IS NOT NULL AND c.value != ''
                        );
                END;

                CREATE TRIGGER IF NOT EXISTS database_cells_au AFTER UPDATE ON database_cells
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row',
                        NEW.row_id,
                        COALESCE(
                            (SELECT c.value FROM database_cells c
                             JOIN database_columns col ON c.column_id = col.id
                             WHERE c.row_id = NEW.row_id AND col.column_type = 'text'
                             ORDER BY col.sort_order LIMIT 1),
                            'Row ' || NEW.row_id
                        ),
                        (SELECT GROUP_CONCAT(c.value, ' ')
                         FROM database_cells c
                         WHERE c.row_id = NEW.row_id AND c.value IS NOT NULL AND c.value != ''
                        );
                END;

                CREATE TRIGGER IF NOT EXISTS database_cells_ad AFTER DELETE ON database_cells
                BEGIN
                    DELETE FROM search_index
                    WHERE entity_type = 'database_row' AND entity_id = OLD.row_id;

                    INSERT INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row',
                        OLD.row_id,
                        COALESCE(
                            (SELECT c.value FROM database_cells c
                             JOIN database_columns col ON c.column_id = col.id
                             WHERE c.row_id = OLD.row_id AND col.column_type = 'text'
                             ORDER BY col.sort_order LIMIT 1),
                            'Row ' || OLD.row_id
                        ),
                        (SELECT GROUP_CONCAT(c.value, ' ')
                         FROM database_cells c
                         WHERE c.row_id = OLD.row_id AND c.value IS NOT NULL AND c.value != ''
                        )
                    WHERE EXISTS (SELECT 1 FROM database_rows WHERE id = OLD.row_id);
                END;

                CREATE TRIGGER IF NOT EXISTS database_rows_ad AFTER DELETE ON database_rows
                BEGIN
                    DELETE FROM search_index
                    WHERE entity_type = 'database_row' AND entity_id = OLD.id;
                END;

                INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                SELECT
                    'database_row',
                    r.id,
                    COALESCE(
                        (SELECT c.value FROM database_cells c
                         JOIN database_columns col ON c.column_id = col.id
                         WHERE c.row_id = r.id AND col.column_type = 'text'
                         ORDER BY col.sort_order LIMIT 1),
                        'Row ' || r.id
                    ),
                    (SELECT GROUP_CONCAT(c.value, ' ')
                     FROM database_cells c
                     WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''
                    )
                FROM database_rows r;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 19,
            description: "database_workspace_foundation",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE database_rows ADD COLUMN title TEXT NOT NULL DEFAULT '';
                ALTER TABLE database_rows ADD COLUMN body TEXT NOT NULL DEFAULT '';

                UPDATE database_rows
                SET title = COALESCE(
                    (
                        SELECT c.value
                        FROM database_cells c
                        JOIN database_columns col ON col.id = c.column_id
                        WHERE c.row_id = database_rows.id
                          AND col.column_type = 'text'
                          AND c.value IS NOT NULL
                          AND c.value != ''
                        ORDER BY col.sort_order, col.created_at
                        LIMIT 1
                    ),
                    'Row ' || database_rows.id
                )
                WHERE title = '';

                DROP TRIGGER IF EXISTS database_cells_ai;
                DROP TRIGGER IF EXISTS database_cells_au;
                DROP TRIGGER IF EXISTS database_cells_ad;
                DROP TRIGGER IF EXISTS database_rows_ad;
                DROP TRIGGER IF EXISTS database_rows_ai;
                DROP TRIGGER IF EXISTS database_rows_au;

                PRAGMA foreign_keys = OFF;

                ALTER TABLE database_columns RENAME TO database_columns_v18;
                ALTER TABLE database_cells RENAME TO database_cells_v18;

                CREATE TABLE database_columns (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    column_type TEXT NOT NULL CHECK(column_type IN ('text','number','date','select','multi_select','checkbox','url','currency','rating','relation')),
                    config TEXT NOT NULL DEFAULT '{}',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                INSERT INTO database_columns (id, database_id, name, column_type, config, sort_order, created_at)
                SELECT id, database_id, name, column_type, config, sort_order, created_at
                FROM database_columns_v18;

                CREATE TABLE database_cells (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    row_id INTEGER NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE,
                    column_id INTEGER NOT NULL REFERENCES database_columns(id) ON DELETE CASCADE,
                    value TEXT,
                    UNIQUE(row_id, column_id)
                );

                INSERT INTO database_cells (id, row_id, column_id, value)
                SELECT id, row_id, column_id, value
                FROM database_cells_v18;

                DROP TABLE database_cells_v18;
                DROP TABLE database_columns_v18;

                CREATE INDEX IF NOT EXISTS idx_database_columns_db ON database_columns(database_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_database_rows_db ON database_rows(database_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_database_cells_row ON database_cells(row_id);
                CREATE INDEX IF NOT EXISTS idx_database_cells_col ON database_cells(column_id);

                PRAGMA foreign_keys = ON;

                CREATE TABLE database_views (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    database_id INTEGER NOT NULL REFERENCES databases(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    view_type TEXT NOT NULL CHECK(view_type IN ('table', 'board')),
                    config TEXT NOT NULL DEFAULT '{}',
                    is_system INTEGER NOT NULL DEFAULT 0,
                    is_default INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL DEFAULT (datetime('now')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE INDEX idx_database_views_db ON database_views(database_id, sort_order);

                INSERT INTO database_views (
                    database_id, name, view_type, config, is_system, is_default, sort_order
                )
                SELECT d.id, 'All items', 'table', '{}', 1, 1, 0
                FROM databases d
                WHERE NOT EXISTS (
                    SELECT 1 FROM database_views v WHERE v.database_id = d.id
                );

                CREATE TRIGGER database_rows_ai AFTER INSERT ON database_rows
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row', NEW.id,
                        COALESCE(NULLIF(NEW.title, ''), 'Row ' || NEW.id),
                        TRIM(COALESCE(NEW.title, '') || ' ' || COALESCE(NEW.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = NEW.id AND c.value IS NOT NULL AND c.value != ''), ''));
                END;

                CREATE TRIGGER database_rows_au AFTER UPDATE OF title, body ON database_rows
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row', NEW.id,
                        COALESCE(NULLIF(NEW.title, ''), 'Row ' || NEW.id),
                        TRIM(COALESCE(NEW.title, '') || ' ' || COALESCE(NEW.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = NEW.id AND c.value IS NOT NULL AND c.value != ''), ''));
                END;

                CREATE TRIGGER database_cells_ai AFTER INSERT ON database_cells
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row', r.id,
                        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
                        TRIM(COALESCE(r.title, '') || ' ' || COALESCE(r.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''), ''))
                    FROM database_rows r WHERE r.id = NEW.row_id;
                END;

                CREATE TRIGGER database_cells_au AFTER UPDATE ON database_cells
                BEGIN
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row', r.id,
                        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
                        TRIM(COALESCE(r.title, '') || ' ' || COALESCE(r.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''), ''))
                    FROM database_rows r WHERE r.id = NEW.row_id;
                END;

                CREATE TRIGGER database_cells_ad AFTER DELETE ON database_cells
                BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database_row' AND entity_id = OLD.row_id;
                    INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                    SELECT
                        'database_row', r.id,
                        COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
                        TRIM(COALESCE(r.title, '') || ' ' || COALESCE(r.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''), ''))
                    FROM database_rows r WHERE r.id = OLD.row_id;
                END;

                CREATE TRIGGER database_rows_ad AFTER DELETE ON database_rows
                BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database_row' AND entity_id = OLD.id;
                END;

                DELETE FROM search_index WHERE entity_type = 'database_row';

                INSERT OR REPLACE INTO search_index (entity_type, entity_id, title, content)
                SELECT
                    'database_row', r.id,
                    COALESCE(NULLIF(r.title, ''), 'Row ' || r.id),
                    TRIM(COALESCE(r.title, '') || ' ' || COALESCE(r.body, '') || ' ' || COALESCE((SELECT GROUP_CONCAT(c.value, ' ') FROM database_cells c WHERE c.row_id = r.id AND c.value IS NOT NULL AND c.value != ''), ''))
                FROM database_rows r;
            "#,
        },
        Migration {
            version: 20,
            description: "index_database_names_in_search",
            kind: MigrationKind::Up,
            sql: "
                CREATE TRIGGER IF NOT EXISTS databases_ai AFTER INSERT ON databases BEGIN
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('database', new.id, new.name, new.name);
                END;
                CREATE TRIGGER IF NOT EXISTS databases_ad AFTER DELETE ON databases BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database' AND entity_id = old.id;
                END;
                CREATE TRIGGER IF NOT EXISTS databases_au AFTER UPDATE ON databases BEGIN
                    DELETE FROM search_index WHERE entity_type = 'database' AND entity_id = old.id;
                    INSERT INTO search_index(entity_type, entity_id, title, content)
                    VALUES ('database', new.id, new.name, new.name);
                END;

                INSERT INTO search_index(entity_type, entity_id, title, content)
                  SELECT 'database', id, name, name FROM databases;
            ",
        },
    ]
}
