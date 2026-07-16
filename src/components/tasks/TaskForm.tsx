import { useEffect, useId, useState } from "react";
import { Button } from "../ui/Button";
import { TagInput } from "./TagInput";
import { cn } from "../../lib/utils";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { localDateTimeToUtcIso, utcIsoToLocalFields } from "../../lib/dateTime";
import type { Task } from "../../db/types";
import { Trash2 } from "lucide-react";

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
  onDelete?: () => void;
}

export function TaskForm({ initialTask, projects, goals, tagSuggestions, onSave, onCancel, onDelete }: TaskFormProps) {
  const formId = useId();
  const fieldIds = {
    title: `${formId}-title`,
    notes: `${formId}-notes`,
    dueDate: `${formId}-due-date`,
    dueTime: `${formId}-due-time`,
    project: `${formId}-project`,
    goal: `${formId}-goal`,
    tags: `${formId}-tags`,
    reminderDate: `${formId}-reminder-date`,
    reminderTime: `${formId}-reminder-time`,
    recurrenceType: `${formId}-recurrence-type`,
    recurrenceInterval: `${formId}-recurrence-interval`,
  };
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

  const initialSnapshot = {
    title: initialTask?.title ?? "",
    notes: initialTask?.notes ?? "",
    dueDate: initialTask?.due_date ?? "",
    dueTime: initialTask?.due_time ?? "",
    projectId: initialTask?.project_id?.toString() ?? "",
    goalId: initialTask?.goal_id?.toString() ?? "",
    tags: (() => { try { return initialTask ? JSON.parse(initialTask.tags) : []; } catch { return []; } })(),
  };
  const currentSnapshot = { title, notes, dueDate, dueTime, projectId, goalId, tags };
  const dirty = JSON.stringify(currentSnapshot) !== JSON.stringify(initialSnapshot);
  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  useEffect(() => {
    if (initialTask?.reminder_at) {
      const fields = utcIsoToLocalFields(initialTask.reminder_at);
      setReminderDate(fields.date);
      setReminderTime(fields.time);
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
      reminder_at = localDateTimeToUtcIso(reminderDate, reminderTime || "09:00");
    }

    let recurrence_rule: string | null = null;
    if (recurrenceType !== "none") {
      recurrence_rule = JSON.stringify({
        type: recurrenceType,
        interval: parseInt(recurrenceInterval, 10) || 1,
        ...(recurrenceType === "monthly" && dueDate
          ? { anchorDay: Number(dueDate.slice(-2)) }
          : {}),
      });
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
    <form
      className="space-y-4"
      aria-label={initialTask ? "Edit task" : "Create task"}
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {discardDialog}
      <div>
        <label htmlFor={fieldIds.title} className="sr-only">
          Task title
        </label>
        <input
          id={fieldIds.title}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Task title"
          autoFocus
          className={cn(inputClass, "text-base")}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.ctrlKey) {
              event.preventDefault();
              handleSave();
            }
          }}
        />
      </div>

      <div>
        <label htmlFor={fieldIds.notes} className="sr-only">
          Notes
        </label>
        <textarea
          id={fieldIds.notes}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Notes (optional)"
          rows={2}
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.dueDate} className={labelClass}>
            Due date
          </label>
          <input
            id={fieldIds.dueDate}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={fieldIds.dueTime} className={labelClass}>
            Due time
          </label>
          <input
            id={fieldIds.dueTime}
            type="time"
            value={dueTime}
            onChange={(event) => setDueTime(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.project} className={labelClass}>
            Project
          </label>
          <select
            id={fieldIds.project}
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className={inputClass}
          >
            <option value="">None</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={fieldIds.goal} className={labelClass}>
            Goal
          </label>
          <select
            id={fieldIds.goal}
            value={goalId}
            onChange={(event) => setGoalId(event.target.value)}
            className={inputClass}
          >
            <option value="">None</option>
            {goals.map((goal) => (
              <option key={goal.id} value={goal.id}>
                {goal.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={fieldIds.tags} className={labelClass}>
          Tags
        </label>
        <TagInput
          id={fieldIds.tags}
          value={tags}
          onChange={setTags}
          suggestions={tagSuggestions}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.reminderDate} className={labelClass}>
            Reminder date
          </label>
          <input
            id={fieldIds.reminderDate}
            type="date"
            value={reminderDate}
            onChange={(event) => setReminderDate(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={fieldIds.reminderTime} className={labelClass}>
            Reminder time
          </label>
          <input
            id={fieldIds.reminderTime}
            type="time"
            value={reminderTime}
            onChange={(event) => setReminderTime(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldIds.recurrenceType} className={labelClass}>
            Repeat
          </label>
          <select
            id={fieldIds.recurrenceType}
            value={recurrenceType}
            onChange={(event) =>
              setRecurrenceType(
                event.target.value as "none" | "daily" | "weekly" | "monthly",
              )
            }
            className={inputClass}
          >
            <option value="none">No repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
        {recurrenceType !== "none" && (
          <div>
            <label htmlFor={fieldIds.recurrenceInterval} className={labelClass}>
              Repeat interval
            </label>
            <input
              id={fieldIds.recurrenceInterval}
              type="number"
              min="1"
              value={recurrenceInterval}
              onChange={(event) => setRecurrenceInterval(event.target.value)}
              className={inputClass}
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 pt-2">
        <div>
          {initialTask && onDelete && (
            <Button type="button" variant="ghost" className="text-danger" onClick={onDelete}>
              <Trash2 size={14} strokeWidth={1.5} /> Delete task
            </Button>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={requestDiscard}>Cancel</Button>
          <Button type="submit" disabled={!title.trim()}>Save Task</Button>
        </div>
      </div>
    </form>
  );
}
