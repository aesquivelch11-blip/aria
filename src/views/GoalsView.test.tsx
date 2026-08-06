import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import type { GoalScreenRow } from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as missionsRepo from "../db/repositories/missions";
import { CheckpointList } from "../components/goals/CheckpointList";
import { GoalsView } from "./GoalsView";

vi.mock("../db/repositories/missions", () => ({
  getMissionsWithGoalCount: vi.fn(),
  createMission: vi.fn(),
  updateMission: vi.fn(),
  deleteMission: vi.fn(),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getGoalScreenRows: vi.fn(),
  getBigGoalById: vi.fn(),
  createBigGoal: vi.fn(),
  updateBigGoal: vi.fn(),
  deleteBigGoal: vi.fn(),
}));
vi.mock("../db/repositories/checkpoint_goals", () => ({
  getCheckpointById: vi.fn(),
}));
vi.mock("../components/goals/rituals/RitualLauncher", () => ({
  RitualLauncher: () => <section aria-label="Goal reviews">Reviews</section>,
}));
vi.mock("../components/goals/MissionCard", () => ({
  MissionCard: ({
    mission,
    isActive,
    onClick,
  }: {
    mission: { title: string };
    isActive: boolean;
    onClick: () => void;
  }) => (
    <button type="button" aria-pressed={isActive} onClick={onClick}>
      {mission.title}
    </button>
  ),
}));
vi.mock("../components/goals/BigGoalCard", () => ({
  BigGoalCard: ({
    goal,
    expanded,
    detailsId,
    onTogglePlan,
    onEdit,
  }: {
    goal: { title: string };
    expanded: boolean;
    detailsId: string;
    onTogglePlan: () => void;
    onEdit: () => void;
  }) => (
    <div>
      <span>{goal.title}</span>
      <button type="button" onClick={onEdit}>
        Edit goal: {goal.title}
      </button>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onTogglePlan}
      >
        <span
          data-open={expanded ? "true" : "false"}
          className="motion-disclosure-icon"
        />
        {expanded ? "Close plan" : "Open plan"}
      </button>
    </div>
  ),
}));
vi.mock("../components/goals/MissionForm", () => ({
  MissionForm: ({
    initial,
    onSave,
  }: {
    initial?: { title: string } | null;
    onSave: (data: {
      title: string;
      description: string;
      category: string;
    }) => void;
  }) => (
    <div>
      <p>Mission form: {initial ? `editing ${initial.title}` : "new"}</p>
      <button
        type="button"
        onClick={() =>
          onSave({ title: "Renamed", description: "", category: "Health" })
        }
      >
        Save mission form
      </button>
    </div>
  ),
}));
vi.mock("../components/goals/BigGoalForm", () => ({
  BigGoalForm: ({
    initial,
    onSave,
    defaultMissionId,
  }: {
    initial?: { title: string; mission_id: number | null } | null;
    onSave: (data: {
      title: string;
      description: string;
      who_does_this_serve: string;
      mission_id: number | null;
    }) => void;
    defaultMissionId: number | null;
  }) => (
    <div>
      Goal form: {initial?.title ?? "new"}
      <button
        type="button"
        onClick={() =>
          onSave({
            title: initial?.title ?? "New goal",
            description: "",
            who_does_this_serve: "",
            mission_id: initial ? 2 : defaultMissionId,
          })
        }
      >
        Save goal form
      </button>
    </div>
  ),
}));
vi.mock("../components/goals/CheckpointList", () => ({
  CheckpointList: vi.fn(
    (_props: {
      bigGoalId: number;
      onMutation?: () => void;
      goalOptions?: { id: number; title: string }[];
    }) => <div>Milestones</div>,
  ),
}));
vi.mock("../components/goals/AntiGoalList", () => ({
  AntiGoalList: () => <div>Guardrails</div>,
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  localStorage.removeItem("aria-goals-selected-mission-id");
});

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
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
    vi.mocked(missionsRepo.deleteMission).mockResolvedValue(undefined);
  });

  it("uses a native mission switcher below desk and a vertical rail at desk", async () => {
    render(<GoalsView />);

    await screen.findByRole("heading", { name: "Health" });
    const compactSwitcher = screen.getByLabelText("Mission");
    const desktopRail = screen.getByRole("group", { name: "Mission selector" });

    expect(compactSwitcher.parentElement).toHaveClass("desk:hidden");
    expect(desktopRail).toHaveClass(
      "hidden",
      "desk:flex",
      "desk:w-[var(--layout-rail-compact)]",
      "desk:flex-col",
    );
    expect(desktopRail).not.toHaveClass("overflow-x-auto");
  });

  it("keeps the workspace before Reviews in DOM order for narrow screens", async () => {
    render(<GoalsView />);

    const missionSelector = await screen.findByRole("group", {
      name: "Mission selector",
    });
    const reviews = await screen.findByRole("region", {
      name: "Goal reviews",
    });

    expect(
      missionSelector.compareDocumentPosition(reviews) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(reviews.parentElement).toHaveClass("order-2", "desk:order-1");
  });

  it("labels the selected workspace action as Add goal", async () => {
    render(<GoalsView />);

    const heading = await screen.findByRole("heading", {
      name: "Goals in this direction",
    });
    const actionBlock = heading.parentElement;
    if (!actionBlock) throw new Error("Missing goals heading action block");

    expect(
      within(actionBlock).getByRole("button", { name: "Add goal" }),
    ).toBeInTheDocument();
  });

  it("switches mission context through the compact selector", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-17T00:00:00Z",
        goal_count: 0,
      },
      {
        id: 2,
        title: "Craft",
        description: "",
        category: "Professional",
        created_at: "2026-07-17T00:00:01Z",
        goal_count: 0,
      },
    ]);
    render(<GoalsView />);

    await screen.findByRole("heading", { name: "Health" });
    fireEvent.change(screen.getByLabelText("Mission"), {
      target: { value: "2" },
    });

    expect(
      await screen.findByRole("heading", { name: "Craft" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Showing goals for Craft.",
    );
  });

  it("selects the mission for a mission deep link", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
      {
        id: 2,
        title: "Craft",
        description: "",
        category: "Career",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
    ]);
    const onHandled = vi.fn();

    render(
      <GoalsView
        initialTarget={{ type: "mission", id: 2 }}
        onInitialTargetHandled={onHandled}
      />,
    );

    expect(
      await screen.findByRole("heading", { name: "Craft" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("expands the owning goal for a checkpoint deep link", async () => {
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-14T08:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ]);
    vi.mocked(checkpointsRepo.getCheckpointById).mockResolvedValue({
      id: 33,
      big_goal_id: 9,
      title: "Run 10k",
      description: "",
      completed: 0,
      completed_at: null,
      sort_order: 0,
      created_at: "2026-07-14T08:00:00Z",
    });
    vi.mocked(bigGoalsRepo.getBigGoalById).mockResolvedValue({
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-14T08:00:00Z",
    });
    const onHandled = vi.fn();

    render(
      <GoalsView
        initialTarget={{ type: "checkpoint", id: 33 }}
        onInitialTargetHandled={onHandled}
      />,
    );

    // The expanded goal renders the (mocked) CheckpointList plus the section heading.
    await waitFor(async () => {
      expect((await screen.findAllByText("Milestones")).length).toBeGreaterThan(
        0,
      );
    });
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(vi.mocked(checkpointsRepo.getCheckpointById)).toHaveBeenCalledWith(
      33,
    );
  });

  it("edits the selected mission through the mission form", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount)
      .mockResolvedValueOnce([
        {
          id: 1,
          title: "Health",
          description: "Protect energy",
          category: "Health",
          created_at: "2026-07-14T08:00:00Z",
          goal_count: 0,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 1,
          title: "Renamed",
          description: "",
          category: "Health",
          created_at: "2026-07-14T08:00:00Z",
          goal_count: 0,
        },
      ]);
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(
      screen.getByRole("button", { name: "Edit mission: Health" }),
    );
    expect(
      screen.getByText("Mission form: editing Health"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() =>
      expect(vi.mocked(missionsRepo.updateMission)).toHaveBeenCalledWith(1, {
        title: "Renamed",
        description: "",
        category: "Health",
      }),
    );
    expect(vi.mocked(missionsRepo.createMission)).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("heading", { name: "Renamed" }),
    ).toBeInTheDocument();
  });

  it("keeps New Mission in create mode", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    expect(screen.getByText("Mission form: new")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    await waitFor(() =>
      expect(vi.mocked(missionsRepo.createMission)).toHaveBeenCalledTimes(1),
    );
    expect(vi.mocked(missionsRepo.updateMission)).not.toHaveBeenCalled();
  });
});

describe("GoalsView error handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows Couldn't load goals on mission load rejection with Retry and no empty state", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockRejectedValueOnce(
      new Error("fail"),
    );

    render(<GoalsView />);

    expect(await screen.findByText("Couldn't load goals.")).toBeInTheDocument();
    expect(
      screen.queryByText(/Define your directions/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows Couldn't load goals for this mission on big-goal load rejection with Retry", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-01-01T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockRejectedValueOnce(
      new Error("fail"),
    );

    render(<GoalsView />);

    expect(
      await screen.findByText("Couldn't load goals for Health."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows Couldn't save the mission and keeps the form open on save rejection", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-01-01T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(missionsRepo.createMission).mockRejectedValueOnce(
      new Error("fail"),
    );

    render(<GoalsView />);
    await screen.findByRole("button", { name: "Health" });

    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    expect(
      await screen.findByText(
        "Couldn't save Renamed. Your changes are still here.",
      ),
    ).toBeInTheDocument();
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
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Edit mission: Health" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete mission" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Move or delete this mission's goals before deleting it. Edit a goal to change its mission.",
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
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
    render(<GoalsView />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Edit mission: Health" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete mission" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Delete mission permanently" }),
    );

    await waitFor(() =>
      expect(missionsRepo.deleteMission).toHaveBeenCalledWith(1),
    );
  });
});

it("explains and confirms big-goal cascade behavior", async () => {
  vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
    {
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-16T00:00:00Z",
      checkpoint_count: 1,
      anti_goal_count: 1,
      next_checkpoint_title: null,
    },
  ]);
  vi.mocked(bigGoalsRepo.deleteBigGoal).mockResolvedValue(undefined);
  render(<GoalsView />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Edit goal: Run a marathon" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete goal" }));

  await waitFor(() => {
    expect(
      screen.getByText(
        "This deletes 1 milestone and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked.",
      ),
    ).toBeInTheDocument();
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Delete goal permanently" }),
  );
  await waitFor(() =>
    expect(bigGoalsRepo.deleteBigGoal).toHaveBeenCalledWith(9),
  );
});

it("refreshes goal deletion impact before opening the confirm dialog", async () => {
  vi.mocked(missionsRepo.getMissionsWithGoalCount)
    .mockClear()
    .mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-16T00:00:00Z",
        goal_count: 1,
      },
    ]);
  vi.mocked(bigGoalsRepo.getGoalScreenRows)
    .mockClear()
    .mockResolvedValueOnce([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ])
    .mockResolvedValueOnce([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:00Z",
        checkpoint_count: 2,
        anti_goal_count: 1,
        next_checkpoint_title: null,
      },
    ]);
  vi.mocked(bigGoalsRepo.deleteBigGoal).mockResolvedValue(undefined);
  render(<GoalsView />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Edit goal: Run a marathon" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete goal" }));

  await waitFor(() => {
    expect(
      screen.getByText(
        "This deletes 2 milestones and 1 guardrail, including their daily systems and logs. Tasks and projects are kept and become unlinked.",
      ),
    ).toBeInTheDocument();
  });
  expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledTimes(2);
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
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
    vi.mocked(missionsRepo.deleteMission).mockResolvedValue(undefined);
  });

  it("exposes and locally animates goal disclosure state", async () => {
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ]);

    render(<GoalsView />);

    const toggle = await screen.findByRole("button", { name: "Open plan" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "goal-details-9");

    fireEvent.click(toggle);

    const closeToggle = screen.getByRole("button", { name: "Close plan" });
    expect(closeToggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("goal-details-9")).toHaveClass(
      "motion-disclosure-enter",
    );
    expect(
      closeToggle.querySelector(".motion-disclosure-icon"),
    ).toHaveAttribute("data-open", "true");
  });

  it("passes the selected mission's goals to the checkpoint list", async () => {
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
      {
        id: 12,
        mission_id: 1,
        title: "Build endurance",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-16T00:00:01Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ]);

    render(<GoalsView />);
    const toggles = await screen.findAllByRole("button", { name: "Open plan" });
    fireEvent.click(toggles[0]);

    const calls = vi.mocked(CheckpointList).mock.calls;
    const props = calls[calls.length - 1]?.[0];
    expect(props).toEqual(
      expect.objectContaining({
        bigGoalId: 9,
        goalOptions: [
          { id: 9, title: "Run a marathon" },
          { id: 12, title: "Build endurance" },
        ],
        onMutation: expect.any(Function),
      }),
    );
  });

  it("keeps only one goal plan open at a time", async () => {
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run a marathon",
        description: "Build endurance steadily",
        who_does_this_serve: "My health",
        created_at: "2026-07-14T08:00:00Z",
        checkpoint_count: 1,
        anti_goal_count: 0,
        next_checkpoint_title: "Run 5k",
      },
      {
        id: 10,
        mission_id: 1,
        title: "Sleep consistently",
        description: "Protect recovery",
        who_does_this_serve: "My future self",
        created_at: "2026-07-14T08:00:01Z",
        checkpoint_count: 1,
        anti_goal_count: 1,
        next_checkpoint_title: "Set a regular bedtime",
      },
    ]);

    render(<GoalsView />);

    const [firstPlan, secondPlan] = await screen.findAllByRole("button", {
      name: "Open plan",
    });
    fireEvent.click(firstPlan);
    expect(screen.getByRole("button", { name: "Close plan" })).toBeInTheDocument();

    fireEvent.click(secondPlan);

    expect(screen.getAllByRole("button", { name: "Close plan" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Open plan" })).toHaveLength(1);
  });
});

describe("GoalsView mission context integrity", () => {
  const health = {
    id: 1,
    title: "Health",
    description: "Protect energy",
    category: "Health",
    created_at: "2026-07-17T00:00:00Z",
    goal_count: 1,
  };
  const craft = {
    id: 2,
    title: "Craft",
    description: "Make meaningful work",
    category: "Professional",
    created_at: "2026-07-17T00:00:01Z",
    goal_count: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkpointsRepo.getCheckpointById).mockResolvedValue(null);
  });

  it("selects a newly created mission and confirms the new context", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount)
      .mockResolvedValueOnce([health])
      .mockResolvedValueOnce([craft, health]);
    vi.mocked(missionsRepo.createMission).mockResolvedValue(2);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);

    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });
    fireEvent.click(screen.getByRole("button", { name: /New Mission/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save mission form" }));

    expect(
      await screen.findByRole("heading", { name: "Craft" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem("aria-goals-selected-mission-id")).toBe("2");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Mission created — now planning Craft.",
    );
  });

  it("never renders a stale mission response under the new mission", async () => {
    const healthGoals = deferred<GoalScreenRow[]>();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      health,
      craft,
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockImplementation(
      (missionId) => {
        if (missionId === 1) return healthGoals.promise;
        return Promise.resolve([
          {
            id: 22,
            mission_id: 2,
            title: "Publish a collection",
            description: "",
            who_does_this_serve: "",
            created_at: "2026-07-17T00:00:00Z",
            checkpoint_count: 0,
            anti_goal_count: 0,
            next_checkpoint_title: null,
          },
        ]);
      },
    );

    render(<GoalsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Craft" }));
    expect(await screen.findByText("Publish a collection")).toBeInTheDocument();

    healthGoals.resolve([
      {
        id: 11,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-17T00:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ]);

    await waitFor(() => {
      expect(screen.queryByText("Run a marathon")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("heading", { name: "Craft" })).toBeInTheDocument();
  });

  it("shows mission-specific loading instead of previous goals", async () => {
    const craftGoals = deferred<GoalScreenRow[]>();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      health,
      craft,
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockImplementation(
      (missionId) => {
        if (missionId === 1) {
          return Promise.resolve([
            {
              id: 11,
              mission_id: 1,
              title: "Run a marathon",
              description: "",
              who_does_this_serve: "",
              created_at: "2026-07-17T00:00:00Z",
              checkpoint_count: 0,
              anti_goal_count: 0,
              next_checkpoint_title: null,
            },
          ]);
        }
        return craftGoals.promise;
      },
    );

    render(<GoalsView />);
    expect(await screen.findByText("Run a marathon")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Craft" }));

    expect(
      screen.getByRole("status", { name: "Loading goals for Craft" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Run a marathon")).not.toBeInTheDocument();

    craftGoals.resolve([]);
    expect(
      await screen.findByText(
        "Choose one positive outcome that moves this direction forward.",
      ),
    ).toBeInTheDocument();
  });

  it("moves an edited goal and confirms its destination", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      health,
      craft,
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 11,
        mission_id: 1,
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        created_at: "2026-07-17T00:00:00Z",
        checkpoint_count: 0,
        anti_goal_count: 0,
        next_checkpoint_title: null,
      },
    ]);
    vi.mocked(bigGoalsRepo.updateBigGoal).mockResolvedValue(undefined);

    render(<GoalsView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit goal: Run a marathon" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save goal form" }));

    await waitFor(() =>
      expect(bigGoalsRepo.updateBigGoal).toHaveBeenCalledWith(11, {
        title: "Run a marathon",
        description: "",
        who_does_this_serve: "",
        mission_id: 2,
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Goal moved to Craft.",
    );
  });
});

describe("GoalsView selected mission hierarchy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "Protect energy and build durable strength.",
        category: "Health",
        created_at: "2026-07-17T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
  });

  it("centers mission meaning and keeps maintenance secondary", async () => {
    render(<GoalsView />);

    expect(
      await screen.findByRole("heading", { name: "Health" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Protect energy and build durable strength."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Health", { selector: "span" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add goal" })).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "Edit mission: Health" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete mission" }),
    ).not.toBeInTheDocument();
  });

  it("places mission deletion inside the edit surface", async () => {
    render(<GoalsView />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit mission: Health" }),
    );
    expect(
      screen.getByText("Mission form: editing Health"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete mission" }),
    ).toBeInTheDocument();
  });
});

describe("GoalsView rail width", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "Protect energy and build durable strength.",
        category: "Health",
        created_at: "2026-07-17T00:00:00Z",
        goal_count: 0,
      },
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);
  });

  it("uses the compact rail token for mission selector width", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });
    const selector = screen.getByRole("group", { name: "Mission selector" });
    expect(selector).toHaveClass("desk:w-[var(--layout-rail-compact)]");
  });
});

describe("GoalsView N+1 prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "",
        category: "Health",
        created_at: "2026-07-17T00:00:00Z",
        goal_count: 1,
      },
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
      {
        id: 9,
        mission_id: 1,
        title: "Run",
        description: "",
        who_does_this_serve: "",
        created_at: "",
        checkpoint_count: 2,
        anti_goal_count: 1,
        next_checkpoint_title: "Ship",
      },
    ]);
  });

  it("loads goals with one call to getGoalScreenRows per mission selection", async () => {
    render(<GoalsView />);
    await screen.findByRole("heading", { name: "Health" });
    expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledTimes(1);
    expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledWith(1);
  });
});

describe("GoalsView mission selection persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("restores the last valid selected mission", async () => {
    localStorage.setItem("aria-goals-selected-mission-id", "2");
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      {
        id: 1,
        title: "Health",
        description: "Protect energy",
        category: "Health",
        created_at: "2026-07-14T08:00:00Z",
        goal_count: 0,
      },
      {
        id: 2,
        title: "Craft",
        description: "Practice deliberate work",
        category: "Professional",
        created_at: "2026-07-14T08:00:01Z",
        goal_count: 1,
      },
    ]);
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);

    render(<GoalsView />);

    expect(
      await screen.findByRole("heading", { name: "Craft" }),
    ).toBeInTheDocument();
    expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledWith(2);
  });

  it("falls back to the first mission when the stored mission no longer exists", async () => {
    localStorage.setItem("aria-goals-selected-mission-id", "404");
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
    vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([]);

    render(<GoalsView />);

    expect(
      await screen.findByRole("heading", { name: "Health" }),
    ).toBeInTheDocument();
    expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledWith(1);
  });
});
