import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelectInput, TextArea, TextInput } from "./InputField";

describe("field primitives", () => {
  it("uses default density and surface", () => {
    render(<TextInput aria-label="Name" />);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveClass(
      "field-input",
      "px-3",
      "py-2",
      "text-sm",
      "bg-surface",
    );
  });

  it("supports compact elevated controls", () => {
    render(
      <SelectInput aria-label="Project" density="compact" surface="elevated" />,
    );
    expect(screen.getByRole("combobox", { name: "Project" })).toHaveClass(
      "px-3",
      "py-1.5",
      "text-sm",
      "bg-surface-elevated",
    );
  });

  it("supports roomy text areas", () => {
    render(<TextArea aria-label="Reflection" density="roomy" />);
    expect(screen.getByRole("textbox", { name: "Reflection" })).toHaveClass(
      "px-4",
      "py-3",
      "text-sm",
      "resize-y",
    );
  });
});
