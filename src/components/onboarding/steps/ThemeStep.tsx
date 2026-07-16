import { useTheme } from "../../../stores/theme";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

interface ThemeStepProps { onNext: () => void; }

export function ThemeStep({ onNext }: ThemeStepProps) {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <h2 className="mb-2 text-center text-2xl font-semibold text-text">Choose your theme</h2>
      <p className="mb-6 text-center text-sm text-text-secondary">You can switch anytime.</p>
      <div className="mb-6 flex justify-center gap-4" role="radiogroup" aria-label="Theme">
        <button role="radio" aria-checked={theme === "dark"} onClick={() => setTheme("dark")}
          className={cn("rounded-card border-2 p-6 transition-colors duration-200", theme === "dark" ? "border-accent" : "border-border")}>
          <div className="mb-3 h-20 w-32 rounded-input" style={{ background: "#1a1b1e" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#383c45]" />
              <div className="h-2 w-10 rounded bg-[#9fb4c7]" />
            </div>
          </div>
          <span className="text-sm text-text">Slate Dark</span>
        </button>
        <button role="radio" aria-checked={theme === "light"} onClick={() => setTheme("light")}
          className={cn("rounded-card border-2 p-6 transition-colors duration-200", theme === "light" ? "border-accent" : "border-border")}>
          <div className="mb-3 h-20 w-32 rounded-input" style={{ background: "#f2f3f5" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#d9dde2]" />
              <div className="h-2 w-10 rounded bg-[#526b82]" />
            </div>
          </div>
          <span className="text-sm text-text">Slate Light</span>
        </button>
      </div>
      <div className="text-center">
        <Button onClick={onNext}>Continue</Button>
      </div>
    </div>
  );
}
