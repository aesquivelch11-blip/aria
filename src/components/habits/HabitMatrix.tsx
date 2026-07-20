import { cn } from "../../lib/utils";
import type { Bead } from "../../lib/habitChains";

export type MatrixGranularity = "month" | "quarter" | "year";

interface HabitMatrixProps {
  beads: Bead[];
  granularity: MatrixGranularity;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function monthKey(date: string): string {
  return date.slice(0, 7);
}

/**
 * Grid view: one cell per day. Months separated by border hairlines + a
 * text-tertiary label so a year view stays scannable. Reuses the same beads
 * as the strand — scheduled-off days render as empty faint cells.
 */
export function HabitMatrix({ beads, granularity }: HabitMatrixProps) {
  const byDate = new Map(beads.map((b) => [b.date, b]));
  const dates = beads.map((b) => b.date);
  const start = dates[0];
  const end = dates[dates.length - 1];

  // Build week-aligned columns (7 rows = days of week)
  const cells: { date: string; bead?: Bead; monthEdge: boolean }[] = [];
  const cursor = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (cursor <= last) {
    const key = cursor.toISOString().slice(0, 10);
    const bead = byDate.get(key);
    const mk = monthKey(key);
    const prev = new Date(cursor);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const monthEdge = monthKey(prev.toISOString().slice(0, 10)) !== mk;
    cells.push({ date: key, bead, monthEdge });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return (
    <div className="overflow-x-auto">
      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${granularity === "year" ? 53 : 7}, minmax(0, 1fr))` }}
      >
        {cells.map((cell) => (
          <div
            key={cell.date}
            title={cell.date}
            className={cn(
              "h-3 w-3 rounded-micro",
              cell.bead?.done
                ? "bg-accent"
                : cell.bead?.scheduled
                  ? "bg-transparent border border-text-tertiary"
                  : "bg-transparent",
              cell.monthEdge && "border-l-2 border-border",
            )}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-xs text-text-tertiary">
        {MONTHS.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  );
}
