import { useState } from "react";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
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

  const dirty = name !== (initial?.name ?? "")
    || description !== (initial?.description ?? "")
    || goalId !== (initial?.goal_id?.toString() ?? "");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({ name: name.trim(), description, goal_id: goalId ? parseInt(goalId) : null });
  };

  return (
    <div className="space-y-4">
      {discardDialog}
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
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={handleSave} disabled={!name.trim()}>Save</Button>
      </div>
    </div>
  );
}
