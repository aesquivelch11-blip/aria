import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

export type CardVariant = "panel" | "plain" | "elevated";
export type CardPadding = "md" | "compact" | "none";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: CardVariant;
  padding?: CardPadding;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  panel: "border border-border bg-surface",
  plain: "bg-transparent",
  elevated: "border border-border bg-surface-elevated shadow-lift",
};

const CARD_PADDING: Record<CardPadding, string> = {
  md: "p-6",
  compact: "px-4 py-3",
  none: "p-0",
};

export function Card({ children, className, variant = "panel", padding = "md", ...props }: CardProps) {
  return (
    <div className={cn("rounded-card", CARD_PADDING[padding], CARD_VARIANTS[variant], className)} {...props}>
      {children}
    </div>
  );
}

interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  children: ReactNode;
  reflective?: boolean;
}

export function CardTitle({ children, className, reflective = false, ...props }: CardTitleProps) {
  return (
    <h3
      className={cn(
        "mb-4 text-lg font-semibold text-text",
        reflective ? "font-serif" : "font-sans",
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  );
}
