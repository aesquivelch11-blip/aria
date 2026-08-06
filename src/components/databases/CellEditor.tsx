import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type {
  ColumnType,
  DatabaseColumnConfig,
  RelationTargetType,
  SelectOption,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { useCloseOnOutsideClick } from "../../lib/useCloseOnOutsideClick";
import { RelationPicker } from "./RelationPicker";

const ALL_TARGETS: RelationTargetType[] = [
  "note",
  "task",
  "project",
  "goal",
  "checkpoint",
  "mission",
];

type MoveDir = "up" | "down" | "left" | "right";

// Spreadsheet keys shared by every cell editor. "commit" editors save their
// draft then move (text/number/multi-select); "navigate" editors move only,
// because their value already committed on change (date/select) or on click
// (rating). Text/number pass caretEdges so left/right arrows only move at the
// caret edge and in-cell text editing keeps working. Rating passes
// handleEnterTab=false so Enter/Tab keep their native button behavior (the
// star grid must stay keyboard-walkable).
function handleEditorKeyDown(
  e: ReactKeyboardEvent,
  mode: "commit" | "navigate",
  callbacks: {
    commit?: (dir?: MoveDir) => void;
    cancel: () => void;
    move?: (dir: MoveDir) => void;
  },
  options: { caretEdges?: boolean; handleEnterTab?: boolean } = {},
) {
  const { commit, cancel, move } = callbacks;
  const { caretEdges = false, handleEnterTab = true } = options;
  const target = e.currentTarget as HTMLInputElement;
  const commitOrMove = (dir: MoveDir) => {
    if (mode === "commit") commit?.(dir);
    else move?.(dir);
  };

  if (e.key === "Enter" && handleEnterTab) {
    commitOrMove(e.shiftKey ? "up" : "down");
  } else if (e.key === "Tab" && handleEnterTab) {
    e.preventDefault();
    commitOrMove(e.shiftKey ? "left" : "right");
  } else if (e.key === "Escape") cancel();
  else if (e.key === "ArrowDown") {
    e.preventDefault();
    commitOrMove("down");
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    commitOrMove("up");
  } else if (e.key === "ArrowRight") {
    if (caretEdges && target.selectionStart !== target.value.length) return;
    e.preventDefault();
    commitOrMove("right");
  } else if (e.key === "ArrowLeft") {
    if (caretEdges && target.selectionStart !== 0) return;
    e.preventDefault();
    commitOrMove("left");
  }
}

interface CellEditorProps {
  columnType: ColumnType;
  config: string;
  value: string | null;
  onSubmit: (value: string | null) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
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
  onMove,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  async function commit(moveDir?: MoveDir) {
    if (submitted.current) return;
    submitted.current = true;
    try {
      await onSubmit(draft);
      if (moveDir) onMove?.(moveDir);
    } catch {
      // per-cell error already renders; stay in place
    }
  }

  return (
    <input
      ref={ref}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "commit", { commit, cancel: onCancel }, {
          caretEdges: true,
        })
      }
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function NumberEditor({
  value,
  onSubmit,
  onCancel,
  onMove,
}: {
  value: string;
  // null = cleared cell (a blank number/currency cell really means empty).
  onSubmit: (v: string | null) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  async function commit(moveDir?: MoveDir) {
    if (submitted.current) return;
    submitted.current = true;
    try {
      if (draft.trim() === "") {
        // A blank number/currency cell really means empty (story 29).
        await onSubmit(null);
      } else {
        // ponytail: reject partial inputs like "." or "1."
        const num = Number(draft);
        await onSubmit(Number.isNaN(num) ? value : String(num));
      }
      if (moveDir) onMove?.(moveDir);
    } catch {
      // per-cell error already renders; stay in place
    }
  }

  return (
    <input
      ref={ref}
      type="number"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "commit", { commit, cancel: onCancel }, {
          caretEdges: true,
        })
      }
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-right text-sm tabular-nums text-text outline-none"
    />
  );
}

function DateEditor({
  value,
  onSubmit,
  onCancel,
  onMove,
}: {
  value: string;
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    (ref.current as HTMLInputElement | null)?.showPicker?.();
  }, []);

  // Notion-style cell editors close when the user clicks elsewhere; unlike
  // text/number/select inputs, a bare <input type=date> has no onBlur that
  // fires reliably for outside clicks, so it stays stuck open without this.
  useCloseOnOutsideClick(ref, onCancel);

  return (
    <input
      ref={ref}
      type="date"
      value={value}
      onChange={(e) => onSubmit(e.target.value)}
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "navigate", { cancel: onCancel, move: onMove })
      }
      className="w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none"
    />
  );
}

function SelectEditor({
  value,
  options,
  onSubmit,
  onCancel,
  onMove,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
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
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "navigate", { cancel: onCancel, move: onMove })
      }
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
  onMove,
}: {
  value: string;
  options: SelectOption[];
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
  const [draft, setDraft] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  });
  const submitted = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  function toggle(id: string) {
    setDraft((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  }

  async function apply(moveDir?: MoveDir) {
    if (submitted.current) return;
    submitted.current = true;
    try {
      await onSubmit(JSON.stringify(draft));
      if (moveDir) onMove?.(moveDir);
    } catch {
      // per-cell error already renders; stay in place
    }
  }

  // Save the draft when the user clicks elsewhere, matching the save-on-
  // blur behavior of the text/number/select editors (a bare <div> has no
  // native blur event, so it would otherwise stay stuck open).
  useCloseOnOutsideClick(rootRef, () => void apply());

  return (
    <div
      ref={rootRef}
      className="rounded-sm border border-accent bg-surface-elevated p-2"
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "commit", {
          commit: apply,
          cancel: onCancel,
          move: onMove,
        })
      }
    >
      <div className="flex flex-wrap gap-1">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => toggle(opt.id)}
            className={cn(
              "rounded-full px-2 py-0.5 text-xs transition-colors duration-[var(--motion-duration-base)]",
              draft.includes(opt.id)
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
          onClick={() => void apply("down")}
          className="text-xs text-accent hover:text-accent-hover"
        >
          Apply
        </button>
      </div>
    </div>
  );
}

function RatingEditor({
  value,
  max,
  onSubmit,
  onCancel,
  onMove,
}: {
  value: string;
  max: number;
  onSubmit: (v: string) => void;
  onCancel: () => void;
  onMove?: (dir: MoveDir) => void;
}) {
  const current = Number(value) || 0;
  const rootRef = useRef<HTMLDivElement>(null);

  // A star click already commits immediately, so an outside click only
  // needs to close the picker (no draft to save), unlike MultiSelectEditor.
  useCloseOnOutsideClick(rootRef, onCancel);

  return (
    <div
      ref={rootRef}
      className="flex gap-1"
      onKeyDown={(e) =>
        handleEditorKeyDown(e, "navigate", { cancel: onCancel, move: onMove }, {
          handleEnterTab: false,
        })
      }
    >
      {Array.from({ length: max }, (_, i) => i + 1).map((rating) => (
        <button
          key={rating}
          type="button"
          onClick={() => onSubmit(String(rating))}
          className={cn(
            "h-5 w-5 rounded-full transition-colors duration-[var(--motion-duration-base)]",
            rating <= current
              ? "bg-accent"
              : "border border-border hover:border-accent-border-hover",
          )}
          aria-label={`${rating} of ${max}`}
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
  onMove,
}: CellEditorProps) {
  const cfg = parseConfig(config);
  const safeValue = value ?? "";

  // ponytail: date/select commit on change and rating/relation commit on
  // click, so their Enter/Tab moves are pure navigation (no pending save to
  // await); text/number/multi-select await their commit and only move on
  // success. absorb swallows save errors for the commit-on-change editors.
  const absorb = (v: string | null) =>
    void Promise.resolve(onSubmit(v)).catch(() => undefined);

  switch (columnType) {
    case "text":
    case "url":
      return (
        <TextEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "number":
    case "currency":
      return (
        <NumberEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "date":
      return (
        <DateEditor
          value={safeValue}
          onSubmit={absorb}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "select":
      return (
        <SelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={absorb}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "multi_select":
      return (
        <MultiSelectEditor
          value={safeValue}
          options={cfg.options ?? []}
          onSubmit={onSubmit}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "rating":
      return (
        <RatingEditor
          value={safeValue}
          max={cfg.max ?? 5}
          onSubmit={absorb}
          onCancel={onCancel}
          onMove={onMove}
        />
      );

    case "relation":
      return (
        <RelationPicker
          value={value}
          targets={cfg.targets ?? ALL_TARGETS}
          onSubmit={absorb}
          onCancel={onCancel}
        />
      );

    default:
      return (
        <TextEditor
          value={safeValue}
          onSubmit={onSubmit}
          onCancel={onCancel}
          onMove={onMove}
        />
      );
  }
}
