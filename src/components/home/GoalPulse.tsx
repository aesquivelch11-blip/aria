import { useState, useEffect } from "react";
import { Card, CardTitle } from "../ui/Card";
import { Target, Compass } from "lucide-react";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import type { BigGoal, CheckpointGoal } from "../../db/types";

interface GoalWithNext extends BigGoal { nextCheckpoint: CheckpointGoal | null }

export function GoalPulse() {
  const [goals, setGoals] = useState<GoalWithNext[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const allGoals = await bigGoalsRepo.getAllBigGoals();
        const enriched = await Promise.all(
          allGoals.map(async (g) => ({
            ...g,
            nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(g.id),
          }))
        );
        setGoals(enriched.slice(0, 3));
      } catch (loadError) {
        // ponytail: aside widget stays hidden on failure; Home's own error card covers hard outages
        console.error("GoalPulse failed to load", loadError);
      }
    };
    load();
  }, []);

  if (goals.length === 0) return null;

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center gap-2">
          <Target size={18} strokeWidth={1.5} className="text-accent" />
          Your Directions
        </div>
      </CardTitle>
      <div className="space-y-3">
        {goals.map((g) => (
          <div key={g.id} className="rounded-button border border-border p-3">
            <p className="text-sm text-text">{g.title}</p>
            {g.nextCheckpoint ? (
              <p className="mt-1 flex items-center gap-1 text-xs text-accent">
                <Compass size={10} strokeWidth={1.5} />
                Next: {g.nextCheckpoint.title}
              </p>
            ) : (
              <p className="mt-1 text-xs text-text-tertiary">All checkpoints complete</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
