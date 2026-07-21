import { cn } from "../../lib/utils";
import type { Bead } from "../../lib/habitChains";

interface HabitBeadsProps {
  beads: Bead[];
  today?: string;
  onToggle?: (date: string) => void;
  label?: string;
}

/**
 * Renders the chain as a horizontal strand of beads. Done = accent pearl;
 * single miss = dim (text-tertiary); break = a visible gap (no bead).
 * Unscheduled days are skipped so the strand reads as one continuous line.
 */
export function HabitBeads({ beads, today, onToggle, label }: HabitBeadsProps) {
  const scheduled = beads.filter((b) => b.scheduled);
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Habit chain">
      {scheduled.map((bead, i) => {
        const prevMiss =
          i > 0 && !scheduled[i - 1].done && !scheduled[i - 1].isBreak;
        const showGap = bead.isBreak || prevMiss;
        return (
          <li key={bead.date} className="flex items-center">
            {showGap && <span className="mx-0.5 h-px w-2 bg-border" aria-hidden />}
            <button
              type="button"
              aria-label={label != null ? `${label}, ${bead.date}, ${bead.done ? "done" : "missed"}` : `${bead.date} ${bead.done ? "done" : "missed"}`}
              aria-pressed={bead.done}
              disabled={!onToggle}
              onClick={() => onToggle?.(bead.date)}
              className={cn(
                "h-3 w-3 rounded-full transition-colors duration-[var(--motion-duration-base)] pressable",
                bead.done
                  ? "bg-accent"
                  : "bg-transparent border border-text-tertiary",
                bead.date === today && "ring-1 ring-warning",
              )}
            />
          </li>
        );
      })}
    </ul>
  );
}
