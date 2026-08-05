import { Compass, Target } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import type { BigGoal, CheckpointGoal } from "../../db/types";
import { useUpdateFade } from "../../lib/motion";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface GoalWithNext extends BigGoal {
  nextCheckpoint: CheckpointGoal | null;
}

interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
  onEmpty?: () => void;
}

export function GoalPulse({ onOpenGoal, onEmpty }: GoalPulseProps) {
  const [goals, setGoals] = useState<GoalWithNext[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const updateFade = useUpdateFade();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allGoals = await bigGoalsRepo.getAllBigGoals();
      const enriched = await Promise.all(
        allGoals.slice(0, 3).map(async (goal) => ({
          ...goal,
          nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(
            goal.id,
          ),
        })),
      );
      setGoals(enriched);
    } catch {
      setError("Couldn't load goals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ponytail: onEmpty intentionally unlisted — re-invocation on ref change is
  // a setState no-op, and React strict-mode would fire twice anyway.
  // biome-ignore lint/correctness/useExhaustiveDependencies: onEmpty intentionally unlisted, see comment above.
  useEffect(() => {
    if (!loading && !error && goals.length === 0) {
      onEmpty?.();
    }
  }, [loading, error, goals.length]);

  if (loading) {
    return (
      <section
        // biome-ignore lint/a11y/useSemanticElements: this is a live-region loading announcement, not a form <output>.
        role="status"
        aria-label="Loading goals"
        className="space-y-3 py-2"
      >
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (error) {
    return (
      <div className={updateFade}>
        <Card variant="plain">
          <CardTitle>Goals</CardTitle>
          <LoadErrorNotice
            message={error}
            onRetry={() => void load()}
            retryLabel="Retry goals"
            announce="polite"
          />
        </Card>
      </div>
    );
  }

  if (goals.length === 0) return null;

  return (
    <div className={updateFade} key="data">
      <Card variant="plain">
        <CardTitle>
          <span className="flex items-center gap-2">
            <Target
              aria-hidden="true"
              size={18}
              strokeWidth={1.5}
              className="text-accent"
            />
            Goals
          </span>
        </CardTitle>
        <div className="divide-y divide-border">
          {goals.map((goal) => (
            <button
              key={goal.id}
              type="button"
              disabled={!onOpenGoal}
              aria-label={`Open goal ${goal.title}`}
              onClick={() => onOpenGoal?.(goal.id)}
              className="w-full py-3 text-left transition-colors duration-[var(--motion-duration-base)] pressable hover:text-accent disabled:cursor-default disabled:opacity-100"
            >
              <span className="block text-sm text-text">{goal.title}</span>
              {goal.nextCheckpoint ? (
                <span className="mt-1 flex items-center gap-1 text-xs text-accent">
                  <Compass aria-hidden="true" size={10} strokeWidth={1.5} />
                  Next: {goal.nextCheckpoint.title}
                </span>
              ) : (
                <span className="mt-1 block text-xs text-text-tertiary">
                  All milestones complete
                </span>
              )}
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
