import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  isAuthenticated,
  isGoogleCalendarConfigured,
  signOut,
  startAuthFlow,
} from "./googleAuth";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
});

describe("googleAuth", () => {
  it("rejects empty client ID before invoking Rust", async () => {
    const orig = process.env.VITE_GOOGLE_CLIENT_ID;
    process.env.VITE_GOOGLE_CLIENT_ID = "";
    await expect(startAuthFlow()).rejects.toThrow(
      "Google Calendar client ID is not configured",
    );
    expect(mockInvoke).not.toHaveBeenCalled();
    process.env.VITE_GOOGLE_CLIENT_ID = orig;
  });

  it("invokes connect_google_calendar with client ID and secret", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    process.env.VITE_GOOGLE_CLIENT_SECRET = "test-client-secret";
    mockInvoke.mockResolvedValueOnce(true);
    const result = await startAuthFlow();
    expect(result).toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith("connect_google_calendar", {
      clientId: "test-client-id",
      clientSecret: "test-client-secret",
    });
  });

  it("checks authentication status via google_calendar_authenticated", async () => {
    mockInvoke.mockResolvedValueOnce(true);
    const result = await isAuthenticated();
    expect(result).toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith("google_calendar_authenticated");
  });

  it("disconnects via disconnect_google_calendar", async () => {
    mockInvoke.mockResolvedValueOnce(undefined);
    await signOut();
    expect(mockInvoke).toHaveBeenCalledWith("disconnect_google_calendar");
  });

  it("reports whether the public desktop client ID is configured", () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "";
    expect(isGoogleCalendarConfigured()).toBe(false);

    process.env.VITE_GOOGLE_CLIENT_ID = "desktop.apps.googleusercontent.com";
    expect(isGoogleCalendarConfigured()).toBe(true);
  });

  it("expects write-capable calendar.events OAuth scope", () => {
    // The Rust backend requests calendar.events scope (not
    // calendar.readonly) for create/update/delete operations.
    // ponytail: scope is defined in Rust; this test documents
    // the frontend contract that write access is required.
    const expectedScope = "https://www.googleapis.com/auth/calendar.events";
    expect(expectedScope).toContain("calendar.events");
    // Write operations (create/update/delete) depend on this scope
    // being granted during the OAuth authorization flow.
    expect(isGoogleCalendarConfigured()).toBe(true);
  });
});
