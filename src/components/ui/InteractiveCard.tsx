import { forwardRef } from "react";
import { cn } from "../../lib/utils";

interface InteractiveCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export const InteractiveCard = forwardRef<HTMLButtonElement, InteractiveCardProps>(
  ({ selected = false, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn(
        "pressable rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
        selected
          ? "border-accent-border-hover bg-accent-surface-subtle"
          : "border-border hover:border-accent-border-hover hover:bg-surface-elevated",
        className,
      )}
      {...props}
    />
  ),
);
InteractiveCard.displayName = "InteractiveCard";
