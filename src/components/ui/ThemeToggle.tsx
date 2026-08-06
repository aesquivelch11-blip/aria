import { Moon, Sun } from "lucide-react";
import { cn } from "../../lib/utils";
import { useTheme } from "../../stores/theme";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-button",
        "text-text-secondary hover:text-text hover:bg-surface-elevated pressable",
        "transition-colors duration-[var(--motion-duration-base)]",
      )}
      aria-label="Toggle theme"
    >
      <span key={theme} className="motion-icon-swap inline-flex">
        {theme === "dark" ? (
          <Sun size={20} strokeWidth={1.5} />
        ) : (
          <Moon size={20} strokeWidth={1.5} />
        )}
      </span>
    </button>
  );
}
