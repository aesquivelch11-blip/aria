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

export function PageContainer({ width = "narrow", className, children }: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full space-y-6", WIDTHS[width], className)}>
      {children}
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  action?: ReactNode;
}

export function PageHeader({ title, action }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-text">{title}</h2>
      {action}
    </div>
  );
}
