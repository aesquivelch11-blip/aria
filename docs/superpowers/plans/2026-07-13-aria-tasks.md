# Aria Tasks — CRUD, List View, Tags, Recurrence — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full Tasks feature — list view with grouping, inline completion, task form with tags/recurrence, drag-to-reorder, and recurrence auto-generation.

**Architecture:** React components in `src/components/tasks/` and `src/views/TasksView.tsx`. Uses tasks repository from Plan 2. Recurrence logic in `src/lib/recurrence.ts` (pure functions, fully testable). Drag-and-drop via @dnd-kit. Tags stored as JSON array string in tasks.tags column.

**Tech Stack:** React 18, @dnd-kit/core, @dnd-kit/sortable, lucide-react, Vitest

---

## Prerequisites

- Plan 1 (Foundation) and Plan 2 (DB Schema) are complete
- The tasks table, Task type, and tasks repository exist and are tested

---

## File Structure

```
src/lib/recurrence.ts, recurrence.test.ts
src/components/tasks/
  TaskItem.tsx, TaskForm.tsx, TagInput.tsx, TaskFilter.tsx, TaskList.tsx
src/views/TasksView.tsx (replace stub)
```

---

### Task 1: Install dnd-kit and create recurrence logic (TDD)

**Files:**
- Modify: `package.json` (add dnd-kit)
- Create: `src/lib/recurrence.ts`
- Create: `src/lib/recurrence.test.ts`

- [ ] **Step 1: Install @dnd-kit**

Run: `npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities`
Expected: packages installed.

- [ ] **Step 2: Write the failing test for recurrence**

Create `src/lib/recurrence.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { getNextOccurrence, parseRecurrenceRule } from "./recurrence";

describe("recurrence", () => {
  it("parseRecurrenceRule returns null for null input", () => {
    expect(parseRecurrenceRule(null)).toBeNull();
    expect(parseRecurrenceRule("")).toBeNull();
  });

  it("parseRecurrenceRule parses valid JSON", () => {
    const rule = parseRecurrenceRule('{"type":"weekly","interval":2}');
    expect(rule).toEqual({ type: "weekly", interval: 2 });
  });

  it("getNextOccurrence returns null for null rule", () => {
    expect(getNextOccurrence(null, "2026-07-13")).toBeNull();
  });

  it("getNextOccurrence daily adds interval days", () => {
    const next = getNextOccurrence({ type: "daily", interval: 1 }, "2026-07-13");
    expect(next).toBe("2026-07-14");
  });

  it("getNextOccurrence daily with interval 3", () => {
    const next = getNextOccurrence({ type: "daily", interval: 3 }, "2026-07-13");
    expect(next).toBe("2026-07-16");
  });

  it("getNextOccurrence weekly adds 7 * interval days", () => {
    const next = getNextOccurrence({ type: "weekly", interval: 1 }, "2026-07-13");
    expect(next).toBe("2026-07-20");
  });

  it("getNextOccurrence weekly with interval 2", () => {
    const next = getNextOccurrence({ type: "weekly", interval: 2 }, "2026-07-13");
    expect(next).toBe("2026-07-27");
  });

  it("getNextOccurrence monthly adds one month", () => {
    const next = getNextOccurrence({ type: "monthly", interval: 1 }, "2026-07-13");
    expect(next).toBe("2026-08-13");
  });

  it("getNextOccurrence monthly handles year boundary", () => {
    const next = getNextOccurrence({ type: "monthly", interval: 1 }, "2026-12-15");
    expect(next).toBe("2027-01-15");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/recurrence.test.ts`
Expected: FAIL — module `./recurrence` not found.

- [ ] **Step 4: Create src/lib/recurrence.ts**

```ts
export interface RecurrenceRule {
  type: "daily" | "weekly" | "monthly";
  interval: number;
}

export function parseRecurrenceRule(raw: string | null): RecurrenceRule | null {
  if (!raw || raw === "") return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.type === "string" && typeof parsed.interval === "number") {
      return parsed as RecurrenceRule;
    }
  } catch {
    // malformed JSON
  }
  return null;
}

export function getNextOccurrence(rule: RecurrenceRule | null, fromDate: string): string | null {
  if (!rule) return null;
  const date = new Date(fromDate + "T00:00:00");

  if (rule.type === "daily") {
    date.setDate(date.getDate() + rule.interval);
  } else if (rule.type === "weekly") {
    date.setDate(date.getDate() + 7 * rule.interval);
  } else if (rule.type === "monthly") {
    date.setMonth(date.getMonth() + rule.interval);
  }

  return date.toISOString().split("T")[0];
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/recurrence.test.ts`
Expected: PASS — all 9 tests pass.

---

### Task 2: Create TagInput component

**Files:**
- Create: `src/components/tasks/TagInput.tsx`

- [ ] **Step 1: Create src/components/tasks/TagInput.tsx**

```tsx
import { useState, useEffect, useRef } from "react";
import { cn } from "../../lib/utils";
import { X } from "lucide-react";

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}

export function TagInput({ value, onChange, suggestions = [], placeholder = "Add tags..." }: TagInputProps) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addTag = (tag: string) => {
    const trimmed = tag.trim().toLowerCase();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setInput("");
    setShowSuggestions(false);
  };

  const removeTag = (tag: string) => {
    onChange(value.filter((t) => t !== tag));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(input);
    } else if (e.key === "Backspace" && input === "" && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  const filteredSuggestions = suggestions.filter(
    (s) => s.toLowerCase().includes(input.toLowerCase()) && !value.includes(s)
  );

  return (
    <div className="relative">
      <div
        className="flex flex-wrap items-center gap-2 rounded-input border border-border bg-surface px-3 py-2"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-1 text-xs text-accent"
          >
            {tag}
            <button onClick={(e) => { e.stopPropagation(); removeTag(tag); }} className="hover:text-accent-hover">
              <X size={12} strokeWidth={2} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => { setInput(e.target.value); setShowSuggestions(true); }}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          placeholder={value.length === 0 ? placeholder : ""}
          className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
        />
      </div>
      {showSuggestions && filteredSuggestions.length > 0 && (
        <div className="absolute z-10 mt-1 w-full rounded-input border border-border bg-surface-elevated shadow-lg">
          {filteredSuggestions.slice(0, 5).map((s) => (
            <button
              key={s}
              onMouseDown={(e) => { e.preventDefault(); addTag(s); }}
              className="block w-full px-3 py-2 text-left text-sm text-text hover:bg-surface"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
```

---

### Task 3: Create TaskForm component

**Files:**
- Create: `src/components/tasks/TaskForm.tsx`

- [ ] **Step 1: Create src/components/tasks/TaskForm.tsx**

```tsx
import { useState, useEffect } from "react";
import { Button } from "../ui/Button";
import { TagInput } from "./TagInput";
import { cn } from "../../lib/utils";
import type { Task } from "../../db/types";

export interface TaskFormData {
  title: string;
  notes: string;
  due_date: string | null;
  due_time: string | null;
  project_id: number | null;
  goal_id: number | null;
  reminder_at: string | null;
  recurrence_rule: string | null;
  tags: string[];
}

interface TaskFormProps {
  initialTask?: Task | null;
  projects: { id: number; name: string }[];
  goals: { id: number; title: string }[];
  tagSuggestions: string[];
  onSave: (data: TaskFormData) => void;
  onCancel: () => void;
}

export function TaskForm({ initialTask, projects, goals, tagSuggestions, onSave, onCancel }: TaskFormProps) {
  const [title, setTitle] = useState(initialTask?.title ?? "");
  const [notes, setNotes] = useState(initialTask?.notes ?? "");
  const [dueDate, setDueDate] = useState(initialTask?.due_date ?? "");
  const [dueTime, setDueTime] = useState(initialTask?.due_time ?? "");
  const [projectId, setProjectId] = useState<string>(initialTask?.project_id?.toString() ?? "");
  const [goalId, setGoalId] = useState<string>(initialTask?.goal_id?.toString() ?? "");
  const [reminderDate, setReminderDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");
  const [tags, setTags] = useState<string[]>(() => {
    try { return initialTask ? JSON.parse(initialTask.tags) : []; } catch { return []; }
  });
  const [recurrenceType, setRecurrenceType] = useState<"none" | "daily" | "weekly" | "monthly">("none");
  const [recurrenceInterval, setRecurrenceInterval] = useState("1");

  useEffect(() => {
    if (initialTask?.reminder_at) {
      const dt = new Date(initialTask.reminder_at);
      setReminderDate(dt.toISOString().split("T")[0]);
      setReminderTime(dt.toTimeString().slice(0, 5));
    }
    if (initialTask?.recurrence_rule) {
      try {
        const rule = JSON.parse(initialTask.recurrence_rule);
        setRecurrenceType(rule.type);
        setRecurrenceInterval(rule.interval.toString());
      } catch { /* ignore */ }
    }
  }, [initialTask]);

  const handleSave = () => {
    if (!title.trim()) return;

    let reminder_at: string | null = null;
    if (reminderDate) {
      reminder_at = reminderTime ? `${reminderDate}T${reminderTime}:00` : `${reminderDate}T09:00:00`;
    }

    let recurrence_rule: string | null = null;
    if (recurrenceType !== "none") {
      recurrence_rule = JSON.stringify({ type: recurrenceType, interval: parseInt(recurrenceInterval) || 1 });
    }

    onSave({
      title: title.trim(),
      notes,
      due_date: dueDate || null,
      due_time: dueTime || null,
      project_id: projectId ? parseInt(projectId) : null,
      goal_id: goalId ? parseInt(goalId) : null,
      reminder_at,
      recurrence_rule,
      tags,
    });
  };

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none transition-colors duration-200";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-4">
      <div>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Task title"
          autoFocus
          className={cn(inputClass, "text-base")}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) handleSave(); }}
        />
      </div>

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        rows={2}
        className={inputClass}
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Due date</label>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Due time</label>
          <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Project</label>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={inputClass}>
            <option value="">None</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>Goal</label>
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)} className={inputClass}>
            <option value="">None</option>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={labelClass}>Tags</label>
        <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Reminder date</label>
          <input type="date" value={reminderDate} onChange={(e) => setReminderDate(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Reminder time</label>
          <input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Repeat</label>
          <select value={recurrenceType} onChange={(e) => setRecurrenceType(e.target.value as any)} className={inputClass}>
            <option value="none">No repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        {recurrenceType !== "none" && (
          <div>
            <label className={labelClass}>Every (interval)</label>
            <input type="number" min="1" value={recurrenceInterval} onChange={(e) => setRecurrenceInterval(e.target.value)} className={inputClass} />
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleSave} disabled={!title.trim()}>Save Task</Button>
      </div>
    </div>
  );
}
```

---

### Task 4: Create TaskItem component

**Files:**
- Create: `src/components/tasks/TaskItem.tsx`

- [ ] **Step 1: Create src/components/tasks/TaskItem.tsx**

```tsx
import { cn } from "../../lib/utils";
import { Check, Calendar } from "lucide-react";
import type { Task } from "../../db/types";

interface TaskItemProps {
  task: Task;
  onToggleComplete: (id: number) => void;
  onClick: (task: Task) => void;
  compact?: boolean;
}

function formatDueDate(dueDate: string | null, dueTime: string | null): { label: string; isOverdue: boolean; isToday: boolean } {
  if (!dueDate) return { label: "", isOverdue: false, isToday: false };
  const today = new Date().toISOString().split("T")[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];
  const isOverdue = dueDate < today;
  const isToday = dueDate === today;

  let label: string;
  if (dueDate === today) label = "Today";
  else if (dueDate === tomorrow) label = "Tomorrow";
  else {
    const d = new Date(dueDate + "T00:00:00");
    label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  if (dueTime) {
    const t = new Date(`2000-01-01T${dueTime}`);
    label += ` ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  }
  return { label, isOverdue, isToday };
}

function parseTags(tags: string): string[] {
  try { const parsed = JSON.parse(tags); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

export function TaskItem({ task, onToggleComplete, onClick, compact = false }: TaskItemProps) {
  const dueInfo = formatDueDate(task.due_date, task.due_time);
  const tags = parseTags(task.tags);
  const isCompleted = task.completed === 1;

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-button px-3 py-3 transition-all duration-200 hover:bg-surface-elevated cursor-pointer",
        compact && "py-2"
      )}
      onClick={() => onClick(task)}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onToggleComplete(task.id); }}
        className={cn(
          "mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200",
          isCompleted
            ? "border-accent bg-accent text-white"
            : "border-border hover:border-accent"
        )}
        aria-label={isCompleted ? "Mark as not done" : "Mark as done"}
      >
        {isCompleted && <Check size={12} strokeWidth={3} />}
      </button>

      <div className="flex-1 min-w-0">
        <p className={cn("text-sm text-text", isCompleted && "text-text-tertiary line-through")}>
          {task.title}
        </p>
        {!compact && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {dueInfo.label && (
              <span className={cn(
                "inline-flex items-center gap-1 text-xs",
                dueInfo.isOverdue ? "text-warning" : "text-text-tertiary"
              )}>
                <Calendar size={12} strokeWidth={1.5} />
                {dueInfo.label}
              </span>
            )}
            {tags.map((tag) => (
              <span key={tag} className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent">
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
```

---

### Task 5: Create TaskFilter component

**Files:**
- Create: `src/components/tasks/TaskFilter.tsx`

- [ ] **Step 1: Create src/components/tasks/TaskFilter.tsx**

```tsx
import { cn } from "../../lib/utils";

export type FilterStatus = "all" | "active" | "completed";

interface TaskFilterProps {
  status: FilterStatus;
  onStatusChange: (s: FilterStatus) => void;
  projectId: string;
  onProjectChange: (id: string) => void;
  projects: { id: number; name: string }[];
  showTodayOnly: boolean;
  onToggleTodayOnly: (v: boolean) => void;
}

export function TaskFilter({
  status, onStatusChange, projectId, onProjectChange, projects, showTodayOnly, onToggleTodayOnly
}: TaskFilterProps) {
  const statusOptions: FilterStatus[] = ["all", "active", "completed"];

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex gap-1 rounded-button bg-surface p-1">
        {statusOptions.map((s) => (
          <button
            key={s}
            onClick={() => onStatusChange(s)}
            className={cn(
              "rounded-button px-3 py-1 text-xs capitalize transition-colors duration-200",
              status === s ? "bg-accent text-white" : "text-text-secondary hover:text-text"
            )}
          >
            {s}
          </button>
        ))}
      </div>

      <select
        value={projectId}
        onChange={(e) => onProjectChange(e.target.value)}
        className="rounded-button border border-border bg-surface px-3 py-1.5 text-xs text-text focus:outline-none"
      >
        <option value="">All projects</option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>

      <label className="flex items-center gap-2 text-xs text-text-secondary">
        <input
          type="checkbox"
          checked={showTodayOnly}
          onChange={(e) => onToggleTodayOnly(e.target.checked)}
          className="h-4 w-4 rounded border-border accent-accent"
        />
        Today only
      </label>
    </div>
  );
}
```

---

### Task 6: Create TaskList with drag-to-reorder

**Files:**
- Create: `src/components/tasks/TaskList.tsx`

- [ ] **Step 1: Create src/components/tasks/TaskList.tsx**

```tsx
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
```

---

### Task 7: Create TasksView (replace stub)

**Files:**
- Modify: `src/views/TasksView.tsx` (replace stub)

- [ ] **Step 1: Replace src/views/TasksView.tsx**

```tsx
import { useState, useEffect, useCallback } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { TaskList } from "../components/tasks/TaskList";
import { TaskForm, type TaskFormData } from "../components/tasks/TaskForm";
import { TaskFilter, type FilterStatus } from "../components/tasks/TaskFilter";
import { Plus, X } from "lucide-react";
import { cn } from "../lib/utils";
import type { Task } from "../db/types";
import * as tasksRepo from "../db/repositories/tasks";
import * as projectsRepo from "../db/repositories/projects";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import { parseRecurrenceRule, getNextOccurrence } from "../lib/recurrence";

interface TaskGroup {
  label: string;
  tasks: Task[];
}

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [goals, setGoals] = useState<{ id: number; title: string }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("active");
  const [filterProject, setFilterProject] = useState("");
  const [showTodayOnly, setShowTodayOnly] = useState(false);

  const loadData = useCallback(async () => {
    let allTasks: Task[] = [];
    if (filterStatus === "completed") {
      allTasks = await tasksRepo.getCompletedTasks();
    } else if (showTodayOnly) {
      allTasks = await tasksRepo.getTodaysTasks();
      const overdue = await tasksRepo.getOverdueTasks();
      allTasks = [...overdue, ...allTasks.filter(t => !overdue.find(o => o.id === t.id))];
    } else {
      allTasks = await tasksRepo.getAllTasks();
      allTasks = allTasks.filter(t => t.completed === 0);
    }
    if (filterProject) {
      allTasks = allTasks.filter(t => t.project_id === parseInt(filterProject));
    }
    setTasks(allTasks);
    setProjects(await projectsRepo.getAllProjects());
    setGoals(await bigGoalsRepo.getAllBigGoals());
    setTagSuggestions(await tasksRepo.getAllTags());
  }, [filterStatus, filterProject, showTodayOnly]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleToggleComplete = async (id: number) => {
    const task = tasks.find(t => t.id === id);
    if (task && task.completed === 0) {
      await tasksRepo.completeTask(id);
      const rule = parseRecurrenceRule(task.recurrence_rule);
      if (rule && task.due_date) {
        const nextDate = getNextOccurrence(rule, task.due_date);
        if (nextDate) {
          await tasksRepo.createTask({
            title: task.title, notes: task.notes, due_date: nextDate,
            due_time: task.due_time, project_id: task.project_id, goal_id: task.goal_id,
            reminder_at: null, recurrence_rule: task.recurrence_rule, tags: task.tags,
          });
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

  const handleReorder = async (reordered: Task[]) => {
    setTasks(reordered);
    for (let i = 0; i < reordered.length; i++) {
      await tasksRepo.updateSortOrder(reordered[i].id, i);
    }
  };

  const handleTaskClick = (task: Task) => {
    setEditingTask(task);
    setShowForm(true);
  };

  // Group tasks
  const today = new Date().toISOString().split("T")[0];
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
  } else {
    groups.push({ label: filterStatus === "completed" ? "Completed" : "Tasks", tasks });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Tasks</h2>
        <Button onClick={() => { setEditingTask(null); setShowForm(true); }}>
          <Plus size={16} strokeWidth={1.5} /> New Task
        </Button>
      </div>

      <TaskFilter
        status={filterStatus} onStatusChange={setFilterStatus}
        projectId={filterProject} onProjectChange={setFilterProject}
        projects={projects}
        showTodayOnly={showTodayOnly} onToggleTodayOnly={setShowTodayOnly}
      />

      {showForm && (
        <Card elevated>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-serif text-lg text-text">{editingTask ? "Edit Task" : "New Task"}</h3>
            <button onClick={() => { setShowForm(false); setEditingTask(null); }} className="text-text-tertiary hover:text-text">
              <X size={18} />
            </button>
          </div>
          <TaskForm
            initialTask={editingTask}
            projects={projects}
            goals={goals}
            tagSuggestions={tagSuggestions}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditingTask(null); }}
          />
        </Card>
      )}

      {tasks.length === 0 && !showForm && (
        <p className="py-12 text-center text-text-tertiary">
          {filterStatus === "completed" ? "No completed tasks yet." : "No tasks yet. Add one to get started."}
        </p>
      )}

      {groups.map((group) => (
        <div key={group.label}>
          <h3 className={cn("mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary")}>
            {group.label}
          </h3>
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
    </div>
  );
}
```

---

### Task 8: Verify and commit

- [ ] **Step 1: Run all tests**

Run: `npx vitest run`
Expected: all tests pass (recurrence + tasks repo + meta + daily_systems).

- [ ] **Step 2: Run tauri dev and test manually**

Run: `npm run tauri dev`
Expected: Click Tasks in sidebar → see task view with "New Task" button, filter bar, empty state. Create a task → it appears in a group. Check the checkbox → task completes. If it's a recurring task, a new instance appears with the next due date. Edit a task → form opens pre-filled.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: tasks — CRUD, list view with grouping, tags, recurrence, drag-to-reorder"
```

---

## Self-Review

**Spec coverage:**
- ✅ Task list grouped by Today / Upcoming / Someday / Overdue / Completed
- ✅ Inline checkbox to complete tasks
- ✅ Click task to expand and edit via TaskForm
- ✅ "Add Task" button with form (title, due date, due time, notes, project, goal, tags, recurrence, reminder)
- ✅ Drag to reorder within groups (@dnd-kit)
- ✅ Tags: comma-separated input with suggestions, stored as JSON
- ✅ Recurrence: daily/weekly/monthly with interval, auto-generates next occurrence on completion
- ✅ Filtering: by status (all/active/completed), by project, today-only toggle
- ✅ Empty states
- ✅ No priority field (per brief)
- ✅ No subtasks (per brief)
- ✅ Due date shown in warning color (#d4a574) not red
- ✅ Calm aesthetic: no red badges, no urgency theater
- ✅ Tests for recurrence logic
