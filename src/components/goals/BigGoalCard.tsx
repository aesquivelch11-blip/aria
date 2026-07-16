import { Target, Shield, Compass } from "lucide-react";
import type { BigGoal } from "../../db/types";

interface BigGoalCardProps {
  goal: BigGoal & { checkpoint_count?: number; anti_goal_count?: number; next_checkpoint_title?: string | null };
  onClick: () => void;
}

export function BigGoalCard({ goal, onClick }: BigGoalCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable rounded-card border border-border bg-surface p-5 text-left transition-[background-color,border-color,color] duration-200 hover:border-accent/40 hover:bg-surface-elevated"
    >
      <div className="mb-2 flex items-center gap-2">
        <Target size={18} strokeWidth={1.5} className="text-accent" />
        <h3 className="text-lg font-semibold text-text">{goal.title}</h3>
      </div>

      {goal.description && <p className="mb-3 text-sm text-text-secondary line-clamp-2">{goal.description}</p>}

      {goal.who_does_this_serve && (
        <p className="mb-2 flex items-center gap-1 text-xs text-text-tertiary">
          <Compass size={12} strokeWidth={1.5} /> Serves: {goal.who_does_this_serve}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-text-tertiary">
        <span>{goal.checkpoint_count ?? 0} checkpoints</span>
        {(goal.anti_goal_count ?? 0) > 0 && (
          <span className="flex items-center gap-1">
            <Shield size={10} strokeWidth={1.5} /> {goal.anti_goal_count} guardrails
          </span>
        )}
        {goal.next_checkpoint_title && (
          <span className="text-accent">Next: {goal.next_checkpoint_title}</span>
        )}
      </div>
    </button>
  );
}
