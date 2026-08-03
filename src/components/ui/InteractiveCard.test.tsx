import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InteractiveCard } from "./InteractiveCard";

describe("InteractiveCard", () => {
  it("owns the standard interactive surface recipe", () => {
    render(<InteractiveCard>Project</InteractiveCard>);
    expect(screen.getByRole("button", { name: "Project" })).toHaveClass(
      "rounded-lg",
      "border-border",
      "bg-surface",
      "p-card-comfortable",
      "pressable",
    );
  });

  it("uses named selected-state composites", () => {
    render(<InteractiveCard selected>Mission</InteractiveCard>);
    expect(screen.getByRole("button", { name: "Mission" })).toHaveClass(
      "border-accent-border-hover",
      "bg-accent-surface-subtle",
    );
  });

  it("supports a compact selected-surface recipe", () => {
    render(
      <InteractiveCard density="compact" selected>
        Mission
      </InteractiveCard>,
    );

    expect(screen.getByRole("button", { name: "Mission" })).toHaveClass(
      "min-h-11",
      "rounded-button",
      "px-3",
      "py-2.5",
      "border-accent-border-hover",
      "bg-accent-surface-subtle",
    );
  });
});
