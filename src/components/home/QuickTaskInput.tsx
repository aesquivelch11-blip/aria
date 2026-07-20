import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import * as tasksRepo from "../../db/repositories/tasks";
import type { TaskInput } from "../../db/types";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Button } from "../ui/Button";

export interface QuickTaskInputProps {
  onCreated: () => void | Promise<void>;
  dueDate?: string;
  placeholder?: string;
}

export function QuickTaskInput({
  onCreated,
  dueDate,
  placeholder = "Add a task due today",
}: QuickTaskInputProps) {
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;

    const input: TaskInput = {
      title: trimmedTitle,
      notes: "",
      due_date: dueDate ?? formatLocalDateKey(),
      due_time: null,
      project_id: null,
      goal_id: null,
      reminder_at: null,
      recurrence_rule: null,
      tags: "[]",
    };

    setSubmitting(true);
    setError(null);
    try {
      await tasksRepo.createTask(input);
      setTitle("");
      await onCreated();
    } catch {
      setError("Couldn't add task. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="mb-4" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="quick-task-title">
        Quick task title
      </label>
      <div className="flex gap-2">
        <input
          id="quick-task-title"
          type="text"
          value={title}
          disabled={submitting}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-input border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-text-tertiary"
        />
        <Button type="submit" disabled={!title.trim() || submitting}>
          <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
          {submitting ? "Adding\u2026" : "Add task"}
        </Button>
      </div>
      <p
        aria-live="polite"
        role={error ? "alert" : undefined}
        className="mt-2 min-h-4 text-xs text-danger"
      >
        {error ?? ""}
      </p>
    </form>
  );
}
