import { useId, useState } from "react";
import { Button } from "../ui/Button";
import { MISSION_CATEGORIES } from "../../lib/goalGuidance";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { Mission } from "../../db/types";

export interface MissionFormData {
  title: string;
  description: string;
  category: string;
}

interface MissionFormProps {
  initial?: Mission | null;
  onSave: (data: MissionFormData) => void;
  onCancel: () => void;
}

export function MissionForm({ initial, onSave, onCancel }: MissionFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Personal");

  const dirty = title !== (initial?.title ?? "")
    || description !== (initial?.description ?? "")
    || category !== (initial?.category ?? "Personal");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  const fieldId = useId();

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-4">
      {discardDialog}
      <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-3">
        <p className="text-xs text-text-secondary">
          A Mission is an infinite life direction ??? you don't reach it, you live it.
          Example: "To build and maintain my fitness and vitality."
        </p>
      </div>
      <div>
        <label htmlFor={`${fieldId}-title`} className={labelClass}>Title</label>
        <input
          id={`${fieldId}-title`}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Your life direction"
          autoFocus
          className={inputClass}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.ctrlKey) {
              onSave({ title: title.trim(), description, category });
            }
          }}
        />
      </div>
      <div>
        <label htmlFor={`${fieldId}-description`} className={labelClass}>Description</label>
        <textarea
          id={`${fieldId}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this direction mean to you?"
          rows={2}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${fieldId}-category`} className={labelClass}>Category</label>
        <select
          id={`${fieldId}-category`}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={inputClass}
        >
          {MISSION_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button
          onClick={() => onSave({ title: title.trim(), description, category })}
          disabled={!title.trim()}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
