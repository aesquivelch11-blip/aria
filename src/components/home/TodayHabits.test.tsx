import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { TodayHabits } from "./TodayHabits";

const listActiveHabits = vi.fn();
const getActiveHabitLogs = vi.fn();
const getSkipDatesForHabits = vi.fn();
const logHabitDone = vi.fn();
const clearHabitLog = vi.fn();

vi.mock("../../db/repositories/habits", () => ({
  listActiveHabits: (...args: unknown[]) => listActiveHabits(...args),
  getActiveHabitLogs: (...args: unknown[]) => getActiveHabitLogs(...args),
  getSkipDatesForHabits: (...args: unknown[]) => getSkipDatesForHabits(...args),
  logHabitDone: (...args: unknown[]) => logHabitDone(...args),
  clearHabitLog: (...args: unknown[]) => clearHabitLog(...args),
}));

const resolveScheduledDays = vi.fn();
vi.mock("../../lib/habitChains", () => ({
  resolveScheduledDays: (...args: unknown[]) => resolveScheduledDays(...args),
}));

describe("TodayHabits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSkipDatesForHabits.mockResolvedValue(new Map());
    getActiveHabitLogs.mockResolvedValue([]);
  });

  it("renders nothing while loading", () => {
    listActiveHabits.mockReturnValue(new Promise(() => {})); // never resolves
    const { container } = render(<TodayHabits />);
    expect(container.textContent).toBe("");
  });

  it("renders nothing when no habits are scheduled today", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    resolveScheduledDays.mockReturnValueOnce([]);
    const { container } = render(<TodayHabits />);
    await waitFor(() => expect(container.textContent).toBe(""));
  });

  it("renders a card with one row per scheduled habit", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
      { id: 2, title: "Meditate", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    // First call resolves to ["2026-07-23"]; second call returns [] so Meditate is hidden.
    resolveScheduledDays
      .mockReturnValueOnce(["2026-07-23"])
      .mockReturnValueOnce([]);
    const { container } = render(<TodayHabits />);
    await waitFor(() => expect(container.textContent).toContain("Read"));
    expect(container.textContent).not.toContain("Meditate");
    expect(screen.getByText("Today's habits")).toBeInTheDocument();
  });

  it("shows habits already logged today as checked", async () => {
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    resolveScheduledDays.mockReturnValueOnce(["2026-07-23"]);
    getActiveHabitLogs.mockResolvedValue([{ id: 10, habit_id: 1, log_date: "2026-07-23", done: 1, created_at: "" }]);

    render(<TodayHabits />);
    const toggle = await screen.findByRole("button", { name: /mark Read as not done/i });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
  });

  it("calls logHabitDone when an unchecked habit is clicked", async () => {
    const user = userEvent.setup();
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    resolveScheduledDays.mockReturnValueOnce(["2026-07-23"]);
    logHabitDone.mockResolvedValue(undefined);

    render(<TodayHabits />);
    await user.click(await screen.findByRole("button", { name: /mark Read as done/i }));
    await waitFor(() => expect(logHabitDone).toHaveBeenCalledWith(1, expect.any(String)));
  });

  it("calls clearHabitLog when a checked habit is clicked", async () => {
    const user = userEvent.setup();
    listActiveHabits.mockResolvedValue([
      { id: 1, title: "Read", schedule_type: "fixed", schedule_config: "{}" },
    ]);
    resolveScheduledDays.mockReturnValueOnce(["2026-07-23"]);
    getActiveHabitLogs.mockResolvedValue([{ id: 10, habit_id: 1, log_date: "2026-07-23", done: 1, created_at: "" }]);
    clearHabitLog.mockResolvedValue(undefined);

    render(<TodayHabits />);
    await user.click(await screen.findByRole("button", { name: /mark Read as not done/i }));
    await waitFor(() => expect(clearHabitLog).toHaveBeenCalledWith(1, expect.any(String)));
  });
});
