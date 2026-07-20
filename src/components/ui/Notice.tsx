import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

export type NoticeTone = "danger" | "warning" | "accent";

const TONES: Record<NoticeTone, string> = {
  danger: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warning-border bg-warning-surface text-warning",
  accent: "border-accent-border-subtle bg-accent-surface-subtle text-text",
};

interface NoticeProps extends HTMLAttributes<HTMLDivElement> {
  tone?: NoticeTone;
}

export function Notice({ tone = "danger", className, ...props }: NoticeProps) {
  return (
    <div
      className={cn(
        "rounded-md border px-4 py-3 text-sm",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
