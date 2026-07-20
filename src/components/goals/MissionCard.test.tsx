import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MissionCard } from "./MissionCard";

const activeMission = {
  id: 1,
  title: "Stay healthy",
  description: "Move every day",
  category: "Health",
  goal_count: 3,
  is_active: 1,
} as any;

const inactiveMission = {
  id: 2,
  title: "Learn guitar",
  description: null,
  category: "Personal",
  goal_count: 0,
  is_active: 0,
} as any;

describe("MissionCard", () => {
  it("uses a single rounded-card surface with no bezel shell", () => {
    const { container } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass(
      "rounded-lg",
      "border",
      "bg-surface",
      "p-card-comfortable",
    );
    expect(button).not.toHaveClass("bezel-outer");
    expect(button?.querySelector(".bezel-inner")).toBeNull();
  });

  it("shows accent border/surface when active", () => {
    const { container } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass(
      "border-accent-border-hover",
      "bg-accent-surface-subtle",
    );
  });

  it("shows border-border bg-surface when inactive", () => {
    const { container } = render(
      <MissionCard
        mission={inactiveMission}
        isActive={false}
        onClick={vi.fn()}
      />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("border-border", "bg-surface");
  });

  it("uses text-text-secondary for the category label", () => {
    const { container } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    const categorySpan = container.querySelector("span");
    const textSpans = container.querySelectorAll("span.text-text-secondary");
    expect(textSpans.length).toBeGreaterThanOrEqual(1);
  });

  it("has a decorative category dot or icon that is aria-hidden", () => {
    const { container } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    const ariaHidden = container.querySelector("[aria-hidden='true']");
    expect(ariaHidden).toBeTruthy();
  });

  it("announces whether the mission is selected", () => {
    const { rerender } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    expect(
      screen.getByRole("button", { name: /Stay healthy/ }),
    ).toHaveAttribute("aria-pressed", "true");

    rerender(
      <MissionCard
        mission={activeMission}
        isActive={false}
        onClick={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: /Stay healthy/ }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
