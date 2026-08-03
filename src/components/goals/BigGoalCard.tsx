import { ChevronRight, Compass, Pencil, Shield, Target } from "lucide-react";
import type { BigGoal } from "../../db/types";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/IconButton";

interface BigGoalCardProps {
  goal: BigGoal & {
    checkpoint_count?: number;
    anti_goal_count?: number;
    next_checkpoint_title?: string | null;
  };
  expanded: boolean;
  detailsId: string;
  onTogglePlan: () => void;
  onEdit: () => void;
}

export function BigGoalCard({
  goal,
  expanded,
  detailsId,
  onTogglePlan,
  onEdit,
}: BigGoalCardProps) {
  return (
    <div className="p-card-comfortable">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Target
            aria-hidden="true"
            size={18}
            strokeWidth={1.5}
            className="text-accent"
          />
          <h4
            id={`goal-title-${goal.id}`}
            className="break-words text-balance text-lg font-semibold text-text"
          >
            {goal.title}
          </h4>
        </div>
        {goal.description && (
          <p
            className={cn(
              "motion-fade-in mt-2 break-words text-pretty text-sm text-text-secondary",
              !expanded && "line-clamp-2",
            )}
          >
            {goal.description}
          </p>
        )}
      </div>

      {goal.who_does_this_serve && (
        <p className="motion-fade-in mt-3 flex items-start gap-1.5 break-words text-xs text-text-tertiary">
          <Compass aria-hidden="true" size={12} strokeWidth={1.5} />
          Serves: {goal.who_does_this_serve}
        </p>
      )}

      {goal.next_checkpoint_title && (
        <div className="motion-fade-in mt-4 rounded-button bg-accent-surface-subtle px-3 py-2">
          <p className="text-xs font-medium text-accent">Next milestone</p>
          <p className="mt-0.5 break-words text-sm text-text">
            {goal.next_checkpoint_title}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-xs text-text-tertiary">
          <span>{goal.checkpoint_count ?? 0} milestones</span>
          {(goal.anti_goal_count ?? 0) > 0 && (
            <span className="flex items-center gap-1">
              <Shield aria-hidden="true" size={11} strokeWidth={1.5} />
              {goal.anti_goal_count} guardrails
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={onTogglePlan}
            className="pressable inline-flex min-h-10 items-center gap-1 rounded-button px-3 py-2 text-sm font-medium text-accent transition-colors duration-[var(--motion-duration-base)] hover:bg-accent-surface-subtle hover:text-accent-hover"
          >
            <ChevronRight
              aria-hidden="true"
              size={15}
              data-open={expanded ? "true" : "false"}
              className="motion-disclosure-icon"
            />
            {expanded ? "Close plan" : "Open plan"}
          </button>
          <IconButton
            label={`Edit goal: ${goal.title}`}
            onClick={onEdit}
            icon={<Pencil aria-hidden="true" size={15} strokeWidth={1.5} />}
          />
        </div>
      </div>
    </div>
  );
}
