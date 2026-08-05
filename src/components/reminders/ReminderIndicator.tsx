import { Bell } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as metaRepo from "../../db/repositories/meta";
import * as tasksRepo from "../../db/repositories/tasks";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface ReminderPreview {
  id: number;
  title: string;
  reminder_at: string;
}

interface ReminderIndicatorProps {
  onOpenTask?: (taskId: number) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (formatLocalDateKey(date) === formatLocalDateKey()) {
    return `Today ${date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const PREVIEW_LIMIT = 5;

export function ReminderIndicator({ onOpenTask }: ReminderIndicatorProps) {
  const [reminders, setReminders] = useState<ReminderPreview[]>([]);
  const [moreCount, setMoreCount] = useState(0);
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
      const preview = await tasksRepo.getDueReminderPreview(PREVIEW_LIMIT);
      // getDueReminderPreview's SQL guarantees reminder_at IS NOT NULL; Task's
      // column type doesn't encode that, so narrow it here instead of at render.
      setReminders(preview as ReminderPreview[]);

      const total = await tasksRepo.getDueReminderCount();
      setMoreCount(Math.max(0, total - preview.length));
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
      <section
        // biome-ignore lint/a11y/useSemanticElements: this is a live-region loading announcement, not a form <output>.
        role="status"
        aria-label="Loading reminders"
        className="space-y-3 py-2"
      >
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
        <LoadErrorNotice
          message={error}
          onRetry={() => void load(true)}
          retryLabel="Retry reminders"
          announce="polite"
        />
      </Card>
    );
  }

  if (reminders.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>
        <span className="flex items-center gap-2">
          <Bell
            aria-hidden="true"
            size={18}
            strokeWidth={1.5}
            className="text-accent"
          />
          Upcoming reminders
        </span>
      </CardTitle>
      <div className="divide-y divide-border">
        {reminders.slice(0, PREVIEW_LIMIT).map((task) => (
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
              {formatTime(task.reminder_at)}
            </span>
          </button>
        ))}
      </div>
      {moreCount > 0 && (
        <p className="py-3 text-center text-xs text-text-tertiary">
          +{moreCount} more
        </p>
      )}
    </Card>
  );
}
