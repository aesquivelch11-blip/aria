import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, CardTitle } from "./Card";

describe("Card", () => {
  it("renders panel, plain, and elevated variants", () => {
    const { container, rerender } = render(<Card>Panel</Card>);
    expect(container.firstElementChild).toHaveClass("border", "border-border", "bg-surface");
    expect(container.firstElementChild).not.toHaveClass("shadow-lift");

    rerender(<Card variant="plain">Plain</Card>);
    expect(container.firstElementChild).toHaveClass("bg-transparent");
    expect(container.firstElementChild).not.toHaveClass("border", "shadow-lift");

    rerender(<Card variant="elevated">Elevated</Card>);
    expect(container.firstElementChild).toHaveClass("border", "border-border", "bg-surface-elevated", "shadow-lift");
  });

  it("supports compact padding", () => {
    render(<Card padding="compact" data-testid="card">x</Card>);
    const card = screen.getByTestId("card");
    expect(card).toHaveClass("px-4", "py-3");
    expect(card).not.toHaveClass("p-6");
  });

  it("supports no padding", () => {
    render(<Card padding="none" data-testid="card">x</Card>);
    const card = screen.getByTestId("card");
    expect(card).toHaveClass("p-0");
    expect(card).not.toHaveClass("p-6");
  });

  it("uses sans semibold titles and makes serif reflective titles opt-in", () => {
    const { rerender } = render(<CardTitle>Today</CardTitle>);
    expect(screen.getByRole("heading", { name: "Today" })).toHaveClass("font-sans", "font-semibold");
    expect(screen.getByRole("heading", { name: "Today" })).not.toHaveClass("font-serif");

    rerender(<CardTitle reflective>Reflection</CardTitle>);
    expect(screen.getByRole("heading", { name: "Reflection" })).toHaveClass("font-serif", "font-semibold");
    expect(screen.getByRole("heading", { name: "Reflection" })).not.toHaveClass("font-sans");
  });
});
