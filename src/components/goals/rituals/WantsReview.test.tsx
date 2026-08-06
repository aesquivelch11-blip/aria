import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WantsReview } from "./WantsReview";

vi.mock("../../../db/repositories/check_ins", () => ({
  createCheckIn: vi.fn(),
}));

describe("WantsReview ARIA", () => {
  it("groups decision buttons per row with role group named Decision for want <n>", async () => {
    render(<WantsReview onComplete={vi.fn()} onCancel={vi.fn()} />);

    const group = screen.getByRole("group", { name: "Decision for want 1" });
    expect(group).toBeInTheDocument();

    const buttons = group.querySelectorAll("button");
    expect(buttons).toHaveLength(3);
  });

  it("each decision button has aria-pressed", async () => {
    render(<WantsReview onComplete={vi.fn()} onCancel={vi.fn()} />);

    const group = screen.getByRole("group", { name: "Decision for want 1" });
    const buttons = group.querySelectorAll("button");
    for (const btn of buttons) {
      expect(btn).toHaveAttribute("aria-pressed");
    }
  });
});
