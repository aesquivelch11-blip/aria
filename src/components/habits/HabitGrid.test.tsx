import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HabitGrid } from "./HabitGrid";
import type { Habit } from "../../db/types";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 1,
    title: "Read",
    description: null,
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [0, 1, 2, 3, 4, 5, 6] }),
    created_at: "2026-07-01 00:00:00",
    active: 1,
    ...overrides,
  };
}

function julyRange(): string[] {
  const out: string[] = [];
  for (let d = 1; d <= 31; d++) out.push(`2026-07-${String(d).padStart(2, "0")}`);
  return out;
}

const noop = () => {};

describe("HabitGrid", () => {
  it("renders one row per habit and a day-number column per date in range", () => {
    const habit = makeHabit();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    expect(screen.getByText("Read")).toBeInTheDocument();
    expect(screen.getByText("July 2026")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "15" })).toBeInTheDocument();
  });

  it("marks a done day with an accessible label and aria-pressed true", () => {
    const habit = makeHabit();
    const doneByHabit = new Map([[1, new Set(["2026-07-10"])]]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const cell = screen.getByLabelText("Read, 2026-07-10, done");
    expect(cell).toHaveAttribute("aria-pressed", "true");
  });

  it("calls onToggle with the habit and date when a scheduled cell is clicked", () => {
    const habit = makeHabit();
    const onToggle = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={onToggle}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    fireEvent.click(screen.getByLabelText("Read, 2026-07-01, missed"));
    expect(onToggle).toHaveBeenCalledWith(habit, "2026-07-01");
  });

  it("does not render a button for a day the habit is not scheduled on", () => {
    const habit = makeHabit({
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
    });
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const cell = screen.getByLabelText("Read, 2026-07-12, not scheduled");
    expect(cell.tagName).toBe("TD");
  });

  it("calls onPrevMonth and onNextMonth when the nav buttons are clicked", () => {
    const habit = makeHabit();
    const onPrevMonth = vi.fn();
    const onNextMonth = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={onPrevMonth}
        onNextMonth={onNextMonth}
      />,
    );
    fireEvent.click(screen.getByLabelText("Previous month"));
    fireEvent.click(screen.getByLabelText("Next month"));
    expect(onPrevMonth).toHaveBeenCalledTimes(1);
    expect(onNextMonth).toHaveBeenCalledTimes(1);
  });

  it("calls onEdit and onDelete with the habit when the row buttons are clicked", () => {
    const habit = makeHabit();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={onEdit}
        onDelete={onDelete}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    fireEvent.click(screen.getByLabelText("Edit Read"));
    fireEvent.click(screen.getByLabelText("Delete Read"));
    expect(onEdit).toHaveBeenCalledWith(habit);
    expect(onDelete).toHaveBeenCalledWith(habit);
  });

  it("shows a total count of done days for each habit", () => {
    const habit = makeHabit();
    const doneByHabit = new Map([
      [1, new Set(["2026-07-01", "2026-07-02", "2026-07-03"])],
    ]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const row = screen.getByText("Read").closest("tr");
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain("3");
  });

  it("renders navigation and legend with empty habits list", () => {
    render(
      <HabitGrid
        habits={[]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    expect(screen.getByLabelText("Previous month")).toBeInTheDocument();
    expect(screen.getByLabelText("Next month")).toBeInTheDocument();
    expect(screen.getByText("July 2026")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("Missed")).toBeInTheDocument();
  });

  it("renders header columns and legend with empty range", () => {
    render(
      <HabitGrid
        habits={[makeHabit()]}
        doneByHabit={new Map()}
        range={[]}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Habit" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Total" })).toBeInTheDocument();
    expect(screen.getByText("Read")).toBeInTheDocument();
  });

  it("highlights today with accent ring styling", () => {
    const habit = makeHabit();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        range={julyRange()}
        today="2026-07-01"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
      />,
    );
    const todayCell = screen.getByRole("button", { name: "Read, 2026-07-01, missed" });
    expect(todayCell.querySelector("span")?.className).toContain("ring-accent");
  });
});
