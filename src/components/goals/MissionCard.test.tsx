import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Mission } from "../../db/types";
import { MissionCard } from "./MissionCard";

const activeMission: Mission & { goal_count?: number } = {
  id: 1,
  title: "Stay healthy",
  description: "Move every day",
  category: "Health",
  created_at: "2026-07-01T00:00:00Z",
  goal_count: 3,
};

const inactiveMission: Mission & { goal_count?: number } = {
  id: 2,
  title: "Learn guitar",
  description: "",
  category: "Personal",
  created_at: "2026-07-01T00:00:00Z",
  goal_count: 0,
};

describe("MissionCard", () => {
  it("uses a single rounded-card surface with no bezel shell", () => {
    const { container } = render(
      <MissionCard mission={activeMission} isActive onClick={vi.fn()} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass(
      "min-h-11",
      "rounded-button",
      "px-3",
      "py-2.5",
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
    const textSpans = container.querySelectorAll(".text-text-secondary");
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
