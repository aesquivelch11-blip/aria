import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AntiGoalList } from "./AntiGoalList";

vi.mock("../../db/repositories/anti_goals", () => ({
  getAntiGoalsByBigGoal: vi.fn().mockResolvedValue([
    { id: 1, title: "Never work weekends" },
    { id: 2, title: "Never skip exercise" },
  ]),
  createAntiGoal: vi.fn().mockResolvedValue(undefined),
  deleteAntiGoal: vi.fn().mockResolvedValue(undefined),
}));

describe("AntiGoalList onMutation", () => {
  it("calls onMutation after successful deletion", async () => {
    const onMutation = vi.fn();
    render(<AntiGoalList bigGoalId={1} onMutation={onMutation} />);

    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete guardrail permanently" }),
    );
    await waitFor(
      () => expect(onMutation).toHaveBeenCalledTimes(1),
      // Parallel-suite contention: the deletion round-trip can exceed the
      // 1000ms default under load (same family as the notes perf budget in
      // 21c6605). 2000ms keeps the contract, not the timing.
      { timeout: 2000 },
    );
  });
});

describe("AntiGoalList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a labeled delete IconButton for each anti-goal", async () => {
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    expect(deleteButtons).toHaveLength(2);
  });

  it("does not delete immediately when the delete IconButton is clicked", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    expect(antiGoalsRepo.deleteAntiGoal).not.toHaveBeenCalled();
  });

  it("shows a ConfirmDialog after clicking delete", async () => {
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("deletes only after the user confirms", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete guardrail permanently" }),
    );
    await waitFor(() =>
      expect(antiGoalsRepo.deleteAntiGoal).toHaveBeenCalledWith(1),
    );
  });

  it("does not delete if the user cancels", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    render(<AntiGoalList bigGoalId={1} />);
    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(screen.getByRole("button", { name: "Keep guardrail" }));
    expect(antiGoalsRepo.deleteAntiGoal).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("keeps the anti-goal visible and reports a delete failure", async () => {
    const antiGoalsRepo = await import("../../db/repositories/anti_goals");
    vi.mocked(antiGoalsRepo.deleteAntiGoal).mockRejectedValueOnce(
      new Error("locked"),
    );
    render(<AntiGoalList bigGoalId={1} />);

    const deleteButtons = await screen.findAllByRole("button", {
      name: /Delete guardrail:/,
    });
    fireEvent.click(deleteButtons[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Delete guardrail permanently" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the guardrail. Nothing was changed.",
    );
    expect(screen.getByText("Never work weekends")).toBeInTheDocument();
  });
});
