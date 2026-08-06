import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, GripVertical } from "lucide-react";
import type { Task } from "../../db/types";
import { cn } from "../../lib/utils";

const COLUMNS = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "done", label: "Done" },
] as const;

type ColumnId = (typeof COLUMNS)[number]["id"];

interface KanbanBoardProps {
  tasks: Task[];
  onMoveTask: (taskId: number, newStatus: string) => void;
  onTaskClick: (task: Task) => void;
}

function KanbanCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item flex items-start gap-1 rounded-button border border-border bg-surface-elevated p-3 hover:border-accent",
        isDragging && "relative z-10 opacity-80 shadow-lift",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Reorder task: ${task.title}`}
        className="-m-1 flex h-6 w-6 flex-shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={onClick}
        aria-label={`Open task: ${task.title}`}
        className="min-w-0 flex-1 text-left"
      >
        <p className="text-sm text-text">{task.title}</p>
        {task.due_date && (
          <div className="mt-1 flex items-center gap-1 text-xs text-text-tertiary">
            <Calendar size={10} strokeWidth={1.5} />
            {task.due_date}
          </div>
        )}
      </button>
    </div>
  );
}

function KanbanColumn({
  column,
  tasks,
  onTaskClick,
}: {
  column: (typeof COLUMNS)[number];
  tasks: Task[];
  onTaskClick: (task: Task) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <div
      ref={setNodeRef}
      data-over={isOver || undefined}
      className={cn(
        "min-h-[200px] rounded-card border border-border bg-surface p-3 transition-colors duration-[var(--motion-duration-base)]",
        isOver && "border-accent-border-hover bg-accent-surface-subtle",
      )}
    >
      <h4 className="mb-3 text-xs font-medium uppercase tracking-wide text-text-tertiary">
        {column.label}{" "}
        <span className="text-text-disabled">({tasks.length})</span>
      </h4>
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2">
          {tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              onClick={() => onTaskClick(task)}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

export function resolveKanbanStatus(
  overId: string | number | null,
  tasks: Task[],
): ColumnId | null {
  if (overId === null) return null;
  if (overId === "todo" || overId === "in_progress" || overId === "done") {
    return overId;
  }
  const task = tasks.find((t) => t.id === Number(overId));
  if (
    task &&
    (task.kanban_status === "todo" ||
      task.kanban_status === "in_progress" ||
      task.kanban_status === "done")
  ) {
    return task.kanban_status as ColumnId;
  }
  return null;
}

export function KanbanBoard({
  tasks,
  onMoveTask,
  onTaskClick,
}: KanbanBoardProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const taskTitle = (id: number | string) =>
    tasks.find((t) => t.id === Number(id))?.title ?? "task";
  const columnLabelFor = (overId: number | string) => {
    const status = resolveKanbanStatus(overId, tasks);
    return COLUMNS.find((c) => c.id === status)?.label ?? null;
  };
  const announcements: Announcements = {
    onDragStart({ active }) {
      return `Picked up ${taskTitle(active.id)}.`;
    },
    onDragOver({ active, over }) {
      const label = over ? columnLabelFor(over.id) : null;
      return label
        ? `${taskTitle(active.id)} is over ${label}.`
        : `${taskTitle(active.id)} is not over a column.`;
    },
    onDragEnd({ active, over }) {
      const label = over ? columnLabelFor(over.id) : null;
      return label
        ? `${taskTitle(active.id)} was dropped in ${label}.`
        : `${taskTitle(active.id)} was dropped.`;
    },
    onDragCancel({ active }) {
      return `Dragging ${taskTitle(active.id)} was cancelled.`;
    },
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const task = tasks.find((t) => t.id === Number(active.id));
    if (!task) return;
    const destination = resolveKanbanStatus(over.id, tasks);
    if (!destination || destination === task.kanban_status) return;
    onMoveTask(Number(active.id), destination);
  };

  return (
    <section
      aria-label="Kanban board"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region needs to stay keyboard-focusable so arrow/page keys can scroll it (WCAG SCR29).
      tabIndex={0}
      className="overflow-x-auto pb-2"
    >
      {/* Keep three usable drag targets at Aria's 800px Tauri minimum. This board intentionally scrolls instead of compressing below 720px. */}
      <DndContext
        sensors={sensors}
        accessibility={{ announcements }}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <div className="grid min-w-[720px] grid-cols-3 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.kanban_status === col.id);
            return (
              <KanbanColumn
                key={col.id}
                column={col}
                tasks={colTasks}
                onTaskClick={onTaskClick}
              />
            );
          })}
        </div>
      </DndContext>
    </section>
  );
}
