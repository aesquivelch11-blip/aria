import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("uses the theme-aware foreground for a primary accent fill", () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass(
      "bg-accent",
      "text-accent-foreground",
    );
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass(
      "text-white",
    );
  });

  it("renders a trailing icon inside a nested circular island", () => {
    render(
      <Button trailingIcon={<span data-testid="arrow">→</span>}>Go</Button>,
    );
    const btn = screen.getByRole("button", { name: "Go →" });
    expect(btn).toHaveClass("group");
    const island = screen.getByTestId("arrow").closest("span.rounded-full");
    expect(island).not.toBeNull();
    expect(island).toHaveClass("group-hover:translate-x-0.5");
  });

  it("uses the danger-specific foreground for a destructive fill", () => {
    render(<Button variant="danger">Delete</Button>);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn).toHaveClass("bg-danger", "text-danger-foreground");
    expect(btn).not.toHaveClass("text-accent-foreground");
  });

  it("does not invent a control-specific drop shadow", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" }).className).not.toMatch(
      /shadow-/,
    );
  });

  it("does not include focus-visible:ring-* classes (relies on global focus)", () => {
    render(<Button>Focus test</Button>);
    const btn = screen.getByRole("button", { name: "Focus test" });
    const className = btn.className;
    expect(className).not.toMatch(/focus-visible:ring/);
  });
});
