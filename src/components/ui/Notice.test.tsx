import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice } from "./Notice";

describe("Notice", () => {
  it("renders a danger surface from named semantic composites", () => {
    render(<Notice role="alert">Save failed.</Notice>);
    expect(screen.getByRole("alert")).toHaveClass(
      "rounded-md",
      "border-danger-border",
      "bg-danger-surface",
      "text-danger",
    );
  });

  it("supports warning and accent tones", () => {
    const { rerender } = render(<Notice tone="warning">Reconnect.</Notice>);
    expect(screen.getByText("Reconnect.")).toHaveClass(
      "border-warning-border",
      "bg-warning-surface",
      "text-warning",
    );
    rerender(<Notice tone="accent">Guidance.</Notice>);
    expect(screen.getByText("Guidance.")).toHaveClass(
      "border-accent-border-subtle",
      "bg-accent-surface-subtle",
      "text-text",
    );
  });
});
