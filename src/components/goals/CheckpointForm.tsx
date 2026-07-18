import { useState } from "react";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";

export interface CheckpointFormData {
  title: string;
  description: string;
}

interface CheckpointFormProps {
  onSave: (data: CheckpointFormData) => void;
  onCancel: () => void;
}

export function CheckpointForm({ onSave, onCancel }: CheckpointFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const dirty = title !== "" || description !== "";
  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });
  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";

  return (
    <div className="space-y-3">
      {discardDialog}
      <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-2">
        <p className="text-xs text-text-secondary">
          Checkpoints are the campsites on the climb. Work backwards from your Big Goal to find them.
        </p>
      </div>
      <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
        placeholder="Checkpoint title" autoFocus className={inputClass}
        onKeyDown={(e) => { if (e.key === "Enter" && title.trim()) onSave({ title: title.trim(), description }); }} />
      <textarea value={description} onChange={(e) => setDescription(e.target.value)}
        placeholder="What does this checkpoint look like?" rows={2} className={inputClass} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), description })} disabled={!title.trim()}>Add Checkpoint</Button>
      </div>
    </div>
  );
}
