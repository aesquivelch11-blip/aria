import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailySystemList } from "./DailySystemList";

vi.mock("../../db/repositories/daily_systems", () => ({
  getDailySystemsByCheckpoint: vi.fn().mockResolvedValue([
    {
      id: 5,
      checkpoint_goal_id: 3,
      title: "Walk",
      level_a: "5 min",
      level_b: "20 min",
      level_c: "45 min",
      active: 1,
      created_at: "2026-07-16T00:00:00Z",
    },
  ]),
  getTodayLog: vi.fn().mockResolvedValue(null),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
  createDailySystem: vi.fn(),
  deleteDailySystem: vi.fn().mockResolvedValue(undefined),
}));

describe("DailySystemList deletion", () => {
  it("deletes only after confirmation", async () => {
    render(<DailySystemList checkpointId={3} />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete daily system" }));
    expect(dailySystemsRepo.deleteDailySystem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete daily system permanently" }));
    await waitFor(() => expect(dailySystemsRepo.deleteDailySystem).toHaveBeenCalledWith(5));
  });
});
