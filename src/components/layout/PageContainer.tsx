import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export type PageWidth = "narrow" | "roomy" | "wide";

const WIDTHS: Record<PageWidth, string> = {
  narrow: "max-w-3xl",
  roomy: "max-w-5xl",
  wide: "max-w-7xl",
};

interface PageContainerProps {
  width?: PageWidth;
  className?: string;
  children: ReactNode;
}

export function PageContainer({
  width = "narrow",
  className,
  children,
}: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full space-y-6", WIDTHS[width], className)}>
      {children}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap justify-between gap-4",
        description ? "items-start" : "items-center",
      )}
    >
      <div className="min-w-0">
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-text">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-text-secondary">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}
