export function RouteSkeleton({
  "aria-label": ariaLabel,
}: { "aria-label"?: string }) {
  return (
    <div
      aria-label={ariaLabel ?? "Loading view"}
      className="flex h-full items-center justify-center"
    >
      <span className="motion-skeleton h-4 w-32 rounded-full bg-surface-elevated" />
    </div>
  );
}
