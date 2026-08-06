import { useRef, useState } from "react";
import { clampColumnWidth, MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from "../../lib/databaseViews";
import { cn } from "../../lib/utils";

const KEYBOARD_STEP = 16;

export interface ColumnResizeHandleProps {
  width: number;
  /** Called continuously while dragging, for live visual feedback. */
  onResize: (width: number) => void;
  /** Called once the drag (or a keyboard nudge) settles on a final width. */
  onResizeEnd: (width: number) => void;
}

// Notion-style thin draggable border on the right edge of a header cell.
// Pointer capture keeps the drag tracking even if the cursor leaves the
// handle's small hit area mid-drag.
export function ColumnResizeHandle({
  width,
  onResize,
  onResizeEnd,
}: ColumnResizeHandleProps) {
  const startXRef = useRef(0);
  const startWidthRef = useRef(width);
  const lastWidthRef = useRef(width);
  const [dragging, setDragging] = useState(false);

  function widthFromEvent(e: { clientX: number }): number {
    return clampColumnWidth(startWidthRef.current + (e.clientX - startXRef.current));
  }

  function endDrag(width: number) {
    setDragging(false);
    onResizeEnd(width);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    startXRef.current = e.clientX;
    startWidthRef.current = width;
    lastWidthRef.current = width;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    lastWidthRef.current = widthFromEvent(e);
    onResize(lastWidthRef.current);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    onResizeEnd(widthFromEvent(e));
  }

  // A cancelled drag (touch scroll interrupt, alt-tab, element removal) must
  // still settle on the last live width — otherwise the resize is silently
  // dropped and the handle stays "dragging" until the next pointerdown.
  function handlePointerCancel(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    onResizeEnd(lastWidthRef.current);
  }

  function handleLostPointerCapture() {
    if (!dragging) return;
    endDrag(lastWidthRef.current);
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: interactive, keyboard-focusable splitter (WAI-ARIA "window splitter" pattern) — <hr> cannot carry tabIndex/keydown semantics.
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize column"
      aria-valuenow={Math.round(width)}
      aria-valuemin={MIN_COLUMN_WIDTH}
      aria-valuemax={MAX_COLUMN_WIDTH}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          onResizeEnd(clampColumnWidth(width - KEYBOARD_STEP));
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onResizeEnd(clampColumnWidth(width + KEYBOARD_STEP));
        }
      }}
      className="group absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none select-none outline-none"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors duration-[var(--motion-duration-base)]",
          "group-hover:bg-accent-border-hover group-focus-visible:bg-accent",
          dragging && "bg-accent",
        )}
      />
    </div>
  );
}
