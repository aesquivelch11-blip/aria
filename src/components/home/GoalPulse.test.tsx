import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import { GoalPulse } from "./GoalPulse";

vi.mock("../../db/repositories/big_goals", () => ({ getAllBigGoals: vi.fn() }));
vi.mock("../../db/repositories/checkpoint_goals", () => ({
  getNextIncompleteCheckpoint: vi.fn(),
}));

const goal = {
  id: 4,
  mission_id: 2,
  title: "Build durable strength",
  description: "",
  who_does_this_serve: "Future me",
  created_at: "2026-07-01T00:00:00Z",
};

describe("GoalPulse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(bigGoalsRepo.getAllBigGoals).mockResolvedValue([goal]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue({
      id: 8,
      big_goal_id: 4,
      title: "Train three times",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-07-01T00:00:00Z",
    });
  });

  it("reserves a named status region while goals load", () => {
    vi.mocked(bigGoalsRepo.getAllBigGoals).mockReturnValue(
      new Promise(() => {}),
    );
    render(<GoalPulse onOpenGoals={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveAccessibleName("Loading goals");
  });

  it("opens the exact goal and uses clear copy", async () => {
    const onOpenGoal = vi.fn();
    render(<GoalPulse onOpenGoal={onOpenGoal} onOpenGoals={vi.fn()} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Open goal Build durable strength",
      }),
    );
    expect(onOpenGoal).toHaveBeenCalledWith(4);
    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument();
    expect(screen.getByText("Next: Train three times")).toBeInTheDocument();
  });

  it("shows a retry instead of disappearing on failure", async () => {
    vi.mocked(bigGoalsRepo.getAllBigGoals)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([goal]);
    render(<GoalPulse onOpenGoals={vi.fn()} />);

    await screen.findByRole("button", { name: "Retry goals" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load goals.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry goals" }));
    expect(
      await screen.findByText("Build durable strength"),
    ).toBeInTheDocument();
  });

  it("offers the Goals workspace when no goals exist", async () => {
    const onOpenGoals = vi.fn();
    vi.mocked(bigGoalsRepo.getAllBigGoals).mockResolvedValue([]);

    render(<GoalPulse onOpenGoals={onOpenGoals} />);

    fireEvent.click(await screen.findByRole("button", { name: "Open Goals" }));
    expect(onOpenGoals).toHaveBeenCalledOnce();
  });
});
