import { act, render, screen, waitFor } from "@testing-library/react";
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
const getSkipDatesForHabits = vi.fn();

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: (...args: unknown[]) => listActiveHabits(...args),
  getActiveHabitLogs: (...args: unknown[]) => getActiveHabitLogs(...args),
  getSkipDatesForHabits: (...args: unknown[]) => getSkipDatesForHabits(...args),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
}));

import type { Habit } from "../db/types";
import { HabitsView } from "./HabitsView";

describe("HabitsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSkipDatesForHabits.mockResolvedValue(new Map());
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

  it("consumes a deep-linked habit only after the habit list has loaded", async () => {
    let resolveHabits!: (habits: Habit[]) => void;
    listActiveHabits.mockReturnValue(
      new Promise<Habit[]>((resolve) => {
        resolveHabits = resolve;
      }),
    );
    getActiveHabitLogs.mockResolvedValue([]);
    const onHandled = vi.fn();
    render(<HabitsView pendingHabitId={7} onPendingHabitHandled={onHandled} />);

    // While the list is still loading, the deep link must not be consumed.
    await waitFor(() => expect(listActiveHabits).toHaveBeenCalled());
    expect(onHandled).not.toHaveBeenCalled();

    // Once the list arrives with the target, the edit form opens and the
    // link is reported handled exactly once.
    act(() => {
      resolveHabits([sampleHabit()]);
    });
    expect(await screen.findByTestId("habit-form")).toBeInTheDocument();
    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
  });

  it("clears a deep link whose habit no longer exists once the list has loaded", async () => {
    listActiveHabits.mockResolvedValue([]);
    getActiveHabitLogs.mockResolvedValue([]);
    const onHandled = vi.fn();
    render(<HabitsView pendingHabitId={7} onPendingHabitHandled={onHandled} />);

    await waitFor(() => expect(onHandled).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("habit-form")).not.toBeInTheDocument();
  });

  // ponytail: Today jump behavior is verified by the real HabitGrid tests
  // (HabitGrid.test.tsx "highlights today" test). No stub-only test needed here.
});

function sampleHabit(): Habit {
  return {
    id: 7,
    title: "Meditate",
    description: null,
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 3, 5] }),
    created_at: "2026-08-01T08:00:00Z",
    active: 1,
    paused_until: null,
  };
}
