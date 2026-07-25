use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum CaptureKind {
    Task,
    Note,
    Reminder,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureSaveRequest {
    kind: CaptureKind,
    title: String,
    local_date: String,
}

#[tauri::command]
pub fn capture_save(app: AppHandle, request: CaptureSaveRequest) -> Result<(), String> {
    let title = request.title.trim().to_string();
    if title.is_empty()
        || !request
            .local_date
            .chars()
            .all(|c| c.is_ascii_digit() || c == '-')
    {
        return Err("Quick capture needs a title and YYYY-MM-DD local date".into());
    }
    let path = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("aria.db");
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection
        .busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    save(&connection, request, &title).map_err(|e| e.to_string())
}

fn save(connection: &Connection, request: CaptureSaveRequest, title: &str) -> rusqlite::Result<()> {
    let title = title.to_string();
    match request.kind {
        CaptureKind::Note => {
            connection.execute(
                "INSERT INTO notes (title, content_markdown) VALUES (?1, ?1)",
                params![&title],
            )?;
        }
        CaptureKind::Task => {
            connection.execute(
                "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES (?1, '', ?2, NULL, NULL, NULL, NULL, NULL, '[]')",
                params![&title, request.local_date],
            )?;
        }
        CaptureKind::Reminder => {
            connection.execute(
                "INSERT INTO tasks (title, notes, due_date, due_time, project_id, goal_id, reminder_at, recurrence_rule, tags) VALUES (?1, '', ?2, NULL, NULL, NULL, ?3, NULL, '[]')",
                params![&title, request.local_date, format!("{}T09:00:00", request.local_date)],
            )?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reminder_is_parameterized_and_uses_the_default_local_time() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE tasks (title TEXT, notes TEXT, due_date TEXT, due_time TEXT, project_id INTEGER, goal_id INTEGER, reminder_at TEXT, recurrence_rule TEXT, tags TEXT);",
            )
            .unwrap();
        save(
            &connection,
            CaptureSaveRequest {
                kind: CaptureKind::Reminder,
                title: "a'); DROP TABLE tasks; --".into(),
                local_date: "2026-07-18".into(),
            },
            "a'); DROP TABLE tasks; --",
        )
        .unwrap();
        assert_eq!(
            connection
                .query_row("SELECT reminder_at FROM tasks", [], |row| row
                    .get::<_, String>(0))
                .unwrap(),
            "2026-07-18T09:00:00"
        );
    }
}
