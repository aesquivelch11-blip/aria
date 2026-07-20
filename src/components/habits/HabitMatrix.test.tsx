import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HabitMatrix } from "./HabitMatrix";
import type { Bead } from "../../lib/habitChains";

const julyBeads: Bead[] = [];
for (let d = 1; d <= 31; d++) {
  const date = `2026-07-${String(d).padStart(2, "0")}`;
  const isScheduled = d > 5; // not scheduled before Jul 6
  julyBeads.push({
    date,
    scheduled: isScheduled,
    done: isScheduled && d % 2 === 0,
    isBreak: false,
  });
}

it("renders a month as seven weekday columns", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  const grid = screen.getByRole("grid", { name: "Habit completion calendar" });
  expect(grid).toHaveStyle({ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" });
});

it("shows only month labels represented by the supplied beads", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  expect(screen.getByText("Jul")).toBeInTheDocument();
  expect(screen.queryByText("Jan")).not.toBeInTheDocument();
});

it("gives each scheduled calendar cell an accessible completion label", () => {
  render(<HabitMatrix beads={julyBeads} granularity="month" />);
  // 2026-07-14 is even (>5), so done=true
  expect(screen.getByLabelText("2026-07-14, done")).toBeInTheDocument();
});
