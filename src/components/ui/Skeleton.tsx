import { cn } from "../../lib/utils";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        "motion-skeleton rounded-micro bg-surface-elevated",
        className,
      )}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-card border border-border bg-surface p-6">
      <Skeleton className="mb-4 h-5 w-32" />
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}
