import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDiscardConfirmation } from "./useDiscardConfirmation";

function TestHarness({
  dirty,
  onDiscard,
}: { dirty: boolean; onDiscard: () => void }) {
  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard,
  });
  return (
    <div>
      <button type="button" onClick={requestDiscard}>
        Discard
      </button>
      {discardDialog}
    </div>
  );
}

describe("useDiscardConfirmation", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls onDiscard immediately when dirty is false", () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={false} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("shows ConfirmDialog when dirty is true and requestDiscard is called", () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={true} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("calls onDiscard when confirm is clicked in the dialog", () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={true} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("closes the dialog without calling onDiscard when cancel is clicked", async () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={true} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(onDiscard).not.toHaveBeenCalled();

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();
  });

  it("closes the dialog when Escape is pressed inside it and does not discard", async () => {
    const onDiscard = vi.fn();
    render(<TestHarness dirty={true} onDiscard={onDiscard} />);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();

    vi.useFakeTimers();
    fireEvent.keyDown(screen.getByRole("button", { name: "Keep editing" }), {
      key: "Escape",
    });

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(220);
    });
    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();
    expect(onDiscard).not.toHaveBeenCalled();
  });
});
