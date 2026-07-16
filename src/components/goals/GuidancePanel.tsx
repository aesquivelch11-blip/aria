import { useState } from "react";
import { ChevronDown, ChevronUp, X, Check, Lightbulb } from "lucide-react";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/IconButton";
import { PROXY_GOAL_CRITERIA, getExampleGoals } from "../../lib/goalGuidance";

interface GuidancePanelProps {
  category?: string;
  storageKey?: string;
}

export function GuidancePanel({ category, storageKey = "guidance-big-goal-dismissed" }: GuidancePanelProps) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(storageKey) === "true");
  const [showExamples, setShowExamples] = useState(false);

  if (dismissed) return null;

  return (
    <div className="rounded-card border border-accent/20 bg-accent/5 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lightbulb size={14} strokeWidth={1.5} className="text-accent" />
          <span className="text-xs font-medium text-accent">Goal Writing Guide</span>
        </div>
        <IconButton label="Dismiss" onClick={() => { setDismissed(true); localStorage.setItem(storageKey, "true"); }} icon={<X size={14} />} />
      </div>

      <p className="mb-3 text-xs text-text-secondary">
        Good proxy goals point toward a direction. Check yours against these three criteria:
      </p>

      <div className="space-y-2">
        {PROXY_GOAL_CRITERIA.map((c) => (
          <div key={c.name} className="rounded-button bg-surface/50 p-2">
            <p className="text-xs font-medium text-text">{c.name}</p>
            <p className="text-xs text-text-secondary">{c.description}</p>
            <div className="mt-1 flex gap-3 text-xs">
              <span className="flex items-center gap-1 text-success"><Check size={10} />{c.good}</span>
              <span className="flex items-center gap-1 text-text-tertiary"><X size={10} />{c.bad}</span>
            </div>
          </div>
        ))}
      </div>

      {category && getExampleGoals(category).length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowExamples(!showExamples)}
            className="flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"
          >
            {showExamples ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Need help? See example goals for {category}
          </button>
          {showExamples && (
            <ul className="mt-2 space-y-1">
              {getExampleGoals(category).map((g) => (
                <li key={g} className="text-xs text-text-secondary">— {g}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
