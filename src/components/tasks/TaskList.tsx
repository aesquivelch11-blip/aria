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
import { GripVertical } from "lucide-react";
import type { Task } from "../../db/types";
import { cn } from "../../lib/utils";
import { TaskItem } from "./TaskItem";

export interface TaskListProps {
  tasks: Task[];
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
  pendingTaskIds?: Set<number>;
}

function SortableTask({
  task,
  onToggleComplete,
  onClick,
  pending,
}: {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  pending?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: task.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item rounded-button",
        isDragging &&
          "relative z-10 bg-surface-elevated opacity-80 shadow-lift",
      )}
    >
      <TaskItem
        task={task}
        onToggleComplete={onToggleComplete}
        onClick={onClick}
        pending={pending}
        dragHandle={
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder task: ${task.title}`}
            className="mt-0.5 flex h-7 w-7 flex-shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text pressable active:cursor-grabbing"
          >
            <GripVertical aria-hidden="true" size={16} strokeWidth={1.5} />
          </button>
        }
      />
    </div>
  );
}

export function TaskList({
  tasks,
  onToggleComplete,
  onClick,
  onReorder,
  pendingTaskIds,
}: TaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = tasks.findIndex((task) => task.id === active.id);
      const newIndex = tasks.findIndex((task) => task.id === over.id);
      onReorder(arrayMove(tasks, oldIndex, newIndex));
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-1">
          {tasks.map((task) => (
            <SortableTask
              key={task.id}
              task={task}
              onToggleComplete={onToggleComplete}
              onClick={onClick}
              pending={pendingTaskIds?.has(task.id)}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
