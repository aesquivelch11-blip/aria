// Edge "+" affordances (ticket 07): a ghost "+" at the header's right end
// opens a Column type picker, and a ghost "+" at the bottom-left of the
// rows area adds a Row and focuses its Title Cell. Both stay hidden until
// hover or keyboard focus reveals them (see AriaGridTheme.css).
import { Plus } from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import type { GridApi } from "@ag-grid-community/core";
import type { ColumnType } from "../../../db/types";
import { GridMenuItem, GridMenuPortal } from "./GridMenuPortal";
import type { GridRowData } from "./gridCells";

const COLUMN_TYPE_OPTIONS: { type: ColumnType; label: string }[] = [
  { type: "text", label: "Text" },
  { type: "number", label: "Number" },
  { type: "date", label: "Date" },
  { type: "select", label: "Select" },
  { type: "multi_select", label: "Multi-select" },
  { type: "checkbox", label: "Checkbox" },
  { type: "url", label: "URL" },
  { type: "currency", label: "Currency" },
  { type: "rating", label: "Rating" },
  { type: "relation", label: "Relation" },
];

export interface EdgePlusButtonsProps {
  gridApiRef: RefObject<GridApi<GridRowData> | null>;
  onAddColumn: (type: ColumnType) => void;
  onAddRow: () => Promise<number | undefined>;
  onPickerOpenChange: (open: boolean) => void;
}

export function EdgePlusButtons({
  gridApiRef,
  onAddColumn,
  onAddRow,
  onPickerOpenChange,
}: EdgePlusButtonsProps) {
  const colBtnRef = useRef<HTMLButtonElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  function setPicker(open: boolean) {
    setPickerOpen(open);
    onPickerOpenChange(open);
  }

  function pickType(type: ColumnType) {
    onAddColumn(type);
    setPicker(false);
  }

  async function handleAddRow() {
    const id = await onAddRow();
    const api = gridApiRef.current;
    if (!api || id == null) return;
    // AG Grid applies new rowData asynchronously; retry briefly until the
    // row node exists (mirrors the prototype's addRowAndFocus).
    let tries = 0;
    const focusNewRow = () => {
      tries += 1;
      const node = api.getRowNode(String(id));
      if (!node && tries < 20) {
        window.setTimeout(focusNewRow, 25);
        return;
      }
      if (!node || node.rowIndex == null) return;
      api.ensureNodeVisible(node, "bottom");
      api.startEditingCell({ rowIndex: node.rowIndex, colKey: "title" });
    };
    focusNewRow();
  }

  return (
    <>
      <div className="ag-edge ag-edge-col">
        <button
          ref={colBtnRef}
          type="button"
          className="ag-edge-btn"
          aria-label="New column"
          aria-haspopup="menu"
          aria-expanded={pickerOpen}
          onClick={() => setPicker(!pickerOpen)}
        >
          <Plus aria-hidden="true" />
        </button>
        {pickerOpen && (
          <GridMenuPortal
            anchorRef={colBtnRef}
            label="New column"
            onClose={() => setPicker(false)}
          >
            <div className="grid grid-cols-2 gap-0.5 p-1">
              {COLUMN_TYPE_OPTIONS.map(({ type, label }) => (
                <GridMenuItem key={type} onSelect={() => pickType(type)}>
                  {label}
                </GridMenuItem>
              ))}
            </div>
          </GridMenuPortal>
        )}
      </div>
      <div className="ag-edge-row-zone">
        <div className="ag-edge ag-edge-row">
          <button
            type="button"
            className="ag-edge-btn"
            aria-label="Add row"
            onClick={() => void handleAddRow()}
          >
            <Plus aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}
