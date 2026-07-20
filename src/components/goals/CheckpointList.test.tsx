import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckpointList } from "./CheckpointList";

vi.mock("../../db/repositories/checkpoint_goals", () => ({
  getCheckpointsByBigGoal: vi.fn().mockResolvedValue([
    {
      id: 1,
      big_goal_id: 9,
      title: "Run 10k",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: 2,
      big_goal_id: 9,
      title: "Half marathon",
      description: "",
      completed: 1,
      completed_at: "2026-06-01T00:00:00Z",
      sort_order: 1,
      created_at: "2026-01-01T00:00:00Z",
    },
  ]),
  createCheckpoint: vi.fn(),
  markCheckpointComplete: vi.fn(),
  markCheckpointIncomplete: vi.fn(),
  deleteCheckpoint: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../db/repositories/daily_systems", () => ({
  getDailySystemsByCheckpoint: vi.fn().mockResolvedValue([]),
}));
vi.mock("../goals/DailySystemList", () => ({
  DailySystemList: () => <div>Systems</div>,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("CheckpointList ARIA", () => {
  it("renders completion buttons with role checkbox and aria-checked", async () => {
    render(<CheckpointList bigGoalId={9} />);

    const incompleteBtn = await screen.findByRole("checkbox", {
      name: /Mark Run 10k complete/,
    });
    expect(incompleteBtn).toBeInTheDocument();
    expect(incompleteBtn).toHaveAttribute("aria-checked", "false");

    const completeBtn = screen.getByRole("checkbox", {
      name: /Mark Half marathon incomplete/,
    });
    expect(completeBtn).toBeInTheDocument();
    expect(completeBtn).toHaveAttribute("aria-checked", "true");
  });
});

describe("CheckpointList deletion", () => {
  it("confirms deletion of a checkpoint", async () => {
    const checkpointsRepo = await import(
      "../../db/repositories/checkpoint_goals"
    );
    render(<CheckpointList bigGoalId={9} />);

    const buttons = await screen.findAllByRole("button", {
      name: "Delete checkpoint",
    });
    fireEvent.click(buttons[0]);
    expect(checkpointsRepo.deleteCheckpoint).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete checkpoint permanently" }),
    );
    await waitFor(() =>
      expect(checkpointsRepo.deleteCheckpoint).toHaveBeenCalledWith(1),
    );
  });
});

describe("CheckpointList disclosure motion", () => {
  it("exposes and locally animates daily-system disclosure state", async () => {
    render(<CheckpointList bigGoalId={9} />);

    const toggles = await screen.findAllByRole("button", {
      name: "Show daily systems",
    });
    const toggle = toggles[0];
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "checkpoint-systems-1");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("checkpoint-systems-1")).toHaveClass(
      "motion-disclosure-enter",
    );
    expect(toggle.querySelector(".motion-disclosure-icon")).toHaveAttribute(
      "data-open",
      "true",
    );
  });
});

describe("CheckpointList completion feedback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks duplicate writes and announces the completed checkpoint", async () => {
    const checkpointsRepo = await import(
      "../../db/repositories/checkpoint_goals"
    );
    const pending = deferred<void>();
    vi.mocked(checkpointsRepo.markCheckpointComplete).mockReturnValueOnce(
      pending.promise,
    );
    render(<CheckpointList bigGoalId={9} />);

    const toggle = await screen.findByRole("checkbox", {
      name: "Mark Run 10k complete",
    });
    fireEvent.click(toggle);

    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-busy", "true");
    fireEvent.click(toggle);
    expect(checkpointsRepo.markCheckpointComplete).toHaveBeenCalledTimes(1);

    pending.resolve();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Run 10k marked complete.",
    );
    await waitFor(() => expect(toggle).not.toBeDisabled());
  });
});
