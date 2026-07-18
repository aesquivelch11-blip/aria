import { useId, useState } from "react";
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

export interface GoalMissionOption {
  id: number;
  title: string;
  category: string;
}

interface BigGoalFormProps {
  initial?: BigGoal | null;
  missions: GoalMissionOption[];
  defaultMissionId: number | null;
  onSave: (data: BigGoalFormData) => void;
  onCancel: () => void;
}

export function BigGoalForm({
  initial,
  missions,
  defaultMissionId,
  onSave,
  onCancel,
}: BigGoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [whoServes, setWhoServes] = useState(initial?.who_does_this_serve ?? "");
  const [missionId, setMissionId] = useState<number | null>(
    initial?.mission_id ?? defaultMissionId,
  );
  const fieldId = useId();

  const dirty = title !== (initial?.title ?? "")
    || description !== (initial?.description ?? "")
    || whoServes !== (initial?.who_does_this_serve ?? "")
    || missionId !== (initial?.mission_id ?? defaultMissionId);

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });
  const selectedMission = missions.find((mission) => mission.id === missionId);

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  const handleSave = () => {
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      description,
      who_does_this_serve: whoServes,
      mission_id: missionId,
    });
  };

  return (
    <div className="space-y-4">
      {discardDialog}
      <GuidancePanel
        category={selectedMission?.category}
        storageKey="guidance-big-goal-dismissed"
      />

      <div>
        <label htmlFor={`${fieldId}-title`} className={labelClass}>Goal (your "star" to follow)</label>
        <input
          id={`${fieldId}-title`}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="What are you working toward?"
          autoFocus
          className={inputClass}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.ctrlKey) handleSave();
          }}
        />
      </div>

      <div>
        <label htmlFor={`${fieldId}-description`} className={labelClass}>Description</label>
        <textarea
          id={`${fieldId}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Describe this goal in your own words"
          rows={3}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor={`${fieldId}-who`} className={labelClass}>Who does this serve? (optional)</label>
        <input
          id={`${fieldId}-who`}
          type="text"
          value={whoServes}
          onChange={(event) => setWhoServes(event.target.value)}
          placeholder="Beyond yourself, who benefits from this goal?"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-text-tertiary">Encourages goals that benefit others, not just you.</p>
      </div>

      {initial && missions.length > 1 && (
        <div>
          <label htmlFor={`${fieldId}-mission`} className={labelClass}>Mission</label>
          <select
            id={`${fieldId}-mission`}
            value={missionId ?? ""}
            onChange={(event) => setMissionId(Number(event.target.value))}
            className={inputClass}
          >
            {missions.map((mission) => (
              <option key={mission.id} value={mission.id}>{mission.title}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-text-tertiary">Move this goal by choosing a different mission.</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={handleSave} disabled={!title.trim()}>Save Goal</Button>
      </div>
    </div>
  );
}
