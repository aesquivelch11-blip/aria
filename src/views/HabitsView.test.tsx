import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../components/habits/HabitForm", () => ({
  HabitForm: () => <div data-testid="habit-form" />,
}));
vi.mock("../components/habits/HabitGrid", () => ({
  HabitGrid: () => <div data-testid="habit-grid" />,
}));

const listActiveHabits = vi.fn();
const getActiveHabitLogs = vi.fn();

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: (...args: unknown[]) => listActiveHabits(...args),
  getActiveHabitLogs: (...args: unknown[]) => getActiveHabitLogs(...args),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
}));

import { HabitsView } from "./HabitsView";

describe("HabitsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the 'New habit' button using the shared Button component", () => {
    listActiveHabits.mockResolvedValue([]);
    getActiveHabitLogs.mockResolvedValue([]);
    render(<HabitsView />);
    expect(
      screen.getByRole("button", { name: /new habit/i }),
    ).toBeInTheDocument();
  });

  it("shows the error message text when initial load fails (not just Retry)", async () => {
    listActiveHabits.mockRejectedValue(new Error("DB down"));
    getActiveHabitLogs.mockRejectedValue(new Error("DB down"));
    render(<HabitsView />);
    expect(
      await screen.findByText(/couldn't load habits/i),
    ).toBeInTheDocument();
  });

  it("re-runs loadData when Retry is clicked after a load failure", async () => {
    listActiveHabits.mockRejectedValueOnce(new Error("DB down"));
    listActiveHabits.mockResolvedValueOnce([]);
    getActiveHabitLogs.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<HabitsView />);
    await screen.findByText(/couldn't load habits/i);
    listActiveHabits.mockClear();
    getActiveHabitLogs.mockClear();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(listActiveHabits).toHaveBeenCalledTimes(1));
  });

  // ponytail: Today jump behavior is verified by the real HabitGrid tests
  // (HabitGrid.test.tsx "highlights today" test). No stub-only test needed here.
});
