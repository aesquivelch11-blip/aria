import { Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearHabitLog,
  getActiveHabitLogs,
  getSkipDatesForHabits,
  listActiveHabits,
  logHabitDone,
} from "../../db/repositories/habits";
import type { Habit } from "../../db/types";
import { formatLocalDateKey } from "../../lib/dateTime";
import { resolveScheduledDays } from "../../lib/habitChains";
import { cn } from "../../lib/utils";
import { Card } from "../ui/Card";
import { Notice } from "../ui/Notice";

const EMPTY_SKIPS = new Set<string>();

export function TodayHabits() {
  const today = formatLocalDateKey();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [doneToday, setDoneToday] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pendingTogglesRef = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [active, logs] = await Promise.all([
        listActiveHabits(),
        getActiveHabitLogs(today, today),
      ]);
      const skipMap = await getSkipDatesForHabits(active.map((h) => h.id));

      const scheduledToday: Habit[] = [];
      for (const habit of active) {
        const skips = skipMap.get(habit.id) ?? EMPTY_SKIPS;
        const days = resolveScheduledDays(
          habit,
          [today],
          skips,
          habit.paused_until ?? null,
        );
        if (days.length > 0) scheduledToday.push(habit);
      }

      setHabits(scheduledToday);
      setDoneToday(
        new Set(
          logs.filter((log) => log.done === 1).map((log) => log.habit_id),
        ),
      );
    } catch {
      setError("Couldn't load today's habits.");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = useCallback(
    async (habit: Habit) => {
      if (pendingTogglesRef.current.has(habit.id)) return;
      pendingTogglesRef.current.add(habit.id);
      setError(null);

      const wasDone = doneToday.has(habit.id);
      const next = new Set(doneToday);
      if (wasDone) next.delete(habit.id);
      else next.add(habit.id);
      setDoneToday(next);

      try {
        if (wasDone) await clearHabitLog(habit.id, today);
        else await logHabitDone(habit.id, today);
      } catch {
        // Restore previous state
        const restored = new Set(doneToday);
        setDoneToday(restored);
        setError("Couldn't update habit.");
      } finally {
        pendingTogglesRef.current.delete(habit.id);
        // ponytail: force re-render so disabled state clears; ref mutations don't trigger renders
        setDoneToday((prev) => new Set(prev));
      }
    },
    [doneToday, today],
  );

  // Empty + loading states: render nothing. Home has its own error handling;
  // showing an empty card here would clutter the home view.
  if (loading) return null;
  if (habits.length === 0) return null;

  return (
    <Card variant="elevated">
      <h3 className="mb-3 font-sans text-sm font-semibold text-text">
        Today's habits
      </h3>
      {error && <Notice role="alert">{error}</Notice>}
      <div className="divide-y divide-border">
        {habits.map((habit) => {
          const isDone = doneToday.has(habit.id);
          return (
            <button
              key={habit.id}
              type="button"
              onClick={() => void toggle(habit)}
              disabled={pendingTogglesRef.current.has(habit.id)}
              aria-pressed={isDone}
              aria-label={
                isDone
                  ? `Mark ${habit.title} as not done`
                  : `Mark ${habit.title} as done`
              }
              className={cn(
                "group flex w-full items-start gap-3 rounded-button px-1 py-3 text-left transition-colors duration-[var(--motion-duration-base)] hover:bg-accent-surface-subtle pressable",
                pendingTogglesRef.current.has(habit.id) && "opacity-70",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
                  isDone
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border group-hover:border-accent",
                )}
              >
                {isDone && (
                  <span className="motion-fade-in">
                    <Check aria-hidden="true" size={12} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "block text-sm",
                  isDone ? "text-text-tertiary line-through" : "text-text",
                )}
              >
                {habit.title}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
