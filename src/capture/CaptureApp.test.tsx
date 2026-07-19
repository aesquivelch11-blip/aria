import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatLocalDateKey } from "../lib/dateTime";

const mockHide = vi.fn();
const mockInvoke = vi.fn();

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ hide: mockHide }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => mockInvoke(...args),
}));

import { CaptureApp } from "./CaptureApp";

describe("CaptureApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockHide.mockResolvedValue(undefined);
    mockInvoke.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("has accessible input and status region", () => {
    const { container } = render(<CaptureApp />);
    expect(screen.getByLabelText("Quick capture")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("shadow-lift");
    expect(container.firstElementChild).not.toHaveClass("shadow-sm");
  });

  it("shows saved status and hides after 600ms on successful save", async () => {
    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "Buy milk" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Should show "Saved"
    expect(await screen.findByText("Saved")).toBeInTheDocument();

    // Advance 600ms — window should hide
    vi.advanceTimersByTime(600);
    await waitFor(() => {
      expect(mockHide).toHaveBeenCalledTimes(1);
    });

    // Input should be cleared
    expect(input).toHaveValue("");
  });

  it("shows error and retains input on invoke rejection", async () => {
    mockInvoke.mockRejectedValue(new Error("db locked"));

    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "n: Meeting notes" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Should show error message
    expect(
      await screen.findByText("Couldn't save. Try again."),
    ).toBeInTheDocument();

    // Input is retained
    expect(input).toHaveValue("n: Meeting notes");

    // Window is NOT hidden
    expect(mockHide).not.toHaveBeenCalled();
  });

  it("hides and clears input on Escape without saving", async () => {
    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "r: Remind me" } });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(mockHide).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(input).toHaveValue(""));
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("does not save again while a save is pending", async () => {
    let resolveCapture!: () => void;
    mockInvoke.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveCapture = resolve;
      }),
    );

    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "Task 1" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Try saving again immediately
    fireEvent.keyDown(input, { key: "Enter" });

    expect(mockInvoke).toHaveBeenCalledTimes(1);

    // Resolve pending save inside act so the resulting state update is flushed.
    await act(async () => {
      resolveCapture?.();
    });
    await vi.waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
  });

  it("invokes capture_save with reminder kind when type is reminder", async () => {
    mockInvoke.mockResolvedValue(undefined);

    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "r: Call Mom" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith("capture_save", {
        request: {
          kind: "reminder",
          title: "Call Mom",
          localDate: formatLocalDateKey(),
        },
      });
    });
  });
});
