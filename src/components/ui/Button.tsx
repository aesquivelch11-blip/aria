import { forwardRef } from "react";
import { cn } from "../../lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", className, children, trailingIcon, ...props }, ref) => {
    const base = "group inline-flex items-center justify-center gap-2 rounded-button px-4 py-2 font-sans text-sm transition-[background-color,border-color,color] duration-200 disabled:opacity-50 disabled:cursor-not-allowed pressable";
    const variants: Record<ButtonVariant, string> = {
      primary: "bg-accent text-accent-foreground hover:bg-accent-hover shadow-[0_2px_12px_var(--shadow-ambient)]",
      secondary: "bg-surface-elevated text-text border border-border hover:bg-surface",
      ghost: "text-text-secondary hover:text-text hover:bg-surface-elevated",
      danger: "bg-danger text-accent-foreground hover:opacity-90",
    };
    return (
      <button ref={ref} className={cn(base, variants[variant], className)} {...props}>
        {children}
        {trailingIcon && (
          <span className="ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-surface-elevated text-current transition-transform duration-200 ease-drawer group-hover:translate-x-0.5 group-hover:-translate-y-px group-hover:scale-105">
            {trailingIcon}
          </span>
        )}
      </button>
    );
  },
);
Button.displayName = "Button";
