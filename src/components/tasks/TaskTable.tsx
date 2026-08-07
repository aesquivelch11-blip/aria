// The Tasks tab's dense table: one panel, column headers, group label rows,
// drag-reorder within a group, and a hover preview over each row.
// Grouped drag uses one DndContext with one SortableContext per group; a drop
// landing outside the dragged row's own group is a no-op.
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Task } from "../../db/types";
import { addLocalDays, formatLocalDateKey } from "../../lib/dateTime";
import { cn } from "../../lib/utils";
import { TaskRowPreview, type TaskPreviewData } from "./TaskRowPreview";

export interface TaskTableGroup {
  label: string;
  tasks: Task[];
}

export interface TaskTableProps {
  groups: TaskTableGroup[];
  projects: { id: number; name: string }[];
  goals: { id: number; title: string }[];
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
  pendingTaskIds?: Set<number>;
}

const PREVIEW_OPEN_DELAY_MS = 200;
const PREVIEW_CLOSE_DELAY_MS = 150;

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

function SortableTaskRow({
  task,
  projectName,
  onToggleComplete,
  onClick,
  pending,
  onPreviewIntent,
  onPreviewLeave,
}: {
  task: Task;
  projectName?: string;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  pending?: boolean;
  onPreviewIntent: (task: Task, row: HTMLTableRowElement) => void;
  onPreviewLeave: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: task.id });
  const done = task.completed === 1;
  const wasCompletedRef = useRef(done);
  const justCompleted = done && !wasCompletedRef.current;
  useEffect(() => {
    wasCompletedRef.current = done;
  });
  const due = dueLabel(task);
  const tags = parseTags(task.tags);

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      data-testid={`task-row-${task.id}`}
      onPointerOver={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        onPreviewIntent(task, e.currentTarget);
      }}
      onPointerLeave={() => onPreviewLeave()}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        onPreviewLeave();
      }}
      className={cn(
        "motion-sortable-item border-b border-border-muted transition-colors duration-[var(--motion-duration-base)]",
        isDragging &&
          "relative z-10 bg-surface-elevated opacity-80 shadow-lift",
      )}
    >
      <td className="w-9 px-1 py-1 text-center">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder task: ${task.title}`}
          className="flex h-7 w-7 cursor-grab items-center justify-center rounded-button text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text pressable active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" size={16} strokeWidth={1.5} />
        </button>
      </td>
      <td className="w-9 px-1 py-1 text-center">
        <button
          type="button"
          onClick={() => onToggleComplete(task.id)}
          disabled={pending}
          aria-label={done ? "Mark as not done" : "Mark as done"}
          aria-pressed={done}
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-full pressable disabled:cursor-wait",
            pending && "opacity-70",
          )}
        >
          <span
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full border-2 transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
              done
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border hover:border-accent",
              justCompleted && "motion-task-check-ripple",
            )}
          >
            {done && (
              <Check
                aria-hidden="true"
                size={12}
                strokeWidth={3}
                className="motion-task-check-enter"
              />
            )}
          </span>
        </button>
      </td>
      <td className="max-w-0 px-2 py-1">
        <button
          type="button"
          onClick={() => onClick(task)}
          aria-label={`Open task: ${task.title}`}
          className="block w-full truncate text-left text-sm text-text pressable"
        >
          <span className={cn(done && "text-text-tertiary line-through")}>
            {task.title}
          </span>
        </button>
      </td>
      <td className="w-24 px-2 py-1">
        {due.label && (
          <span
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap text-xs",
              due.isOverdue && !done ? "text-warning" : "text-text-tertiary",
            )}
          >
            {due.label}
          </span>
        )}
      </td>
      <td className="w-32 truncate px-2 py-1 text-xs text-text-tertiary">
        {projectName ?? "—"}
      </td>
      <td className="px-2 py-1">
        <div className="flex flex-wrap items-center gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="max-w-24 truncate rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
            >
              {tag}
            </span>
          ))}
        </div>
      </td>
    </tr>
  );
}

export function TaskTable({
  groups,
  projects,
  goals,
  onToggleComplete,
  onClick,
  onReorder,
  pendingTaskIds,
}: TaskTableProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<TaskPreviewData | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const previewIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Market convention: hover cards dismiss on scroll/resize instead of
  // floating over stale coordinates. Capture-phase scroll catches any nested
  // scroller (scroll does not bubble).
  useEffect(() => {
    if (!preview) return;
    const dismiss = () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      previewIdRef.current = null;
      setPreview(null);
    };
    window.addEventListener("scroll", dismiss, { capture: true, passive: true });
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", dismiss, { capture: true });
      window.removeEventListener("resize", dismiss);
    };
  }, [preview]);

  const handlePreviewIntent = (task: Task, row: HTMLTableRowElement) => {
    if (dragging) return;
    if (previewIdRef.current === task.id) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      previewIdRef.current = task.id;
      setPreview({ task, anchorRect: row.getBoundingClientRect() });
    }, PREVIEW_OPEN_DELAY_MS);
  };

  const handlePreviewLeave = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (previewIdRef.current === null) return;
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      previewIdRef.current = null;
      setPreview(null);
    }, PREVIEW_CLOSE_DELAY_MS);
  };

  const handleDragStart = () => {
    setDragging(true);
    if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    previewIdRef.current = null;
    setPreview(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const group = groups.find((g) =>
      g.tasks.some((task) => task.id === active.id),
    );
    if (!group) return;
    const oldIndex = group.tasks.findIndex((task) => task.id === active.id);
    const newIndex = group.tasks.findIndex((task) => task.id === over.id);
    if (newIndex === -1) return;
    onReorder(arrayMove(group.tasks, oldIndex, newIndex));
  };

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(false)}
      >
        <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-tertiary">
            <th className="w-9 px-1 py-2 font-medium" aria-label="Reorder" />
            <th className="w-9 px-1 py-2 font-medium" aria-label="Done" />
            <th className="px-2 py-2 font-medium">Task</th>
            <th className="w-24 px-2 py-2 font-medium">Due</th>
            <th className="w-32 px-2 py-2 font-medium">Project</th>
            <th className="px-2 py-2 font-medium">Tags</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <SortableContext
              key={group.label}
              items={group.tasks.map((task) => task.id)}
              strategy={verticalListSortingStrategy}
            >
              <tr
                className={cn(
                  "border-b border-border bg-surface-elevated",
                  group.label === "Overdue" && "border-l-2 border-l-warning",
                )}
              >
                <td colSpan={6} className="px-2 py-1">
                  <h3 className="text-sm font-semibold text-text">
                    {group.label}{" "}
                    <span className="text-xs font-normal text-text-tertiary">
                      {group.tasks.length}{" "}
                      {group.tasks.length === 1 ? "task" : "tasks"}
                    </span>
                  </h3>
                </td>
              </tr>
              {group.tasks.map((task) => (
                <SortableTaskRow
                  key={task.id}
                  task={task}
                  projectName={projects.find((p) => p.id === task.project_id)?.name}
                  onToggleComplete={onToggleComplete}
                  onClick={onClick}
                  pending={pendingTaskIds?.has(task.id)}
                  onPreviewIntent={handlePreviewIntent}
                  onPreviewLeave={handlePreviewLeave}
                />
              ))}
            </SortableContext>
          ))}
        </tbody>
      </table>
      </DndContext>
      <TaskRowPreview preview={preview} projects={projects} goals={goals} />
    </div>
  );
}
