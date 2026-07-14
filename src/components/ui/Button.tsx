import { cn } from "../../lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost";
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: React.ReactNode;
}

export function Button({ variant = "primary", className, children, ...props }: ButtonProps) {
  const base = "inline-flex items-center justify-center gap-2 rounded-button px-4 py-2 font-sans text-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";
  const variants: Record<ButtonVariant, string> = {
    primary: "bg-accent text-white hover:bg-accent-hover shadow-sm",
    secondary: "bg-surface-elevated text-text border border-border hover:bg-surface",
    ghost: "text-text-secondary hover:text-text hover:bg-surface-elevated",
  };
  return <button className={cn(base, variants[variant], className)} {...props}>{children}</button>;
}
