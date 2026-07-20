import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BigGoalForm } from "./BigGoalForm";

vi.mock("./GuidancePanel", () => ({ GuidancePanel: () => null }));

const missions = [
  { id: 1, title: "Health", category: "Health" },
  { id: 2, title: "Craft", category: "Professional" },
];

describe("BigGoalForm mission assignment", () => {
  it("lets an edited goal move to another mission", () => {
    const onSave = vi.fn();
    render(
      <BigGoalForm
        initial={{
          id: 9,
          mission_id: 1,
          title: "Run a marathon",
          description: "Build endurance",
          who_does_this_serve: "My family",
          created_at: "2026-07-17T00:00:00Z",
        }}
        missions={missions}
        defaultMissionId={1}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Mission"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Goal" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Run a marathon",
      description: "Build endurance",
      who_does_this_serve: "My family",
      mission_id: 2,
    });
  });

  it("inherits the selected mission when creating a goal", () => {
    const onSave = vi.fn();
    render(
      <BigGoalForm
        missions={missions}
        defaultMissionId={2}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Mission")).not.toBeInTheDocument();
    fireEvent.change(
      screen.getByPlaceholderText("What are you working toward?"),
      {
        target: { value: "Publish a collection" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Goal" }));

    expect(onSave).toHaveBeenCalledWith({
      title: "Publish a collection",
      description: "",
      who_does_this_serve: "",
      mission_id: 2,
    });
  });
});
