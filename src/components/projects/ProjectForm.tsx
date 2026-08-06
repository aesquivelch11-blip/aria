import { type MutableRefObject, useEffect, useId, useState } from "react";
import type { Project } from "../../db/types";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { Button } from "../ui/Button";
import { InputField, SelectInput, TextArea, TextInput } from "../ui/InputField";

export interface ProjectFormData {
  name: string;
  description: string;
  goal_id: number | null;
}

export interface ProjectFormProps {
  initial?: Project | null;
  goals: { id: number; title: string }[];
  onSave: (data: ProjectFormData) => void;
  onCancel: () => void;
  requestDiscardRef?: MutableRefObject<(() => void) | null>;
}

export function ProjectForm({
  initial,
  goals,
  onSave,
  onCancel,
  requestDiscardRef,
}: ProjectFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goalId, setGoalId] = useState(initial?.goal_id?.toString() ?? "");
  const fieldId = useId();

  const dirty =
    name !== (initial?.name ?? "") ||
    description !== (initial?.description ?? "") ||
    goalId !== (initial?.goal_id?.toString() ?? "");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  useEffect(() => {
    if (!requestDiscardRef) return;
    requestDiscardRef.current = requestDiscard;
    return () => {
      requestDiscardRef.current = null;
    };
  }, [requestDiscard, requestDiscardRef]);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      description,
      goal_id: goalId ? Number.parseInt(goalId) : null,
    });
  };

  return (
    <div className="space-y-4">
      {discardDialog}
      <InputField id={`${fieldId}-name`} label="Name">
        <TextInput
          id={`${fieldId}-name`}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          placeholder="Project name"
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.ctrlKey) handleSave();
          }}
        />
      </InputField>
      <InputField id={`${fieldId}-description`} label="Description">
        <TextArea
          id={`${fieldId}-description`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this project about?"
          rows={3}
        />
      </InputField>
      <InputField id={`${fieldId}-goal`} label="Linked Goal">
        <SelectInput
          id={`${fieldId}-goal`}
          value={goalId}
          onChange={(e) => setGoalId(e.target.value)}
        >
          <option value="">None</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </SelectInput>
      </InputField>
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={!name.trim()}>
          Save
        </Button>
      </div>
    </div>
  );
}
