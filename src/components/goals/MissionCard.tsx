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
      density="compact"
      selected={isActive}
      aria-pressed={isActive}
      onClick={onClick}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Compass
          aria-hidden="true"
          size={16}
          strokeWidth={1.5}
          style={{ color }}
          className="flex-shrink-0"
        />
        <h3 className="min-w-0 flex-1 break-words text-sm font-medium text-text">
          {mission.title}
        </h3>
      </div>
      <div className="mt-1 flex items-center gap-2 text-xs text-text-secondary">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        <span className="break-words">{mission.category}</span>
        <span className="ml-auto shrink-0 text-text-tertiary">
          {mission.goal_count ?? 0}{" "}
          {(mission.goal_count ?? 0) === 1 ? "goal" : "goals"}
        </span>
      </div>
    </InteractiveCard>
  );
}
