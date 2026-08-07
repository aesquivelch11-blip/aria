// Shared portaled menu for the grid's Column and Row ⋮ menus (ticket 06).
// AG Grid clips anything positioned inside a cell/header, and React's
// delegated events don't reach body-portaled content in this app (see
// gridEditors.tsx), so this renders to document.body and closes via native
// listeners instead of onBlur/bubbling.
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

const MENU_WIDTH = 180;
const ESTIMATED_MENU_HEIGHT = 260;

export interface GridMenuPortalProps {
  anchorRef: RefObject<HTMLElement | null>;
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** Portaled `role="menu"` panel anchored to a trigger button. Flips above the
 *  anchor or to the left edge when the default position would run off the
 *  viewport, so it never truncates on the grid's last Column or last Row. */
export function GridMenuPortal({
  anchorRef,
  label,
  onClose,
  children,
}: GridMenuPortalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      onClose();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anchorRef, onClose]);

  const anchor = anchorRef.current;
  if (!anchor) return null;
  const rect = anchor.getBoundingClientRect();
  const openUp = rect.bottom + ESTIMATED_MENU_HEIGHT > window.innerHeight;
  const openLeft = rect.left + MENU_WIDTH > window.innerWidth - 8;

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      style={{
        position: "fixed",
        minWidth: MENU_WIDTH,
        zIndex: 1000,
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        ...(openLeft
          ? { right: Math.max(8, window.innerWidth - rect.right) }
          : { left: rect.left }),
      }}
      className="rounded-card border border-border bg-surface-elevated py-1 shadow-lift outline-none"
    >
      {children}
    </div>,
    document.body,
  );
}

export function GridMenuItem({
  onSelect,
  danger,
  disabled,
  children,
}: {
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={`w-full px-3 py-1.5 text-left text-sm hover:bg-surface disabled:opacity-40 disabled:hover:bg-transparent ${
        danger ? "text-danger" : "text-text"
      }`}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

export function GridMenuDivider() {
  return <div role="separator" className="my-1 border-t border-border" />;
}
