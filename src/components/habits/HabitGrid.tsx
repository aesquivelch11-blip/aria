import { cn } from "../../lib/utils";
import { computeChains } from "../../lib/habitChains";
import type { Habit } from "../../db/types";

export interface HabitGridProps {
  habits: Habit[];
  doneByHabit: Map<number, Set<string>>;
  range: string[];
  today: string;
  monthLabel: string;
  onToggle: (habit: Habit, date: string) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

const EMPTY_DATES = new Set<string>();

function dayNumber(date: string): number {
  return Number(date.slice(8, 10));
}

function cellClasses(
  scheduled: boolean,
  done: boolean,
  isBreak: boolean,
  isToday: boolean,
): string {
  return cn(
    "h-5 w-5 rounded-micro transition-colors duration-180",
    done
      ? "bg-accent"
      : isBreak
        ? "border border-warning"
        : scheduled
          ? "border border-text-tertiary"
          : "border border-border",
    isToday && "ring-1 ring-accent ring-offset-1",
  );
}

export function HabitGrid({
  habits,
  doneByHabit,
  range,
  today,
  monthLabel,
  onToggle,
  onEdit,
  onDelete,
  onPrevMonth,
  onNextMonth,
}: HabitGridProps) {
  return (
    <div className="rounded-md border border-border bg-surface-elevated shadow-lift">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <button
          type="button"
          aria-label="Previous month"
          onClick={onPrevMonth}
          className="pressable rounded-sm px-2 py-1 text-sm text-text-secondary"
        >
          &larr;
        </button>
        <h2 className="text-sm font-medium text-text">{monthLabel}</h2>
        <button
          type="button"
          aria-label="Next month"
          onClick={onNextMonth}
          className="pressable rounded-sm px-2 py-1 text-sm text-text-secondary"
        >
          &rarr;
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 min-w-[180px] max-w-[240px] border-b border-border bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-text-tertiary"
              >
                Habit
              </th>
              {range.map((date) => {
                const isToday = date === today;
                return (
                  <th
                    key={date}
                    scope="col"
                    className={cn(
                      "border-b border-border px-1 py-2 text-center text-xs font-medium tabular-nums",
                      isToday ? "text-accent font-bold" : "text-text-tertiary",
                    )}
                  >
                    {dayNumber(date)}
                  </th>
                );
              })}
              <th
                scope="col"
                className="border-b border-border px-3 py-2 text-center text-xs font-medium text-text-tertiary"
              >
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {habits.map((habit) => {
              const doneDates = doneByHabit.get(habit.id) ?? EMPTY_DATES;
              const chain = computeChains(habit, doneDates, range);
              const beadByDate = new Map(chain.beads.map((b) => [b.date, b]));
              const total = chain.beads.filter((b) => b.done).length;

              return (
                <tr key={habit.id} className="border-b border-border last:border-b-0">
                  <th scope="row" className="sticky left-0 z-10 bg-surface-elevated px-3 py-2 align-top font-normal">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="line-clamp-2 min-w-0 text-sm font-medium"
                        title={habit.title}
                      >
                        {habit.title}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${habit.title}`}
                          onClick={() => onEdit(habit)}
                          className="pressable rounded-sm px-1.5 py-0.5 text-xs text-text-secondary"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${habit.title}`}
                          onClick={() => onDelete(habit)}
                          className="pressable rounded-sm px-1.5 py-0.5 text-xs text-text-secondary"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </th>
                  {range.map((date) => {
                    const bead = beadByDate.get(date);
                    const isToday = date === today;
                    const scheduled = bead?.scheduled ?? false;
                    const done = bead?.done ?? false;
                    const isBreak = bead?.isBreak ?? false;
                    const status = done
                      ? "done"
                      : scheduled
                        ? isBreak
                          ? "missed, streak broken"
                          : "missed"
                        : "not scheduled";
                    const label = `${habit.title}, ${date}, ${status}`;

                    if (scheduled) {
                      return (
                        <td key={date} className="px-1 py-2 text-center">
                          <button
                            type="button"
                            aria-label={label}
                            aria-pressed={done}
                            onClick={() => onToggle(habit, date)}
                            className="pressable inline-flex items-center justify-center p-1"
                          >
                            <span className={cellClasses(scheduled, done, isBreak, isToday)} />
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td key={date} className="px-1 py-2 text-center" aria-label={label}>
                        <div className="inline-flex items-center justify-center p-1">
                          <span className={cellClasses(scheduled, done, isBreak, isToday)} />
                        </div>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center text-xs tabular-nums text-text-tertiary">
                    {total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-xs text-text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro bg-accent" aria-hidden="true" />
          Done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-text-tertiary" aria-hidden="true" />
          Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-warning" aria-hidden="true" />
          Streak broken
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-micro border border-border" aria-hidden="true" />
          Not scheduled
        </span>
      </div>
    </div>
  );
}
