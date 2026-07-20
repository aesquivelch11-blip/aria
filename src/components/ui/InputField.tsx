import { forwardRef } from "react";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "../../lib/utils";

export type FieldDensity = "default" | "compact" | "roomy";
export type FieldSurface = "surface" | "elevated" | "transparent";

interface FieldStyleProps {
  density?: FieldDensity;
  surface?: FieldSurface;
}

const FIELD_DENSITY: Record<FieldDensity, string> = {
  default: "px-3 py-2 text-sm",
  compact: "px-3 py-1.5 text-sm",
  roomy: "px-4 py-3 text-sm",
};

const FIELD_SURFACE: Record<FieldSurface, string> = {
  surface: "bg-surface",
  elevated: "bg-surface-elevated",
  transparent: "border-transparent bg-transparent",
};

interface InputFieldProps {
  id: string;
  label: string;
  children: ReactNode;
  className?: string;
}

export function InputField({
  id,
  label,
  children,
  className,
}: InputFieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
    </div>
  );
}

type TextInputProps = FieldStyleProps & InputHTMLAttributes<HTMLInputElement>;
type TextareaProps = FieldStyleProps &
  TextareaHTMLAttributes<HTMLTextAreaElement>;
type SelectProps = FieldStyleProps & SelectHTMLAttributes<HTMLSelectElement>;

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ className, density = "default", surface = "surface", ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "field-input",
        FIELD_DENSITY[density],
        FIELD_SURFACE[surface],
        className,
      )}
      {...props}
    />
  ),
);
TextInput.displayName = "TextInput";

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, density = "default", surface = "surface", ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "field-input",
        FIELD_DENSITY[density],
        FIELD_SURFACE[surface],
        "resize-y",
        className,
      )}
      {...props}
    />
  ),
);
TextArea.displayName = "TextArea";

export const SelectInput = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, density = "default", surface = "surface", ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "field-input",
        FIELD_DENSITY[density],
        FIELD_SURFACE[surface],
        className,
      )}
      {...props}
    />
  ),
);
SelectInput.displayName = "SelectInput";
