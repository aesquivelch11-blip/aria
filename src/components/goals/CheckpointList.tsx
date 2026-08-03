import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import type { CheckpointGoal } from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
import { InputField, SelectInput, TextInput } from "../ui/InputField";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { CheckpointForm, type CheckpointFormData } from "./CheckpointForm";
import { DailySystemList } from "./DailySystemList";

type GoalOption = { id: number; title: string };

interface CheckpointListProps {
  bigGoalId: number;
  onMutation?: () => void;
  goalOptions?: GoalOption[];
}

export function CheckpointList({
  bigGoalId,
  onMutation,
  goalOptions,
}: CheckpointListProps) {
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkpointPendingDelete, setCheckpointPendingDelete] =
    useState<CheckpointGoal | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pendingToggleId, setPendingToggleId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [editingCheckpoint, setEditingCheckpoint] =
    useState<CheckpointGoal | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editGoalId, setEditGoalId] = useState(bigGoalId);
  const [editBusy, setEditBusy] = useState(false);
  const [reorderBusy, setReorderBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
    } catch {
      setError("Couldn't load milestones.");
    }
  }, [bigGoalId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (data: CheckpointFormData) => {
    await checkpointsRepo.createCheckpoint({
      big_goal_id: bigGoalId,
      title: data.title,
      description: data.description,
      sort_order:
        Math.max(
          -1,
          ...checkpoints.map((checkpoint) => checkpoint.sort_order),
        ) + 1,
    });
    setShowForm(false);
    await load();
    onMutation?.();
  };

  const handleEditSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = editTitle.trim();
    if (!editingCheckpoint || !title || editBusy) return;

    setEditBusy(true);
    setError(null);
    try {
      await checkpointsRepo.updateCheckpoint(editingCheckpoint.id, {
        title,
        big_goal_id: editGoalId,
      });
      setEditingCheckpoint(null);
      await load();
      onMutation?.();
    } catch {
      setError(
        `Couldn't update ${editingCheckpoint.title}. Nothing was changed.`,
      );
    } finally {
      setEditBusy(false);
    }
  };

  const moveCheckpoint = async (from: number, to: number) => {
    if (reorderBusy || to < 0 || to >= checkpoints.length) return;
    const next = [...checkpoints];
    [next[from], next[to]] = [next[to], next[from]];

    setReorderBusy(true);
    setError(null);
    try {
      await checkpointsRepo.reorderCheckpoints(next.map(({ id }) => id));
      setCheckpoints(next);
      onMutation?.();
    } catch {
      setError("Couldn't reorder milestones. Nothing was changed.");
    } finally {
      setReorderBusy(false);
    }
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
      window.dispatchEvent(new Event("daily-systems-changed"));
      await load();
      onMutation?.();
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
        <output aria-live="polite" className="sr-only">
          {statusMessage}
        </output>
      )}
      {checkpoints.length > 0 && (
        <ul aria-label="Milestones" className="divide-y divide-border">
          {checkpoints.map((cp, index) => (
            <li key={cp.id} className="py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="relative h-9 w-9 flex-shrink-0">
                    <input
                      type="checkbox"
                      checked={cp.completed === 1}
                      aria-checked={cp.completed === 1}
                      aria-busy={pendingToggleId === cp.id}
                      aria-label={
                        cp.completed === 1
                          ? `Mark ${cp.title} incomplete`
                          : `Mark ${cp.title} complete`
                      }
                      disabled={pendingToggleId === cp.id}
                      onChange={() => void handleToggle(cp)}
                      className="pressable absolute inset-0 h-9 w-9 cursor-pointer appearance-none rounded-button disabled:cursor-wait"
                    />
                    {cp.completed === 1 ? (
                      <Check
                        aria-hidden="true"
                        size={18}
                        strokeWidth={2}
                        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-accent"
                      />
                    ) : (
                      <Circle
                        aria-hidden="true"
                        size={18}
                        strokeWidth={1.5}
                        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-text-tertiary"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "break-words text-sm text-text",
                        cp.completed === 1 && "text-text-tertiary line-through",
                      )}
                    >
                      {cp.title}
                    </p>
                    {cp.description && (
                      <p className="break-words text-pretty text-xs text-text-secondary">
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
                      className="pressable mt-1 inline-flex min-h-10 items-center gap-1 rounded-button px-3 py-2 text-xs text-accent transition-colors duration-[var(--motion-duration-base)] hover:bg-accent-surface-subtle hover:text-accent-hover"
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
                </div>
                <div className="ms-12 flex shrink-0 flex-wrap items-center justify-end gap-1 sm:ms-0">
                  <IconButton
                    label="Move milestone up"
                    disabled={index === 0 || reorderBusy}
                    onClick={() => void moveCheckpoint(index, index - 1)}
                    icon={<ChevronUp aria-hidden="true" size={14} />}
                  />
                  <IconButton
                    label="Move milestone down"
                    disabled={index === checkpoints.length - 1 || reorderBusy}
                    onClick={() => void moveCheckpoint(index, index + 1)}
                    icon={<ChevronDown aria-hidden="true" size={14} />}
                  />
                  <IconButton
                    label={`Edit milestone: ${cp.title}`}
                    onClick={() => {
                      setEditingCheckpoint(cp);
                      setEditTitle(cp.title);
                      setEditGoalId(cp.big_goal_id);
                    }}
                    icon={<Pencil aria-hidden="true" size={14} />}
                  />
                  <IconButton
                    label="Delete milestone"
                    variant="danger"
                    onClick={() => setCheckpointPendingDelete(cp)}
                    icon={<Trash2 aria-hidden="true" size={14} />}
                  />
                </div>
              </div>
              {editingCheckpoint?.id === cp.id && (
                <form
                  onSubmit={handleEditSave}
                  className="motion-inline-form-enter mt-3 grid gap-3 bg-surface-elevated p-4 sm:ms-12 sm:grid-cols-2"
                >
                  <InputField
                    id={`checkpoint-edit-title-${cp.id}`}
                    label="Milestone title"
                  >
                    <TextInput
                      id={`checkpoint-edit-title-${cp.id}`}
                      density="compact"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      autoFocus
                    />
                  </InputField>
                  <InputField
                    id={`checkpoint-edit-goal-${cp.id}`}
                    label="Move milestone to goal"
                  >
                    <SelectInput
                      id={`checkpoint-edit-goal-${cp.id}`}
                      density="compact"
                      value={editGoalId}
                      onChange={(event) =>
                        setEditGoalId(Number(event.target.value))
                      }
                    >
                      {(goalOptions?.length
                        ? goalOptions
                        : [{ id: bigGoalId, title: "Current goal" }]
                      ).map((goal) => (
                        <option key={goal.id} value={goal.id}>
                          {goal.title}
                        </option>
                      ))}
                    </SelectInput>
                  </InputField>
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <Button
                      type="button"
                      variant="ghost"
                      className="px-3 py-1.5"
                      disabled={editBusy}
                      onClick={() => setEditingCheckpoint(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className="px-3 py-1.5"
                      disabled={!editTitle.trim() || editBusy}
                    >
                      Save milestone
                    </Button>
                  </div>
                </form>
              )}
              {expandedId === cp.id && (
                <div
                  id={`checkpoint-systems-${cp.id}`}
                  className="motion-disclosure-enter ms-12 mt-3 border-t border-border pt-3"
                >
                  <DailySystemList checkpointId={cp.id} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {showForm ? (
        <div className="motion-inline-form-enter bg-surface-elevated p-4">
          <CheckpointForm
            onSave={handleAdd}
            onCancel={() => setShowForm(false)}
          />
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Milestone
        </Button>
      )}
      <ConfirmDialog
        open={checkpointPendingDelete !== null}
        busy={deleteBusy}
        title={`Delete "${checkpointPendingDelete?.title ?? "this milestone"}"?`}
        message="This also deletes its daily systems and logs. This cannot be undone."
        confirmLabel="Delete milestone permanently"
        cancelLabel="Keep milestone"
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
            onMutation?.();
          } catch {
            setCheckpointPendingDelete(null);
            setError("Couldn't delete the milestone. Nothing was changed.");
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
