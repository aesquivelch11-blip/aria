import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyLevelChoice } from "./DailyLevelChoice";

const system = {
  id: 7,
  checkpoint_goal_id: 3,
  title: "Move",
  level_a: "Walk",
  level_b: "Train",
  level_c: "Compete",
  active: 1 as const,
  created_at: "2026-07-18",
};

describe("DailyLevelChoice", () => {
  it("announces selection and forwards the chosen level", () => {
    const onSelect = vi.fn();
    render(
      <DailyLevelChoice
        system={system}
        selectedLevel="B"
        pending={false}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole("button", { name: "B — Train" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "A — Walk" }));
    expect(onSelect).toHaveBeenCalledWith("A");
  });

  it("disables every choice while its system is pending", () => {
    render(
      <DailyLevelChoice
        system={system}
        selectedLevel={null}
        pending
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(3);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("aria-busy", "true");
    }
  });
});
