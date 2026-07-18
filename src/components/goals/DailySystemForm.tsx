import { useState } from "react";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";

export interface DailySystemFormData {
  title: string;
  level_a: string;
  level_b: string;
  level_c: string;
}

interface DailySystemFormProps {
  onSave: (data: DailySystemFormData) => void;
  onCancel: () => void;
}

export function DailySystemForm({ onSave, onCancel }: DailySystemFormProps) {
  const [title, setTitle] = useState("");
  const [levelA, setLevelA] = useState("");
  const [levelB, setLevelB] = useState("");
  const [levelC, setLevelC] = useState("");

  const dirty = title !== "" || levelA !== "" || levelB !== "" || levelC !== "";
  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });
  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-3">
      {discardDialog}
      <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-2">
        <p className="text-xs text-text-secondary">
          Daily Systems are the simplest daily actions that compound. A=ambitious, B=base, C=minimum viable.
          On great days hit A, on bad days hit C. Anything above zero compounds.
        </p>
      </div>
      <div>
        <label className={labelClass}>System name</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Write" autoFocus className={inputClass} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={labelClass}>A (ambitious)</label>
          <input type="text" value={levelA} onChange={(e) => setLevelA(e.target.value)}
            placeholder="2 hours" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>B (base)</label>
          <input type="text" value={levelB} onChange={(e) => setLevelB(e.target.value)}
            placeholder="1 hour" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>C (minimum)</label>
          <input type="text" value={levelC} onChange={(e) => setLevelC(e.target.value)}
            placeholder="15 min" className={inputClass} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), level_a: levelA, level_b: levelB, level_c: levelC })}
          disabled={!title.trim() || !levelA || !levelB || !levelC}>Add System</Button>
      </div>
    </div>
  );
}
