import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MissionForm } from "./MissionForm";

describe("MissionForm", () => {
  it("associates labels with controls", () => {
    render(<MissionForm onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByLabelText("Title")).toBeInstanceOf(HTMLInputElement);
    expect(screen.getByLabelText("Description")).toBeInstanceOf(
      HTMLTextAreaElement,
    );
    expect(screen.getByLabelText("Category")).toBeInstanceOf(HTMLSelectElement);
  });

  it("shows and honors the Ctrl+Enter save shortcut", () => {
    const onSave = vi.fn();
    render(<MissionForm onSave={onSave} onCancel={vi.fn()} />);
    const title = screen.getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Protect my energy" } });
    expect(screen.getByText("Ctrl+Enter saves")).toBeInTheDocument();
    fireEvent.keyDown(title, { key: "Enter", ctrlKey: true });
    expect(onSave).toHaveBeenCalledWith({
      title: "Protect my energy",
      description: "",
      category: "Personal",
    });
  });
});
