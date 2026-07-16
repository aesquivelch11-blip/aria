import { describe, expect, it, vi, beforeEach } from "vitest";
import { startAuthFlow, getValidAccessToken, signOut, isGoogleCalendarConfigured } from "./googleAuth";

const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  // Clear cached tokens; use a fresh call to signOut to reset module state
  // but clear the mock call history afterward so per-test invoke assertions
  // aren't polluted by the signOut call itself.
  process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
  await signOut();
  mockInvoke.mockClear();
});

describe("googleAuth", () => {
  it("rejects empty client ID before invoking Rust", async () => {
    const orig = process.env.VITE_GOOGLE_CLIENT_ID;
    process.env.VITE_GOOGLE_CLIENT_ID = "";
    await expect(startAuthFlow()).rejects.toThrow("Google Calendar client ID is not configured");
    expect(mockInvoke).not.toHaveBeenCalled();
    process.env.VITE_GOOGLE_CLIENT_ID = orig;
  });

  it("invokes start_google_oauth with client ID", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce({ code: "abc", redirectUri: "http://127.0.0.1:12345/callback", codeVerifier: "verifier123" });
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "at", refresh_token: "rt", expires_in: 3600 }),
    });
    mockInvoke.mockResolvedValueOnce(undefined);
    const result = await startAuthFlow();
    expect(result).toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith("start_google_oauth", { clientId: "test-client-id" });
  });

  it("exchanges token with code verifier and without client secret", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce({ code: "abc", redirectUri: "http://127.0.0.1:12345/callback", codeVerifier: "secret_verifier" });
    let body = "";
    globalThis.fetch = vi.fn().mockImplementationOnce(async (_url: string, opts: RequestInit) => {
      body = (opts.body as URLSearchParams).toString();
      return { ok: true, json: async () => ({ access_token: "at", refresh_token: "rt", expires_in: 3600 }) };
    });
    mockInvoke.mockResolvedValueOnce(undefined);
    const result = await startAuthFlow();
    expect(result).toBe(true);
    expect(body).toContain("code_verifier=secret_verifier");
    expect(body).not.toContain("client_secret");
  });

  it("sends refresh token to store_oauth_token", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce({ code: "abc", redirectUri: "http://127.0.0.1:12345/callback", codeVerifier: "v" });
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "at", refresh_token: "rt_sent", expires_in: 3600 }),
    });
    mockInvoke.mockResolvedValueOnce(undefined);
    const result = await startAuthFlow();
    expect(result).toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith("store_oauth_token", { token: "rt_sent" });
  });

  it("throws stable error on non-2xx token exchange", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce({ code: "abc", redirectUri: "http://127.0.0.1:12345/callback", codeVerifier: "v" });
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
    });
    await expect(startAuthFlow()).rejects.toThrow("Google token exchange failed");
  });

  it("refreshes with client ID and refresh token, without client secret", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce("rt_refresh");
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "new_at", expires_in: 3600 }),
    });
    const token = await getValidAccessToken();
    expect(token).toBe("new_at");
    const callBody = ((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body as URLSearchParams).toString();
    expect(callBody).toContain("refresh_token=rt_refresh");
    expect(callBody).not.toContain("client_secret");
  });

  it("deletes invalid keyring token on 400 refresh and returns null", async () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "test-client-id";
    mockInvoke.mockResolvedValueOnce("rt_stale");
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
    });
    mockInvoke.mockResolvedValueOnce(undefined);
    const token = await getValidAccessToken();
    expect(token).toBeNull();
    expect(mockInvoke).toHaveBeenCalledWith("delete_oauth_token");
  });

  it("reports whether the public desktop client ID is configured", () => {
    process.env.VITE_GOOGLE_CLIENT_ID = "";
    expect(isGoogleCalendarConfigured()).toBe(false);

    process.env.VITE_GOOGLE_CLIENT_ID = "desktop.apps.googleusercontent.com";
    expect(isGoogleCalendarConfigured()).toBe(true);
  });
});
