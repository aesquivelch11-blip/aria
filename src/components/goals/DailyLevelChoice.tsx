import type { DailySystem } from "../../db/types";
import { cn } from "../../lib/utils";

export type DailyLevel = "A" | "B" | "C";

interface DailyLevelChoiceProps {
  system: DailySystem;
  selectedLevel: DailyLevel | null;
  pending: boolean;
  onSelect: (level: DailyLevel) => void;
}

export function DailyLevelChoice({
  system,
  selectedLevel,
  pending,
  onSelect,
}: DailyLevelChoiceProps) {
  return (
    <div
      className="flex gap-2"
      // biome-ignore lint/a11y/useSemanticElements: this is a toggle-button group (aria-pressed), not a form fieldset.
      role="group"
      aria-label={`${system.title} level`}
    >
      {(["A", "B", "C"] as const).map((level) => {
        const description =
          level === "A"
            ? system.level_a
            : level === "B"
              ? system.level_b
              : system.level_c;
        const selected = selectedLevel === level;
        return (
          <button
            key={level}
            type="button"
            disabled={pending}
            aria-busy={pending || undefined}
            aria-pressed={selected}
            aria-label={`${level} — ${description}`}
            onClick={() => onSelect(level)}
            className={cn(
              "pressable flex-1 rounded-md border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-[var(--motion-duration-base)] disabled:cursor-wait",
              selected
                ? "motion-glow-pulse border-accent bg-accent text-accent-foreground"
                : "border-border bg-surface text-text-secondary hover:border-accent-border-hover",
            )}
          >
            <span className="block text-xs font-bold">{level}</span>
            <span className="block text-xs">{description}</span>
          </button>
        );
      })}
    </div>
  );
}
