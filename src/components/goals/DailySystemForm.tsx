import { useState } from "react";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { Button } from "../ui/Button";
import { InputField, TextInput } from "../ui/InputField";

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
  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  return (
    <div className="space-y-3">
      {discardDialog}
      <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-2">
        <p className="text-xs text-text-secondary">
          Daily Systems are the simplest daily actions that compound.
          A=ambitious, B=base, C=minimum viable. On great days hit A, on bad
          days hit C. Anything above zero compounds.
        </p>
      </div>
      <InputField id="system-name" label="System name">
        <TextInput
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Write"
          autoFocus
        />
      </InputField>
      <div className="grid grid-cols-3 gap-2">
        <InputField id="system-level-a" label="A (ambitious)">
          <TextInput
            type="text"
            value={levelA}
            onChange={(e) => setLevelA(e.target.value)}
            placeholder="2 hours"
          />
        </InputField>
        <InputField id="system-level-b" label="B (base)">
          <TextInput
            type="text"
            value={levelB}
            onChange={(e) => setLevelB(e.target.value)}
            placeholder="1 hour"
          />
        </InputField>
        <InputField id="system-level-c" label="C (minimum)">
          <TextInput
            type="text"
            value={levelC}
            onChange={(e) => setLevelC(e.target.value)}
            placeholder="15 min"
          />
        </InputField>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={requestDiscard}>
          Cancel
        </Button>
        <Button
          onClick={() =>
            onSave({
              title: title.trim(),
              level_a: levelA,
              level_b: levelB,
              level_c: levelC,
            })
          }
          disabled={!title.trim() || !levelA || !levelB || !levelC}
        >
          Add System
        </Button>
      </div>
    </div>
  );
}
