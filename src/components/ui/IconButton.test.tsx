import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

const icon = <span data-testid="icon">X</span>;

describe("IconButton", () => {
  it("renders a button with an aria-label matching the label prop", () => {
    render(<IconButton label="Close dialog" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close dialog" });
    expect(btn).toBeInTheDocument();
  });

  it("renders the provided icon inside the button", () => {
    render(<IconButton label="Close" icon={icon} />);
    expect(screen.getByTestId("icon")).toBeInTheDocument();
  });

  it("applies ghost variant classes by default", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("text-text-tertiary", "hover:text-text");
    expect(btn).not.toHaveClass("hover:text-danger");
  });

  it("applies danger variant classes when variant='danger'", () => {
    render(<IconButton label="Delete" icon={icon} variant="danger" />);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toHaveClass("text-text-tertiary", "hover:text-danger");
  });

  it("applies the medium size by default", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("h-9", "w-9");
  });

  it("applies the small size when size='sm'", () => {
    render(<IconButton label="Close" icon={icon} size="sm" />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveClass("h-8", "w-8");
  });

  it("forwards onClick to the button", () => {
    const handleClick = vi.fn();
    render(<IconButton label="Close" icon={icon} onClick={handleClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("always renders with type='button'", () => {
    render(<IconButton label="Close" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Close" });
    expect(btn).toHaveAttribute("type", "button");
  });

  it("does not include focus-visible:ring-* classes (relies on global focus)", () => {
    render(<IconButton label="Focus test" icon={icon} />);
    const btn = screen.getByRole("button", { name: "Focus test" });
    const className = btn.className;
    expect(className).not.toMatch(/focus-visible:ring/);
  });
});
