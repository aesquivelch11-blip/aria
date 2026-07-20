import { cn } from "../../lib/utils";

type IconButtonVariant = "ghost" | "danger";
type IconButtonSize = "sm" | "md";

interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: React.ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}

export function IconButton({
  label,
  icon,
  variant = "ghost",
  size = "md",
  className,
  ...props
}: IconButtonProps) {
  const base =
    "inline-flex items-center justify-center rounded-button transition-colors duration-[var(--motion-duration-base)] pressable";
  const variants: Record<IconButtonVariant, string> = {
    ghost: "text-text-tertiary hover:text-text",
    danger: "text-text-tertiary hover:text-danger hover:bg-danger-surface",
  };
  const sizes: Record<IconButtonSize, string> = {
    sm: "h-8 w-8",
    md: "h-9 w-9",
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {icon}
    </button>
  );
}
