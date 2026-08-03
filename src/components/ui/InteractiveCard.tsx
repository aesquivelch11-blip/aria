import { forwardRef } from "react";
import { cn } from "../../lib/utils";

interface InteractiveCardProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  density?: "comfortable" | "compact";
}

export const InteractiveCard = forwardRef<
  HTMLButtonElement,
  InteractiveCardProps
>(({ selected = false, density = "comfortable", className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      density === "compact"
        ? "pressable min-h-11 rounded-button border bg-surface px-3 py-2.5 text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]"
        : "pressable rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
      selected
        ? "border-accent-border-hover bg-accent-surface-subtle"
        : "border-border hover:border-accent-border-hover hover:bg-surface-elevated",
      className,
    )}
    {...props}
  />
));
InteractiveCard.displayName = "InteractiveCard";
