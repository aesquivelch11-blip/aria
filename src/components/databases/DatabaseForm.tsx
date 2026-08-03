import { useState } from "react";
import { Button } from "../ui/Button";
import { InlineForm } from "../ui/InlineForm";
import { InputField, TextInput } from "../ui/InputField";
import { IconPicker } from "./IconPicker";

interface DatabaseFormProps {
  initial?: { name: string; icon: string };
  onSubmit: (name: string, icon: string) => void;
  onCancel: () => void;
  submitLabel: string;
}

export function DatabaseForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: DatabaseFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "Database");

  function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed, icon);
  }

  return (
    <InlineForm
      title={initial ? "Edit database" : "New database"}
      onClose={onCancel}
      closeLabel="Cancel create database"
      headerAction={
        <Button onClick={handleSubmit} disabled={!name.trim()}>
          {submitLabel}
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField id="db-name" label="Name">
          <TextInput
            id="db-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Books, Subscriptions, Recipes"
            autoFocus
          />
        </InputField>
        <IconPicker value={icon} onChange={setIcon} />
      </form>
    </InlineForm>
  );
}
