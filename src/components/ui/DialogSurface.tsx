import { type HTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/utils";

export function DialogBackdrop({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "motion-overlay-enter absolute inset-0 bg-scrim",
        className,
      )}
      {...props}
    />
  );
}

export const DialogSurface = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "motion-dialog-enter rounded-lg border border-border shadow-lift",
      className,
    )}
    {...props}
  />
));
DialogSurface.displayName = "DialogSurface";
