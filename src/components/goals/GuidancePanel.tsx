import { Check, ChevronRight, Lightbulb, X } from "lucide-react";
import { useState } from "react";
import { PROXY_GOAL_CRITERIA, getExampleGoals } from "../../lib/goalGuidance";
import { IconButton } from "../ui/IconButton";

interface GuidancePanelProps {
  category?: string;
  storageKey?: string;
}

export function GuidancePanel({
  category,
  storageKey = "guidance-big-goal-dismissed",
}: GuidancePanelProps) {
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(storageKey) === "true",
  );
  const [expanded, setExpanded] = useState(false);

  if (dismissed) return null;

  const examples = category ? getExampleGoals(category) : [];

  return (
    <div className="rounded-button border border-accent-border-subtle bg-accent-surface-subtle p-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="goal-writing-guidance"
          onClick={() => setExpanded((open) => !open)}
          className="pressable inline-flex items-center gap-2 rounded-button px-1 py-0.5 text-left text-sm font-medium text-text transition-colors duration-[var(--motion-duration-base)] hover:text-accent"
        >
          <Lightbulb
            aria-hidden="true"
            size={14}
            strokeWidth={1.5}
            className="text-accent"
          />
          Need help shaping this goal?
          <ChevronRight
            aria-hidden="true"
            size={14}
            data-open={expanded ? "true" : "false"}
            className="motion-disclosure-icon"
          />
        </button>
        <IconButton
          label="Dismiss goal-writing help"
          size="sm"
          onClick={() => {
            setDismissed(true);
            localStorage.setItem(storageKey, "true");
          }}
          icon={<X aria-hidden="true" size={14} />}
        />
      </div>

      {expanded && (
        <div
          id="goal-writing-guidance"
          className="motion-disclosure-enter mt-3 border-t border-accent-border-subtle pt-3"
        >
          <p className="text-xs text-text-secondary">
            Good proxy goals point toward a direction. Check yours against these
            three criteria:
          </p>
          <div className="mt-3 divide-y divide-border">
            {PROXY_GOAL_CRITERIA.map((criterion) => (
              <div key={criterion.name} className="py-2 first:pt-0 last:pb-0">
                <p className="text-xs font-medium text-text">
                  {criterion.name}
                </p>
                <p className="text-xs text-text-secondary">
                  {criterion.description}
                </p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className="flex items-center gap-1 text-success">
                    <Check aria-hidden="true" size={10} />
                    {criterion.good}
                  </span>
                  <span className="flex items-center gap-1 text-text-tertiary">
                    <X aria-hidden="true" size={10} />
                    {criterion.bad}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {examples.length > 0 && (
            <div className="mt-3 border-t border-accent-border-subtle pt-3">
              <p className="text-xs font-medium text-text">
                Examples for {category}
              </p>
              <ul className="mt-1 space-y-1">
                {examples.map((goal) => (
                  <li key={goal} className="text-xs text-text-secondary">
                    — {goal}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
