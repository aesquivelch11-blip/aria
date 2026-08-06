import { fireEvent, render, screen } from "@testing-library/react";
import type { Active, DndContextProps, DragEndEvent, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../db/types";
import { KanbanBoard, resolveKanbanStatus } from "./KanbanBoard";

let capturedOnDragEnd: ((event: DragEndEvent) => void) | null = null;
let capturedDndProps: DndContextProps | null = null;

function requireDndProps(): DndContextProps {
  if (!capturedDndProps) throw new Error("DndContext props not captured");
  return capturedDndProps;
}

// Only `id` matters to these tests; DndContext is fully mocked so the rest
// of the real Active/Over shape (rect, data, disabled) is never read.
function activeStub(id: number): Active {
  return { id } as Active;
}
function overStub(id: string): Over {
  return { id } as Over;
}
vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  useDroppable: vi.fn(() => ({ setNodeRef: vi.fn(), isOver: false })),
  useSensor: vi.fn((sensor: unknown, options: unknown) => ({
    sensor,
    options,
  })),
  useSensors: vi.fn((...sensors: unknown[]) => sensors),
  PointerSensor: vi.fn(),
  KeyboardSensor: vi.fn(),
  DndContext: (props: DndContextProps) => {
    capturedDndProps = props;
    capturedOnDragEnd = props.onDragEnd ?? null;
    return <>{props.children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", () => ({
  SortableContext: ({ children }: { children: ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  })),
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
}));
vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: vi.fn(() => "") } },
}));

const sampleTasks: Task[] = [
  {
    id: 1,
    title: "Task A",
    kanban_status: "todo",
    completed: 0 as const,
    project_id: null,
    goal_id: null,
    sort_order: 1,
    due_date: null,
    due_time: null,
    notes: "",
    tags: "",
    reminder_at: null,
    recurrence_rule: null,
    reminder_sent: 0 as const,
    created_at: "2026-01-01T00:00:00Z",
    completed_at: null,
    recurrence_source_task_id: null,
  },
  {
    id: 2,
    title: "Task B",
    kanban_status: "in_progress",
    completed: 0 as const,
    project_id: null,
    goal_id: null,
    sort_order: 2,
    due_date: null,
    due_time: null,
    notes: "",
    tags: "",
    reminder_at: null,
    recurrence_rule: null,
    reminder_sent: 0 as const,
    created_at: "2026-01-01T00:00:00Z",
    completed_at: null,
    recurrence_source_task_id: null,
  },
  {
    id: 3,
    title: "Task C",
    kanban_status: "done",
    completed: 1 as const,
    project_id: null,
    goal_id: null,
    sort_order: 3,
    due_date: null,
    due_time: null,
    notes: "",
    tags: "",
    reminder_at: null,
    recurrence_rule: null,
    reminder_sent: 0 as const,
    created_at: "2026-01-01T00:00:00Z",
    completed_at: "2026-01-01T00:00:00Z",
    recurrence_source_task_id: null,
  },
];

describe("resolveKanbanStatus", () => {
  it("returns the column id when overId is a column", () => {
    expect(resolveKanbanStatus("in_progress", sampleTasks)).toBe("in_progress");
  });

  it("returns the task's kanban_status when overId is a task ID", () => {
    expect(resolveKanbanStatus(1, sampleTasks)).toBe("todo");
    expect(resolveKanbanStatus(2, sampleTasks)).toBe("in_progress");
    expect(resolveKanbanStatus(3, sampleTasks)).toBe("done");
  });

  it("returns null when overId is null", () => {
    expect(resolveKanbanStatus(null, sampleTasks)).toBeNull();
  });

  it("returns null for an unknown ID", () => {
    expect(resolveKanbanStatus(999, sampleTasks)).toBeNull();
  });
});

describe("KanbanBoard", () => {
  beforeEach(() => {
    capturedOnDragEnd = null;
    capturedDndProps = null;
  });

  it("uses a local horizontal scroller with a documented minimum width", () => {
    render(
      <KanbanBoard tasks={[]} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );

    const region = screen.getByRole("region", { name: "Kanban board" });
    expect(region).toHaveClass("overflow-x-auto");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(region.firstElementChild).toHaveClass(
      "min-w-[720px]",
      "grid-cols-3",
    );
  });

  it("renders one DndContext", () => {
    render(
      <KanbanBoard tasks={[]} onMoveTask={vi.fn()} onTaskClick={vi.fn()} />,
    );
    expect(
      screen.getByRole("region", { name: "Kanban board" }),
    ).toBeInTheDocument();
    expect(capturedOnDragEnd).not.toBeNull();
  });

  it("calls onMoveTask when a task is dragged over a column", () => {
    const onMoveTask = vi.fn();
    render(
      <KanbanBoard
        tasks={sampleTasks}
        onMoveTask={onMoveTask}
        onTaskClick={vi.fn()}
      />,
    );

    capturedOnDragEnd?.({
      active: activeStub(1),
      over: overStub("done"),
    } as DragEndEvent);
    expect(onMoveTask).toHaveBeenCalledWith(1, "done");
  });

  it("applies the tokenized sortable motion class to cards, with no inline transition", () => {
    render(
      <KanbanBoard
        tasks={sampleTasks}
        onMoveTask={vi.fn()}
        onTaskClick={vi.fn()}
      />,
    );
    const card = screen.getByText("Task A").closest(".motion-sortable-item");
    expect(card).toBeInTheDocument();
    expect(card?.getAttribute("style") ?? "").not.toContain("transition");
  });

  it("guards drags with a 6px pointer activation distance and a keyboard sensor", () => {
    render(
      <KanbanBoard
        tasks={sampleTasks}
        onMoveTask={vi.fn()}
        onTaskClick={vi.fn()}
      />,
    );
    const dndProps = requireDndProps();
    expect(dndProps.sensors).toHaveLength(2);
    expect(dndProps.sensors?.[0]?.options).toEqual({
      activationConstraint: { distance: 6 },
    });
  });

  it("keeps the drag handle separate from the clickable card body", () => {
    const onTaskClick = vi.fn();
    render(
      <KanbanBoard
        tasks={sampleTasks}
        onMoveTask={vi.fn()}
        onTaskClick={onTaskClick}
      />,
    );

    const handle = screen.getByRole("button", {
      name: "Reorder task: Task A",
    });
    const body = screen.getByRole("button", { name: "Open task: Task A" });
    expect(handle).not.toBe(body);

    fireEvent.click(body);
    expect(onTaskClick).toHaveBeenCalledWith(sampleTasks[0]);
  });

  it("announces drag state with task and column names", () => {
    render(
      <KanbanBoard
        tasks={sampleTasks}
        onMoveTask={vi.fn()}
        onTaskClick={vi.fn()}
      />,
    );
    const a = requireDndProps().accessibility?.announcements;
    if (!a) throw new Error("announcements not captured");
    expect(a.onDragStart({ active: activeStub(1) })).toBe("Picked up Task A.");
    expect(a.onDragOver({ active: activeStub(1), over: overStub("done") })).toBe(
      "Task A is over Done.",
    );
    expect(a.onDragEnd({ active: activeStub(1), over: overStub("done") })).toBe(
      "Task A was dropped in Done.",
    );
    expect(a.onDragEnd({ active: activeStub(1), over: null })).toBe(
      "Task A was dropped.",
    );
    expect(a.onDragCancel({ active: activeStub(1), over: null })).toBe(
      "Dragging Task A was cancelled.",
    );
  });
});
