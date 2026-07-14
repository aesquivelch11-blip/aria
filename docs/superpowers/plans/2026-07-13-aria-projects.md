# Aria Projects — CRUD, List & Kanban Views — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full Projects feature — project cards grid, project form, project detail view with list/Kanban toggle, and drag-and-drop Kanban board.

**Architecture:** React components in `src/components/projects/` and `src/views/ProjectsView.tsx`. Reuses TaskItem from Plan 3 and @dnd-kit from Plan 3. Projects repository from Plan 2.

**Tech Stack:** React 18, @dnd-kit/core, @dnd-kit/sortable, lucide-react

---

## Prerequisites
- Plans 1-3 complete (foundation, DB schema, Tasks feature with @dnd-kit installed)

---

## File Structure
```
src/components/projects/
  ProjectForm.tsx, ProjectCard.tsx, ProjectDetail.tsx, KanbanBoard.tsx
src/views/ProjectsView.tsx (replace stub)
```

---

### Task 1: Create ProjectForm

**Files:** Create `src/components/projects/ProjectForm.tsx`

- [ ] **Step 1: Create src/components/projects/ProjectForm.tsx**

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";
import type { Project } from "../../db/types";

export interface ProjectFormData {
  name: string;
  description: string;
  goal_id: number | null;
}

interface ProjectFormProps {
  initial?: Project | null;
  goals: { id: number; title: string }[];
  onSave: (data: ProjectFormData) => void;
  onCancel: () => void;
}

export function ProjectForm({ initial, goals, onSave, onCancel }: ProjectFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goalId, setGoalId] = useState(initial?.goal_id?.toString() ?? "");

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({ name: name.trim(), description, goal_id: goalId ? parseInt(goalId) : null });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className={labelClass}>Name</label>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus
          placeholder="Project name" className={inputClass}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) handleSave(); }} />
      </div>
      <div>
        <label className={labelClass}>Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this project about?" rows={3} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Linked Goal</label>
        <select value={goalId} onChange={(e) => setGoalId(e.target.value)} className={inputClass}>
          <option value="">None</option>
          {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleSave} disabled={!name.trim()}>Save</Button>
      </div>
    </div>
  );
}
```

---

### Task 2: Create ProjectCard

**Files:** Create `src/components/projects/ProjectCard.tsx`

- [ ] **Step 1: Create src/components/projects/ProjectCard.tsx**

```tsx
import { FolderKanban } from "lucide-react";
import type { Project } from "../../db/types";

interface ProjectCardProps {
  project: Project & { task_count?: number };
  goalTitle?: string;
  onClick: () => void;
}

export function ProjectCard({ project, goalTitle, onClick }: ProjectCardProps) {
  return (
    <button
      onClick={onClick}
      className="group w-full rounded-card border border-border bg-surface p-5 text-left shadow-sm transition-all duration-200 hover:shadow-lg hover:bg-surface-elevated"
    >
      <div className="mb-2 flex items-center gap-2">
        <FolderKanban size={18} strokeWidth={1.5} className="text-accent" />
        <h3 className="font-serif text-lg text-text group-hover:text-accent transition-colors">
          {project.name}
        </h3>
      </div>
      {project.description && (
        <p className="mb-3 text-sm text-text-secondary line-clamp-2">{project.description}</p>
      )}
      <div className="flex items-center gap-3 text-xs text-text-tertiary">
        <span>{project.task_count ?? 0} {(project.task_count ?? 0) === 1 ? "task" : "tasks"}</span>
        {goalTitle && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">{goalTitle}</span>}
      </div>
    </button>
  );
}
```

---

### Task 3: Create KanbanBoard

**Files:** Create `src/components/projects/KanbanBoard.tsx`

- [ ] **Step 1: Create src/components/projects/KanbanBoard.tsx**

```tsx
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "../../lib/utils";
import { Calendar } from "lucide-react";
import type { Task } from "../../db/types";

const COLUMNS = [
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "done", label: "Done" },
];

interface KanbanBoardProps {
  tasks: Task[];
  onMoveTask: (taskId: number, newStatus: string) => void;
  onTaskClick: (task: Task) => void;
}

function KanbanCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      {...attributes} {...listeners}
      onClick={onClick}
      className="glass cursor-pointer rounded-button border border-border p-3 transition-all duration-200 hover:border-accent"
    >
      <p className="text-sm text-text">{task.title}</p>
      {task.due_date && (
        <div className="mt-1 flex items-center gap-1 text-xs text-text-tertiary">
          <Calendar size={10} strokeWidth={1.5} />
          {task.due_date}
        </div>
      )}
    </div>
  );
}

export function KanbanBoard({ tasks, onMoveTask, onTaskClick }: KanbanBoardProps) {
  const handleDragEnd = (event: DragEndEvent, columnId: string) => {
    const { active } = event;
    if (active.id) {
      onMoveTask(active.id as number, columnId);
    }
  };

  return (
    <div className="grid grid-cols-3 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter(t => t.kanban_status === col.id);
        return (
          <div key={col.id} className="glass rounded-card border border-border p-3 min-h-[200px]">
            <h4 className="mb-3 text-xs font-medium uppercase tracking-wide text-text-tertiary">
              {col.label} <span className="text-text-tertiary/50">({colTasks.length})</span>
            </h4>
            <DndContext collisionDetection={closestCenter} onDragEnd={(e) => handleDragEnd(e, col.id)}>
              <SortableContext items={colTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2">
                  {colTasks.map((task) => (
                    <KanbanCard key={task.id} task={task} onClick={() => onTaskClick(task)} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        );
      })}
    </div>
  );
}
```

---

### Task 4: Create ProjectDetail

**Files:** Create `src/components/projects/ProjectDetail.tsx`

- [ ] **Step 1: Create src/components/projects/ProjectDetail.tsx`

```tsx
import { useState, useEffect } from "react";
import { ArrowLeft, List, Columns3 } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { TaskList } from "../tasks/TaskList";
import { KanbanBoard } from "./KanbanBoard";
import { TaskForm, type TaskFormData } from "../tasks/TaskForm";
import { cn } from "../../lib/utils";
import type { Project, Task } from "../../db/types";
import * as tasksRepo from "../../db/repositories/tasks";
import * as bigGoalsRepo from "../../db/repositories/big_goals";

interface ProjectDetailProps {
  project: Project;
  onBack: () => void;
  goals: { id: number; title: string }[];
  tagSuggestions: string[];
}

export function ProjectDetail({ project, onBack, goals, tagSuggestions }: ProjectDetailProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const loadTasks = async () => {
    setTasks(await tasksRepo.getTasksByProject(project.id));
  };

  useEffect(() => { loadTasks(); }, [project.id]);

  const handleToggleComplete = async (id: number) => {
    const task = tasks.find(t => t.id === id);
    if (task?.completed === 0) {
      await tasksRepo.completeTask(id);
    } else {
      await tasksRepo.uncompleteTask(id);
    }
    loadTasks();
  };

  const handleMoveTask = async (taskId: number, newStatus: string) => {
    await tasksRepo.updateKanbanStatus(taskId, newStatus);
    if (newStatus === "done") await tasksRepo.completeTask(taskId);
    else await tasksRepo.uncompleteTask(taskId);
    loadTasks();
  };

  const handleSaveTask = async (data: TaskFormData) => {
    if (editingTask) {
      await tasksRepo.updateTask(editingTask.id, {
        title: data.title, notes: data.notes, due_date: data.due_date,
        due_time: data.due_time, goal_id: data.goal_id, reminder_at: data.reminder_at,
        recurrence_rule: data.recurrence_rule, tags: JSON.stringify(data.tags), reminder_sent: 0,
      });
    } else {
      await tasksRepo.createTask({
        title: data.title, notes: data.notes, due_date: data.due_date,
        due_time: data.due_time, project_id: project.id, goal_id: data.goal_id,
        reminder_at: data.reminder_at, recurrence_rule: data.recurrence_rule,
        tags: JSON.stringify(data.tags),
      });
    }
    setShowForm(false);
    setEditingTask(null);
    loadTasks();
  };

  const handleReorder = async (reordered: Task[]) => {
    setTasks(reordered);
    for (let i = 0; i < reordered.length; i++) {
      await tasksRepo.updateSortOrder(reordered[i].id, i);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-text-secondary hover:text-text">
          <ArrowLeft size={16} strokeWidth={1.5} /> Back
        </button>
        <div className="flex gap-1 rounded-button bg-surface p-1">
          <button onClick={() => setViewMode("list")}
            className={cn("rounded-button p-1.5 transition-colors", viewMode === "list" ? "bg-accent text-white" : "text-text-secondary hover:text-text")}>
            <List size={16} strokeWidth={1.5} />
          </button>
          <button onClick={() => setViewMode("kanban")}
            className={cn("rounded-button p-1.5 transition-colors", viewMode === "kanban" ? "bg-accent text-white" : "text-text-secondary hover:text-text")}>
            <Columns3 size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div>
        <h2 className="font-serif text-2xl text-text">{project.name}</h2>
        {project.description && <p className="mt-1 text-sm text-text-secondary">{project.description}</p>}
      </div>

      <Button onClick={() => { setEditingTask(null); setShowForm(true); }}>Add Task to Project</Button>

      {showForm && (
        <Card elevated>
          <TaskForm
            initialTask={editingTask}
            projects={[{ id: project.id, name: project.name }]}
            goals={goals}
            tagSuggestions={tagSuggestions}
            onSave={handleSaveTask}
            onCancel={() => { setShowForm(false); setEditingTask(null); }}
          />
        </Card>
      )}

      {tasks.length === 0 && !showForm ? (
        <p className="py-12 text-center text-text-tertiary">No tasks in this project yet.</p>
      ) : viewMode === "list" ? (
        <Card>
          <TaskList
            tasks={tasks}
            onToggleComplete={handleToggleComplete}
            onClick={(t) => { setEditingTask(t); setShowForm(true); }}
            onReorder={handleReorder}
          />
        </Card>
      ) : (
        <KanbanBoard
          tasks={tasks}
          onMoveTask={handleMoveTask}
          onTaskClick={(t) => { setEditingTask(t); setShowForm(true); }}
        />
      )}
    </div>
  );
}
```

---

### Task 5: Create ProjectsView (replace stub)

**Files:** Modify `src/views/ProjectsView.tsx`

- [ ] **Step 1: Replace src/views/ProjectsView.tsx`

```tsx
import { useState, useEffect, useCallback } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { ProjectForm, type ProjectFormData } from "../components/projects/ProjectForm";
import { ProjectCard } from "../components/projects/ProjectCard";
import { ProjectDetail } from "../components/projects/ProjectDetail";
import { Plus, X } from "lucide-react";
import type { Project } from "../db/types";
import * as projectsRepo from "../db/repositories/projects";
import * as bigGoalsRepo from "../db/repositories/big_goals";

export function ProjectsView() {
  const [projects, setProjects] = useState<(Project & { task_count: number })[]>([]);
  const [goals, setGoals] = useState<{ id: number; title: string }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const loadData = useCallback(async () => {
    setProjects(await projectsRepo.getProjectsWithTaskCount());
    setGoals(await bigGoalsRepo.getAllBigGoals());
    const { getAllTags } = await import("../db/repositories/tasks");
    setTagSuggestions(await getAllTags());
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSave = async (data: ProjectFormData) => {
    if (editingProject) {
      await projectsRepo.updateProject(editingProject.id, data);
    } else {
      await projectsRepo.createProject(data);
    }
    setShowForm(false);
    setEditingProject(null);
    loadData();
  };

  if (selectedProject) {
    return (
      <ProjectDetail
        project={selectedProject}
        goals={goals}
        tagSuggestions={tagSuggestions}
        onBack={() => { setSelectedProject(null); loadData(); }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Projects</h2>
        <Button onClick={() => { setEditingProject(null); setShowForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Project
        </Button>
      </div>

      {showForm && (
        <Card elevated>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-serif text-lg text-text">{editingProject ? "Edit Project" : "New Project"}</h3>
            <button onClick={() => { setShowForm(false); setEditingProject(null); }} className="text-text-tertiary hover:text-text">
              <X size={18} />
            </button>
          </div>
          <ProjectForm
            initial={editingProject}
            goals={goals}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditingProject(null); }}
          />
        </Card>
      )}

      {projects.length === 0 && !showForm && (
        <p className="py-12 text-center text-text-tertiary">No projects yet. Group related tasks toward a bigger outcome.</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => {
          const goal = goals.find(g => g.id === p.goal_id);
          return (
            <ProjectCard
              key={p.id}
              project={p}
              goalTitle={goal?.title}
              onClick={() => setSelectedProject(p)}
            />
          );
        })}
      </div>
    </div>
  );
}
```

---

### Task 6: Verify and commit

- [ ] **Step 1: Run tauri dev and test**

Run: `npm run tauri dev`
Expected: Projects view shows grid of project cards. Create a project → card appears. Click a project → detail view with List/Kanban toggle. Add tasks to project. Switch to Kanban → drag tasks between columns. Dragging to Done completes the task.

- [ ] **Step 2: Commit**

```bash
git add -A
git commit -m "feat: projects — CRUD, project cards, detail view, Kanban board"
```

---

## Self-Review

**Spec coverage:**
- ✅ Projects grid of cards (name, description, task count, goal link badge)
- ✅ New Project button + form (name, description, goal link)
- ✅ Click project → detail view
- ✅ List / Kanban view toggle in detail
- ✅ Kanban: To Do / In Progress / Done columns, drag between them
- ✅ Dragging to Done auto-completes task
- ✅ Glassmorphism column backgrounds
- ✅ "Add Task to Project" button
- ✅ Empty states
- ✅ Calm aesthetic, 200ms transitions, gentle hover elevation
- ✅ Projects are optional (tasks can exist without projects)
