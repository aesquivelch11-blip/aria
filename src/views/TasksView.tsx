import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { TaskList } from "../components/tasks/TaskList";
import { TaskForm, type TaskFormData } from "../components/tasks/TaskForm";
import { TaskFilter, type FilterStatus } from "../components/tasks/TaskFilter";
import { Plus, X, CheckSquare } from "lucide-react";
import { formatLocalDateKey } from "../lib/dateTime";
import { EmptyState } from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import type { Task } from "../db/types";
import * as tasksRepo from "../db/repositories/tasks";
import * as projectsRepo from "../db/repositories/projects";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import { parseRecurrenceRule, getNextOccurrence } from "../lib/recurrence";
import { mergeReorderedTaskGroup } from "../components/tasks/taskOrdering";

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
  const [taskPendingDelete, setTaskPendingDelete] = useState<number | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    let allTasks: Task[] = [];
    if (filterStatus === "completed") {
      allTasks = await tasksRepo.getCompletedTasks();
    } else if (showTodayOnly) {
      const todayTasks = await tasksRepo.getTodaysTasks();
      const overdue = await tasksRepo.getOverdueTasks();
      allTasks = [...overdue, ...todayTasks.filter((task) => !overdue.some((item) => item.id === task.id))];
    } else {
      allTasks = await tasksRepo.getAllTasks();
      if (filterStatus === "active") allTasks = allTasks.filter((task) => task.completed === 0);
    }
    if (filterProject) {
      allTasks = allTasks.filter(t => t.project_id === parseInt(filterProject));
    }
    setTasks(allTasks);
    setProjects(await projectsRepo.getAllProjects());
    setGoals(await bigGoalsRepo.getAllBigGoals());
    setTagSuggestions(await tasksRepo.getAllTags());
    setLoading(false);
  }, [filterStatus, filterProject, showTodayOnly]);

  useEffect(() => { loadData(); }, [loadData]);

  const handledInitialTaskIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      loading ||
      initialTaskId == null ||
      handledInitialTaskIdRef.current === initialTaskId
    ) return;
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
    return () => { cancelled = true; };
  }, [loading, initialTaskId, onInitialTaskHandled]);

  const handleFilterStatusChange = (nextStatus: FilterStatus) => {
    setFilterStatus(nextStatus);
    if (nextStatus === "completed") {
      setShowTodayOnly(false);
    }
  };

  const handleToggleComplete = async (id: number) => {
    const task = tasks.find(t => t.id === id);
    if (task && task.completed === 0) {
      await tasksRepo.completeTask(id);
      const rule = parseRecurrenceRule(task.recurrence_rule);
      if (rule && task.due_date) {
        const nextDate = getNextOccurrence(rule, task.due_date);
        if (nextDate) {
          await tasksRepo.createNextOccurrence(task, nextDate);
        }
      }
    } else {
      await tasksRepo.uncompleteTask(id);
    }
    loadData();
  };

  const handleSave = async (data: TaskFormData) => {
    if (editingTask) {
      await tasksRepo.updateTask(editingTask.id, {
        title: data.title, notes: data.notes, due_date: data.due_date,
        due_time: data.due_time, project_id: data.project_id, goal_id: data.goal_id,
        reminder_at: data.reminder_at, recurrence_rule: data.recurrence_rule,
        tags: JSON.stringify(data.tags), reminder_sent: 0,
      });
    } else {
      await tasksRepo.createTask({
        title: data.title, notes: data.notes, due_date: data.due_date,
        due_time: data.due_time, project_id: data.project_id, goal_id: data.goal_id,
        reminder_at: data.reminder_at, recurrence_rule: data.recurrence_rule,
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
    const overdue = tasks.filter(t => t.due_date && t.due_date < today);
    const todays = tasks.filter(t => t.due_date === today);
    const upcoming = tasks.filter(t => t.due_date && t.due_date > today);
    const someday = tasks.filter(t => !t.due_date);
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
          <Button onClick={() => { setEditingTask(null); setShowForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Task
          </Button>
        }
      />

      <TaskFilter
        status={filterStatus} onStatusChange={handleFilterStatusChange}
        projectId={filterProject} onProjectChange={setFilterProject}
        projects={projects}
        showTodayOnly={showTodayOnly} onToggleTodayOnly={setShowTodayOnly}
      />

      {showForm && (
        <Card variant="elevated" className="motion-inline-form-enter">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-text">{editingTask ? "Edit Task" : "New Task"}</h3>
            <IconButton label="Close task form" onClick={() => { setShowForm(false); setEditingTask(null); }} icon={<X size={18} />} />
          </div>
          <TaskForm
            initialTask={editingTask}
            projects={projects}
            goals={goals}
            tagSuggestions={tagSuggestions}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditingTask(null); }}
            onDelete={editingTask ? () => setTaskPendingDelete(editingTask.id) : () => {}}
          />
        </Card>
      )}

      {actionError && (
        <div role="alert" className="rounded-card border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {actionError}
        </div>
      )}

      <ConfirmDialog
        open={taskPendingDelete !== null}
        title="Delete task"
        message="This permanently removes the task. This cannot be undone."
        confirmLabel="Delete task permanently"
        onConfirm={taskPendingDelete !== null ? () => { void handleDeleteTask(taskPendingDelete); } : () => {}}
        onCancel={() => { setTaskPendingDelete(null); }}
        busy={deleteBusy}
      />

      {loading && tasks.length === 0 && (
        <SkeletonCard />
      )}

      {!loading && tasks.length === 0 && !showForm && (
        <EmptyState
          icon={CheckSquare}
          title={filterStatus === "completed" ? "Nothing completed yet" : "Your task list is clear"}
          description={filterStatus === "completed" ? "Tasks you complete will appear here." : "Start by adding a task. Break big goals into small, actionable steps."}
          actionLabel={filterStatus !== "completed" ? "New task" : undefined}
          onAction={filterStatus !== "completed" ? () => { setEditingTask(null); setShowForm(true); } : undefined}
        />
      )}

      {groups.map((group) => (
        <div key={group.label}>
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
            />
          </Card>
        </div>
      ))}
    </PageContainer>
  );
}
