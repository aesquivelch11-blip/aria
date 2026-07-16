import { useState, useEffect } from "react";
import { Shield, Plus, X } from "lucide-react";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { cn } from "../../lib/utils";
import type { AntiGoal } from "../../db/types";
import * as antiGoalsRepo from "../../db/repositories/anti_goals";

interface AntiGoalListProps {
  bigGoalId: number;
}

export function AntiGoalList({ bigGoalId }: AntiGoalListProps) {
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = async () => {
    try {
      setError(null);
      setAntiGoals(await antiGoalsRepo.getAntiGoalsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load guardrails.");
    }
  };

  useEffect(() => { load(); }, [bigGoalId]);

  const handleAdd = async () => {
    if (!title.trim()) return;
    await antiGoalsRepo.createAntiGoal({ big_goal_id: bigGoalId, title: title.trim() });
    setTitle("");
    setShowForm(false);
    load();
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
    } catch {
      setConfirmingId(null);
      setError("Couldn't delete the anti-goal. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteCancel = () => {
    setConfirmingId(null);
  };

  return (
    <div className="space-y-2">
      <div className="rounded-button border border-accent/20 bg-accent/5 p-2">
        <p className="flex items-center gap-1 text-xs text-text-secondary">
          <Shield size={12} strokeWidth={1.5} className="text-accent" />
          Anti-Goals are guardrails — things you don't want to sacrifice while pursuing your goal.
          Example: "Never travel more than 10 nights per month."
        </p>
      </div>
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}

      {antiGoals.map((ag) => (
        <div key={ag.id} className="flex items-center gap-2 rounded-card border border-border bg-surface px-4 py-3">
          <Shield size={14} strokeWidth={1.5} className="text-accent" />
          <span className="flex-1 text-sm text-text">{ag.title}</span>
          <IconButton
            variant="danger"
            label="Delete anti-goal"
            onClick={() => handleDeleteClick(ag.id)}
            icon={<X size={14} />}
          />
        </div>
      ))}

      {showForm ? (
        <div className="motion-inline-form-enter flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What don't you want to sacrifice?"
            autoFocus
            className="flex-1 rounded-input border border-border bg-surface px-3 py-1.5 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
            onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
          />
          <Button onClick={handleAdd} disabled={!title.trim()}>Add</Button>
          <Button variant="ghost" onClick={() => { setShowForm(false); setTitle(""); }}>Cancel</Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Guardrail
        </Button>
      )}
      <ConfirmDialog
        open={confirmingId !== null}
        busy={deleteBusy}
        title="Delete this anti-goal?"
        message="This cannot be undone."
        confirmLabel="Delete anti-goal permanently"
        cancelLabel="Keep anti-goal"
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteBusy) handleDeleteCancel();
        }}
      />
    </div>
  );
}
