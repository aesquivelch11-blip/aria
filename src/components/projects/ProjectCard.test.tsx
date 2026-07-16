import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectCard } from "./ProjectCard";

const project = {
  id: 1,
  name: "Build app",
  description: "Ship the MVP",
  task_count: 5,
} as any;

describe("ProjectCard", () => {
  it("uses a single rounded-card surface with no bezel shell", () => {
    const { container } = render(<ProjectCard project={project} onClick={vi.fn()} />);
    const button = container.querySelector("button");
    expect(button).toHaveClass("rounded-card", "border", "border-border", "bg-surface", "p-5");
    expect(button).not.toHaveClass("bezel-outer");
    expect(button?.querySelector(".bezel-inner")).toBeNull();
  });

  it("has hover treatment limited to hover:border-accent/40 hover:bg-surface-elevated", () => {
    const { container } = render(<ProjectCard project={project} onClick={vi.fn()} />);
    const button = container.querySelector("button");
    expect(button).toHaveClass("hover:border-accent/40", "hover:bg-surface-elevated");
  });
});
