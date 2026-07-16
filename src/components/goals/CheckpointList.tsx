import { useState, useEffect } from "react";
import { Check, ChevronRight, Circle, Plus, X, Trash2 } from "lucide-react";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { CheckpointForm, type CheckpointFormData } from "./CheckpointForm";
import { cn } from "../../lib/utils";
import type { CheckpointGoal, DailySystem } from "../../db/types";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailySystemForm } from "./DailySystemForm";
import { DailySystemList } from "./DailySystemList";

interface CheckpointListProps {
  bigGoalId: number;
}

export function CheckpointList({ bigGoalId }: CheckpointListProps) {
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkpointPendingDelete, setCheckpointPendingDelete] = useState<CheckpointGoal | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = async () => {
    try {
      setError(null);
      setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load checkpoints.");
    }
  };

  useEffect(() => { load(); }, [bigGoalId]);

  const handleAdd = async (data: CheckpointFormData) => {
    await checkpointsRepo.createCheckpoint({ big_goal_id: bigGoalId, title: data.title, description: data.description, sort_order: checkpoints.length });
    setShowForm(false);
    load();
  };

  const handleToggle = async (id: number, completed: number) => {
    if (completed === 0) await checkpointsRepo.markCheckpointComplete(id);
    else await checkpointsRepo.markCheckpointIncomplete(id);
    load();
  };

  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
      {checkpoints.map((cp) => (
        <Card key={cp.id} padding="compact">
          <div className="flex items-start gap-3">
            <button
              role="checkbox"
              aria-checked={cp.completed === 1}
              aria-label={cp.completed === 1 ? `Mark ${cp.title} incomplete` : `Mark ${cp.title} complete`}
              onClick={() => handleToggle(cp.id, cp.completed)} className="mt-0.5">
              {cp.completed === 1 ? (
                <Check size={18} strokeWidth={2} className="text-accent" />
              ) : (
                <Circle size={18} strokeWidth={1.5} className="text-text-tertiary" />
              )}
            </button>
            <div className="flex-1">
              <p className={cn("text-sm text-text", cp.completed === 1 && "text-text-tertiary line-through")}>{cp.title}</p>
              {cp.description && <p className="text-xs text-text-secondary">{cp.description}</p>}
              <button
                type="button"
                aria-expanded={expandedId === cp.id}
                aria-controls={`checkpoint-systems-${cp.id}`}
                onClick={() => setExpandedId(expandedId === cp.id ? null : cp.id)}
                className="mt-1 inline-flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"
              >
                <ChevronRight
                  aria-hidden="true"
                  size={14}
                  data-open={expandedId === cp.id ? "true" : "false"}
                  className="motion-disclosure-icon"
                />
                {expandedId === cp.id ? "Hide daily systems" : "Show daily systems"}
              </button>
            </div>
            <IconButton
              label="Delete checkpoint"
              variant="danger"
              size="sm"
              onClick={() => setCheckpointPendingDelete(cp)}
              icon={<Trash2 size={14} />}
            />
          </div>
          {expandedId === cp.id && (
            <div
              id={`checkpoint-systems-${cp.id}`}
              className="motion-disclosure-enter ml-7 mt-3"
            >
              <DailySystemList checkpointId={cp.id} />
            </div>
          )}
        </Card>
      ))}
      {showForm ? (
        <Card padding="compact" className="motion-inline-form-enter">
          <CheckpointForm onSave={handleAdd} onCancel={() => setShowForm(false)} />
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
            setExpandedId((current) => current === checkpointPendingDelete.id ? null : current);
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
