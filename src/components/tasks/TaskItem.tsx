import { Calendar, Check } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { Task } from "../../db/types";
import { addLocalDays, formatLocalDateKey } from "../../lib/dateTime";
import { cn } from "../../lib/utils";

interface TaskItemProps {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  compact?: boolean;
  lead?: boolean;
  showDueMetadata?: boolean;
  pending?: boolean;
  dragHandle?: ReactNode;
}

function formatDueDate(
  dueDate: string | null,
  dueTime: string | null,
): { label: string; isOverdue: boolean; isToday: boolean } {
  if (!dueDate) return { label: "", isOverdue: false, isToday: false };
  const now = new Date();
  const today = formatLocalDateKey(now);
  const tomorrow = formatLocalDateKey(addLocalDays(now, 1));
  const isOverdue = dueDate < today;
  const isToday = dueDate === today;

  let label: string;
  if (dueDate === today) label = "Today";
  else if (dueDate === tomorrow) label = "Tomorrow";
  else {
    const d = new Date(`${dueDate}T00:00:00`);
    label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  if (dueTime) {
    const t = new Date(`2000-01-01T${dueTime}`);
    label += ` ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  }
  return { label, isOverdue, isToday };
}

function parseTags(tags: string): string[] {
  try {
    const parsed = JSON.parse(tags);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function TaskItem({
  task,
  onToggleComplete,
  onClick,
  compact = false,
  lead = false,
  showDueMetadata = false,
  pending = false,
  dragHandle,
}: TaskItemProps) {
  const dueInfo = formatDueDate(task.due_date, task.due_time);
  const tags = parseTags(task.tags);
  const isCompleted = task.completed === 1;
  const wasCompletedRef = useRef(isCompleted);
  const justCompleted = isCompleted && !wasCompletedRef.current;
  useEffect(() => {
    wasCompletedRef.current = isCompleted;
  });

  return (
    <div
      data-testid={`task-item-${task.id}`}
      aria-busy={pending || undefined}
      className={cn(
        "group flex items-start gap-3 rounded-button px-3 py-3 transition-colors duration-[var(--motion-duration-base)] hover:bg-accent-surface-subtle",
        compact && "py-2",
        pending && "opacity-70",
      )}
    >
      {dragHandle}
      <button
        type="button"
        onClick={() => onToggleComplete(task.id)}
        disabled={pending}
        className="mt-0.5 flex h-[28px] w-[28px] flex-shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--motion-duration-base)] pressable disabled:cursor-wait"
        aria-label={isCompleted ? "Mark as not done" : "Mark as done"}
        aria-pressed={isCompleted}
      >
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
            isCompleted
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border group-hover:border-accent",
            justCompleted && "motion-task-check-ripple",
          )}
        >
          {isCompleted && (
            <Check
              className="motion-task-check-enter"
              aria-hidden="true"
              size={12}
              strokeWidth={3}
            />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onClick(task)}
        disabled={pending}
        className="flex min-w-0 flex-1 flex-col items-start rounded-button text-left pressable disabled:cursor-wait"
        aria-label={`Open task: ${task.title}`}
      >
        <span
          className={cn(
            "block text-sm text-text",
            lead && "text-base font-medium",
            isCompleted && "text-text-tertiary line-through",
          )}
        >
          {task.title}
        </span>
        {(!compact || showDueMetadata) && (
          <span className="mt-1 flex flex-wrap items-center gap-2">
            {dueInfo.label && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 text-xs",
                  dueInfo.isOverdue && !isCompleted
                    ? "text-warning"
                    : "text-text-tertiary",
                )}
              >
                <Calendar aria-hidden="true" size={12} strokeWidth={1.5} />
                {dueInfo.label}
              </span>
            )}
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
              >
                {tag}
              </span>
            ))}
          </span>
        )}
      </button>
    </div>
  );
}
