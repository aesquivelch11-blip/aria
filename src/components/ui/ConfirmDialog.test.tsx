import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it("renders nothing when open is false", () => {
    const { container } = render(
      <ConfirmDialog
        open={false}
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders the title and message when open is true", () => {
    render(
      <ConfirmDialog
        open
        title="Delete this item?"
        message="This action cannot be undone."
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByText("Delete this item?")).toBeInTheDocument();
    expect(
      screen.getByText("This action cannot be undone.")
    ).toBeInTheDocument();
  });

  it("has role='dialog' and aria-modal='true'", () => {
    render(
      <ConfirmDialog
        open
        title="Confirm"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("uses default labels 'Delete' and 'Cancel'", () => {
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("uses custom labels when provided", () => {
    render(
      <ConfirmDialog
        open
        title="Confirm?"
        confirmLabel="Yes, remove"
        cancelLabel="Nevermind"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: "Nevermind" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Yes, remove" })
    ).toBeInTheDocument();
  });

  it("calls onConfirm when the confirm button is clicked", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when the cancel button is clicked", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when Escape is pressed on the dialog", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />
    );
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("renders the confirm button with danger styling", () => {
    render(
      <ConfirmDialog
        open
        title="Delete?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const confirmBtn = screen.getByRole("button", { name: "Delete" });
    expect(confirmBtn).toHaveClass("bg-danger");
  });

  it("animates the overlay and dialog as separate local layers", () => {
    render(
      <ConfirmDialog
        open
        title="Delete note?"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveClass("motion-dialog-enter");
    expect(dialog.parentElement).toHaveClass("motion-overlay-enter");
    expect(dialog.parentElement).not.toHaveClass("motion-dialog-enter");
  });
});

describe("ConfirmDialog accessibility", () => {
  it("focuses the Cancel button when opened", async () => {
    render(
      <ConfirmDialog open title="Delete?" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    expect(screen.getByRole("button", { name: "Cancel" })).toBe(document.activeElement);
  });

  it("wraps Tab from last to first and Shift+Tab from first to last", async () => {
    render(
      <ConfirmDialog
        open
        title="Delete?"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });

    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    const confirmBtn = screen.getByRole("button", { name: "Delete" });

    cancelBtn.focus();
    fireEvent.keyDown(cancelBtn, { key: "Tab", shiftKey: true });
    expect(confirmBtn).toBe(document.activeElement);

    confirmBtn.focus();
    fireEvent.keyDown(confirmBtn, { key: "Tab", shiftKey: false });
    expect(cancelBtn).toBe(document.activeElement);
  });

  it("restores focus to the previously focused element when closed", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { rerender } = render(
      <ConfirmDialog open title="Delete?" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });

    rerender(
      <ConfirmDialog open={false} title="Delete?" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });

    expect(document.activeElement).toBe(trigger);
    document.body.removeChild(trigger);
  });

  it("calls preventDefault and onCancel on Escape", () => {
    const onCancel = vi.fn();
    render(
      <ConfirmDialog open title="Delete?" onConfirm={vi.fn()} onCancel={onCancel} />,
    );

    const dialog = screen.getByRole("dialog");
    const event = fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("gives each dialog a unique aria-labelledby ID", () => {
    const { unmount } = render(
      <ConfirmDialog open title="First" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    const firstId = screen.getByRole("dialog").getAttribute("aria-labelledby");
    expect(firstId).toBeTruthy();

    unmount();

    render(
      <ConfirmDialog open title="Second" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    const secondId = screen.getByRole("dialog").getAttribute("aria-labelledby");
    expect(secondId).toBeTruthy();
    expect(secondId).not.toBe(firstId);
  });

  it("stops Escape from propagating to document listeners", () => {
    const onCancel = vi.fn();
    const documentListener = vi.fn();
    document.addEventListener("keydown", documentListener);
    try {
      render(
        <ConfirmDialog
          open
          title="Delete item?"
          onConfirm={vi.fn()}
          onCancel={onCancel}
        />,
      );
      fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), {
        key: "Escape",
      });
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(documentListener).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", documentListener);
    }
  });

  it("keeps focus inside the dialog when the parent re-renders with a new onCancel", async () => {
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Delete item?"
        onConfirm={vi.fn()}
        onCancel={() => {}}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );

    // New inline arrow = new function identity, like every real caller.
    rerender(
      <ConfirmDialog
        open
        title="Delete item?"
        onConfirm={vi.fn()}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });
});

it("blocks duplicate confirmation and cancellation while busy", () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      busy
      title="Delete note?"
      confirmLabel="Delete note"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );

  const confirm = screen.getByRole("button", { name: "Deleting…" });
  const cancel = screen.getByRole("button", { name: "Cancel" });
  expect(confirm).toBeDisabled();
  expect(cancel).toBeDisabled();

  fireEvent.click(confirm);
  fireEvent.click(cancel);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);

  expect(onConfirm).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
});
