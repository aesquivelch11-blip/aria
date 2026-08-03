import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BigGoal } from "../../db/types";
import { BigGoalCard } from "./BigGoalCard";

const goal: BigGoal & {
  checkpoint_count: number;
  anti_goal_count: number;
  next_checkpoint_title: string;
} = {
  id: 1,
  mission_id: 1,
  title: "Be fit",
  description: "Move daily with enough detail to verify expansion behavior.",
  who_does_this_serve: "My family",
  created_at: "2026-01-01T00:00:00Z",
  checkpoint_count: 2,
  anti_goal_count: 1,
  next_checkpoint_title: "Complete week one",
};

function renderCard(expanded = false) {
  const onTogglePlan = vi.fn();
  const onEdit = vi.fn();
  const result = render(
    <BigGoalCard
      goal={goal}
      expanded={expanded}
      detailsId="goal-details-1"
      onTogglePlan={onTogglePlan}
      onEdit={onEdit}
    />,
  );
  return { ...result, onTogglePlan, onEdit };
}

describe("BigGoalCard", () => {
  it("makes plan disclosure and editing separate explicit actions", () => {
    const { onTogglePlan, onEdit } = renderCard();
    const planButton = screen.getByRole("button", { name: "Open plan" });
    expect(planButton).toHaveAttribute("aria-expanded", "false");
    expect(planButton).toHaveAttribute("aria-controls", "goal-details-1");

    fireEvent.click(planButton);
    expect(onTogglePlan).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Edit goal: Be fit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("promotes the existing next checkpoint as the next move", () => {
    renderCard();
    expect(screen.getByText("Next milestone")).toBeInTheDocument();
    expect(screen.getByText("Complete week one")).toBeInTheDocument();
  });

  it("puts plan disclosure before the secondary edit action", () => {
    renderCard();
    const buttons = screen.getAllByRole("button");
    expect(
      buttons.indexOf(screen.getByRole("button", { name: "Open plan" })),
    ).toBeLessThan(
      buttons.indexOf(
        screen.getByRole("button", { name: "Edit goal: Be fit" }),
      ),
    );
  });

  it("shows the full description only when the plan is expanded", () => {
    const { rerender } = renderCard();
    const description = screen.getByText(goal.description);
    expect(description).toHaveClass("line-clamp-2");

    rerender(
      <BigGoalCard
        goal={goal}
        expanded
        detailsId="goal-details-1"
        onTogglePlan={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(goal.description)).not.toHaveClass("line-clamp-2");
    expect(screen.getByRole("button", { name: "Close plan" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
