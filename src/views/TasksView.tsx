import { CheckSquare, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { type FilterStatus, TaskFilter } from "../components/tasks/TaskFilter";
import { TaskForm, type TaskFormData } from "../components/tasks/TaskForm";
import { TaskList } from "../components/tasks/TaskList";
import { mergeReorderedTaskGroup } from "../components/tasks/taskOrdering";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { InlineForm } from "../components/ui/InlineForm";
import { Notice } from "../components/ui/Notice";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as projectsRepo from "../db/repositories/projects";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";
import { formatLocalDateKey } from "../lib/dateTime";
import { getNextOccurrence, parseRecurrenceRule } from "../lib/recurrence";

interface TaskGroup {
  label: string;
  tasks: Task[];
}

export function TasksView({
  initialTaskId,
  onInitialTaskHandled,
}: {
  initialTaskId?: number | null;
  onInitialTaskHandled?: () => void;
} = {}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [goals, setGoals] = useState<{ id: number; title: string }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("active");
  const [filterProject, setFilterProject] = useState("");
  const [showTodayOnly, setShowTodayOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [taskPendingDelete, setTaskPendingDelete] = useState<number | null>(
    null,
  );
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<number>>(
    () => new Set(),
  );
  const completionTimersRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const timers = completionTimersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    let allTasks: Task[] = [];
    if (filterStatus === "completed") {
      allTasks = await tasksRepo.getCompletedTasks();
    } else if (showTodayOnly) {
      const todayTasks = await tasksRepo.getTodaysTasks();
      const overdue = await tasksRepo.getOverdueTasks();
      allTasks = [
        ...overdue,
        ...todayTasks.filter(
          (task) => !overdue.some((item) => item.id === task.id),
        ),
      ];
    } else {
      allTasks = await tasksRepo.getAllTasks();
      if (filterStatus === "active")
        allTasks = allTasks.filter((task) => task.completed === 0);
    }
    if (filterProject) {
      allTasks = allTasks.filter(
        (t) => t.project_id === Number.parseInt(filterProject),
      );
    }
    setTasks(allTasks);
    setProjects(await projectsRepo.getAllProjects());
    setGoals(await bigGoalsRepo.getAllBigGoals());
    setTagSuggestions(await tasksRepo.getAllTags());
    setLoading(false);
  }, [filterStatus, filterProject, showTodayOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handledInitialTaskIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      loading ||
      initialTaskId == null ||
      handledInitialTaskIdRef.current === initialTaskId
    )
      return;
    handledInitialTaskIdRef.current = initialTaskId;
    let cancelled = false;
    (async () => {
      try {
        const task = await tasksRepo.getTaskById(initialTaskId);
        if (task && !cancelled) {
          setEditingTask(task);
          setShowForm(true);
        }
      } catch (error) {
        console.error("Couldn't open task from search", error);
      }
      onInitialTaskHandled?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, initialTaskId, onInitialTaskHandled]);

  const handleFilterStatusChange = (nextStatus: FilterStatus) => {
    setFilterStatus(nextStatus);
    if (nextStatus === "completed") {
      setShowTodayOnly(false);
    }
  };

  const handleToggleComplete = async (id: number) => {
    const task = tasks.find((t) => t.id === id);
    if (!task || pendingTaskIds.has(id)) return;
    const completing = task.completed === 0;

    setActionError(null);
    setPendingTaskIds((current) => new Set(current).add(id));
    setTasks((current) =>
      current.map((t) =>
        t.id === id
          ? {
              ...t,
              completed: completing ? 1 : 0,
              completed_at: completing ? new Date().toISOString() : null,
            }
          : t,
      ),
    );

    try {
      if (completing) await tasksRepo.completeTask(id);
      else await tasksRepo.uncompleteTask(id);
      const timer = window.setTimeout(() => {
        setPendingTaskIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        completionTimersRef.current.delete(id);
        loadData();
      }, 220);
      completionTimersRef.current.set(id, timer);
    } catch (error) {
      setTasks((current) =>
        current.map((t) =>
          t.id === id
            ? { ...t, completed: task.completed, completed_at: task.completed_at }
            : t,
        ),
      );
      setPendingTaskIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setActionError(`Couldn't update "${task.title}". Try again.`);
      console.error("Task toggle failed:", error);
    }
  };

  const handleSave = async (data: TaskFormData) => {
    if (editingTask) {
      await tasksRepo.updateTask(editingTask.id, {
        title: data.title,
        notes: data.notes,
        due_date: data.due_date,
        due_time: data.due_time,
        project_id: data.project_id,
        goal_id: data.goal_id,
        reminder_at: data.reminder_at,
        recurrence_rule: data.recurrence_rule,
        tags: JSON.stringify(data.tags),
      });
    } else {
      await tasksRepo.createTask({
        title: data.title,
        notes: data.notes,
        due_date: data.due_date,
        due_time: data.due_time,
        project_id: data.project_id,
        goal_id: data.goal_id,
        reminder_at: data.reminder_at,
        recurrence_rule: data.recurrence_rule,
        tags: JSON.stringify(data.tags),
      });
    }
    setShowForm(false);
    setEditingTask(null);
    loadData();
  };

  const handleReorder = async (reorderedGroup: Task[]) => {
    const reorderedTasks = mergeReorderedTaskGroup(tasks, reorderedGroup);
    setTasks(reorderedTasks);
    setActionError(null);
    try {
      await tasksRepo.updateTaskOrder(reorderedTasks.map((task) => task.id));
    } catch (error) {
      setActionError("Task order couldn't be saved. Reload and try again.");
      console.error("Task reorder failed:", error);
      await loadData();
    }
  };

  const handleTaskClick = (task: Task) => {
    setEditingTask(task);
    setShowForm(true);
  };

  const handleDeleteTask = async (id: number) => {
    setDeleteBusy(true);
    try {
      await tasksRepo.deleteTask(id);
      setTaskPendingDelete(null);
      setShowForm(false);
      setEditingTask(null);
      await loadData();
    } catch (error) {
      setActionError("Task deletion failed. Please try again.");
      console.error("Task delete failed:", error);
    } finally {
      setDeleteBusy(false);
    }
  };

  // Group tasks
  const today = formatLocalDateKey();
  const groups: TaskGroup[] = [];
  if (filterStatus === "active" && !showTodayOnly) {
    const overdue = tasks.filter((t) => t.due_date && t.due_date < today);
    const todays = tasks.filter((t) => t.due_date === today);
    const upcoming = tasks.filter((t) => t.due_date && t.due_date > today);
    const someday = tasks.filter((t) => !t.due_date);
    if (overdue.length) groups.push({ label: "Overdue", tasks: overdue });
    if (todays.length) groups.push({ label: "Today", tasks: todays });
    if (upcoming.length) groups.push({ label: "Upcoming", tasks: upcoming });
    if (someday.length) groups.push({ label: "Someday", tasks: someday });
  } else if (filterStatus === "completed" && tasks.length > 0) {
    groups.push({ label: "Completed", tasks });
  } else if (tasks.length > 0) {
    groups.push({ label: "All tasks", tasks });
  }

  return (
    <PageContainer>
      <PageHeader
        title="Tasks"
        action={
          <Button
            onClick={() => {
              setEditingTask(null);
              setShowForm(true);
            }}
          >
            <Plus size={16} strokeWidth={1.5} /> New Task
          </Button>
        }
      />

      <TaskFilter
        status={filterStatus}
        onStatusChange={handleFilterStatusChange}
        projectId={filterProject}
        onProjectChange={setFilterProject}
        projects={projects}
        showTodayOnly={showTodayOnly}
        onToggleTodayOnly={setShowTodayOnly}
      />

      {showForm && (
        <InlineForm
          title={editingTask ? "Edit Task" : "New Task"}
          closeLabel="Close task form"
          onClose={() => {
            setShowForm(false);
            setEditingTask(null);
          }}
        >
          <TaskForm
            initialTask={editingTask}
            projects={projects}
            goals={goals}
            tagSuggestions={tagSuggestions}
            onSave={handleSave}
            onCancel={() => {
              setShowForm(false);
              setEditingTask(null);
            }}
            onDelete={
              editingTask
                ? () => setTaskPendingDelete(editingTask.id)
                : () => {}
            }
          />
        </InlineForm>
      )}

      {actionError && <Notice role="alert" className="motion-fade-in">{actionError}</Notice>}

      <ConfirmDialog
        open={taskPendingDelete !== null}
        title="Delete task"
        message="This permanently removes the task. This cannot be undone."
        confirmLabel="Delete task permanently"
        onConfirm={
          taskPendingDelete !== null
            ? () => {
                void handleDeleteTask(taskPendingDelete);
              }
            : () => {}
        }
        onCancel={() => {
          setTaskPendingDelete(null);
        }}
        busy={deleteBusy}
      />

      {loading && tasks.length === 0 && <SkeletonCard />}

      {!loading && tasks.length === 0 && !showForm && (
        <div key="empty">
          <EmptyState
            icon={CheckSquare}
            title={
              filterStatus === "completed"
                ? "Nothing completed yet"
                : "Your task list is clear"
            }
            description={
              filterStatus === "completed"
                ? "Tasks you complete will appear here."
                : "Start by adding a task. Break big goals into small, actionable steps."
            }
            actionLabel={filterStatus !== "completed" ? "New task" : undefined}
            onAction={
              filterStatus !== "completed"
                ? () => {
                    setEditingTask(null);
                    setShowForm(true);
                  }
                : undefined
            }
          />
        </div>
      )}

      <div key="data">
        {groups.map((group) => (
        <div
          key={group.label}
          className={group.label === "Overdue" ? "border-l-2 border-l-warning pl-3" : ""}
        >
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-text">{group.label}</h3>
            <span className="text-xs text-text-tertiary">
              {group.tasks.length} {group.tasks.length === 1 ? "task" : "tasks"}
            </span>
          </div>
          <Card>
            <TaskList
              tasks={group.tasks}
              onToggleComplete={handleToggleComplete}
              onClick={handleTaskClick}
              onReorder={handleReorder}
              pendingTaskIds={pendingTaskIds}
            />
          </Card>
        </div>
      ))}
      </div>
    </PageContainer>
  );
}
