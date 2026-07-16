import { useState } from "react";
import { Button } from "../ui/Button";
import { GuidancePanel } from "./GuidancePanel";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { BigGoal } from "../../db/types";

export interface BigGoalFormData {
  title: string;
  description: string;
  who_does_this_serve: string;
  mission_id: number | null;
}

interface BigGoalFormProps {
  initial?: BigGoal | null;
  missionCategory?: string;
  onSave: (data: BigGoalFormData) => void;
  onCancel: () => void;
}

export function BigGoalForm({ initial, missionCategory, onSave, onCancel }: BigGoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [whoServes, setWhoServes] = useState(initial?.who_does_this_serve ?? "");

  const dirty = title !== (initial?.title ?? "")
    || description !== (initial?.description ?? "")
    || whoServes !== (initial?.who_does_this_serve ?? "");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-4">
      {discardDialog}
      <GuidancePanel category={missionCategory} storageKey="guidance-big-goal-dismissed" />

      <div>
        <label className={labelClass}>Goal (your "star" to follow)</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="What are you working toward?" autoFocus className={inputClass}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) onSave({ title: title.trim(), description, who_does_this_serve: whoServes, mission_id: initial?.mission_id ?? null }); }} />
      </div>

      <textarea value={description} onChange={(e) => setDescription(e.target.value)}
        placeholder="Describe this goal in your own words" rows={3} className={inputClass} />

      <div>
        <label className={labelClass}>Who does this serve? (optional)</label>
        <input type="text" value={whoServes} onChange={(e) => setWhoServes(e.target.value)}
          placeholder="Beyond yourself, who benefits from this goal?" className={inputClass} />
        <p className="mt-1 text-xs text-text-tertiary">Encourages goals that benefit others, not just you.</p>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), description, who_does_this_serve: whoServes, mission_id: initial?.mission_id ?? null })}
          disabled={!title.trim()}>Save Goal</Button>
      </div>
    </div>
  );
}
