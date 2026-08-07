// Hover preview for the Tasks table: a read-only glance at a task's details.
// Mouse-only enhancement — every piece of information here is one click away in
// the edit form, so the popover is hidden from the accessibility tree and needs
// no keyboard interaction of its own.
import { Calendar, Folder, Goal, Repeat, Tag } from "lucide-react";
import { createPortal } from "react-dom";
import type { Task } from "../../db/types";
import { addLocalDays, formatLocalDateKey } from "../../lib/dateTime";
import { cn } from "../../lib/utils";

export interface TaskPreviewData {
  task: Task;
  anchorRect: DOMRect;
}

export interface TaskRowPreviewProps {
  preview: TaskPreviewData | null;
  projects: { id: number; name: string }[];
  goals: { id: number; title: string }[];
}

const PREVIEW_WIDTH = 340;
const ESTIMATED_PREVIEW_HEIGHT = 280;

function dueLabel(task: Task): { label: string; isOverdue: boolean } {
  if (!task.due_date) return { label: "", isOverdue: false };
  const now = new Date();
  const today = formatLocalDateKey(now);
  const tomorrow = formatLocalDateKey(addLocalDays(now, 1));
  let label: string;
  if (task.due_date === today) label = "Today";
  else if (task.due_date === tomorrow) label = "Tomorrow";
  else {
    const d = new Date(`${task.due_date}T00:00:00`);
    label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  if (task.due_time) {
    const t = new Date(`2000-01-01T${task.due_time}`);
    label += ` ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  }
  return { label, isOverdue: task.due_date < today };
}

function parseTags(tags: string): string[] {
  try {
    const parsed = JSON.parse(tags);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recurrenceLabel(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const rule = JSON.parse(raw) as { type?: string; interval?: number };
    if (!rule.type) return null;
    const n = rule.interval ?? 1;
    const unit =
      rule.type === "daily" ? "day" : rule.type === "weekly" ? "week" : "month";
    return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
  } catch {
    return null;
  }
}

export function TaskRowPreview({
  preview,
  projects,
  goals,
}: TaskRowPreviewProps) {
  if (!preview) return null;

  const { task, anchorRect } = preview;
  const due = dueLabel(task);
  const tags = parseTags(task.tags);
  const project = projects.find((p) => p.id === task.project_id);
  const goal = goals.find((g) => g.id === task.goal_id);
  const recurrence = recurrenceLabel(task.recurrence_rule);

  const openUp = anchorRect.bottom + ESTIMATED_PREVIEW_HEIGHT > window.innerHeight - 8;
  const left = Math.max(
    8,
    Math.min(anchorRect.left, window.innerWidth - PREVIEW_WIDTH - 8),
  );
  const top = openUp
    ? Math.max(8, anchorRect.top - ESTIMATED_PREVIEW_HEIGHT - 6)
    : anchorRect.bottom + 6;

  const popoverStyle: React.CSSProperties & { "--popover-shift": string } = {
    left,
    top,
    width: PREVIEW_WIDTH,
    transformOrigin: openUp ? "bottom center" : "top center",
    "--popover-shift": openUp ? "4px" : "-4px",
  };

  return createPortal(
    <div
      role="tooltip"
      aria-hidden="true"
      data-testid="task-row-preview"
      className="motion-popover-enter pointer-events-none fixed z-50 overflow-hidden rounded-card border border-border bg-surface-elevated shadow-lift"
      style={popoverStyle}
    >
      <div className="flex items-start justify-between gap-3 p-3 pb-2">
        <span className="text-sm font-semibold text-text">{task.title}</span>
        {due.label && (
          <span
            className={cn(
              "flex-shrink-0 text-xs",
              due.isOverdue ? "text-warning" : "text-text-tertiary",
            )}
          >
            {due.label}
          </span>
        )}
      </div>
      {task.notes ? (
        <p className="line-clamp-3 whitespace-pre-wrap px-3 pb-2 text-xs leading-relaxed text-text-secondary">
          {task.notes}
        </p>
      ) : null}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border-muted px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5 text-text-secondary">
          <Folder aria-hidden="true" size={12} strokeWidth={1.5} />
          <span className="text-text-tertiary">Project</span>
          <span className="truncate text-text">{project?.name ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-text-secondary">
          <Goal aria-hidden="true" size={12} strokeWidth={1.5} />
          <span className="text-text-tertiary">Goal</span>
          <span className="truncate text-text">{goal?.title ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-text-secondary">
          <Repeat aria-hidden="true" size={12} strokeWidth={1.5} />
          <span className="text-text-tertiary">Repeats</span>
          <span className="text-text">{recurrence ?? "—"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-text-secondary">
          <Calendar aria-hidden="true" size={12} strokeWidth={1.5} />
          <span className="text-text-tertiary">Due</span>
          <span className="text-text">{due.label || "—"}</span>
        </div>
        {tags.length > 0 && (
          <div className="col-span-2 flex items-center gap-1.5 text-text-secondary">
            <Tag aria-hidden="true" size={12} strokeWidth={1.5} />
            <span className="text-text-tertiary">Tags</span>
            <span className="flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
                >
                  {tag}
                </span>
              ))}
            </span>
          </div>
        )}
      </dl>
    </div>,
    document.body,
  );
}
