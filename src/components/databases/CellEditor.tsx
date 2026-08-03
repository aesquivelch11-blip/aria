import { useEffect, useRef, useState } from "react";
import type {
  ColumnType,
  DatabaseColumnConfig,
  RelationTargetType,
  SelectOption,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { RelationPicker } from "./RelationPicker";

const ALL_TARGETS: RelationTargetType[] = [
  "note",
  "task",
  "project",
  "goal",
  "checkpoint",
  "mission",
];

interface CellEditorProps {
  columnType: ColumnType;
  config: string;
  value: string | null;
  onSubmit: (value: string | null) => void;
  onCancel: () => void;
}

function parseConfig(config: string): DatabaseColumnConfig {
  try {
    return JSON.parse(config) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function TextEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function commit() {
    if (submitted.current) return;
    submitted.current = true;
    onSubmit(draft);
  }

  return (
    <input
      ref={ref}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function NumberEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function commit() {
    if (submitted.current) return;
    submitted.current = true;
    // ponytail: reject partial inputs like "." or "1."
    const num = Number(draft);
    onSubmit(isNaN(num) ? value : String(num));
  }

  return (
    <input
      ref={ref}
      type="number"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-right text-sm tabular-nums text-text outline-none"
    />
  );
}

function DateEditor({
  value,
  onSubmit,
  onCancel,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    (ref.current as HTMLInputElement | null)?.showPicker?.();
  }, []);

  return (
    <input
      ref={ref}
      type="date"
      value={value}
      onChange={(e) => onSubmit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function SelectEditor({
  value,
  options,
  onSubmit,
  onCancel,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <select
      ref={ref}
      value={value}
      onChange={(e) => onSubmit(e.target.value)}
      onBlur={() => onCancel()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    >
      <option value="">None</option>
      {options.map((opt) => (
        <option key={opt.id} value={opt.id}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function MultiSelectEditor({
  value,
  options,
  onSubmit,
  onCancel,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
}) {
  let selected: string[] = [];
  try {
    selected = JSON.parse(value) as string[];
  } catch {
    // empty
  }

  function toggle(id: string) {
    const next = selected.includes(id)
      ? selected.filter((s) => s !== id)
      : [...selected, id];
    onSubmit(JSON.stringify(next));
  }

  return (
    <div className="rounded-sm border border-accent bg-surface-elevated p-2">
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => toggle(opt.id)}
            className={cn(
              "rounded-full px-2 py-0.5 text-xs transition-colors duration-[var(--motion-duration-base)]",
              selected.includes(opt.id)
                ? "bg-accent-surface-selected text-accent"
                : "border border-border text-text-tertiary hover:border-accent-border-hover",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-end">
        <button
          type="button"
          onClick={() => onSubmit(JSON.stringify(selected))}
          className="text-xs text-accent hover:text-accent-hover"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function CheckboxEditor({
  value,
  onSubmit,
}: {
  value: string;
  onSubmit: (v: string) => void;
}) {
  useEffect(() => {
    onSubmit(value === "1" ? "0" : "1");
    // ponytail: fire once on mount, no cleanup needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function RatingEditor({
  value,
  max,
  onSubmit,
}: {
  value: string;
  max: number;
  onSubmit: (v: string) => void;
}) {
  const current = Number(value) || 0;

  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onSubmit(String(i + 1))}
          className={cn(
            "h-5 w-5 rounded-full transition-colors duration-[var(--motion-duration-base)]",
            i < current
              ? "bg-accent"
              : "border border-border hover:border-accent-border-hover",
          )}
          aria-label={`${i + 1} of ${max}`}
        />
      ))}
    </div>
  );
}

export function CellEditor({
  columnType,
  config,
  value,
  onSubmit,
  onCancel,
}: CellEditorProps) {
  const cfg = parseConfig(config);
  const safeValue = value ?? "";

  switch (columnType) {
    case "text":
    case "url":
      return (
        <TextEditor value={safeValue} onSubmit={onSubmit} onCancel={onCancel} />
      );

    case "number":
    case "currency":
      return (
        <NumberEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "date":
      return (
        <DateEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "select":
      return (
        <SelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "multi_select":
      return (
        <MultiSelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    case "checkbox":
      return <CheckboxEditor value={safeValue} onSubmit={onSubmit} />;

    case "rating":
      return (
        <RatingEditor
          value={safeValue}
          max={cfg.max ?? 5}
          onSubmit={onSubmit}
        />
      );

    case "relation":
      return (
        <RelationPicker
          value={value}
          targets={cfg.targets ?? ALL_TARGETS}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      );

    default:
      return (
        <TextEditor value={safeValue} onSubmit={onSubmit} onCancel={onCancel} />
      );
  }
}
