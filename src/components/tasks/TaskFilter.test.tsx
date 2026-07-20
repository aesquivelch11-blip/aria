import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskFilter } from "./TaskFilter";

function renderFilter() {
  const onStatusChange = vi.fn();
  const onProjectChange = vi.fn();
  const onToggleTodayOnly = vi.fn();

  render(
    <TaskFilter
      status="active"
      onStatusChange={onStatusChange}
      projectId=""
      onProjectChange={onProjectChange}
      projects={[{ id: 3, name: "Aria" }]}
      showTodayOnly={false}
      onToggleTodayOnly={onToggleTodayOnly}
    />,
  );

  return { onStatusChange, onProjectChange, onToggleTodayOnly };
}

describe("TaskFilter", () => {
  it("names controls and exposes the selected status", () => {
    renderFilter();

    expect(
      screen.getByRole("group", { name: "Task status" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^active$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /^all$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByLabelText("Project")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Today only" }),
    ).toBeInTheDocument();
  });

  it("forwards status, project, and today-only changes", () => {
    const callbacks = renderFilter();

    fireEvent.click(screen.getByRole("button", { name: /^completed$/i }));
    fireEvent.change(screen.getByLabelText("Project"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Today only" }));

    expect(callbacks.onStatusChange).toHaveBeenCalledWith("completed");
    expect(callbacks.onProjectChange).toHaveBeenCalledWith("3");
    expect(callbacks.onToggleTodayOnly).toHaveBeenCalledWith(true);
  });

  it("uses one interaction vocabulary for project and Today controls", () => {
    renderFilter();

    expect(screen.getByLabelText("Project")).toHaveClass(
      "transition-colors",
      "duration-[var(--motion-duration-base)]",
      "hover:border-accent",
      "pressable",
    );

    const todayOnly = screen.getByRole("checkbox", { name: "Today only" });
    expect(todayOnly.closest("label")).toHaveClass(
      "transition-colors",
      "duration-[var(--motion-duration-base)]",
      "pressable",
    );
  });

  it("disables Today only for the Completed status", () => {
    render(
      <TaskFilter
        status="completed"
        onStatusChange={vi.fn()}
        projectId=""
        onProjectChange={vi.fn()}
        projects={[]}
        showTodayOnly={false}
        onToggleTodayOnly={vi.fn()}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Today only" })).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Today only" }).closest("label"),
    ).toHaveClass("cursor-not-allowed", "opacity-60");
  });
});
