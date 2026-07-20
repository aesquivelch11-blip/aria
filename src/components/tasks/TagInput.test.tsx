import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TagInput } from "./TagInput";

describe("TagInput", () => {
  it("uses one composite focus boundary and Aria popover vocabulary", () => {
    render(
      <TagInput
        id="task-tags"
        value={[]}
        onChange={vi.fn()}
        suggestions={["focus"]}
      />,
    );

    const input = screen.getByRole("textbox");
    const field = input.parentElement;
    expect(field).toHaveClass(
      "transition-colors",
      "duration-[var(--motion-duration-base)]",
      "has-[input:focus-visible]:border-accent",
      "has-[input:focus-visible]:outline-2",
      "has-[input:focus-visible]:outline-offset-[3px]",
      "has-[input:focus-visible]:outline-accent",
    );
    expect(input).toHaveClass("focus-visible:outline-none");

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "fo" } });

    const suggestion = screen.getByRole("button", { name: "focus" });
    expect(suggestion).toHaveClass(
      "transition-colors",
      "duration-[var(--motion-duration-base)]",
      "pressable",
    );
    expect(suggestion.parentElement).toHaveClass(
      "motion-disclosure-enter",
      "shadow-lift",
    );
  });

  it("adds a suggestion and exposes a polished remove action", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <TagInput value={[]} onChange={onChange} suggestions={["focus"]} />,
    );

    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "fo" } });
    fireEvent.mouseDown(screen.getByRole("button", { name: "focus" }));
    expect(onChange).toHaveBeenCalledWith(["focus"]);

    rerender(
      <TagInput
        value={["focus"]}
        onChange={onChange}
        suggestions={["focus"]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Remove tag focus" }),
    ).toHaveClass(
      "transition-colors",
      "duration-[var(--motion-duration-base)]",
      "pressable",
    );
  });
});
