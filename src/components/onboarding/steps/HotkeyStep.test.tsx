import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HotkeyStep } from "./HotkeyStep";

const mocks = vi.hoisted(() => ({
  setMeta: vi.fn(),
  registerCaptureHotkey: vi.fn(),
  getActiveCaptureHotkey: vi.fn(),
}));

vi.mock("../../../db/repositories/meta", () => ({
  getMeta: vi.fn(),
  setMeta: mocks.setMeta,
  deleteMeta: vi.fn(),
}));
vi.mock("../../../lib/hotkey", () => ({
  registerCaptureHotkey: mocks.registerCaptureHotkey,
  getActiveCaptureHotkey: mocks.getActiveCaptureHotkey,
  DEFAULT_HOTKEY: "Ctrl+Shift+Space",
}));

describe("HotkeyStep", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.setMeta.mockReset().mockResolvedValue(undefined);
    mocks.registerCaptureHotkey
      .mockReset()
      .mockImplementation((s: string) => Promise.resolve(s));
    mocks.getActiveCaptureHotkey
      .mockReset()
      .mockResolvedValue("Ctrl+Shift+Space");
  });

  it("registers and persists the hotkey on finish", async () => {
    const onComplete = vi.fn();
    render(<HotkeyStep onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "Finish Setup" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(mocks.registerCaptureHotkey).toHaveBeenCalledWith(
      "Ctrl+Shift+Space",
    );
    expect(mocks.setMeta).toHaveBeenCalledWith("hotkey", "Ctrl+Shift+Space");
    expect(localStorage.getItem("aria-hotkey")).toBeNull();
  });

  it("still completes onboarding when registration fails", async () => {
    mocks.registerCaptureHotkey.mockRejectedValue(new Error("nope"));
    mocks.getActiveCaptureHotkey.mockResolvedValue("Ctrl+Shift+Space");
    const onComplete = vi.fn();
    render(<HotkeyStep onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "Finish Setup" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(mocks.setMeta).toHaveBeenCalledWith("hotkey", "Ctrl+Shift+Space");
  });
});
