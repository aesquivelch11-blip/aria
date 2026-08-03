import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it("renders the title with destructive weight", () => {
    render(
      <ConfirmDialog
        open
        title="Delete this note?"
        message="This cannot be undone."
        confirmLabel="Delete note permanently"
        cancelLabel="Keep note"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const title = screen.getByRole("heading", { name: "Delete this note?" });
    expect(title).toHaveClass("text-lg", "font-semibold");
  });

  it("uses the design-system shadow-lift on the dialog card", () => {
    render(
      <ConfirmDialog open title="X" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByRole("dialog")).toHaveClass("shadow-lift");
  });

  it("associates its consequence message with the dialog", () => {
    render(
      <ConfirmDialog
        open
        title="Delete milestone?"
        message="This also deletes its daily systems and logs."
        confirmLabel="Delete milestone permanently"
        cancelLabel="Keep milestone"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog");
    const messageId = dialog.getAttribute("aria-describedby");
    expect(messageId).toBeTruthy();
    expect(document.getElementById(messageId as string)).toHaveTextContent(
      "This also deletes its daily systems and logs.",
    );
  });
});
