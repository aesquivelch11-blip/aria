import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { GuidancePanel } from "./GuidancePanel";

describe("GuidancePanel progressive disclosure", () => {
  beforeEach(() => localStorage.clear());

  it("keeps criteria hidden until help is requested", () => {
    render(<GuidancePanel category="Health" storageKey="test-goal-guide" />);
    const toggle = screen.getByRole("button", {
      name: "Need help shaping this goal?",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText(/Good proxy goals point/),
    ).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Good proxy goals point/)).toBeInTheDocument();
  });

  it("retains the permanent dismiss behavior", () => {
    const { unmount } = render(<GuidancePanel storageKey="test-goal-guide" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss goal-writing help" }),
    );
    expect(
      screen.queryByRole("button", { name: "Need help shaping this goal?" }),
    ).not.toBeInTheDocument();

    unmount();
    render(<GuidancePanel storageKey="test-goal-guide" />);
    expect(
      screen.queryByRole("button", { name: "Need help shaping this goal?" }),
    ).not.toBeInTheDocument();
  });
});
