import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BigGoalCard } from "./BigGoalCard";

const goal = {
  id: 1,
  title: "Be fit",
  description: "Move daily",
  who_does_this_serve: "Me",
  checkpoint_count: 2,
  anti_goal_count: 1,
  next_checkpoint_title: "Week 1",
} as any;

describe("BigGoalCard", () => {
  it("uses a single rounded-card surface with no bezel shell", () => {
    const { container } = render(<BigGoalCard goal={goal} onClick={vi.fn()} />);
    const button = container.querySelector("button");
    expect(button).toHaveClass("rounded-card", "border", "border-border", "bg-surface", "p-5");
    expect(button).not.toHaveClass("bezel-outer");
    expect(button?.querySelector(".bezel-inner")).toBeNull();
  });

  it("has hover treatment limited to hover:border-accent/40 hover:bg-surface-elevated", () => {
    const { container } = render(<BigGoalCard goal={goal} onClick={vi.fn()} />);
    const button = container.querySelector("button");
    expect(button).toHaveClass("hover:border-accent/40", "hover:bg-surface-elevated");
  });
});
