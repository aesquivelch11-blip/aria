import {
  ArrowLeft,
  Columns3,
  List,
  ListTodo,
  Pencil,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as notesRepo from "../../db/repositories/notes";
import * as tasksRepo from "../../db/repositories/tasks";
import type { Note, Project, Task } from "../../db/types";
import { cn } from "../../lib/utils";
import { PageContainer, PageHeader } from "../layout/PageContainer";
import { TaskForm, type TaskFormData } from "../tasks/TaskForm";
import { TaskList } from "../tasks/TaskList";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Notice } from "../ui/Notice";
import { KanbanBoard } from "./KanbanBoard";

interface ProjectDetailProps {
  project: Project;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenNote: (noteId: number) => void;
  goals: { id: number; title: string }[];
  tagSuggestions: string[];
}

export function ProjectDetail({
  project,
  onBack,
  onEdit,
  onDelete,
  onOpenNote,
  goals,
  tagSuggestions,
}: ProjectDetailProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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

  const loadTasks = async () => {
    try {
      setLoadError(null);
      setTasks(await tasksRepo.getTasksByProject(project.id));
    } catch {
      setLoadError("Couldn't load this project's tasks.");
    }
  };

  const loadNotes = async () => {
    try {
      setNotes(await notesRepo.getNotesByProject(project.id));
    } catch {
      /* notes are optional */
    }
  };

  useEffect(() => {
    loadTasks();
    loadNotes();
  }, [project.id]);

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
        loadTasks();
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

  const handleMoveTask = async (taskId: number, newStatus: string) => {
    if (newStatus === "done")
      await tasksRepo.completeTask(taskId, { kanbanStatus: "done" });
    else {
      await tasksRepo.updateKanbanStatus(taskId, newStatus);
      await tasksRepo.uncompleteTask(taskId);
    }
    loadTasks();
  };

  const handleSaveTask = async (data: TaskFormData) => {
    if (editingTask) {
      await tasksRepo.updateTask(editingTask.id, {
        title: data.title,
        notes: data.notes,
        due_date: data.due_date,
        due_time: data.due_time,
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
        project_id: project.id,
        goal_id: data.goal_id,
        reminder_at: data.reminder_at,
        recurrence_rule: data.recurrence_rule,
        tags: JSON.stringify(data.tags),
      });
    }
    setShowForm(false);
    setEditingTask(null);
    loadTasks();
  };

  const handleReorder = async (reordered: Task[]) => {
    setTasks(reordered);
    setActionError(null);
    try {
      await tasksRepo.updateTaskOrder(reordered.map((t) => t.id));
    } catch (error) {
      setActionError("Task order couldn't be saved. Reload and try again.");
      console.error("Task reorder failed:", error);
      await loadTasks();
    }
  };

  const handleDeleteTask = async (id: number) => {
    setDeleteBusy(true);
    try {
      await tasksRepo.deleteTask(id);
      setTaskPendingDelete(null);
      setShowForm(false);
      setEditingTask(null);
      await loadTasks();
    } catch (error) {
      setActionError("Task deletion failed. Please try again.");
      console.error("Task delete failed:", error);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <PageContainer width="roomy">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-sm text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:text-text"
      >
        <ArrowLeft size={16} strokeWidth={1.5} /> Back
      </button>

      <PageHeader
        title={project.name}
        description={project.description || undefined}
        action={
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={16} strokeWidth={1.5} /> Edit project
            </Button>
            <div className="flex gap-1 rounded-button bg-surface p-1">
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "rounded-button p-1.5 transition-colors",
                  viewMode === "list"
                    ? "bg-accent text-accent-foreground"
                    : "text-text-secondary hover:text-text",
                )}
              >
                <List size={16} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                aria-label="Kanban view"
                aria-pressed={viewMode === "kanban"}
                onClick={() => setViewMode("kanban")}
                className={cn(
                  "rounded-button p-1.5 transition-colors",
                  viewMode === "kanban"
                    ? "bg-accent text-accent-foreground"
                    : "text-text-secondary hover:text-text",
                )}
              >
                <Columns3 size={16} strokeWidth={1.5} />
              </button>
            </div>
            <span aria-hidden="true" className="h-5 w-px bg-border" />
            <Button variant="ghost" onClick={onDelete} className="text-danger">
              <Trash2 size={16} strokeWidth={1.5} /> Delete project
            </Button>
          </div>
        }
      />

      <Button
        onClick={() => {
          setEditingTask(null);
          setShowForm(true);
        }}
      >
        Add Task to Project
      </Button>

      {showForm && (
        <Card variant="elevated" className="motion-inline-form-enter">
          <TaskForm
            initialTask={editingTask}
            projects={[{ id: project.id, name: project.name }]}
            goals={goals}
            tagSuggestions={tagSuggestions}
            onSave={handleSaveTask}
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
        </Card>
      )}

      {loadError ? (
        <LoadErrorNotice message={loadError} onRetry={() => void loadTasks()} />
      ) : tasks.length === 0 && !showForm ? (
        <EmptyState
          icon={ListTodo}
          title="No tasks yet"
          description="Add the first task to start shaping this project."
        />
      ) : (
        <div className="motion-fade-in" key={viewMode}>
          {viewMode === "list" ? (
            <Card>
              <TaskList
                tasks={tasks}
                onToggleComplete={handleToggleComplete}
                onClick={(t) => {
                  setEditingTask(t);
                  setShowForm(true);
                }}
                onReorder={handleReorder}
                pendingTaskIds={pendingTaskIds}
              />
            </Card>
          ) : (
            <KanbanBoard
              tasks={tasks}
              onMoveTask={handleMoveTask}
              onTaskClick={(t) => {
                setEditingTask(t);
                setShowForm(true);
              }}
            />
          )}
        </div>
      )}

      {notes.length > 0 && (
        <section aria-label="Linked Notes" className="motion-fade-in">
          <h3 className="mb-3 text-lg font-semibold text-text">Linked Notes</h3>
          <div className="space-y-2">
            {notes.map((note) => (
              <Card
                key={note.id}
                variant="panel"
                padding="compact"
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text">
                    {note.title}
                  </p>
                  <p className="truncate text-xs text-text-tertiary">
                    {note.content_markdown}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  aria-label={`Open note ${note.title}`}
                  onClick={() => onOpenNote(note.id)}
                >
                  <StickyNote size={14} strokeWidth={1.5} />
                </Button>
              </Card>
            ))}
          </div>
        </section>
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
    </PageContainer>
  );
}
