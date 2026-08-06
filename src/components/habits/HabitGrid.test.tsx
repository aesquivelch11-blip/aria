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
    paused_until: null,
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={onToggle}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={onPrevMonth}
        onNextMonth={onNextMonth}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={onEdit}
        onDelete={onDelete}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    const row = screen.getByText("Read").closest("tr");
    expect(row).not.toBeNull();
    expect(row?.textContent).toContain("3");
  });

  it("renders navigation and legend with empty habits list", () => {
    render(
      <HabitGrid
        habits={[]}
        doneByHabit={new Map()}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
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
        skipByHabit={new Map()}
        range={[]}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Habit" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Total" })).toBeInTheDocument();
    expect(screen.getByText("Read")).toBeInTheDocument();
  });

  it("highlights today with accent outline styling", () => {
    const habit = makeHabit();
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-01"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    const todayCell = screen.getByRole("button", { name: "Read, 2026-07-01, missed" });
    expect(todayCell.querySelector("span")?.className).toContain("outline-accent");
  });

  it("shows the habit description as a secondary line when present", () => {
    const habit = makeHabit({ description: "Read every morning" });
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    expect(screen.getByText("Read every morning")).toBeInTheDocument();
  });

  it("does not render a description line when the description is null", () => {
    const habit = makeHabit({ description: null });
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    expect(screen.queryByText(/morning/i)).not.toBeInTheDocument();
  });

  it("shows 'At risk' when the last scheduled bead is exactly one consecutive miss and no break", () => {
    const habit = makeHabit({
      schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
    });
    const doneByHabit = new Map([
      [1, new Set(["2026-07-01", "2026-07-02"])], // Wed + Thu done
    ]);
    const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        skipByHabit={new Map()}
        range={range}
        today="2026-07-03"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    expect(screen.getByText("At risk")).toBeInTheDocument();
  });

  it("does NOT show 'At risk' when two consecutive misses have already broken the streak", () => {
    const habit = makeHabit({
      schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
    });
    const doneByHabit = new Map([[1, new Set(["2026-07-01"])]]); // Wed done
    const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        skipByHabit={new Map()}
        range={range}
        today="2026-07-03"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    expect(screen.queryByText("At risk")).not.toBeInTheDocument();
  });

  it("does not surface current or longest streak counts in the row (anti-gamification)", () => {
    const habit = makeHabit();
    const doneByHabit = new Map([
      [1, new Set(["2026-07-01", "2026-07-02", "2026-07-03", "2026-07-04"])],
    ]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={doneByHabit}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    const row = screen.getByText("Read").closest("tr");
    expect(row).not.toBeNull();
    expect(row?.textContent).not.toContain("/4");
  });

  it("renders the Streak broken legend swatch with a warning-tinted fill", () => {
    render(
      <HabitGrid
        habits={[makeHabit()]}
        doneByHabit={new Map()}
        skipByHabit={new Map()}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    const legendItems = screen.getAllByText(/streak broken|missed|done|not scheduled/i);
    expect(legendItems.find((el) => el.textContent === "Streak broken")).toBeInTheDocument();
    const streakBrokenLabel = screen.getByText("Streak broken");
    const swatch = streakBrokenLabel.querySelector("span") as HTMLElement | null;
    expect(swatch?.className).toContain("bg-warning-surface");
    expect(swatch?.className).toContain("border-warning-border");
  });

  it("does not schedule dates strictly after a habit's paused_until", () => {
  const habit = makeHabit({
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
    paused_until: "2026-07-02",
  });
  render(
    <HabitGrid
      habits={[habit]}
      doneByHabit={new Map()}
      skipByHabit={new Map()}
      range={julyRange()}
      today="2026-07-15"
      monthLabel="July 2026"
      onToggle={noop}
      onEdit={noop}
      onDelete={noop}
      onPrevMonth={noop}
      onNextMonth={noop}
      onToday={noop}
    />,
  );
  // 2026-07-03 is Friday — strictly after pausedUntil=2026-07-02.
  // It must render as "not scheduled".
  const cell = screen.getByLabelText("Read, 2026-07-03, not scheduled");
  expect(cell.tagName).toBe("TD");
  expect(cell.querySelector("button")).toBeNull();
});

it("renders a skipped date as not-scheduled (no button, no Missed label)", () => {
    const habit = makeHabit({
      schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
    });
    const skipByHabit = new Map<number, ReadonlySet<string>>([[1, new Set(["2026-07-02"])]]);
    render(
      <HabitGrid
        habits={[habit]}
        doneByHabit={new Map()}
        skipByHabit={skipByHabit}
        range={julyRange()}
        today="2026-07-15"
        monthLabel="July 2026"
        onToggle={noop}
        onEdit={noop}
        onDelete={noop}
        onPrevMonth={noop}
        onNextMonth={noop}
        onToday={noop}
      />,
    );
    // 2026-07-02 is Thursday — was scheduled but is now skipped.
    // Should render as "not scheduled", not as a button.
    const cell = screen.getByLabelText("Read, 2026-07-02, not scheduled");
    expect(cell.tagName).toBe("TD");
    // No button inside this cell.
    expect(cell.querySelector("button")).toBeNull();
  });
});
