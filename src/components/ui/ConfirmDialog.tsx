import { useEffect, useId, useRef } from "react";
import { Button } from "./Button";
import { DialogBackdrop, DialogSurface } from "./DialogSurface";
import { cn } from "../../lib/utils";
import { useDialogExit } from "../../lib/useDialogExit";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  busy = false,
}: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const prevFocusRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCancelRef.current = onCancel;
    busyRef.current = busy;
  });

  const { visible, exiting, handleClose } = useDialogExit(open);
  const skipNextCloseRef = useRef(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: rerun once the dialog DOM mounts (visible flips true a render after open), even though only dialogRef is read.
  useEffect(() => {
    if (!open) return;

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    rafRef.current = requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });

    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!busyRef.current) onCancelRef.current();
        return;
      }
      if (e.key === "Tab") {
        const focusable =
          dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    dialog.addEventListener("keydown", handleKeyDown);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      dialog.removeEventListener("keydown", handleKeyDown);
      const prev = prevFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
    // visible flips true one render after open (via useDialogExit's own
    // effect), so dialogRef.current is still null on the render where this
    // effect first sees open=true; rerun once the dialog DOM actually mounts.
  }, [open, visible]);

  useEffect(() => {
    if (skipNextCloseRef.current) {
      skipNextCloseRef.current = false;
      return;
    }
    if (!open && !visible && !exiting) onCancel();
  }, [open, visible, exiting, onCancel]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <DialogBackdrop
        exiting={exiting}
        onMouseDown={() => {
          if (!busy) handleClose();
        }}
      />
      <DialogSurface
        ref={dialogRef}
        exiting={exiting}
        // biome-ignore lint/a11y/useSemanticElements: native <dialog> changes the focus-trap behavior; the DialogSurface pattern is intentional.
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
        tabIndex={-1}
        className="bg-surface p-6"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="mb-2 text-lg font-semibold text-text">
          {title}
        </h2>
        {message && (
          <p id={messageId} className="mb-4 text-sm text-text-secondary">
            {message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            ref={cancelRef}
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? "Deleting…" : confirmLabel}
          </Button>
        </div>
      </DialogSurface>
    </div>
  );
}
