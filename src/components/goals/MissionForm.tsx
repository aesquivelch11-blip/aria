import { useId, useState } from "react";
import type { Mission } from "../../db/types";
import { MISSION_CATEGORIES } from "../../lib/goalGuidance";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { Button } from "../ui/Button";
import { InputField, SelectInput, TextArea, TextInput } from "../ui/InputField";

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

  const dirty =
    title !== (initial?.title ?? "") ||
    description !== (initial?.description ?? "") ||
    category !== (initial?.category ?? "Personal");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  const fieldId = useId();

  return (
    <div className="space-y-4">
      {discardDialog}
      <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-3">
        <p className="text-xs text-text-secondary">
          A Mission is an infinite life direction — you don't reach it, you live
          it. Example: "To build and maintain my fitness and vitality."
        </p>
      </div>
      <InputField id={`${fieldId}-title`} label="Title">
        <TextInput
          id={`${fieldId}-title`}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Your life direction"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.ctrlKey) {
              onSave({ title: title.trim(), description, category });
            }
          }}
        />
      </InputField>
      <InputField id={`${fieldId}-description`} label="Description">
        <TextArea
          id={`${fieldId}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this direction mean to you?"
          rows={2}
        />
      </InputField>
      <InputField id={`${fieldId}-category`} label="Category">
        <SelectInput
          id={`${fieldId}-category`}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {MISSION_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectInput>
      </InputField>
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>
          Cancel
        </Button>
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
