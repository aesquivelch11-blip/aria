import { Check, ChevronRight, Circle, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import type { CheckpointGoal } from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { CheckpointForm, type CheckpointFormData } from "./CheckpointForm";
import { DailySystemList } from "./DailySystemList";

interface CheckpointListProps {
  bigGoalId: number;
}

export function CheckpointList({ bigGoalId }: CheckpointListProps) {
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkpointPendingDelete, setCheckpointPendingDelete] =
    useState<CheckpointGoal | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pendingToggleId, setPendingToggleId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load checkpoints.");
    }
  };

  useEffect(() => {
    load();
  }, [bigGoalId]);

  const handleAdd = async (data: CheckpointFormData) => {
    await checkpointsRepo.createCheckpoint({
      big_goal_id: bigGoalId,
      title: data.title,
      description: data.description,
      sort_order: checkpoints.length,
    });
    setShowForm(false);
    load();
  };

  const handleToggle = async (checkpoint: CheckpointGoal) => {
    if (pendingToggleId !== null) return;
    setPendingToggleId(checkpoint.id);
    setError(null);
    try {
      if (checkpoint.completed === 0) {
        await checkpointsRepo.markCheckpointComplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked complete.`);
      } else {
        await checkpointsRepo.markCheckpointIncomplete(checkpoint.id);
        setStatusMessage(`${checkpoint.title} marked incomplete.`);
      }
      await load();
    } catch {
      setError(`Couldn't update ${checkpoint.title}. Nothing was changed.`);
    } finally {
      setPendingToggleId(null);
    }
  };

  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
      {statusMessage && (
        <p role="status" aria-live="polite" className="sr-only">
          {statusMessage}
        </p>
      )}
      {checkpoints.length > 0 && (
        <div
          role="list"
          aria-label="Checkpoints"
          className="divide-y divide-border overflow-hidden rounded-card border border-border"
        >
          {checkpoints.map((cp) => (
            <div key={cp.id} role="listitem" className="px-4 py-3">
              <div className="flex items-start gap-3">
                <button
                  role="checkbox"
                  aria-checked={cp.completed === 1}
                  aria-busy={pendingToggleId === cp.id}
                  aria-label={
                    cp.completed === 1
                      ? `Mark ${cp.title} incomplete`
                      : `Mark ${cp.title} complete`
                  }
                  disabled={pendingToggleId === cp.id}
                  onClick={() => {
                    void handleToggle(cp);
                  }}
                  className="mt-0.5 disabled:cursor-wait"
                >
                  {cp.completed === 1 ? (
                    <Check size={18} strokeWidth={2} className="text-accent" />
                  ) : (
                    <Circle
                      size={18}
                      strokeWidth={1.5}
                      className="text-text-tertiary"
                    />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-sm text-text",
                      cp.completed === 1 && "text-text-tertiary line-through",
                    )}
                  >
                    {cp.title}
                  </p>
                  {cp.description && (
                    <p className="text-pretty text-xs text-text-secondary">
                      {cp.description}
                    </p>
                  )}
                  <button
                    type="button"
                    aria-expanded={expandedId === cp.id}
                    aria-controls={`checkpoint-systems-${cp.id}`}
                    onClick={() =>
                      setExpandedId(expandedId === cp.id ? null : cp.id)
                    }
                    className="pressable mt-1 inline-flex items-center gap-1 rounded-button px-1 py-0.5 text-xs text-accent transition-colors duration-[var(--motion-duration-base)] hover:text-accent-hover"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      size={14}
                      data-open={expandedId === cp.id ? "true" : "false"}
                      className="motion-disclosure-icon"
                    />
                    {expandedId === cp.id
                      ? "Hide daily systems"
                      : "Show daily systems"}
                  </button>
                </div>
                <IconButton
                  label="Delete checkpoint"
                  variant="danger"
                  size="sm"
                  onClick={() => setCheckpointPendingDelete(cp)}
                  icon={<Trash2 aria-hidden="true" size={14} />}
                />
              </div>
              {expandedId === cp.id && (
                <div
                  id={`checkpoint-systems-${cp.id}`}
                  className="motion-disclosure-enter ms-7 mt-3 border-t border-border pt-3"
                >
                  <DailySystemList checkpointId={cp.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {showForm ? (
        <Card padding="compact" className="motion-inline-form-enter">
          <CheckpointForm
            onSave={handleAdd}
            onCancel={() => setShowForm(false)}
          />
        </Card>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Checkpoint
        </Button>
      )}
      <ConfirmDialog
        open={checkpointPendingDelete !== null}
        busy={deleteBusy}
        title="Delete this checkpoint?"
        message="This also deletes its daily systems and logs. This cannot be undone."
        confirmLabel="Delete checkpoint permanently"
        cancelLabel="Keep checkpoint"
        onConfirm={async () => {
          if (!checkpointPendingDelete) return;
          setDeleteBusy(true);
          try {
            await checkpointsRepo.deleteCheckpoint(checkpointPendingDelete.id);
            setCheckpointPendingDelete(null);
            setExpandedId((current) =>
              current === checkpointPendingDelete.id ? null : current,
            );
            await load();
          } catch {
            setCheckpointPendingDelete(null);
            setError("Couldn't delete the checkpoint. Nothing was changed.");
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setCheckpointPendingDelete(null);
        }}
      />
    </div>
  );
}
