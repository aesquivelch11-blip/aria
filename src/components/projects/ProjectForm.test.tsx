import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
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
    expect(screen.getByLabelText("Name").className).not.toContain(
      "focus:outline-none",
    );
  });

  it("shows the save-shortcut hint", () => {
    renderForm();
    expect(screen.getByText("Ctrl+Enter saves")).toBeInTheDocument();
  });
});

describe("ProjectForm requestDiscardRef", () => {
  it("closes immediately via the ref when the form is clean", () => {
    const ref = { current: null as (() => void) | null };
    const { onCancel } = renderForm({ requestDiscardRef: ref });
    expect(ref.current).not.toBeNull();
    act(() => {
      ref.current?.();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();
  });

  it("asks for confirmation via the ref when the form is dirty", () => {
    const ref = { current: null as (() => void) | null };
    const { onCancel } = renderForm({ requestDiscardRef: ref });
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Draft" },
    });
    act(() => {
      ref.current?.();
    });
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
