use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::{distributions::Alphanumeric, Rng};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    io::{ErrorKind, Read, Write},
    net::TcpListener,
    thread,
    time::{Duration, Instant},
};
use crate::credentials;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const CALENDAR_API: &str = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const SCOPE: &str = "https://www.googleapis.com/auth/calendar.readonly";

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

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DateTimeFields {
    pub date_time: Option<String>,
    pub date: Option<String>,
}

#[derive(Deserialize, Serialize)]
pub struct GoogleCalendarItem {
    pub id: String,
    pub summary: Option<String>,
    pub start: Option<DateTimeFields>,
    pub end: Option<DateTimeFields>,
}

#[derive(Deserialize)]
struct GoogleCalendarApiResponse {
    items: Option<Vec<GoogleCalendarItem>>,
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
    Events { items: Vec<GoogleCalendarItem> },
    #[serde(rename = "auth-expired")]
    AuthExpired,
    #[serde(rename = "request-failed")]
    RequestFailed { status: u16 },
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
    params.get("code").cloned().ok_or_else(|| "OAuth code missing".to_string())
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

async fn wait_for_google_authorization(app: AppHandle, client_id: &str) -> Result<OAuthAuthorization, String> {
    if client_id.trim().is_empty() {
        return Err("Google Calendar client ID is not configured".to_string());
    }
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|error| error.to_string())?;
    listener.set_nonblocking(true).map_err(|error| error.to_string())?;
    let port = listener.local_addr().map_err(|error| error.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");
    let state = random_value(48);
    let verifier = random_value(64);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));

    let mut auth_url = Url::parse(AUTH_URL).map_err(|error| error.to_string())?;
    auth_url.query_pairs_mut()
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
                    let count = stream.read(&mut buffer).map_err(|error| error.to_string())?;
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
    }).await.map_err(|error| error.to_string())?
}

fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to create HTTP client")
}

async fn exchange_code(client_id: &str, client_secret: &str, authorization: &OAuthAuthorization) -> Result<TokenResponse, String> {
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
        return Err(format!("Google token exchange failed: {}", response.status()));
    }
    response.json::<TokenResponse>().await.map_err(|e| e.to_string())
}

async fn refresh_access_token(client_id: &str, client_secret: &str) -> Result<Option<String>, String> {
    let refresh_token = match credentials::get_refresh_token()? {
        Some(t) => t,
        None => return Ok(None),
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
        return Ok(None);
    }
    if !response.status().is_success() {
        return Err(format!("Token refresh failed: {}", response.status()));
    }
    let data = response.json::<TokenResponse>().await.map_err(|e| e.to_string())?;
    Ok(data.access_token)
}

#[tauri::command]
pub async fn connect_google_calendar(app: AppHandle, client_id: String, client_secret: String) -> Result<bool, String> {
    let authorization = wait_for_google_authorization(app, &client_id).await?;
    let token = exchange_code(&client_id, &client_secret, &authorization).await?;
    let refresh = token.refresh_token.ok_or("Google did not return a refresh token")?;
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
pub async fn get_google_calendar_events(request: GoogleCalendarEventsRequest) -> Result<GoogleCalendarEventsResult, String> {
    let Some(access_token) = refresh_access_token(&request.client_id, &request.client_secret).await? else {
        return Ok(GoogleCalendarEventsResult::AuthExpired);
    };
    let params: Vec<(&str, &str)> = vec![
        ("timeMin", request.time_min.as_str()),
        ("timeMax", request.time_max.as_str()),
        ("timeZone", request.time_zone.as_str()),
        ("singleEvents", "true"),
        ("orderBy", "startTime"),
        ("maxResults", "50"),
    ];
    let response = http_client()
        .get(CALENDAR_API)
        .bearer_auth(access_token)
        .query(&params)
        .send()
        .await
        .map_err(|error| error.to_string())?;
    if response.status().as_u16() == 401 || response.status().as_u16() == 403 {
        return Ok(GoogleCalendarEventsResult::AuthExpired);
    }
    if !response.status().is_success() {
        return Ok(GoogleCalendarEventsResult::RequestFailed { status: response.status().as_u16() });
    }
    let api_response = response.json::<GoogleCalendarApiResponse>().await.map_err(|e| e.to_string())?;
    Ok(GoogleCalendarEventsResult::Events {
        items: api_response.items.unwrap_or_default(),
    })
}

#[cfg(test)]
mod tests {
    use super::parse_callback_request;

    #[test]
    fn accepts_matching_state_and_code() {
        let request = "GET /callback?code=abc&state=expected HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_callback_request(request, "expected").unwrap(), "abc");
    }

    #[test]
    fn rejects_state_mismatch() {
        let request = "GET /callback?code=abc&state=wrong HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(parse_callback_request(request, "expected").unwrap_err(), "OAuth state mismatch");
    }
}
