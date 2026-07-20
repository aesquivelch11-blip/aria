import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../db/repositories/habits", () => ({
  listActiveHabits: vi.fn(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabitDone: vi.fn(),
  clearHabitLog: vi.fn(),
  getLogs: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.listActiveHabits).mockResolvedValue([habit]);
  vi.mocked(repo.getLogs).mockResolvedValue([]);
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
    // DialogBackdrop has aria-hidden, so use heading text to verify dialog opened
    expect(await screen.findByText("New habit")).toBeInTheDocument();
    expect(screen.getByText("Save")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });
});
