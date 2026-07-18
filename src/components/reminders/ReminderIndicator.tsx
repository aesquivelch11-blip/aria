import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import type { Task } from "../../db/types";
import * as metaRepo from "../../db/repositories/meta";
import * as tasksRepo from "../../db/repositories/tasks";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface ReminderIndicatorProps {
  onOpenTask?: (taskId: number) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (formatLocalDateKey(date) === formatLocalDateKey()) {
    return `Today ${date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ReminderIndicator({ onOpenTask }: ReminderIndicatorProps) {
  const [reminders, setReminders] = useState<Task[]>([]);
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showSkeleton = false) => {
    if (showSkeleton) setLoading(true);
    setError(null);
    try {
      const preference = await metaRepo.getMeta("home-show-reminders");
      const nextVisible = preference !== "false";
      setVisible(nextVisible);
      if (!nextVisible) {
        setReminders([]);
        return;
      }
      const now = new Date().toISOString();
      const allTasks = await tasksRepo.getAllTasks();
      setReminders(
        allTasks
          .filter(
            (task) =>
              task.completed === 0 &&
              task.reminder_at !== null &&
              task.reminder_at > now,
          )
          .sort((a, b) => a.reminder_at!.localeCompare(b.reminder_at!))
          .slice(0, 3),
      );
    } catch {
      setError("Couldn't load upcoming reminders.");
    } finally {
      if (showSkeleton) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const intervalId = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(intervalId);
  }, [load]);

  if (loading) {
    return (
      <section role="status" aria-label="Loading reminders" className="space-y-3 py-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (!visible) return null;

  if (error) {
    return (
      <Card variant="plain">
        <CardTitle>Upcoming reminders</CardTitle>
        <LoadErrorNotice message={error} onRetry={() => void load(true)} />
      </Card>
    );
  }

  if (reminders.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>
        <span className="flex items-center gap-2">
          <Bell aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
          Upcoming reminders
        </span>
      </CardTitle>
      <div className="divide-y divide-border">
        {reminders.map((task) => (
          <button
            key={task.id}
            type="button"
            disabled={!onOpenTask}
            aria-label={`Open reminder ${task.title}`}
            onClick={() => onOpenTask?.(task.id)}
            className="flex w-full flex-col gap-1 py-3 text-left transition-colors duration-[var(--motion-duration-base)] pressable hover:text-accent disabled:cursor-default disabled:opacity-100 sm:flex-row sm:items-baseline sm:justify-between"
          >
            <span className="min-w-0 text-sm text-text">{task.title}</span>
            <span className="shrink-0 text-xs text-text-tertiary">
              {formatTime(task.reminder_at!)}
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
