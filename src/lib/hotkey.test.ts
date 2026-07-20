import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getMeta: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("../db/repositories/meta", () => ({
  getMeta: mocks.getMeta,
  setMeta: vi.fn(),
  deleteMeta: vi.fn(),
}));

import {
  DEFAULT_HOTKEY,
  applySavedHotkey,
  getActiveCaptureHotkey,
  registerCaptureHotkey,
} from "./hotkey";

describe("hotkey", () => {
  beforeEach(() => {
    mocks.invoke.mockReset().mockResolvedValue(undefined);
    mocks.getMeta.mockReset();
  });

  it("registers a shortcut and returns the active string", async () => {
    mocks.invoke.mockResolvedValue("Ctrl+Alt+K");
    await expect(registerCaptureHotkey("Ctrl+Alt+K")).resolves.toBe(
      "Ctrl+Alt+K",
    );
  });

  it("queries active shortcut from Rust and falls back to default on null", async () => {
    mocks.invoke.mockResolvedValue(null);
    await expect(getActiveCaptureHotkey()).resolves.toBe(DEFAULT_HOTKEY);
    expect(mocks.invoke).toHaveBeenCalledWith("get_capture_shortcut");
  });

  it("returns the Rust-managed active shortcut when present", async () => {
    mocks.invoke.mockResolvedValue("Ctrl+Alt+K");
    await expect(getActiveCaptureHotkey()).resolves.toBe("Ctrl+Alt+K");
  });

  it("applies a saved non-default hotkey at startup", async () => {
    mocks.getMeta.mockResolvedValue("Ctrl+Alt+K");
    mocks.invoke.mockResolvedValue("Ctrl+Alt+K");
    await applySavedHotkey();
    expect(mocks.getMeta).toHaveBeenCalledWith("hotkey");
    expect(mocks.invoke).toHaveBeenCalledWith("set_capture_shortcut", {
      shortcut: "Ctrl+Alt+K",
    });
  });

  it("does nothing when no hotkey is saved", async () => {
    mocks.getMeta.mockResolvedValue(null);
    await applySavedHotkey();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("skips re-registering the default hotkey", async () => {
    mocks.getMeta.mockResolvedValue(DEFAULT_HOTKEY);
    await applySavedHotkey();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("swallows registration failures at startup", async () => {
    mocks.getMeta.mockResolvedValue("Ctrl+Alt+K");
    mocks.invoke.mockRejectedValue(new Error("taken"));
    await expect(applySavedHotkey()).resolves.toBeUndefined();
  });
});
