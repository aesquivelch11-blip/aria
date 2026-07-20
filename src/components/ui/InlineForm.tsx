import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Card, type CardVariant } from "./Card";
import { IconButton } from "./IconButton";

interface InlineFormProps {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
  variant?: CardVariant;
  className?: string;
  headerAction?: ReactNode;
}

export function InlineForm({
  title,
  onClose,
  closeLabel,
  children,
  variant = "elevated",
  className,
  headerAction,
}: InlineFormProps) {
  return (
    <Card
      variant={variant}
      className={cn("motion-inline-form-enter", className)}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-text">{title}</h3>
        <div className="flex items-center gap-1">
          {headerAction}
          <IconButton
            label={closeLabel}
            onClick={onClose}
            icon={<X size={18} />}
          />
        </div>
      </div>
      {children}
    </Card>
  );
}
