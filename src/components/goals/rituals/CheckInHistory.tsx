import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import type { CheckIn } from "../../../db/types";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { IconButton } from "../../ui/IconButton";
import { LoadErrorNotice } from "../../ui/LoadErrorNotice";

const TYPE_LABEL: Record<CheckIn["type"], string> = {
  monthly: "Monthly check-in",
  annual: "Annual review",
  wants_review: "Wants review",
};

export function CheckInHistory() {
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [pendingDelete, setPendingDelete] = useState<CheckIn | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setCheckIns(await checkInsRepo.getAllCheckIns());
    } catch {
      setError("Couldn't load saved check-ins.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error && checkIns.length === 0) {
    return <LoadErrorNotice message={error} onRetry={() => void load()} />;
  }
  if (checkIns.length === 0) return null;

  return (
    <section aria-labelledby="check-in-history" className="space-y-2">
      <h3 id="check-in-history" className="text-lg font-semibold text-text">
        Saved reflections
      </h3>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="space-y-2">
        {checkIns.map((checkIn) => (
          <div
            key={checkIn.id}
            className="flex items-start gap-3 rounded-button border border-border bg-surface p-3"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-text">
                  {TYPE_LABEL[checkIn.type]}
                </span>
                <span className="text-xs text-text-tertiary">
                  {checkIn.date}
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-text-secondary">
                {checkIn.content_markdown
                  .replace(/[#*`>\-]/g, "")
                  .slice(0, 100)}
              </p>
            </div>
            <IconButton
              label="Delete check-in"
              variant="danger"
              size="sm"
              onClick={() => setPendingDelete(checkIn)}
              icon={<Trash2 size={14} />}
            />
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        busy={deleteBusy}
        title="Delete this saved check-in?"
        message="This permanently deletes the saved reflection."
        confirmLabel="Delete check-in permanently"
        cancelLabel="Keep check-in"
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleteBusy(true);
          try {
            await checkInsRepo.deleteCheckIn(pendingDelete.id);
            setPendingDelete(null);
            await load();
          } catch {
            setPendingDelete(null);
            setError("Couldn't delete the check-in. Nothing was changed.");
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setPendingDelete(null);
        }}
      />
    </section>
  );
}
