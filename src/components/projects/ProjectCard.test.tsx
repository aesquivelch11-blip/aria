import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Project } from "../../db/types";
import { ProjectCard } from "./ProjectCard";

const project: Project & { task_count?: number } = {
  id: 1,
  name: "Build app",
  description: "Ship the MVP",
  goal_id: null,
  created_at: "2026-07-01T00:00:00Z",
  task_count: 5,
};

describe("ProjectCard", () => {
  it("uses a single rounded-card surface with no bezel shell", () => {
    const { container } = render(
      <ProjectCard project={project} onClick={vi.fn()} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass(
      "rounded-lg",
      "border",
      "border-border",
      "bg-surface",
      "p-card-comfortable",
    );
    expect(button).not.toHaveClass("bezel-outer");
    expect(button?.querySelector(".bezel-inner")).toBeNull();
  });

  it("has hover treatment limited to hover:border-accent/40 hover:bg-surface-elevated", () => {
    const { container } = render(
      <ProjectCard project={project} onClick={vi.fn()} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass(
      "hover:border-accent-border-hover",
      "hover:bg-surface-elevated",
    );
  });

  it("shows completed-of-total progress text and an accessible progress bar", () => {
    const withProgress = { ...project, task_count: 5, completed_task_count: 2 };
    render(<ProjectCard project={withProgress} onClick={vi.fn()} />);
    expect(screen.getByText("2 of 5 done")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "2 of 5 tasks done" });
    expect(bar).toBeInTheDocument();
    expect(bar.firstElementChild).toHaveStyle({ width: "40%" });
  });

  it("shows 'No tasks yet' and no progress bar for an empty project", () => {
    const empty = { ...project, task_count: 0, completed_task_count: 0 };
    render(<ProjectCard project={empty} onClick={vi.fn()} />);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("truncates long names and goal badges instead of overflowing", () => {
    render(
      <ProjectCard
        project={project}
        goalTitle="A very long goal title"
        onClick={vi.fn()}
      />,
    );
    expect(screen.getByRole("heading", { level: 3 })).toHaveClass(
      "truncate",
      "min-w-0",
    );
    expect(screen.getByText("A very long goal title")).toHaveClass("truncate");
  });
});
