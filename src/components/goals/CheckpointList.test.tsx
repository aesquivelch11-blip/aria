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
  updateCheckpoint: vi.fn().mockResolvedValue(undefined),
  reorderCheckpoints: vi.fn().mockResolvedValue(undefined),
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
  it("confirms deletion of a named milestone", async () => {
    const checkpointsRepo = await import(
      "../../db/repositories/checkpoint_goals"
    );
    render(<CheckpointList bigGoalId={9} />);

    const buttons = await screen.findAllByRole("button", {
      name: "Delete milestone",
    });
    fireEvent.click(buttons[0]);
    expect(checkpointsRepo.deleteCheckpoint).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: 'Delete "Run 10k"?' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete milestone permanently" }),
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

describe("CheckpointList onMutation", () => {
  it("calls onMutation after successful deletion", async () => {
    const onMutation = vi.fn();
    render(<CheckpointList bigGoalId={9} onMutation={onMutation} />);

    const buttons = await screen.findAllByRole("button", {
      name: "Delete milestone",
    });
    fireEvent.click(buttons[0]);

    fireEvent.click(
      screen.getByRole("button", { name: "Delete milestone permanently" }),
    );
    await waitFor(() => expect(onMutation).toHaveBeenCalledTimes(1));
  });
});

describe("CheckpointList milestone management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("moves the second milestone up and persists the new complete order", async () => {
    const repository = await import(
      "../../db/repositories/checkpoint_goals"
    );
    render(<CheckpointList bigGoalId={9} />);

    const upButtons = await screen.findAllByRole("button", {
      name: "Move milestone up",
    });
    expect(upButtons[0]).toBeDisabled();
    fireEvent.click(upButtons[1]);

    await waitFor(() =>
      expect(repository.reorderCheckpoints).toHaveBeenCalledWith([2, 1]),
    );
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(
      "Half marathon",
    );
  });

  it("keeps the old row order when reordering fails", async () => {
    const repository = await import(
      "../../db/repositories/checkpoint_goals"
    );
    vi.mocked(repository.reorderCheckpoints).mockRejectedValueOnce(
      new Error("fail"),
    );
    render(<CheckpointList bigGoalId={9} />);

    const downButtons = await screen.findAllByRole("button", {
      name: "Move milestone down",
    });
    expect(downButtons[1]).toBeDisabled();
    fireEvent.click(downButtons[0]);

    expect(
      await screen.findByText("Couldn't reorder milestones. Nothing was changed."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Run 10k");
  });

  it("saves a renamed milestone in another goal", async () => {
    const repository = await import(
      "../../db/repositories/checkpoint_goals"
    );
    render(
      <CheckpointList
        bigGoalId={9}
        goalOptions={[
          { id: 9, title: "Run a marathon" },
          { id: 12, title: "Build endurance" },
        ]}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Edit milestone: Run 10k",
      }),
    );
    fireEvent.change(screen.getByLabelText("Milestone title"), {
      target: { value: "Run 12k" },
    });
    fireEvent.change(screen.getByLabelText("Move milestone to goal"), {
      target: { value: "12" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save milestone" }));

    await waitFor(() =>
      expect(repository.updateCheckpoint).toHaveBeenCalledWith(1, {
        title: "Run 12k",
        big_goal_id: 12,
      }),
    );
  });

  it("appends creation after the maximum sort order", async () => {
    const repository = await import(
      "../../db/repositories/checkpoint_goals"
    );
    vi.mocked(repository.getCheckpointsByBigGoal).mockResolvedValueOnce([
      {
        id: 1,
        big_goal_id: 9,
        title: "Run 10k",
        description: "",
        completed: 0,
        completed_at: null,
        sort_order: 3,
        created_at: "2026-01-01T00:00:00Z",
      },
      {
        id: 2,
        big_goal_id: 9,
        title: "Half marathon",
        description: "",
        completed: 1,
        completed_at: "2026-06-01T00:00:00Z",
        sort_order: 8,
        created_at: "2026-01-01T00:00:00Z",
      },
    ]);
    render(<CheckpointList bigGoalId={9} />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Add Milestone" }),
    );
    fireEvent.change(screen.getByPlaceholderText("Milestone title"), {
      target: { value: "Finish race" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Milestone" }));

    await waitFor(() =>
      expect(repository.createCheckpoint).toHaveBeenCalledWith({
        big_goal_id: 9,
        title: "Finish race",
        description: "",
        sort_order: 9,
      }),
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

  it("dispatches daily-systems-changed after completion toggle succeeds", async () => {
    const checkpointsRepo = await import(
      "../../db/repositories/checkpoint_goals"
    );
    vi.mocked(checkpointsRepo.markCheckpointComplete).mockResolvedValue(
      undefined,
    );

    const listener = vi.fn();
    window.addEventListener("daily-systems-changed", listener);

    render(<CheckpointList bigGoalId={9} />);

    const toggle = await screen.findByRole("checkbox", {
      name: "Mark Run 10k complete",
    });
    fireEvent.click(toggle);

    await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));

    window.removeEventListener("daily-systems-changed", listener);
  });
});
