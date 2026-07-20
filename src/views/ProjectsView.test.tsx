import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as projectsRepo from "../db/repositories/projects";
import { ProjectsView } from "./ProjectsView";

vi.mock("../db/repositories/projects", () => ({
  getProjectsWithTaskCount: vi.fn(),
  getAllProjects: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));
vi.mock("../db/repositories/big_goals", () => ({
  getAllBigGoals: vi.fn().mockResolvedValue([]),
}));
vi.mock("../db/repositories/tasks", () => ({
  getAllTags: vi.fn().mockResolvedValue([]),
}));
vi.mock("../components/projects/ProjectCard", () => ({
  ProjectCard: ({
    project,
    onClick,
  }: { project: { name: string }; onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      {project.name}
    </button>
  ),
}));
const requestDiscardSpy = vi.hoisted(() => vi.fn());
vi.mock("../components/projects/ProjectForm", () => ({
  ProjectForm: ({
    initial,
    onSave,
    requestDiscardRef,
  }: {
    initial?: any;
    onSave: (data: any) => void;
    requestDiscardRef?: { current: (() => void) | null };
  }) => {
    if (requestDiscardRef) requestDiscardRef.current = requestDiscardSpy;
    return (
      <div>
        Project form{initial ? ` (editing: ${initial.name})` : ""}
        <button
          type="button"
          onClick={() =>
            onSave({
              name: "Updated",
              description: "",
              goal_id: null,
              tags: [],
            })
          }
        >
          Save
        </button>
      </div>
    );
  },
}));
vi.mock("../components/projects/ProjectDetail", () => ({
  ProjectDetail: ({
    project,
    onEdit,
    onDelete,
    onBack,
  }: {
    project: { name: string };
    onEdit: () => void;
    onDelete: () => void;
    onBack: () => void;
  }) => (
    <div>
      Project detail: {project.name}
      <button type="button" onClick={onEdit}>
        Edit project
      </button>
      <button type="button" onClick={onDelete}>
        Delete project
      </button>
      <button type="button" onClick={onBack}>
        Back
      </button>
    </div>
  ),
}));

const sampleProject = {
  id: 3,
  name: "Aria polish",
  description: "",
  goal_id: null,
  created_at: "2026-07-14T08:00:00Z",
  task_count: 2,
  completed_task_count: 1,
};

const baseMocks = {
  getProjectsWithTaskCount: vi.mocked(projectsRepo.getProjectsWithTaskCount),
  updateProject: vi.mocked(projectsRepo.updateProject),
  deleteProject: vi.mocked(projectsRepo.deleteProject),
  createProject: vi.mocked(projectsRepo.createProject),
};

describe("ProjectsView deep-linking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(projectsRepo.getProjectsWithTaskCount).mockResolvedValue([
      sampleProject,
    ]);
  });

  it("opens the detail view for a deep-linked project and reports handled", async () => {
    const onHandled = vi.fn();
    render(
      <ProjectsView initialProjectId={3} onInitialProjectHandled={onHandled} />,
    );

    expect(
      await screen.findByText("Project detail: Aria polish"),
    ).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("renders the project grid without a deep link", async () => {
    render(<ProjectsView />);

    expect(
      await screen.findByRole("button", { name: "Aria polish" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Project detail:/)).not.toBeInTheDocument();
  });
});

describe("ProjectsView project management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    baseMocks.getProjectsWithTaskCount.mockResolvedValue([sampleProject]);
    baseMocks.deleteProject.mockResolvedValue(undefined);
    baseMocks.updateProject.mockResolvedValue(undefined);
  });

  it("selecting a project and choosing Edit project returns to the form with that project as initial", async () => {
    render(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Aria polish" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit project" }),
    );
    expect(screen.getByText(/editing: Aria polish/)).toBeInTheDocument();
  });

  it("saving from edit mode calls updateProject and never createProject", async () => {
    render(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Aria polish" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit project" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(baseMocks.updateProject).toHaveBeenCalledWith(
        3,
        expect.any(Object),
      );
    });
    expect(baseMocks.createProject).not.toHaveBeenCalled();
  });

  it("confirming Delete project calls deleteProject, returns to grid, and reloads list", async () => {
    render(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Aria polish" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete project" }),
    );

    expect(screen.getByText("Delete project?")).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", {
      name: "Delete project",
    });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(baseMocks.deleteProject).toHaveBeenCalledWith(3);
    });
    expect(
      screen.getByRole("button", { name: "Aria polish" }),
    ).toBeInTheDocument();
  });

  it("cancelling deletion does not call deleteProject", async () => {
    render(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Aria polish" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete project" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Keep project" }));

    expect(baseMocks.deleteProject).not.toHaveBeenCalled();
  });

  it("routes the form's X button through the form's discard flow", async () => {
    render(<ProjectsView />);
    fireEvent.click(await screen.findByRole("button", { name: "New Project" }));
    fireEvent.click(screen.getByRole("button", { name: "Close project form" }));
    expect(requestDiscardSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Project form/)).toBeInTheDocument();
  });

  it("explains that tasks and notes remain unassigned", async () => {
    render(<ProjectsView onOpenNote={vi.fn()} />);
    fireEvent.click(await screen.findByText("Aria polish"));
    fireEvent.click(screen.getByRole("button", { name: "Delete project" }));

    expect(
      screen.getByText(
        "Tasks and notes linked to this project will remain and become unassigned.",
      ),
    ).toBeInTheDocument();
  });

  it("renders Couldn't load projects on initial load failure with Retry", async () => {
    baseMocks.getProjectsWithTaskCount
      .mockRejectedValueOnce(new Error("database unavailable"))
      .mockResolvedValueOnce([sampleProject]);

    render(<ProjectsView />);

    expect(
      await screen.findByText("Couldn't load projects."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No projects yet/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("button", { name: "Aria polish" }),
    ).toBeInTheDocument();
  });
});
