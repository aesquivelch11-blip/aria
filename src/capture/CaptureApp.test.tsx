import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksRepo from "../db/repositories/tasks";
import * as notesRepo from "../db/repositories/notes";

const mockHide = vi.fn();

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ hide: mockHide }),
}));

vi.mock("../db/repositories/tasks", () => ({
  createTask: vi.fn(),
}));

vi.mock("../db/repositories/notes", () => ({
  createNote: vi.fn(),
}));

import { CaptureApp } from "./CaptureApp";

describe("CaptureApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockHide.mockResolvedValue(undefined);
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
    vi.mocked(tasksRepo.createTask).mockResolvedValue(41);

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

  it("shows error and retains input on repository rejection", async () => {
    vi.mocked(notesRepo.createNote).mockRejectedValue(new Error("db locked"));

    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "n: Meeting notes" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Should show error message
    expect(await screen.findByText("Couldn't save. Try again.")).toBeInTheDocument();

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
    expect(tasksRepo.createTask).not.toHaveBeenCalled();
  });

  it("does not save again while a save is pending", async () => {
    let resolveCreate: (id: number) => void;
    vi.mocked(tasksRepo.createTask).mockReturnValue(
      new Promise((resolve) => { resolveCreate = resolve; }),
    );

    render(<CaptureApp />);
    const input = screen.getByLabelText("Quick capture");

    fireEvent.change(input, { target: { value: "Task 1" } });
    fireEvent.keyDown(input, { key: "Enter" });

    // Try saving again immediately
    fireEvent.keyDown(input, { key: "Enter" });

    expect(tasksRepo.createTask).toHaveBeenCalledTimes(1);

    // Resolve pending save inside act so the resulting state update is flushed.
    await act(async () => {
      resolveCreate!(41);
    });
    await vi.waitFor(() => {
      expect(screen.getByText("Saved")).toBeInTheDocument();
    });
  });
});
