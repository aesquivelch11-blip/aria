import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailyCheckInCard } from "./DailyCheckInCard";

vi.mock("../../db/repositories/daily_systems", () => ({
  getActiveDailySystemsWithTodayLevel: vi.fn(),
  logDailyLevel: vi.fn(),
  clearDailyLevel: vi.fn(),
}));

const systemWithLevel = {
  id: 1,
  checkpoint_goal_id: 9,
  title: "Write",
  level_a: "2 hours",
  level_b: "1 hour",
  level_c: "15 min",
  active: 1 as const,
  created_at: "2026-01-01T00:00:00Z",
  level_hit: null as "A" | "B" | "C" | null,
};

describe("DailyCheckInCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      dailySystemsRepo.getActiveDailySystemsWithTodayLevel,
    ).mockResolvedValue([systemWithLevel]);
    vi.mocked(dailySystemsRepo.logDailyLevel).mockResolvedValue(undefined);
    vi.mocked(dailySystemsRepo.clearDailyLevel).mockResolvedValue(undefined);
  });

  it("orients the ritual and progressively discloses each system", async () => {
    render(<DailyCheckInCard />);

    expect(
      await screen.findByRole("heading", { name: "Daily check-in" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Choose the effort level you completed today."),
    ).toBeInTheDocument();
    const summary = screen.getByText("Write").closest("summary");
    expect(summary).not.toBeNull();
    expect(summary).toHaveTextContent("Not logged");
    expect(
      screen.getByRole("group", { name: "Write level" }),
    ).toBeInTheDocument();
  });

  it("disables one system while saving and announces success", async () => {
    let resolveWrite: (() => void) | undefined;
    vi.mocked(dailySystemsRepo.logDailyLevel).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveWrite = resolve;
      }),
    );
    render(<DailyCheckInCard />);

    const levelB = await screen.findByRole("button", { name: /B.*1 hour/ });
    fireEvent.click(levelB);
    expect(levelB).toBeDisabled();
    expect(levelB).toHaveAttribute("aria-busy", "true");
    expect(levelB).toHaveAttribute("aria-pressed", "true");

    resolveWrite?.();
    expect(await screen.findByText("Logged B for Write.")).toBeInTheDocument();
    expect(levelB).toBeEnabled();
  });

  it("restores the prior choice and shows an actionable error on failure", async () => {
    vi.mocked(dailySystemsRepo.logDailyLevel).mockRejectedValue(
      new Error("write failed"),
    );
    render(<DailyCheckInCard />);

    const levelA = await screen.findByRole("button", { name: /A.*2 hours/ });
    fireEvent.click(levelA);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save Write. Try again.",
    );
    expect(levelA).toHaveAttribute("aria-pressed", "false");
    expect(levelA).toBeEnabled();
  });

  it("retries an initial load failure", async () => {
    vi.mocked(dailySystemsRepo.getActiveDailySystemsWithTodayLevel)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([systemWithLevel]);
    render(<DailyCheckInCard />);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Couldn't load daily check-in.",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Retry daily check-in" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Daily check-in" }),
      ).toBeInTheDocument();
    });
  });

  it("loads all systems and today's levels in one select", async () => {
    render(<DailyCheckInCard />);
    await screen.findByRole("heading", { name: "Daily check-in" });
    expect(
      dailySystemsRepo.getActiveDailySystemsWithTodayLevel,
    ).toHaveBeenCalledTimes(1);
  });

  it("reloads daily actions when a milestone changes", async () => {
    vi.mocked(dailySystemsRepo.getActiveDailySystemsWithTodayLevel)
      .mockResolvedValueOnce([systemWithLevel])
      .mockResolvedValueOnce([]);

    render(<DailyCheckInCard />);
    expect(await screen.findByText(systemWithLevel.title)).toBeInTheDocument();

    await act(async () => {
      window.dispatchEvent(new Event("daily-systems-changed"));
    });

    await waitFor(() =>
      expect(dailySystemsRepo.getActiveDailySystemsWithTodayLevel).toHaveBeenCalledTimes(2),
    );
    expect(screen.queryByText(systemWithLevel.title)).not.toBeInTheDocument();
  });
});
