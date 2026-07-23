use rusqlite::{params, Connection};

fn apply_migrations(connection: &Connection) {
    for migration in aria_lib::migrations::get_migrations() {
        connection.execute_batch(migration.sql).unwrap();
    }
}

#[test]
fn sqlite_plugin_registration_exposes_the_ordered_migration_catalog() {
    let _plugin = aria_lib::sqlite_plugin();
    let versions: Vec<i64> = aria_lib::migrations::get_migrations()
        .iter()
        .map(|migration| migration.version)
        .collect();

    assert_eq!(versions, (1..=13).collect::<Vec<_>>());
}

#[test]
fn migrations_enable_expected_cascades_when_foreign_keys_are_on() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations(&connection);
    connection
        .execute("INSERT INTO missions (id, title) VALUES (1, 'Health')", [])
        .unwrap();
    connection
        .execute(
            "INSERT INTO big_goals (id, mission_id, title) VALUES (2, 1, 'Move')",
            [],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO checkpoint_goals (id, big_goal_id, title) VALUES (3, 2, 'Walk')",
            [],
        )
        .unwrap();
    connection.execute("INSERT INTO daily_systems (id, checkpoint_goal_id, title, level_a, level_b, level_c) VALUES (4, 3, 'Steps', '1k', '5k', '10k')", []).unwrap();
    connection
        .execute(
            "INSERT INTO daily_system_logs (daily_system_id, log_date) VALUES (4, '2026-07-15')",
            [],
        )
        .unwrap();
    connection
        .execute("DELETE FROM checkpoint_goals WHERE id = 3", [])
        .unwrap();
    let count: i64 = connection
        .query_row("SELECT COUNT(*) FROM daily_system_logs", [], |row| {
            row.get(0)
        })
        .unwrap();
    assert_eq!(count, 0);
}

#[test]
fn fts_migration_backfills_rows_that_predate_the_index() {
    let connection = Connection::open_in_memory().unwrap();
    let migrations = aria_lib::migrations::get_migrations();
    for migration in migrations.iter().filter(|migration| migration.version <= 2) {
        connection.execute_batch(migration.sql).unwrap();
    }
    connection
        .execute(
            "INSERT INTO notes (id, title, content_markdown) VALUES (?1, ?2, ?3)",
            params![1, "Quiet pond", "Rain through a window"],
        )
        .unwrap();
    for migration in migrations.iter().filter(|migration| migration.version > 2) {
        connection.execute_batch(migration.sql).unwrap();
    }
    let count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM search_index WHERE search_index MATCH 'pond'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(count, 1);
}

#[test]
fn note_project_link_is_optional_and_project_delete_unlinks_note() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations(&connection);

    connection
        .execute(
            "INSERT INTO projects (id, name) VALUES (?1, ?2)",
            params![10, "Aria polish"],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO notes (id, title, content_markdown, project_id) VALUES (?1, ?2, ?3, ?4)",
            params![20, "Motion notes", "Body", 10],
        )
        .unwrap();

    connection
        .execute("DELETE FROM projects WHERE id = ?1", params![10])
        .unwrap();

    let project_id: Option<i64> = connection
        .query_row(
            "SELECT project_id FROM notes WHERE id = ?1",
            params![20],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(project_id, None);

    let note_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM notes WHERE id = ?1",
            params![20],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(note_count, 1);
}

#[test]
fn calendar_sync_state_records_success_for_an_empty_day() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations(&connection);

    connection
        .execute(
            "INSERT INTO calendar_sync_state (date_key, synced_at) VALUES (?1, ?2)",
            params!["2026-07-16", "2026-07-16T14:30:00.000Z"],
        )
        .unwrap();

    let synced_at: String = connection
        .query_row(
            "SELECT synced_at FROM calendar_sync_state WHERE date_key = ?1",
            params!["2026-07-16"],
            |row| row.get(0),
        )
        .unwrap();

    assert_eq!(synced_at, "2026-07-16T14:30:00.000Z");
}

#[test]
fn calendar_cache_upgrade_preserves_legacy_row_and_allows_one_google_event_per_day() {
    let connection = Connection::open_in_memory().unwrap();
    let migrations = aria_lib::migrations::get_migrations();
    for migration in migrations.iter().filter(|migration| migration.version <= 9) {
        connection.execute_batch(migration.sql).unwrap();
    }
    connection.execute(
        "INSERT INTO calendar_events_cache (id, google_event_id, title, start_time, end_time, date_key, all_day) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![7, "evt-1", "Overnight", "2026-07-16T23:00:00Z", "2026-07-17T01:00:00Z", "2026-07-16", 0],
    ).unwrap();
    connection
        .execute_batch(
            migrations
                .iter()
                .find(|migration| migration.version == 10)
                .unwrap()
                .sql,
        )
        .unwrap();

    connection.execute(
        "INSERT INTO calendar_events_cache (google_event_id, title, start_time, end_time, date_key, all_day) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params!["evt-1", "Overnight", "2026-07-16T23:00:00Z", "2026-07-17T01:00:00Z", "2026-07-17", 0],
    ).unwrap();
    let rows: Vec<(i64, String)> = connection.prepare(
        "SELECT id, date_key FROM calendar_events_cache WHERE google_event_id = 'evt-1' ORDER BY date_key"
    ).unwrap().query_map([], |row| Ok((row.get(0)?, row.get(1)?))).unwrap()
        .map(Result::unwrap).collect();
    assert_eq!(
        rows,
        vec![(7, "2026-07-16".to_string()), (8, "2026-07-17".to_string())]
    );
}

#[test]
fn performance_indexes_are_append_only_and_cover_bounded_reads() {
    let sql = aria_lib::migrations::get_migrations()
        .iter()
        .map(|migration| migration.sql)
        .collect::<String>();
    assert!(sql.contains("idx_tasks_due_reminder_pending"));
    assert!(sql.contains("idx_daily_systems_checkpoint_active"));
    assert!(sql.contains("idx_daily_logs_system_date"));
    assert!(sql.contains("idx_big_goals_mission_created"));
    assert!(sql.contains("idx_notes_updated_id"));
}

#[test]
fn migration_v13_creates_calendar_user_entries_tables() {
    let connection = Connection::open_in_memory().unwrap();
    connection
        .execute_batch("PRAGMA foreign_keys = ON;")
        .unwrap();
    apply_migrations(&connection);

    // calendar_entries columns
    let columns: Vec<String> = connection
        .prepare("PRAGMA table_info(calendar_entries)")
        .unwrap()
        .query_map([], |row| row.get::<_, String>(1))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    for col in &[
        "google_event_id",
        "title",
        "notes",
        "start_time",
        "end_time",
        "date_key",
        "all_day",
        "attendees_json",
        "meet_requested",
        "meet_url",
        "sync_status",
        "sync_error",
        "created_at",
        "updated_at",
        "deleted_at",
    ] {
        assert!(columns.contains(&col.to_string()), "missing column {col}");
    }

    // end_date_key on calendar_entries
    assert!(
        columns.contains(&"end_date_key".to_string()),
        "missing end_date_key on calendar_entries"
    );

    // end_date_key on calendar_events_cache
    let cache_columns: Vec<String> = connection
        .prepare("PRAGMA table_info(calendar_events_cache)")
        .unwrap()
        .query_map([], |row| row.get::<_, String>(1))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert!(
        cache_columns.contains(&"end_date_key".to_string()),
        "missing end_date_key on calendar_events_cache"
    );

    // calendar_sync_coverage
    let coverage_columns: Vec<String> = connection
        .prepare("PRAGMA table_info(calendar_sync_coverage)")
        .unwrap()
        .query_map([], |row| row.get::<_, String>(1))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    for col in &[
        "start_date_key",
        "end_date_key",
        "time_zone",
        "synced_at",
        "complete",
    ] {
        assert!(
            coverage_columns.contains(&col.to_string()),
            "missing column {col} in calendar_sync_coverage"
        );
    }

    // Partial unique index on non-null google_event_id
    let indexes: Vec<String> = connection
        .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'calendar_entries'",
        )
        .unwrap()
        .query_map([], |row| row.get::<_, String>(0))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert!(
        indexes.contains(&"idx_calendar_entries_google_id".to_string()),
        "missing partial unique index on google_event_id"
    );
}

fn seeded_connection(task_count: usize, note_count: usize) -> Connection {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    apply_migrations(&db);
    let tx = db.unchecked_transaction().unwrap();
    for id in 0..task_count {
        tx.execute(
            "INSERT INTO tasks (title, reminder_at, reminder_sent, completed) VALUES (?1, ?2, 0, 0)",
            params![format!("task-{id}"), "2026-07-18T09:00:00.000Z"],
        )
        .unwrap();
    }
    for id in 0..note_count {
        tx.execute(
            "INSERT INTO notes (title, content_markdown) VALUES (?1, ?2)",
            params![format!("note-{id}"), "x".repeat(2048)],
        )
        .unwrap();
    }
    tx.commit().unwrap();
    db
}

#[test]
fn bounded_task_read_uses_index() {
    let db = seeded_connection(10_000, 2_000);
    let details: Vec<String> = db
        .prepare(
            "EXPLAIN QUERY PLAN SELECT id, title FROM tasks WHERE reminder_at <= ?1 AND reminder_sent = 0 AND completed = 0 ORDER BY reminder_at LIMIT 50",
        )
        .unwrap()
        .query_map(params!["2026-07-18T12:00:00.000Z"], |row| row.get(3))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert!(
        details
            .iter()
            .any(|detail| detail.contains("idx_tasks_due_reminder_pending")),
        "{details:?}"
    );
}

#[test]
fn seeded_bounded_task_read_meets_latency_budget() {
    let db = seeded_connection(10_000, 2_000);
    let query = "SELECT id, title FROM tasks WHERE reminder_at <= ?1 AND reminder_sent = 0 AND completed = 0 ORDER BY reminder_at LIMIT 50";
    for _ in 0..5 {
        db.query_row(query, params!["2026-07-18T12:00:00.000Z"], |_| Ok(()))
            .unwrap();
    }
    let mut durations: Vec<u128> = Vec::new();
    for _ in 0..30 {
        let start = std::time::Instant::now();
        db.query_row(query, params!["2026-07-18T12:00:00.000Z"], |_| Ok(()))
            .unwrap();
        durations.push(start.elapsed().as_millis());
    }
    durations.sort_unstable();
    let p95 = durations[(durations.len() as f64 * 0.95).ceil() as usize - 1];
    assert!(p95 <= 100, "p95 latency {p95}ms exceeds 100ms budget");
}
