import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as antiGoalsRepo from "../db/repositories/anti_goals";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as missionsRepo from "../db/repositories/missions";
import { GoalsView } from "./GoalsView";

vi.mock("../db/repositories/missions", () => ({
  getMissionsWithGoalCount: vi.fn(),
  createMission: vi.fn(),
  updateMission: vi.fn(),
  deleteMission: vi.fn(),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getBigGoalsByMission: vi.fn(),
  getBigGoalById: vi.fn(),
  createBigGoal: vi.fn(),
  updateBigGoal: vi.fn(),
  deleteBigGoal: vi.fn(),
}));
vi.mock("../db/repositories/checkpoint_goals", () => ({
  getCheckpointsByBigGoal: vi.fn(),
  getNextIncompleteCheckpoint: vi.fn(),
  getCheckpointById: vi.fn(),
}));
vi.mock("../db/repositories/anti_goals", () => ({
  getAntiGoalsByBigGoal: vi.fn(),
}));
vi.mock("../components/goals/rituals/RitualLauncher", () => ({
  RitualLauncher: () => <div>Rituals</div>,
}));
vi.mock("../components/goals/MissionCard", () => ({
  MissionCard: ({ mission }: { mission: { title: string } }) => (
    <button type="button">{mission.title}</button>
  ),
}));
vi.mock("../components/goals/BigGoalCard", () => ({
  BigGoalCard: ({ goal, onClick }: { goal: { title: string }; onClick: () => void }) => (
    <button type="button" onClick={onClick}>{goal.title}</button>
  ),
}));
vi.mock("../components/goals/MissionForm", () => ({
  MissionForm: ({
    initial,
    onSave,
  }: {
    initial?: { title: string } | null;
    onSave: (data: { title: string; description: string; category: string }) => void;
  }) => (
    <div>
      <p>Mission form: {initial ? `editing ${initial.title}` : "new"}</p>
      <button
        type="button"
        onClick={() => onSave({ title: "Renamed", description: "", category: "Health" })}
      >
        Save mission form
      </button>
    </div>
  ),
}));
vi.mock("../components/goals/BigGoalForm", () => ({
  BigGoalForm: ({ initial }: { initial?: { title: string } | null }) => (
    <div>Goal form: {initial?.title ?? "new"}</div>
  ),
}));
vi.mock("../components/goals/CheckpointList", () => ({
  CheckpointList: () => <div>Checkpoints</div>,
}));
vi.mock("../components/goals/AntiGoalList", () => ({
  AntiGoalList: () => <div>Guardrails</div>,
}));

describe("GoalsView responsive layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "Protect energy",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue(null);
    vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([]);
    vi.mocked(missionsRepo.deleteMission).mockResolvedValue(undefined);
  });

  it("scrolls missions horizontally below xl and splits at xl", async () => {
    render(<GoalsView />);

    await screen.findByRole("button", { name: "Health" });
    const selector = screen.getByRole("group", { name: "Mission selector" });

    expect(selector).toHaveClass(
      "overflow-x-auto",
      "desk:w-64",
      "desk:flex-col",
      "desk:overflow-visible",
    );
    expect(selector.parentElement).toHaveClass("flex-col", "desk:flex-row");
    expect(selector.firstElementChild).toHaveClass(
      "min-w-56",
      "desk:min-w-0",
    );
  });

  it("selects the mission for a mission deep link", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      { id: 1, title: "Health", description: "", category: "Health", created_at: "2026-07-14T08:00:00Z", goal_count: 0 },
      { id: 2, title: "Craft", description: "", category: "Career", created_at: "2026-07-14T08:00:00Z", goal_count: 0 },
    ]);
    const onHandled = vi.fn();

    render(<GoalsView initialTarget={{ type: "mission", id: 2 }} onInitialTargetHandled={onHandled} />);

    expect(await screen.findByRole("heading", { name: "Craft" })).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("expands the owning goal for a checkpoint deep link", async () => {
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
      { id: 9, mission_id: 1, title: "Run a marathon", description: "", who_does_this_serve: "", created_at: "2026-07-14T08:00:00Z" },
    ]);
    vi.mocked(checkpointsRepo.getCheckpointById).mockResolvedValue({
      id: 33, big_goal_id: 9, title: "Run 10k", description: "", completed: 0,
      completed_at: null, sort_order: 0, created_at: "2026-07-14T08:00:00Z",
    });
    vi.mocked(bigGoalsRepo.getBigGoalById).mockResolvedValue({
      id: 9, mission_id: 1, title: "Run a marathon", description: "", who_does_this_serve: "", created_at: "2026-07-14T08:00:00Z",
    });
    const onHandled = vi.fn();

    render(<GoalsView initialTarget={{ type: "checkpoint", id: 33 }} onInitialTargetHandled={onHandled} />);

    // The expanded goal renders the (mocked) CheckpointList plus the section heading.
    await waitFor(async () => {
      expect((await screen.findAllByText("Checkpoints")).length).toBeGreaterThan(0);
    });
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(vi.mocked(checkpointsRepo.getCheckpointById)).toHaveBeenCalledWith(33);
  });

  it("edits the selected mission through the mission form", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /Edit Mission/ }));
    expect(screen.getByText("Mission form: editing Health")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() =>
      expect(vi.mocked(missionsRepo.updateMission)).toHaveBeenCalledWith(1, {
        title: "Renamed",
        description: "",
        category: "Health",
      }),
    );
    expect(vi.mocked(missionsRepo.createMission)).not.toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeInTheDocument();
  });

  it("keeps New Mission in create mode", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    expect(screen.getByText("Mission form: new")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() => expect(vi.mocked(missionsRepo.createMission)).toHaveBeenCalledTimes(1));
    expect(vi.mocked(missionsRepo.updateMission)).not.toHaveBeenCalled();
  });
});

describe("GoalsView error handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows Couldn't load goals on mission load rejection with Retry and no empty state", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockRejectedValueOnce(new Error("fail"));

    render(<GoalsView />);

    expect(await screen.findByText("Couldn't load goals.")).toBeInTheDocument();
    expect(screen.queryByText(/Define your directions/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows Couldn't load goals for this mission on big-goal load rejection with Retry", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      { id: 1, title: "Health", description: "", category: "Health", created_at: "2026-01-01T00:00:00Z", goal_count: 0 },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockRejectedValueOnce(new Error("fail"));

    render(<GoalsView />);

    expect(await screen.findByText("Couldn't load goals for this mission.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows Couldn't save the mission and keeps the form open on save rejection", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      { id: 1, title: "Health", description: "", category: "Health", created_at: "2026-01-01T00:00:00Z", goal_count: 0 },
    ]);
    vi.mocked(missionsRepo.createMission).mockRejectedValueOnce(new Error("fail"));

    render(<GoalsView />);
    await screen.findByRole("button", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    expect(await screen.findByText("Couldn't save the mission. Your changes are still here.")).toBeInTheDocument();
    expect(screen.getByText("Mission form: new")).toBeInTheDocument();
  });
});

describe("GoalsView mission deletion", () => {
  it("blocks deletion when the mission still has goals", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-16T00:00:00Z",
        goal_count: 2,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(await screen.findByRole("button", { name: "Delete mission" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Move or delete this mission's goals before deleting the mission.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(missionsRepo.deleteMission).not.toHaveBeenCalled();
  });

  it("confirms deletion of an empty mission", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-16T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(await screen.findByRole("button", { name: "Delete mission" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete mission permanently" }));

    await waitFor(() => expect(missionsRepo.deleteMission).toHaveBeenCalledWith(1));
  });
});

it("explains and confirms big-goal cascade behavior", async () => {
  vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
    {
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-16T00:00:00Z",
    },
  ]);
  vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([
    {
      id: 3,
      big_goal_id: 9,
      title: "Run 10k",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-07-16T00:00:00Z",
    },
  ]);
  vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([
    { id: 4, big_goal_id: 9, title: "No injuries", created_at: "2026-07-16T00:00:00Z" },
  ]);
  vi.mocked(bigGoalsRepo.deleteBigGoal).mockResolvedValue(undefined);
  render(<GoalsView />);

  fireEvent.click(await screen.findByRole("button", { name: "Run a marathon" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete goal" }));

  expect(screen.getByText(
    "This deletes 1 checkpoint and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked.",
  )).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Delete goal permanently" }));
  await waitFor(() => expect(bigGoalsRepo.deleteBigGoal).toHaveBeenCalledWith(9));
});

describe("GoalsView disclosure motion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([]);
    vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([]);
    vi.mocked(missionsRepo.deleteMission).mockResolvedValue(undefined);
  });

  it("exposes and locally animates goal disclosure state", async () => {
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:00Z",
      },
    ]);

    render(<GoalsView />);

    const toggle = await screen.findByRole("button", { name: "Show checkpoints" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "goal-details-9");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("goal-details-9")).toHaveClass("motion-disclosure-enter");
    expect(toggle.querySelector(".motion-disclosure-icon")).toHaveAttribute("data-open", "true");
  });
});
