import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TaskItem } from "./TaskItem";
import type { Task } from "../../db/types";

interface TaskListProps {
  tasks: Task[];
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  onReorder: (tasks: Task[]) => void;
}

function SortableTask({ task, onToggleComplete, onClick }: {
  task: Task; onToggleComplete: (id: number) => void; onClick: (t: Task) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      {...attributes}
      {...listeners}
    >
      <TaskItem task={task} onToggleComplete={onToggleComplete} onClick={onClick} />
    </div>
  );
}

export function TaskList({ tasks, onToggleComplete, onClick, onReorder }: TaskListProps) {
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = tasks.findIndex((t) => t.id === active.id);
      const newIndex = tasks.findIndex((t) => t.id === over.id);
      onReorder(arrayMove(tasks, oldIndex, newIndex));
    }
  };

  return (
    <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1">
          {tasks.map((task) => (
            <SortableTask key={task.id} task={task} onToggleComplete={onToggleComplete} onClick={onClick} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
