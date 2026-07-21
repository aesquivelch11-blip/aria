import { cn } from "../../lib/utils";
import type { Bead } from "../../lib/habitChains";

export type MatrixGranularity = "month" | "quarter" | "year";

interface HabitMatrixProps {
  beads: Bead[];
  granularity: MatrixGranularity;
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function monthKey(date: string): string {
  return date.slice(0, 7);
}

/**
 * Month-aware grid calendar with correct weekday geometry.
 * Each month present in beads gets its own named section with leading
 * empty cells for the weekday offset of the 1st, date buttons with
 * completion labels, and trailing empty cells to fill the final week.
 */
export function HabitMatrix({ beads, granularity }: HabitMatrixProps) {
  const byDate = new Map(beads.map((b) => [b.date, b]));

  // Group beads by month
  const monthGroups = new Map<string, Bead[]>();
  for (const bead of beads) {
    const mk = monthKey(bead.date);
    if (!monthGroups.has(mk)) {
      monthGroups.set(mk, []);
    }
    monthGroups.get(mk)!.push(bead);
  }

  const monthKeys = [...monthGroups.keys()].sort();

  const monthSections = monthKeys.map((mk) => {
    const [yearStr, monthStr] = mk.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr) - 1; // 0-indexed
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = new Date(year, month, 1).getDay(); // 0=Sun .. 6=Sat

    return {
      monthKey: mk,
      monthName: MONTH_NAMES[month],
      year,
      month,
      daysInMonth,
      firstWeekday,
    };
  });

  const gridClass =
    granularity === "year"
      ? "grid gap-4 sm:grid-cols-2 desk:grid-cols-3"
      : granularity === "quarter"
        ? "grid gap-4 desk:grid-cols-3"
        : "";

  return (
    <div className={gridClass}>
      {monthSections.map((section) => {
        const cells: React.ReactNode[] = [];

        // Leading empty cells for the weekday offset of the 1st
        for (let i = 0; i < section.firstWeekday; i++) {
          cells.push(<div key={`lead-${i}`} className="h-3 w-3" />);
        }

        // Actual date cells
        for (let d = 1; d <= section.daysInMonth; d++) {
          const date = `${section.monthKey}-${String(d).padStart(2, "0")}`;
          const bead = byDate.get(date);
          const isFirstWeek = d <= 7 - section.firstWeekday;

          cells.push(
            <button
              key={date}
              type="button"
              role="gridcell"
              aria-label={
                bead
                  ? `${date}, ${bead.done ? "done" : bead.scheduled ? "missed" : "not scheduled"}`
                  : `${date}, not scheduled`
              }
              className={cn(
                "h-3 w-3 rounded-micro",
                bead?.done
                  ? "bg-accent"
                  : bead?.scheduled
                    ? "border border-text-tertiary"
                    : "border border-border",
                isFirstWeek && "border-t border-border",
              )}
            />,
          );
        }

        // Trailing empty cells to complete the final week
        const totalCells = section.firstWeekday + section.daysInMonth;
        const trailing = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
        for (let i = 0; i < trailing; i++) {
          cells.push(<div key={`trail-${i}`} className="h-3 w-3" />);
        }

        return (
          <div key={section.monthKey}>
            <h4 className="mb-1 text-xs text-text-tertiary">{section.monthName}</h4>
            <div
              role="grid"
              aria-label="Habit completion calendar"
              className="grid gap-1"
              style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}
            >
              {cells}
            </div>
          </div>
        );
      })}
    </div>
  );
}
