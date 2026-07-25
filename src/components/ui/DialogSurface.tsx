import { type HTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/utils";

export function DialogBackdrop({
  className,
  exiting,
  ...props
}: HTMLAttributes<HTMLDivElement> & { exiting?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        exiting ? "motion-overlay-exit" : "motion-overlay-enter",
        "absolute inset-0 bg-scrim",
        className,
      )}
      {...props}
    />
  );
}

export const DialogSurface = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { exiting?: boolean }
>(({ className, exiting, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      exiting ? "motion-dialog-exit" : "motion-dialog-enter",
      "rounded-lg border border-border shadow-lift",
      className,
    )}
    {...props}
  />
));
DialogSurface.displayName = "DialogSurface";
