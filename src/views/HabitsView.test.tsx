import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: vi.fn(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
  getLogs: vi.fn(),
  getActiveHabitLogs: vi.fn(),
}));

import * as repo from "../db/repositories/habits";
import { HabitsView } from "./HabitsView";

const habit = {
  id: 1,
  title: "Meditate",
  description: null,
  schedule_type: "fixed" as const,
  schedule_config: JSON.stringify({ days: [1, 3, 5] }),
  created_at: "2026-07-01T00:00:00",
  active: 1 as const,
};

const secondHabit = {
  ...habit,
  id: 2,
  title: "Read",
};

const doneLog = {
  id: 1,
  habit_id: 1,
  log_date: "2026-07-20",
  done: 1 as const,
  created_at: "2026-07-20T00:00:00",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.listActiveHabits).mockResolvedValue([habit]);
  vi.mocked(repo.getLogs).mockResolvedValue([]);
  vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([]);
});

describe("HabitsView", () => {
  it("renders an empty state when there are no habits", async () => {
    vi.mocked(repo.listActiveHabits).mockResolvedValue([]);
    render(<HabitsView />);
    expect(await screen.findByText("No habits yet")).toBeInTheDocument();
  });

  it("lists habits with a New habit action", async () => {
    render(<HabitsView />);
    expect(await screen.findByText("Meditate")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New habit" })).toBeInTheDocument();
  });

  it("opens the add form dialog on New habit click", async () => {
    vi.mocked(repo.createHabit).mockResolvedValue(2);
    render(<HabitsView />);
    await screen.findByText("Meditate");
    screen.getByRole("button", { name: "New habit" }).click();
    expect(await screen.findByText("New habit")).toBeInTheDocument();
    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });

  it("shows a completed grid cell from the shared log cache", async () => {
    vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: /2026-07-20, done/ });
    expect(cell).toHaveAttribute("aria-pressed", "true");
    expect(cell).toHaveAccessibleName(/Meditate/);
  });

  it("toggles a known completion with one write and updates the grid immediately", async () => {
    vi.mocked(repo.getActiveHabitLogs).mockResolvedValue([doneLog]);
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: "Meditate, 2026-07-20, done" });
    fireEvent.click(cell);
    await waitFor(() => expect(repo.clearHabitLog).toHaveBeenCalledWith(1, "2026-07-20"));
    expect(repo.getLogs).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "Meditate, 2026-07-20, missed, streak broken" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("allows the same date to be toggled for two different habits", async () => {
    vi.mocked(repo.listActiveHabits).mockResolvedValue([habit, secondHabit]);
    let releaseFirst!: () => void;
    let releaseSecond!: () => void;
    vi.mocked(repo.logHabitDone)
      .mockImplementationOnce(() => new Promise<void>((resolve) => { releaseFirst = resolve; }))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { releaseSecond = resolve; }));

    render(<HabitsView />);
    await screen.findByText("Read");
    const meditateCell = screen.getByRole("button", { name: "Meditate, 2026-07-20, missed, streak broken" });
    const readCell = screen.getByRole("button", { name: "Read, 2026-07-20, missed, streak broken" });
    fireEvent.click(meditateCell);
    fireEvent.click(readCell);

    await waitFor(() => expect(repo.logHabitDone).toHaveBeenCalledTimes(2));
    expect(repo.logHabitDone).toHaveBeenNthCalledWith(1, 1, "2026-07-20");
    expect(repo.logHabitDone).toHaveBeenNthCalledWith(2, 2, "2026-07-20");
    releaseFirst();
    releaseSecond();
  });

  it("rolls back an optimistic toggle and announces persistence failures", async () => {
    vi.mocked(repo.logHabitDone).mockRejectedValueOnce(new Error("offline"));
    render(<HabitsView />);
    const cell = await screen.findByRole("button", { name: /2026-07-20, missed/ });

    fireEvent.click(cell);

    expect(cell).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't update this date.");
    expect(cell).toHaveAttribute("aria-pressed", "false");
  });

  it("shows a confirmation dialog before deleting a habit and calls deleteHabit on confirm", async () => {
    render(<HabitsView />);
    await screen.findByText("Meditate");
    fireEvent.click(screen.getByRole("button", { name: "Delete Meditate" }));
    expect(await screen.findByText("Delete habit?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(repo.deleteHabit).toHaveBeenCalledWith(1));
  });

  it("reloads habit logs for a different month when Previous month is clicked", async () => {
    render(<HabitsView />);
    await screen.findByText("Meditate");
    const callsBefore = vi.mocked(repo.getActiveHabitLogs).mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    await waitFor(() =>
      expect(vi.mocked(repo.getActiveHabitLogs).mock.calls.length).toBeGreaterThan(callsBefore),
    );
    const allCalls = vi.mocked(repo.getActiveHabitLogs).mock.calls;
    const lastArgs = allCalls[allCalls.length - 1];
    const firstArgs = vi.mocked(repo.getActiveHabitLogs).mock.calls[0];
    expect(lastArgs).not.toEqual(firstArgs);
  });
});
