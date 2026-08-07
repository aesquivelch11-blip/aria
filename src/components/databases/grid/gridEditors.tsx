import type { CustomCellEditorProps } from "@ag-grid-community/react";
import { useEffect, useMemo, useRef, useState } from "react";
// In-place cell editors for the editable Column types. Text/number/date are
// controlled inputs that push keystrokes through `onValueChange` and let AG
// Grid's key handling finish the edit. Select and multi_select are custom
// popup editors (spec decision 4): an untruncated panel listing the Column's
// options by label (never raw ids). Clicking commits; Enter commits; Escape
// reverts by restoring the original value before the grid cancels the edit;
// click-outside commits when AG Grid closes the popup.
//
// Editors never touch the store; a committed edit reaches the workspace only
// through the canvas's `onCellValueChanged` seam (spec decision 2).
import type { DatabaseColumnConfig } from "../../../db/types";
import type { RelationTargetType } from "../../../db/types";
import { RelationPicker } from "../RelationPicker";
import type { GridRowData } from "./gridCells";

const ALL_RELATION_TARGETS: RelationTargetType[] = [
  "note",
  "task",
  "project",
  "goal",
  "checkpoint",
  "mission",
];

type EditorProps = CustomCellEditorProps<GridRowData, string | null> & {
  /** The Column's config (options), passed via cellEditorParams. */
  config?: DatabaseColumnConfig;
};

/** Shared styling for the in-cell editors. */
const INPUT_CLASS =
  "h-full w-full rounded-sm border border-accent bg-surface-elevated px-2 py-1 text-sm text-text outline-none";

/** Focus + select the input the moment the editor mounts. */
function useAutofocus(ref: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, [ref]);
}

/** One controlled editor per input type; the column type only varies the
 *  native `<input type>`. AG Grid commits/cancels via its own key handling. */
function createEditor(inputType: "text" | "number" | "date") {
  return function CellEditor(props: EditorProps) {
    const ref = useRef<HTMLInputElement>(null);
    useAutofocus(ref);
    const value = props.value ?? "";
    return (
      <input
        ref={ref}
        type={inputType}
        className={INPUT_CLASS}
        value={value}
        onChange={(e) => props.onValueChange(e.target.value || null)}
      />
    );
  };
}

export const TextEditor = createEditor("text");
export const NumberEditor = createEditor("number");
export const DateEditor = createEditor("date");

/* ── rating editor ────────────────────────────────────────────────── */

const STAR_PATH =
  "M8 1.5l2 4.05 4.47.65-3.23 3.15.76 4.45L8 11.6l-4 2.2.76-4.45L1.53 6.2 6 5.55z";

/** Rating editor: an in-cell row of star buttons (spec decision 3). The
 *  chosen star commits immediately via `onValueChange` + `stopEditing`. */
export function RatingEditor({ value, config, onValueChange, stopEditing }: EditorProps) {
  const max = config?.max ?? 5;
  const rating = value == null ? 0 : Number(value) || 0;
  return (
    <span className="ag-rating ag-rating-editor">
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          className="ag-rating-btn"
          aria-label={`Rate ${i + 1} of ${max}`}
          onClick={() => {
            onValueChange(String(i + 1));
            stopEditing();
          }}
        >
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className={`ag-rating-star ${
              i < rating ? "ag-rating-star-filled" : "ag-rating-star-empty"
            }`}
          >
            <path d={STAR_PATH} />
          </svg>
        </button>
      ))}
    </span>
  );
}

/* ── relation editor ──────────────────────────────────────────────── */

/** Relation editor: reuses the app's RelationPicker (spec decision 3) to
 *  search and pick target entities from the DB search index. Each add/remove
 *  commits through `onValueChange` and closes; Escape/outside-click close
 *  without a change. Relations stay outward-only (ADR-0003). */
export function RelationEditor({
  value,
  config,
  onValueChange,
  stopEditing,
}: EditorProps) {
  return (
    <RelationPicker
      value={value ?? null}
      targets={config?.targets ?? ALL_RELATION_TARGETS}
      onSubmit={(next) => {
        onValueChange(next);
        stopEditing();
      }}
      onCancel={stopEditing}
    />
  );
}

/* ── popup editors (select, multi_select) ─────────────────────────── */

/** Panel shared by the popup editors: focusable so Enter/Escape land here. */
function usePanelFocus(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    ref.current?.focus();
  }, [ref]);
}

/** A single-select option row: color dot + label. Hover highlights, click
 *  commits the id. */
function SelectOptionRow({
  option,
  selected,
  onHighlight,
  onSelect,
}: {
  option: { id: string; label: string; color: string };
  selected: boolean;
  onHighlight: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={`ag-select-option ${selected ? "ag-select-option-on" : ""}`}
      onClick={() => onSelect(option.id)}
      onMouseEnter={() => onHighlight(option.id)}
    >
      {option.color && (
        <span
          aria-hidden="true"
          className="ag-chip-dot"
          style={{ backgroundColor: option.color }}
        />
      )}
      <span className="ag-select-option-label">{option.label}</span>
    </button>
  );
}

/** Select editor: an untruncated dropdown of the Column's options by label.
 *  The highlighted option is committed by Enter/click; Escape reverts. */
export function SelectEditor({
  value,
  config,
  onValueChange,
  stopEditing,
}: EditorProps) {
  const options = config?.options ?? [];
  // Freeze the pre-edit value at mount for Escape revert (onValueChange
  // re-renders the editor with a live `value` prop).
  const originalValue = useRef(value ?? null).current;
  const [selectedId, setSelectedId] = useState<string | null>(originalValue);
  const rootRef = useRef<HTMLDivElement>(null);
  usePanelFocus(rootRef);

  function commit(id: string | null) {
    onValueChange(id);
    stopEditing();
  }

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && selectedId != null) {
        e.preventDefault();
        e.stopPropagation();
        commit(selectedId);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        commit(originalValue); // restore the pre-edit value
      }
    };
    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, [value, selectedId]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="listbox"
      className="ag-select-panel"
    >
      {options.map((option) => (
        <SelectOptionRow
          key={option.id}
          option={option}
          selected={selectedId === option.id}
          onHighlight={setSelectedId}
          onSelect={commit}
        />
      ))}
    </div>
  );
}

/** Multi-select editor: checkboxes that toggle colored chips live; the
 *  current selection is pushed through `onValueChange` so the grid always
 *  holds the latest set. Enter/click-outside commit; Escape reverts. */
export function MultiSelectEditor({
  value,
  config,
  onValueChange,
  stopEditing,
}: EditorProps) {
  const options = config?.options ?? [];
  // onValueChange re-renders the editor with a live `value` prop, so freeze
  // the pre-edit value (and its ids) at mount for Escape revert.
  const originalValue = useRef(value ?? null).current;
  const initialIds = useMemo<string[]>(() => {
    if (originalValue == null || originalValue === "") return [];
    try {
      const parsed = JSON.parse(originalValue) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  }, [originalValue]);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initialIds),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  usePanelFocus(rootRef);

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    onValueChange(JSON.stringify([...next]));
  }

  function revert() {
    onValueChange(originalValue); // restore the pre-edit value
    stopEditing();
  }

  const selectedOptions = options.filter((o) => selected.has(o.id));

  // Native listeners (see SelectEditor): AG Grid's popup Escape handler stops
  // propagation before React's delegated events, so Enter/Escape are bound
  // on the panel element itself.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        stopEditing();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        revert();
      }
    };
    // Capture phase so this runs before AG Grid's popup Escape handler
    // (which would otherwise commit the pre-revert value).
    el.addEventListener("keydown", onKeyDown, true);
    return () => el.removeEventListener("keydown", onKeyDown, true);
  });

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="ag-multi-panel"
    >
      {selectedOptions.length > 0 && (
        <div className="ag-tags ag-multi-chips">
          {selectedOptions.map((option) => (
            <span key={option.id} className="ag-chip">
              {option.color && (
                <span
                  aria-hidden="true"
                  className="ag-chip-dot"
                  style={{ backgroundColor: option.color }}
                />
              )}
              {option.label}
            </span>
          ))}
        </div>
      )}
      <div className="ag-multi-list">
        {options.map((option) => {
          const on = selected.has(option.id);
          return (
            <label
              key={option.id}
              className={`ag-multi-row ${on ? "ag-multi-row-on" : ""}`}
            >
              <input
                type="checkbox"
                className="ag-multi-check"
                checked={on}
                aria-label={option.label}
                onChange={() => toggle(option.id)}
              />
              {option.color && (
                <span
                  aria-hidden="true"
                  className="ag-chip-dot"
                  style={{ backgroundColor: option.color }}
                />
              )}
              <span className="ag-multi-row-label">{option.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
