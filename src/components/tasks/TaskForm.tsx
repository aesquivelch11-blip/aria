import { useEffect, useId, useState } from "react";
import { Button } from "../ui/Button";
import { TagInput } from "./TagInput";
import { cn } from "../../lib/utils";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { localDateTimeToUtcIso, utcIsoToLocalFields } from "../../lib/dateTime";
import type { Task } from "../../db/types";
import { ChevronRight, Trash2 } from "lucide-react";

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

type RecurrenceType = "none" | "daily" | "weekly" | "monthly";

interface TaskFormDefaults {
  title: string;
  notes: string;
  dueDate: string;
  dueTime: string;
  projectId: string;
  goalId: string;
  reminderDate: string;
  reminderTime: string;
  tags: string[];
  recurrenceType: RecurrenceType;
  recurrenceInterval: string;
}

function taskHasSecondaryDetails(task: Task | null | undefined): boolean {
  return Boolean(
    task?.project_id ||
      task?.goal_id ||
      task?.reminder_at ||
      task?.recurrence_rule ||
      parseTaskTags(task).length > 0,
  );
}

function parseTaskTags(task: Task | null | undefined): string[] {
  if (!task) return [];
  try {
    const parsed: unknown = JSON.parse(task.tags);
    return Array.isArray(parsed) && parsed.every((tag) => typeof tag === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function parseTaskRecurrence(
  task: Task | null | undefined,
): Pick<TaskFormDefaults, "recurrenceType" | "recurrenceInterval"> {
  if (!task?.recurrence_rule) {
    return { recurrenceType: "none", recurrenceInterval: "1" };
  }
  try {
    const parsed = JSON.parse(task.recurrence_rule) as {
      type?: unknown;
      interval?: unknown;
    };
    const recurrenceType =
      parsed.type === "daily" ||
      parsed.type === "weekly" ||
      parsed.type === "monthly"
        ? parsed.type
        : "none";
    const recurrenceInterval =
      typeof parsed.interval === "number" && parsed.interval >= 1
        ? String(parsed.interval)
        : "1";
    return { recurrenceType, recurrenceInterval };
  } catch {
    return { recurrenceType: "none", recurrenceInterval: "1" };
  }
}

function taskFormDefaults(task: Task | null | undefined): TaskFormDefaults {
  const reminder = task?.reminder_at
    ? utcIsoToLocalFields(task.reminder_at)
    : { date: "", time: "" };
  const recurrence = parseTaskRecurrence(task);
  return {
    title: task?.title ?? "",
    notes: task?.notes ?? "",
    dueDate: task?.due_date ?? "",
    dueTime: task?.due_time ?? "",
    projectId: task?.project_id?.toString() ?? "",
    goalId: task?.goal_id?.toString() ?? "",
    reminderDate: reminder.date,
    reminderTime: reminder.time,
    tags: parseTaskTags(task),
    ...recurrence,
  };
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
    details: `${formId}-details`,
  };
  const defaults = taskFormDefaults(initialTask);
  const [title, setTitle] = useState(defaults.title);
  const [notes, setNotes] = useState(defaults.notes);
  const [dueDate, setDueDate] = useState(defaults.dueDate);
  const [dueTime, setDueTime] = useState(defaults.dueTime);
  const [projectId, setProjectId] = useState(defaults.projectId);
  const [goalId, setGoalId] = useState(defaults.goalId);
  const [reminderDate, setReminderDate] = useState(defaults.reminderDate);
  const [reminderTime, setReminderTime] = useState(defaults.reminderTime);
  const [tags, setTags] = useState<string[]>(defaults.tags);
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>(
    defaults.recurrenceType,
  );
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    defaults.recurrenceInterval,
  );

  const [showDetails, setShowDetails] = useState(() =>
    taskHasSecondaryDetails(initialTask),
  );

  const initialSnapshot = taskFormDefaults(initialTask);
  const currentSnapshot: TaskFormDefaults = {
    title,
    notes,
    dueDate,
    dueTime,
    projectId,
    goalId,
    reminderDate,
    reminderTime,
    tags,
    recurrenceType,
    recurrenceInterval,
  };
  const dirty = JSON.stringify(currentSnapshot) !== JSON.stringify(initialSnapshot);
  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  useEffect(() => {
    const next = taskFormDefaults(initialTask);
    setTitle(next.title);
    setNotes(next.notes);
    setDueDate(next.dueDate);
    setDueTime(next.dueTime);
    setProjectId(next.projectId);
    setGoalId(next.goalId);
    setReminderDate(next.reminderDate);
    setReminderTime(next.reminderTime);
    setTags(next.tags);
    setRecurrenceType(next.recurrenceType);
    setRecurrenceInterval(next.recurrenceInterval);
    setShowDetails(taskHasSecondaryDetails(initialTask));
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
  const pairGridClass = "grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]";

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

      <div className={pairGridClass}>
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

      <button
        type="button"
        aria-expanded={showDetails}
        aria-controls={fieldIds.details}
        onClick={() => setShowDetails((open) => !open)}
        className="flex items-center gap-2 rounded-button px-2 py-1.5 text-sm text-text-secondary transition-colors duration-200 hover:bg-surface hover:text-text pressable"
      >
        <ChevronRight
          aria-hidden="true"
          size={16}
          strokeWidth={1.5}
          data-open={showDetails}
          className="motion-disclosure-icon"
        />
        {showDetails ? "Hide details" : "More details"}
      </button>

      {showDetails && (
        <div id={fieldIds.details} className="space-y-4 motion-disclosure-enter">
          <div className={pairGridClass}>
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

          <div className={pairGridClass}>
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

          <div className={pairGridClass}>
            <div>
              <label htmlFor={fieldIds.recurrenceType} className={labelClass}>
                Repeat
              </label>
              <select
                id={fieldIds.recurrenceType}
                value={recurrenceType}
                onChange={(event) =>
                  setRecurrenceType(event.target.value as RecurrenceType)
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
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div>
          {initialTask && onDelete && (
            <Button type="button" variant="ghost" className="text-danger" onClick={onDelete}>
              <Trash2 size={14} strokeWidth={1.5} /> Delete task
            </Button>
          )}
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={requestDiscard}>Cancel</Button>
          <Button type="submit" disabled={!title.trim()}>Save Task</Button>
        </div>
      </div>
    </form>
  );
}
