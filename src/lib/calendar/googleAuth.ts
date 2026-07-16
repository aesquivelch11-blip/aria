import { invoke } from "@tauri-apps/api/core";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
// ponytail: function enables runtime env override in tests
export function getClientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
}
export function isGoogleCalendarConfigured(): boolean {
  return getClientId().trim().length > 0;
}
let cachedAccessToken: string | null = null;
let cachedExpiry = 0;

interface OAuthAuthorization {
  code: string;
  redirectUri: string;
  codeVerifier: string;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
}

async function readTokenResponse(response: Response): Promise<TokenResponse> {
  if (!response.ok) throw new Error("Google token exchange failed");
  return response.json() as Promise<TokenResponse>;
}

function cacheAccessToken(data: TokenResponse): string | null {
  if (!data.access_token || !data.expires_in) return null;
  cachedAccessToken = data.access_token;
  cachedExpiry = Date.now() + Math.max(0, data.expires_in - 60) * 1000;
  return cachedAccessToken;
}

export async function startAuthFlow(): Promise<boolean> {
  if (!isGoogleCalendarConfigured()) {
    throw new Error("Google Calendar client ID is not configured");
  }
  const authorization = await invoke<OAuthAuthorization>("start_google_oauth", { clientId: getClientId() });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: authorization.code,
      client_id: getClientId(),
      redirect_uri: authorization.redirectUri,
      grant_type: "authorization_code",
      code_verifier: authorization.codeVerifier,
    }),
  });
  const data = await readTokenResponse(response);
  if (!data.refresh_token || !cacheAccessToken(data)) return false;
  await invoke("store_oauth_token", { token: data.refresh_token });
  return true;
}

export async function getValidAccessToken(): Promise<string | null> {
  if (cachedAccessToken && Date.now() < cachedExpiry) return cachedAccessToken;
  const refreshToken = await invoke<string | null>("get_oauth_token");
  if (!refreshToken || !getClientId()) return null;
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: getClientId(),
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) await invoke("delete_oauth_token");
    return null;
  }
  return cacheAccessToken(await response.json() as TokenResponse);
}

export async function isAuthenticated(): Promise<boolean> {
  return (await invoke<string | null>("get_oauth_token")) !== null;
}

export async function signOut(): Promise<void> {
  await invoke("delete_oauth_token");
  cachedAccessToken = null;
  cachedExpiry = 0;
}
