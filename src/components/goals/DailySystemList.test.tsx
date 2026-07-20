import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailySystemList } from "./DailySystemList";

vi.mock("../../db/repositories/daily_systems", () => ({
  getDailySystemsWithTodayLevel: vi.fn().mockResolvedValue([
    {
      id: 5,
      checkpoint_goal_id: 3,
      title: "Walk",
      level_a: "5 min",
      level_b: "20 min",
      level_c: "45 min",
      active: 1 as const,
      created_at: "2026-07-16T00:00:00Z",
      level_hit: null as "A" | "B" | "C" | null,
    },
  ]),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
  createDailySystem: vi.fn(),
  deleteDailySystem: vi.fn().mockResolvedValue(undefined),
}));

describe("DailySystemList deletion", () => {
  it("deletes only after confirmation", async () => {
    render(<DailySystemList checkpointId={3} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete daily system" }),
    );
    expect(dailySystemsRepo.deleteDailySystem).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Delete daily system permanently" }),
    );
    await waitFor(() =>
      expect(dailySystemsRepo.deleteDailySystem).toHaveBeenCalledWith(5),
    );
  });
});

describe("DailySystemList N+1 prevention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads one checkpoint's systems and today's levels with one select", async () => {
    render(<DailySystemList checkpointId={3} />);
    await screen.findByText("Walk");
    expect(
      dailySystemsRepo.getDailySystemsWithTodayLevel,
    ).toHaveBeenCalledTimes(1);
  });
});
