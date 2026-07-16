import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyCheckInCard } from "./DailyCheckInCard";

vi.mock("../../db/repositories/daily_systems", () => ({
  getActiveDailySystems: vi.fn().mockResolvedValue([
    { id: 1, title: "Write", level_a: "2 hours", level_b: "1 hour", level_c: "15 min", sort_order: 0, goal_id: 9, created_at: "2026-01-01T00:00:00Z" },
  ]),
  getTodayLog: vi.fn().mockResolvedValue(null),
  getEngagedCountForDate: vi.fn().mockResolvedValue(0),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
}));

describe("DailyCheckInCard ARIA", () => {
  it("groups buttons under a group named <title> level", async () => {
    render(<DailyCheckInCard />);

    const group = await screen.findByRole("group", { name: "Write level" });
    expect(group).toBeInTheDocument();

    const buttons = group.querySelectorAll("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "false");
    expect(buttons[1]).toHaveAttribute("aria-pressed", "false");
    expect(buttons[2]).toHaveAttribute("aria-pressed", "false");
  });

  it("each button has an accessible name containing level and description", async () => {
    render(<DailyCheckInCard />);

    expect(await screen.findByRole("button", { name: /A.*2 hours/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /B.*1 hour/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /C.*15 min/ })).toBeInTheDocument();
  });
});
