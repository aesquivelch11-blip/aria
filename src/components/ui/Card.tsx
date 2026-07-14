import { cn } from "../../lib/utils";

interface CardProps { children: React.ReactNode; className?: string; elevated?: boolean; }

export function Card({ children, className, elevated = false }: CardProps) {
  return (
    <div className={cn("rounded-card border border-border p-6 shadow-sm transition-all duration-200", elevated ? "bg-surface-elevated" : "bg-surface", className)}>
      {children}
    </div>
  );
}

interface CardTitleProps { children: React.ReactNode; className?: string; }
export function CardTitle({ children, className }: CardTitleProps) {
  return <h3 className={cn("mb-4 font-serif text-lg text-text", className)}>{children}</h3>;
}
