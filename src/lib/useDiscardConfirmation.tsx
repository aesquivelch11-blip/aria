import { useCallback, useState } from "react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useEscapeKey } from "./useEscapeKey";

interface UseDiscardConfirmationOptions {
  dirty: boolean;
  onDiscard: () => void;
  enabled?: boolean;
}

export function useDiscardConfirmation({
  dirty,
  onDiscard,
  enabled = true,
}: UseDiscardConfirmationOptions) {
  const [showDialog, setShowDialog] = useState(false);

  const requestDiscard = useCallback(() => {
    if (dirty) {
      setShowDialog(true);
    } else {
      onDiscard();
    }
  }, [dirty, onDiscard]);

  useEscapeKey(requestDiscard, { enabled, ignoreFormFields: false });

  const discardDialog = showDialog ? (
    <ConfirmDialog
      open
      title="Discard changes?"
      message="Your unsaved changes will be lost."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      onConfirm={() => {
        setShowDialog(false);
        onDiscard();
      }}
      onCancel={() => setShowDialog(false)}
    />
  ) : null;

  return { requestDiscard, discardDialog };
}
