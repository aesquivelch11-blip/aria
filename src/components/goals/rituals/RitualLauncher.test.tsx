import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RitualLauncher } from "./RitualLauncher";

const { shouldPromptMonthlyCheckIn } = vi.hoisted(() => ({
  shouldPromptMonthlyCheckIn: vi.fn(() => false),
}));

vi.mock("../../../lib/rituals", () => ({
  shouldPromptMonthlyCheckIn,
  getMonthKey: vi.fn(() => "2026-07"),
}));
vi.mock("../../../db/repositories/check_ins", () => ({
  getCheckInsByType: vi.fn().mockResolvedValue([]),
}));
vi.mock("./MonthlyCheckIn", () => ({
  MonthlyCheckIn: () => <div>Monthly check-in</div>,
}));
vi.mock("./AnnualReview", () => ({
  AnnualReview: () => <div>Annual review</div>,
}));
vi.mock("./WantsReview", () => ({
  WantsReview: () => <div>Wants review</div>,
}));
vi.mock("./CheckInHistory", () => ({
  CheckInHistory: () => <div>Saved reflections</div>,
}));

describe("RitualLauncher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldPromptMonthlyCheckIn.mockReturnValue(false);
  });

  it("keeps dormant rituals behind one Reviews disclosure", () => {
    render(<RitualLauncher />);

    const reviews = screen.getByRole("button", { name: "Reviews" });
    expect(reviews).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Monthly Check-in" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Saved reflections")).not.toBeInTheDocument();

    fireEvent.click(reviews);

    expect(reviews).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Monthly Check-in" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Wants Review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Annual Review" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Saved reflections")).toBeInTheDocument();
  });

  it("keeps a due monthly prompt visible while Reviews remains collapsed", async () => {
    shouldPromptMonthlyCheckIn.mockReturnValue(true);
    render(<RitualLauncher />);

    expect(await screen.findByText(/time for a check-in/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Start Check-in" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reviews" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
