import type { CustomCellEditorProps } from "@ag-grid-community/react";
import { useEffect, useRef } from "react";
// In-place cell editors for the editable Column types (ticket 02: text,
// number, date). Each editor is a controlled input: it renders the grid's
// `initialValue`, pushes every keystroke back through `onValueChange`, and
// lets the grid's own key handling finish the edit — Enter commits, Escape
// cancels (the grid restores the pre-edit value), Tab moves on. Revert and
// navigation stay AG Grid's job so we don't hand-roll event handling that
// fights the grid.
//
// Editors never touch the store; a committed edit reaches the workspace only
// through the canvas's `onCellValueChanged` seam (spec decision 2).
import type { GridRowData } from "./gridCells";

type EditorProps = CustomCellEditorProps<GridRowData, string | null>;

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
