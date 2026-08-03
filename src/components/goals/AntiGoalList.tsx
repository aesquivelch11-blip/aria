import { Plus, Shield, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as antiGoalsRepo from "../../db/repositories/anti_goals";
import type { AntiGoal } from "../../db/types";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";

interface AntiGoalListProps {
  bigGoalId: number;
  onMutation?: () => void;
}

export function AntiGoalList({ bigGoalId, onMutation }: AntiGoalListProps) {
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setAntiGoals(await antiGoalsRepo.getAntiGoalsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load guardrails.");
    }
  }, [bigGoalId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async () => {
    if (!title.trim()) return;
    await antiGoalsRepo.createAntiGoal({
      big_goal_id: bigGoalId,
      title: title.trim(),
    });
    setTitle("");
    setShowForm(false);
    await load();
    onMutation?.();
  };

  const handleDeleteClick = (id: number) => {
    setConfirmingId(id);
  };

  const handleDeleteConfirm = async () => {
    if (confirmingId === null) return;
    setDeleteBusy(true);
    try {
      await antiGoalsRepo.deleteAntiGoal(confirmingId);
      setConfirmingId(null);
      await load();
      onMutation?.();
    } catch {
      setConfirmingId(null);
      setError("Couldn't delete the guardrail. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteCancel = () => {
    setConfirmingId(null);
  };

  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}

      {antiGoals.length > 0 && (
        <ul aria-label="Guardrails" className="divide-y divide-border">
          {antiGoals.map((antiGoal) => (
            <li key={antiGoal.id} className="flex items-start gap-2 py-3">
              <Shield
                aria-hidden="true"
                size={14}
                strokeWidth={1.5}
                className="mt-0.5 flex-shrink-0 text-accent"
              />
              <span className="min-w-0 flex-1 break-words text-sm text-text">
                {antiGoal.title}
              </span>
              <IconButton
                variant="danger"
                label={`Delete guardrail: ${antiGoal.title}`}
                onClick={() => handleDeleteClick(antiGoal.id)}
                icon={<X aria-hidden="true" size={14} />}
              />
            </li>
          ))}
        </ul>
      )}

      {showForm ? (
        <div className="motion-inline-form-enter flex flex-col gap-2 sm:flex-row sm:items-start">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What don't you want to sacrifice?"
            className="min-h-10 min-w-0 flex-1 rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAdd();
            }}
          />
          <Button onClick={handleAdd} disabled={!title.trim()}>
            Add
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setShowForm(false);
              setTitle("");
            }}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Guardrail
        </Button>
      )}
      <ConfirmDialog
        open={confirmingId !== null}
        busy={deleteBusy}
        title="Delete this guardrail?"
        message="This cannot be undone."
        confirmLabel="Delete guardrail permanently"
        cancelLabel="Keep guardrail"
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteBusy) handleDeleteCancel();
        }}
      />
    </div>
  );
}
