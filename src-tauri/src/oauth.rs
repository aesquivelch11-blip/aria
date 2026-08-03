use crate::credentials;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::{distributions::Alphanumeric, Rng};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    io::{ErrorKind, Read, Write},
    net::TcpListener,
    thread,
    time::{Duration, Instant},
};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const CALENDAR_API: &str = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const SCOPE: &str = "https://www.googleapis.com/auth/calendar.events";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthAuthorization {
    pub code: String,
    pub redirect_uri: String,
    pub code_verifier: String,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: Option<String>,
    refresh_token: Option<String>,
    expires_in: Option<u64>,
}

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DateTimeFields {
    pub date_time: Option<String>,
    pub date: Option<String>,
}

#[derive(Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarItem {
    pub id: String,
    pub summary: Option<String>,
    pub start: Option<DateTimeFields>,
    pub end: Option<DateTimeFields>,
    pub description: Option<String>,
    pub attendees: Option<Vec<GoogleAttendee>>,
    pub conference_data: Option<GoogleConferenceData>,
    pub html_link: Option<String>,
    pub recurring_event_id: Option<String>,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct GoogleAttendee {
    pub email: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_status: Option<String>,
}

#[derive(Deserialize, Serialize, Clone, Default)]
pub struct GoogleConferenceData {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub conference_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entry_points: Option<Vec<GoogleConferenceEntryPoint>>,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct GoogleConferenceEntryPoint {
    pub uri: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub entry_point_type: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleCalendarApiResponse {
    items: Option<Vec<GoogleCalendarItem>>,
    #[serde(rename = "nextPageToken")]
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarEventsRequest {
    pub client_id: String,
    pub client_secret: String,
    pub time_min: String,
    pub time_max: String,
    pub time_zone: String,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum GoogleCalendarEventsResult {
    Events {
        items: Vec<GoogleCalendarItem>,
    },
    #[serde(rename = "auth-expired")]
    AuthExpired,
    #[serde(rename = "request-failed")]
    RequestFailed {
        status: u16,
    },
}

// Input for create/update builder
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarEventInput {
    pub google_event_id: Option<String>,
    pub title: String,
    pub notes: String,
    pub start_date: String,
    pub end_date: String,
    pub start_time: String,
    pub end_time: String,
    pub time_zone: String,
    pub all_day: bool,
    pub attendees: Vec<String>,
    pub add_meet: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarCreateRequest {
    pub client_id: String,
    pub client_secret: String,
    pub title: String,
    pub notes: String,
    pub start_date: String,
    pub end_date: String,
    pub start_time: String,
    pub end_time: String,
    pub time_zone: String,
    pub all_day: bool,
    pub attendees: Vec<String>,
    pub add_meet: bool,
    #[serde(default)]
    pub google_event_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarUpdateRequest {
    pub client_id: String,
    pub client_secret: String,
    pub google_event_id: String,
    pub title: String,
    pub notes: String,
    pub start_date: String,
    pub end_date: String,
    pub start_time: String,
    pub end_time: String,
    pub time_zone: String,
    pub all_day: bool,
    pub attendees: Vec<String>,
    pub add_meet: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCalendarDeleteRequest {
    pub client_id: String,
    pub client_secret: String,
    pub google_event_id: String,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum GoogleCalendarMutationResult {
    Success {
        #[serde(skip_serializing_if = "Option::is_none")]
        event: Option<GoogleCalendarItem>,
    },
    #[serde(rename = "auth-expired")]
    AuthExpired,
    #[serde(rename = "request-failed")]
    RequestFailed {
        status: u16,
        #[serde(skip_serializing_if = "Option::is_none")]
        reason: Option<String>,
        message: String,
    },
}

fn random_value(length: usize) -> String {
    rand::thread_rng()
        .sample_iter(&Alphanumeric)
        .take(length)
        .map(char::from)
        .collect()
}

fn parse_callback_request(request: &str, expected_state: &str) -> Result<String, String> {
    let target = request
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .ok_or_else(|| "Malformed OAuth callback".to_string())?;
    let callback = Url::parse(&format!("http://127.0.0.1{target}"))
        .map_err(|_| "Malformed OAuth callback URL".to_string())?;
    let params: std::collections::HashMap<_, _> = callback.query_pairs().into_owned().collect();
    if params.get("state").map(String::as_str) != Some(expected_state) {
        return Err("OAuth state mismatch".to_string());
    }
    if let Some(error) = params.get("error") {
        return Err(format!("Google authorization failed: {error}"));
    }
    params
        .get("code")
        .cloned()
        .ok_or_else(|| "OAuth code missing".to_string())
}

fn write_browser_response(stream: &mut std::net::TcpStream, success: bool) {
    let body = if success {
        "<html><body><h1>Calendar connected</h1><p>You can close this window and return to Aria.</p></body></html>"
    } else {
        "<html><body><h1>Calendar connection failed</h1><p>Return to Aria and try again.</p></body></html>"
    };
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(), body
    );
    let _ = stream.write_all(response.as_bytes());
}

async fn wait_for_google_authorization(
    app: AppHandle,
    client_id: &str,
) -> Result<OAuthAuthorization, String> {
    if client_id.trim().is_empty() {
        return Err("Google Calendar client ID is not configured".to_string());
    }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    listener
        .set_nonblocking(true)
        .map_err(|error| error.to_string())?;
    let port = listener
        .local_addr()
        .map_err(|error| error.to_string())?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");
    let state = random_value(48);
    let verifier = random_value(64);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));

    let mut auth_url = Url::parse(AUTH_URL).map_err(|error| error.to_string())?;
    auth_url
        .query_pairs_mut()
        .append_pair("client_id", client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPE)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("state", &state)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256");
    app.opener()
        .open_url(auth_url.as_str(), None::<&str>)
        .map_err(|error| error.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        loop {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let mut buffer = [0_u8; 8192];
                    let count = stream
                        .read(&mut buffer)
                        .map_err(|error| error.to_string())?;
                    let request = String::from_utf8_lossy(&buffer[..count]);
                    let code = parse_callback_request(&request, &state);
                    write_browser_response(&mut stream, code.is_ok());
                    return code.map(|code| OAuthAuthorization {
                        code,
                        redirect_uri,
                        code_verifier: verifier,
                    });
                }
                Err(error) if error.kind() == ErrorKind::WouldBlock => {
                    if Instant::now() >= deadline {
                        return Err("Google authorization timed out".to_string());
                    }
                    thread::sleep(Duration::from_millis(100));
                }
                Err(error) => return Err(error.to_string()),
            }
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to create HTTP client")
}

async fn exchange_code(
    client_id: &str,
    client_secret: &str,
    authorization: &OAuthAuthorization,
) -> Result<TokenResponse, String> {
    // Google "Desktop app" OAuth clients require client_secret at the token
    // endpoint even with PKCE. The secret is not confidential for installed apps.
    let params: Vec<(&str, &str)> = vec![
        ("code", authorization.code.as_str()),
        ("client_id", client_id),
        ("client_secret", client_secret),
        ("redirect_uri", authorization.redirect_uri.as_str()),
        ("grant_type", "authorization_code"),
        ("code_verifier", authorization.code_verifier.as_str()),
    ];
    let response = http_client()
        .post(TOKEN_URL)
        .form(&params)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!(
            "Google token exchange failed: {}",
            response.status()
        ));
    }
    response
        .json::<TokenResponse>()
        .await
        .map_err(|e| e.to_string())
}

async fn refresh_access_token(
    client_id: &str,
    client_secret: &str,
) -> Result<Option<String>, String> {
    let refresh_token = match credentials::get_refresh_token()? {
        Some(t) => {
            eprintln!(
                "[calendar-sync] refresh_access_token: token found in keyring (length: {})",
                t.len()
            );
            t
        }
        None => {
            eprintln!("[calendar-sync] refresh_access_token: no refresh token in keyring");
            return Ok(None);
        }
    };
    let params: Vec<(&str, &str)> = vec![
        ("refresh_token", refresh_token.as_str()),
        ("client_id", client_id),
        ("client_secret", client_secret),
        ("grant_type", "refresh_token"),
    ];
    let response = http_client()
        .post(TOKEN_URL)
        .form(&params)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if response.status().as_u16() == 400 || response.status().as_u16() == 401 {
        let _ = credentials::delete_refresh_token();
        eprintln!("[calendar-sync] refresh_access_token: 400/401 deleting stored token");
        return Ok(None);
    }
    if !response.status().is_success() {
        return Err(format!("Token refresh failed: {}", response.status()));
    }
    let data = response
        .json::<TokenResponse>()
        .await
        .map_err(|e| e.to_string())?;
    eprintln!(
        "[calendar-sync] refresh_access_token: success, new access_token length: {}",
        data.access_token.as_ref().map_or(0, |s| s.len())
    );
    Ok(data.access_token)
}

/// Build the Google Calendar API event resource JSON body from an input.
fn event_resource(request: &GoogleCalendarEventInput) -> serde_json::Value {
    let mut body = serde_json::Map::new();

    body.insert("summary".to_string(), json!(request.title));

    if !request.notes.is_empty() {
        body.insert("description".to_string(), json!(request.notes));
    }

    if request.all_day {
        body.insert(
            "start".to_string(),
            json!({
                "date": request.start_date,
            }),
        );
        body.insert(
            "end".to_string(),
            json!({
                "date": request.end_date,
            }),
        );
    } else {
        let start_dt = format!("{}T{}:00", request.start_date, request.start_time);
        let end_dt = format!("{}T{}:00", request.end_date, request.end_time);
        body.insert(
            "start".to_string(),
            json!({
                "dateTime": start_dt,
                "timeZone": request.time_zone,
            }),
        );
        body.insert(
            "end".to_string(),
            json!({
                "dateTime": end_dt,
                "timeZone": request.time_zone,
            }),
        );
    }

    if !request.attendees.is_empty() {
        let attendees: Vec<serde_json::Value> = request
            .attendees
            .iter()
            .map(|email| json!({"email": email}))
            .collect();
        body.insert("attendees".to_string(), json!(attendees));
    }

    if request.add_meet {
        body.insert(
            "conferenceData".to_string(),
            json!({
                "createRequest": {
                    "requestId": format!("meet-{}", random_value(8)),
                }
            }),
        );
    }

    if let Some(ref event_id) = request.google_event_id {
        body.insert("id".to_string(), json!(event_id));
    }

    let result = serde_json::Value::Object(body);
    eprintln!(
        "[calendar-sync] event_resource body: {}",
        serde_json::to_string_pretty(&result).unwrap_or_default()
    );
    result
}

/// Build query parameters for a calendar event mutation request.
fn event_query(request: &GoogleCalendarCreateRequest) -> Vec<(&'static str, String)> {
    let mut params = vec![("sendUpdates", "all".to_string())];
    if request.add_meet {
        params.push(("conferenceDataVersion", "1".to_string()));
    }
    params
}

/// Collect items across all API response pages.
fn flatten_api_pages(pages: &[GoogleCalendarApiResponse]) -> Vec<GoogleCalendarItem> {
    pages
        .iter()
        .flat_map(|p| p.items.clone().unwrap_or_default())
        .collect()
}

/// Fetch all items from a paginated Google Calendar API endpoint.
async fn fetch_all_pages(
    client: &reqwest::Client,
    url: &str,
    access_token: &str,
    params: &[(&str, String)],
) -> Result<Vec<GoogleCalendarItem>, String> {
    let mut all_items: Vec<GoogleCalendarItem> = Vec::new();
    let mut page_token: Option<String> = None;

    loop {
        let mut query_params: Vec<(&str, &str)> =
            params.iter().map(|(k, v)| (*k, v.as_str())).collect();
        if let Some(ref token) = page_token {
            query_params.push(("pageToken", token.as_str()));
        }

        let response = client
            .get(url)
            .bearer_auth(access_token)
            .query(&query_params)
            .send()
            .await
            .map_err(|e| e.to_string())?;

        let status = response.status().as_u16();
        if !response.status().is_success() {
            let body = response.text().await.unwrap_or_default();
            let reason = parse_error_reason(&body);
            if status == 401 || reason.is_some_and(|r| reason_is_auth_expired(&r)) {
                return Err("auth-expired".to_string());
            }
            return Err(format!("request-failed:{}", status));
        }

        let api_response = response
            .json::<GoogleCalendarApiResponse>()
            .await
            .map_err(|e| e.to_string())?;

        if let Some(items) = api_response.items {
            all_items.extend(items);
        }

        match api_response.next_page_token {
            Some(token) => page_token = Some(token),
            None => break,
        }
    }

    Ok(all_items)
}

// ─── Tauri commands ───────────────────────────────────────────────────────────

#[tauri::command]
pub async fn connect_google_calendar(
    app: AppHandle,
    client_id: String,
    client_secret: String,
) -> Result<bool, String> {
    let authorization = wait_for_google_authorization(app, &client_id).await?;
    let token = exchange_code(&client_id, &client_secret, &authorization).await?;
    let refresh = token
        .refresh_token
        .ok_or("Google did not return a refresh token")?;
    credentials::store_refresh_token(&refresh)?;
    Ok(true)
}

#[tauri::command]
pub fn google_calendar_authenticated() -> Result<bool, String> {
    Ok(credentials::get_refresh_token()?.is_some())
}

#[tauri::command]
pub fn disconnect_google_calendar() -> Result<(), String> {
    credentials::delete_refresh_token()
}

#[tauri::command]
pub async fn get_google_calendar_events(
    request: GoogleCalendarEventsRequest,
) -> Result<GoogleCalendarEventsResult, String> {
    let Some(access_token) =
        refresh_access_token(&request.client_id, &request.client_secret).await?
    else {
        return Ok(GoogleCalendarEventsResult::AuthExpired);
    };
    let params: Vec<(&str, String)> = vec![
        ("timeMin", request.time_min),
        ("timeMax", request.time_max),
        ("timeZone", request.time_zone),
        ("singleEvents", "true".to_string()),
        ("orderBy", "startTime".to_string()),
        ("maxResults", "2500".to_string()),
    ];
    match fetch_all_pages(&http_client(), CALENDAR_API, &access_token, &params).await {
        Ok(items) => Ok(GoogleCalendarEventsResult::Events { items }),
        Err(err) if err == "auth-expired" => Ok(GoogleCalendarEventsResult::AuthExpired),
        Err(err) => {
            let status = err
                .strip_prefix("request-failed:")
                .and_then(|s| s.parse().ok())
                .unwrap_or(0);
            Ok(GoogleCalendarEventsResult::RequestFailed { status })
        }
    }
}

fn reason_is_auth_expired(reason: &str) -> bool {
    matches!(
        reason,
        "authError" | "invalidCredentials" | "insufficientPermissions"
    )
}

/// Extract the error reason from a Google API error response body.
fn parse_error_reason(body: &str) -> Option<String> {
    let parsed: serde_json::Value = serde_json::from_str(body).ok()?;
    let error = parsed.get("error")?;
    error
        .get("errors")?
        .as_array()?
        .first()?
        .get("reason")?
        .as_str()
        .map(|s| s.to_string())
}

async fn handle_mutation_error(response: reqwest::Response) -> GoogleCalendarMutationResult {
    let status = response.status().as_u16();
    if status == 401 {
        return GoogleCalendarMutationResult::AuthExpired;
    }
    let message = response.text().await.unwrap_or_default();
    let reason = parse_error_reason(&message);

    if reason.as_ref().is_some_and(|r| reason_is_auth_expired(r)) {
        GoogleCalendarMutationResult::AuthExpired
    } else {
        GoogleCalendarMutationResult::RequestFailed {
            status,
            reason,
            message,
        }
    }
}

#[tauri::command]
pub async fn create_google_calendar_event(
    request: GoogleCalendarCreateRequest,
) -> Result<GoogleCalendarMutationResult, String> {
    let token_result = refresh_access_token(&request.client_id, &request.client_secret)
        .await
        .map_err(|e| GoogleCalendarMutationResult::RequestFailed {
            status: 0,
            reason: Some("token-refresh-error".to_string()),
            message: e,
        });
    let access_token = match token_result {
        Ok(Some(token)) => token,
        Ok(None) => {
            eprintln!(
                "[calendar-sync] create_google_calendar_event: AuthExpired (no refresh token)"
            );
            return Ok(GoogleCalendarMutationResult::AuthExpired);
        }
        Err(result) => return Ok(result),
    };
    eprintln!("[calendar-sync] create_google_calendar_event: access_token obtained");

    let input = GoogleCalendarEventInput {
        google_event_id: request.google_event_id.clone(),
        title: request.title.clone(),
        notes: request.notes.clone(),
        start_date: request.start_date.clone(),
        end_date: request.end_date.clone(),
        start_time: request.start_time.clone(),
        end_time: request.end_time.clone(),
        time_zone: request.time_zone.clone(),
        all_day: request.all_day,
        attendees: request.attendees.clone(),
        add_meet: request.add_meet,
    };
    let body = event_resource(&input);
    eprintln!("[calendar-sync] create_google_calendar_event: sending POST to primary/events");
    let query = event_query(&request);
    let query_refs: Vec<(&str, &str)> = query.iter().map(|(k, v)| (*k, v.as_str())).collect();

    let response = match http_client()
        .post(CALENDAR_API)
        .bearer_auth(&access_token)
        .query(&query_refs)
        .json(&body)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            return Ok(GoogleCalendarMutationResult::RequestFailed {
                status: 0,
                reason: Some("http-error".to_string()),
                message: e.to_string(),
            });
        }
    };
    eprintln!(
        "[calendar-sync] create_google_calendar_event: HTTP status {}",
        response.status().as_u16()
    );

    // Handle 409 conflict with retry logic
    if response.status().as_u16() == 409 && request.google_event_id.is_some() {
        let event_id = request.google_event_id.as_ref().unwrap();
        let get_url = format!("{}/{}", CALENDAR_API, event_id);

        let get_resp = match http_client()
            .get(&get_url)
            .bearer_auth(&access_token)
            .send()
            .await
        {
            Ok(resp) => resp,
            Err(e) => {
                return Ok(GoogleCalendarMutationResult::RequestFailed {
                    status: 0,
                    reason: Some("http-error".to_string()),
                    message: e.to_string(),
                });
            }
        };

        if get_resp.status().is_success() {
            // Event already exists
            let event: GoogleCalendarItem = match get_resp.json().await {
                Ok(event) => event,
                Err(e) => {
                    return Ok(GoogleCalendarMutationResult::RequestFailed {
                        status: 0,
                        reason: Some("parse-error".to_string()),
                        message: e.to_string(),
                    });
                }
            };
            return Ok(GoogleCalendarMutationResult::Success { event: Some(event) });
        }

        // Retry the insert (id reservation may have expired)
        let retry = match http_client()
            .post(CALENDAR_API)
            .bearer_auth(&access_token)
            .query(&query_refs)
            .json(&body)
            .send()
            .await
        {
            Ok(resp) => resp,
            Err(e) => {
                return Ok(GoogleCalendarMutationResult::RequestFailed {
                    status: 0,
                    reason: Some("http-error".to_string()),
                    message: e.to_string(),
                });
            }
        };

        if retry.status().is_success() {
            let event: GoogleCalendarItem = match retry.json().await {
                Ok(event) => event,
                Err(e) => {
                    return Ok(GoogleCalendarMutationResult::RequestFailed {
                        status: 0,
                        reason: Some("parse-error".to_string()),
                        message: e.to_string(),
                    });
                }
            };
            return Ok(GoogleCalendarMutationResult::Success { event: Some(event) });
        }

        if retry.status().as_u16() == 409 {
            // Try GET one more time
            let retry_get = match http_client()
                .get(&get_url)
                .bearer_auth(&access_token)
                .send()
                .await
            {
                Ok(resp) => resp,
                Err(e) => {
                    return Ok(GoogleCalendarMutationResult::RequestFailed {
                        status: 0,
                        reason: Some("http-error".to_string()),
                        message: e.to_string(),
                    });
                }
            };

            if retry_get.status().is_success() {
                let event: GoogleCalendarItem = match retry_get.json().await {
                    Ok(event) => event,
                    Err(e) => {
                        return Ok(GoogleCalendarMutationResult::RequestFailed {
                            status: 0,
                            reason: Some("parse-error".to_string()),
                            message: e.to_string(),
                        });
                    }
                };
                return Ok(GoogleCalendarMutationResult::Success { event: Some(event) });
            }

            return Ok(GoogleCalendarMutationResult::RequestFailed {
                status: 409,
                reason: Some("conflict".to_string()),
                message: "Event ID conflict, unable to create or resolve".to_string(),
            });
        }

        return Ok(handle_mutation_error(retry).await);
    }

    if response.status().is_success() {
        let event: GoogleCalendarItem = match response.json().await {
            Ok(event) => event,
            Err(e) => {
                return Ok(GoogleCalendarMutationResult::RequestFailed {
                    status: 0,
                    reason: Some("parse-error".to_string()),
                    message: e.to_string(),
                });
            }
        };
        eprintln!(
            "[calendar-sync] create_google_calendar_event: SUCCESS, event id: {}",
            event.id
        );
        return Ok(GoogleCalendarMutationResult::Success { event: Some(event) });
    }

    eprintln!(
        "[calendar-sync] create_google_calendar_event: FAILURE, status: {}",
        response.status().as_u16()
    );
    Ok(handle_mutation_error(response).await)
}

#[tauri::command]
pub async fn update_google_calendar_event(
    request: GoogleCalendarUpdateRequest,
) -> Result<GoogleCalendarMutationResult, String> {
    let token_result = refresh_access_token(&request.client_id, &request.client_secret)
        .await
        .map_err(|e| GoogleCalendarMutationResult::RequestFailed {
            status: 0,
            reason: Some("token-refresh-error".to_string()),
            message: e,
        });
    let access_token = match token_result {
        Ok(Some(token)) => token,
        Ok(None) => return Ok(GoogleCalendarMutationResult::AuthExpired),
        Err(result) => return Ok(result),
    };

    let url = format!("{}/{}", CALENDAR_API, request.google_event_id);
    let input = GoogleCalendarEventInput {
        google_event_id: Some(request.google_event_id.clone()),
        title: request.title,
        notes: request.notes,
        start_date: request.start_date,
        end_date: request.end_date,
        start_time: request.start_time,
        end_time: request.end_time,
        time_zone: request.time_zone,
        all_day: request.all_day,
        attendees: request.attendees,
        add_meet: request.add_meet,
    };
    let body = event_resource(&input);

    let mut query: Vec<(&str, String)> = vec![("sendUpdates", "all".to_string())];
    if input.add_meet {
        query.push(("conferenceDataVersion", "1".to_string()));
    }
    let query_refs: Vec<(&str, &str)> = query.iter().map(|(k, v)| (*k, v.as_str())).collect();

    let response = match http_client()
        .patch(&url)
        .bearer_auth(&access_token)
        .query(&query_refs)
        .json(&body)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            return Ok(GoogleCalendarMutationResult::RequestFailed {
                status: 0,
                reason: Some("http-error".to_string()),
                message: e.to_string(),
            });
        }
    };

    if response.status().is_success() {
        let event: GoogleCalendarItem = match response.json().await {
            Ok(event) => event,
            Err(e) => {
                return Ok(GoogleCalendarMutationResult::RequestFailed {
                    status: 0,
                    reason: Some("parse-error".to_string()),
                    message: e.to_string(),
                });
            }
        };
        return Ok(GoogleCalendarMutationResult::Success { event: Some(event) });
    }

    Ok(handle_mutation_error(response).await)
}

#[tauri::command]
pub async fn delete_google_calendar_event(
    request: GoogleCalendarDeleteRequest,
) -> Result<GoogleCalendarMutationResult, String> {
    let token_result = refresh_access_token(&request.client_id, &request.client_secret)
        .await
        .map_err(|e| GoogleCalendarMutationResult::RequestFailed {
            status: 0,
            reason: Some("token-refresh-error".to_string()),
            message: e,
        });
    let access_token = match token_result {
        Ok(Some(token)) => token,
        Ok(None) => return Ok(GoogleCalendarMutationResult::AuthExpired),
        Err(result) => return Ok(result),
    };

    let url = format!("{}/{}", CALENDAR_API, request.google_event_id);
    let query = vec![("sendUpdates", "all")];
    let response = match http_client()
        .delete(&url)
        .bearer_auth(&access_token)
        .query(&query)
        .send()
        .await
    {
        Ok(resp) => resp,
        Err(e) => {
            return Ok(GoogleCalendarMutationResult::RequestFailed {
                status: 0,
                reason: Some("http-error".to_string()),
                message: e.to_string(),
            });
        }
    };

    if response.status().as_u16() == 404 {
        // Already deleted — treat as success
        return Ok(GoogleCalendarMutationResult::Success { event: None });
    }

    if response.status().is_success() {
        return Ok(GoogleCalendarMutationResult::Success { event: None });
    }

    Ok(handle_mutation_error(response).await)
}

#[cfg(test)]
mod tests {
    use super::*;
    // ─── callback tests ───────────────────────────────────────────────────────

    #[test]
    fn accepts_matching_state_and_code() {
        let request = "GET /callback?code=abc&state=expected HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_callback_request(request, "expected").unwrap(), "abc");
    }

    #[test]
    fn rejects_state_mismatch() {
        let request = "GET /callback?code=abc&state=wrong HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(
            parse_callback_request(request, "expected").unwrap_err(),
            "OAuth state mismatch"
        );
    }

    // ─── builder tests ────────────────────────────────────────────────────────

    #[test]
    fn timed_event_serializes_datetime_and_timezone() {
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "Test".to_string(),
            notes: "".to_string(),
            start_date: "2026-07-22".to_string(),
            end_date: "2026-07-22".to_string(),
            start_time: "10:00".to_string(),
            end_time: "11:00".to_string(),
            time_zone: "UTC".into(),
            all_day: false,
            attendees: vec![],
            add_meet: false,
        };
        let v = event_resource(&input);
        let start = v.get("start").unwrap();
        assert!(
            start.get("dateTime").is_some(),
            "timed event should have dateTime"
        );
        assert!(
            start.get("date").is_none(),
            "timed event should not have date"
        );
        assert!(
            start.get("timeZone").is_some(),
            "timed event should have timeZone"
        );
        let end = v.get("end").unwrap();
        assert!(
            end.get("dateTime").is_some(),
            "timed event should have dateTime on end"
        );
    }

    #[test]
    fn all_day_event_serializes_date() {
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "All Day".to_string(),
            notes: "".to_string(),
            start_date: "2026-07-22".to_string(),
            end_date: "2026-07-23".to_string(),
            start_time: "".to_string(),
            end_time: "".to_string(),
            time_zone: "UTC".into(),
            all_day: true,
            attendees: vec![],
            add_meet: false,
        };
        let v = event_resource(&input);
        let start = v.get("start").unwrap();
        assert!(start.get("date").is_some(), "all-day should have date");
        assert!(
            start.get("dateTime").is_none(),
            "all-day should not have dateTime"
        );
        assert!(
            start.get("timeZone").is_none(),
            "all-day should not have timeZone"
        );
    }

    #[test]
    fn attendees_serialize_as_email_entries() {
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "Meeting".to_string(),
            notes: "".to_string(),
            start_date: "2026-07-22".to_string(),
            end_date: "2026-07-22".to_string(),
            start_time: "10:00".to_string(),
            end_time: "11:00".to_string(),
            time_zone: "UTC".into(),
            all_day: false,
            attendees: vec!["alice@example.com".into(), "bob@example.com".into()],
            add_meet: false,
        };
        let v = event_resource(&input);
        let attendees = v.get("attendees").unwrap().as_array().unwrap();
        assert_eq!(attendees.len(), 2);
        assert_eq!(
            attendees[0].get("email").and_then(|e| e.as_str()),
            Some("alice@example.com")
        );
        assert_eq!(
            attendees[1].get("email").and_then(|e| e.as_str()),
            Some("bob@example.com")
        );
    }

    #[test]
    fn meet_toggle_adds_conference_data_and_version() {
        // event_resource should include conferenceData.createRequest
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "Meet".to_string(),
            notes: "".to_string(),
            start_date: "2026-07-22".to_string(),
            end_date: "2026-07-22".to_string(),
            start_time: "10:00".to_string(),
            end_time: "11:00".to_string(),
            time_zone: "UTC".into(),
            all_day: false,
            attendees: vec![],
            add_meet: true,
        };
        let v = event_resource(&input);
        let cd = v.get("conferenceData").unwrap();
        assert!(
            cd.get("createRequest").is_some(),
            "conferenceData should have createRequest"
        );

        // event_query should include conferenceDataVersion=1
        let cr = GoogleCalendarCreateRequest {
            client_id: String::new(),
            client_secret: String::new(),
            title: "Meet".into(),
            notes: String::new(),
            start_date: "2026-07-22".into(),
            end_date: "2026-07-22".into(),
            start_time: "10:00".into(),
            end_time: "11:00".into(),
            time_zone: "UTC".into(),
            all_day: false,
            attendees: vec![],
            add_meet: true,
            google_event_id: None,
        };
        let query = event_query(&cr);
        assert!(query.iter().any(|(k, _)| *k == "conferenceDataVersion"));
        assert_eq!(
            query
                .iter()
                .find(|(k, _)| *k == "conferenceDataVersion")
                .map(|(_, v)| v.as_str()),
            Some("1")
        );
    }

    #[test]
    fn edit_request_uses_correct_url() {
        let event_id = "abc123xyz";
        let url = format!("{}/{}", super::CALENDAR_API, event_id);
        assert_eq!(
            url,
            "https://www.googleapis.com/calendar/v3/calendars/primary/events/abc123xyz"
        );
    }

    #[test]
    fn delete_request_targets_event_id_endpoint() {
        let event_id = "def456";
        let url = format!("{}/{}", super::CALENDAR_API, event_id);
        assert_eq!(
            url,
            "https://www.googleapis.com/calendar/v3/calendars/primary/events/def456"
        );
    }

    // ─── pagination tests ─────────────────────────────────────────────────────

    fn make_item(id: &str, summary: &str) -> GoogleCalendarItem {
        GoogleCalendarItem {
            id: id.to_string(),
            summary: Some(summary.to_string()),
            start: None,
            end: None,
            description: None,
            attendees: None,
            conference_data: None,
            html_link: None,
            recurring_event_id: None,
        }
    }

    #[test]
    fn flatten_two_pages_returns_all_items() {
        let page1 = GoogleCalendarApiResponse {
            items: Some(
                (0..50)
                    .map(|i| make_item(&format!("evt_{i}"), &format!("Event {i}")))
                    .collect(),
            ),
            next_page_token: Some("token2".to_string()),
        };
        let page2 = GoogleCalendarApiResponse {
            items: Some(
                (50..101)
                    .map(|i| make_item(&format!("evt_{i}"), &format!("Event {i}")))
                    .collect(),
            ),
            next_page_token: None,
        };
        let items = flatten_api_pages(&[page1, page2]);
        assert_eq!(items.len(), 101);
    }

    #[test]
    fn flatten_single_page_without_token_works() {
        let page = GoogleCalendarApiResponse {
            items: Some(
                (0..3)
                    .map(|i| make_item(&format!("e{i}"), &format!("E{i}")))
                    .collect(),
            ),
            next_page_token: None,
        };
        let items = flatten_api_pages(&[page]);
        assert_eq!(items.len(), 3);
    }

    #[test]
    fn flatten_handles_empty_pages() {
        let page = GoogleCalendarApiResponse {
            items: None,
            next_page_token: None,
        };
        let items = flatten_api_pages(&[page]);
        assert_eq!(items.len(), 0);
    }

    #[test]
    fn mutation_success_serializes_event_field() {
        let result = GoogleCalendarMutationResult::Success {
            event: Some(make_item("g-1", "Event")),
        };
        let json = serde_json::to_value(result).unwrap();
        assert_eq!(json["kind"], "success");
        assert_eq!(json["event"]["id"], "g-1");
    }

    #[test]
    fn timed_resource_uses_requested_timezone() {
        let input = GoogleCalendarEventInput {
            google_event_id: None,
            title: "Local meeting".into(),
            notes: String::new(),
            start_date: "2026-07-23".into(),
            end_date: "2026-07-23".into(),
            start_time: "10:00".into(),
            end_time: "11:00".into(),
            time_zone: "America/New_York".into(),
            all_day: false,
            attendees: vec![],
            add_meet: false,
        };
        let body = event_resource(&input);
        assert_eq!(body["start"]["dateTime"], "2026-07-23T10:00:00");
        assert_eq!(body["start"]["timeZone"], "America/New_York");
    }

    #[test]
    fn quota_403_is_not_auth_expired() {
        let body = r#"{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}"#;
        assert_eq!(
            parse_error_reason(body).as_deref(),
            Some("rateLimitExceeded")
        );
        assert!(!reason_is_auth_expired("rateLimitExceeded"));
    }
}
