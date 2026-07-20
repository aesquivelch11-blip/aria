import { invoke } from "@tauri-apps/api/core";

// ponytail: function enables runtime env override in tests
export function getClientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
}

export function isGoogleCalendarConfigured(): boolean {
  return getClientId().trim().length > 0;
}

let authInFlight: Promise<boolean> | null = null;

export async function startAuthFlow(): Promise<boolean> {
  if (!isGoogleCalendarConfigured()) {
    throw new Error("Google Calendar client ID is not configured");
  }
  if (authInFlight) return authInFlight;
  const promise = invoke<boolean>("connect_google_calendar", {
    clientId: getClientId(),
  });
  authInFlight = promise;
  try {
    return await promise;
  } finally {
    if (authInFlight === promise) authInFlight = null;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  return invoke<boolean>("google_calendar_authenticated");
}

export async function signOut(): Promise<void> {
  await invoke("disconnect_google_calendar");
}
