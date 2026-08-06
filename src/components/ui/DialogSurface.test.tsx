import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DialogBackdrop, DialogSurface } from "./DialogSurface";

describe("dialog surfaces", () => {
  it("uses the semantic scrim", () => {
    render(<DialogBackdrop data-testid="backdrop" />);
    expect(screen.getByTestId("backdrop")).toHaveClass(
      "motion-overlay-enter",
      "bg-scrim",
    );
  });

  it("uses the canonical elevated surface", () => {
    // biome-ignore lint/a11y/useSemanticElements: test exercises DialogSurface's real usage pattern, a custom role="dialog" wrapper.
    render(<DialogSurface role="dialog">Dialog</DialogSurface>);
    expect(screen.getByRole("dialog")).toHaveClass(
      "motion-dialog-enter",
      "rounded-lg",
      "border-border",
      "shadow-lift",
    );
  });
});
