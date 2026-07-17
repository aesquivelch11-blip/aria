import type { ComponentProps } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectForm } from "./ProjectForm";

function renderForm(extra: Partial<ComponentProps<typeof ProjectForm>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <ProjectForm
      goals={[{ id: 1, title: "Health" }]}
      onSave={onSave}
      onCancel={onCancel}
      {...extra}
    />,
  );
  return { onSave, onCancel };
}

describe("ProjectForm accessibility", () => {
  it("associates every label with its field", () => {
    renderForm();
    expect(screen.getByLabelText("Name").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Description").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Linked Goal").tagName).toBe("SELECT");
  });

  it("does not strip the global focus outline from inputs", () => {
    renderForm();
    expect(screen.getByLabelText("Name").className).not.toContain("focus:outline-none");
  });

  it("shows the save-shortcut hint", () => {
    renderForm();
    expect(screen.getByText("Ctrl+Enter saves")).toBeInTheDocument();
  });
});
