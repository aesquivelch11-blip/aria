import { Compass } from "lucide-react";
import type { Mission } from "../../db/types";
import { InteractiveCard } from "../ui/InteractiveCard";

interface MissionCardProps {
  mission: Mission & { goal_count?: number };
  isActive: boolean;
  onClick: () => void;
}

const CATEGORY_VARS: Record<string, string> = {
  Health: "--cat-health",
  Personal: "--cat-personal",
  Professional: "--cat-professional",
  "Faith/Transcendence": "--cat-faith",
  Family: "--cat-family",
  Friends: "--cat-friends",
  Work: "--cat-work",
};

export function MissionCard({ mission, isActive, onClick }: MissionCardProps) {
  const color = `var(${CATEGORY_VARS[mission.category] ?? "--cat-default"})`;

  return (
    <InteractiveCard
      selected={isActive}
      aria-pressed={isActive}
      onClick={onClick}
    >
      <div className="mb-1 flex items-center gap-2">
        <Compass
          aria-hidden="true"
          size={16}
          strokeWidth={1.5}
          style={{ color }}
        />
        <h3 className="text-sm font-medium text-text">{mission.title}</h3>
      </div>
      {mission.description && (
        <p className="text-xs text-text-secondary line-clamp-2">
          {mission.description}
        </p>
      )}
      <div className="mt-2 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-xs text-text-secondary">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: color }}
          />
          {mission.category}
        </span>
        <span className="text-xs text-text-tertiary">
          {mission.goal_count ?? 0}{" "}
          {(mission.goal_count ?? 0) === 1 ? "goal" : "goals"}
        </span>
      </div>
    </InteractiveCard>
  );
}
