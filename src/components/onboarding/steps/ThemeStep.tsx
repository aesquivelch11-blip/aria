import { cn } from "../../../lib/utils";
import { useTheme } from "../../../stores/theme";
import { Button } from "../../ui/Button";

interface ThemeStepProps {
  onNext: () => void;
}

export function ThemeStep({ onNext }: ThemeStepProps) {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <h2 className="mb-2 text-center text-2xl font-semibold text-text">
        Choose your theme
      </h2>
      <p className="mb-6 text-center text-sm text-text-secondary">
        You can switch anytime.
      </p>
      <div
        className="mb-6 flex justify-center gap-4"
        role="radiogroup"
        aria-label="Theme"
      >
        <button
          type="button"
          // biome-ignore lint/a11y/useSemanticElements: rich visual preview card can't be a native <input type="radio">; button is already focusable/keyboard-operable.
          role="radio"
          aria-checked={theme === "dark"}
          onClick={() => setTheme("dark")}
          className={cn(
            "rounded-card border-2 p-6 transition-colors duration-[var(--motion-duration-base)]",
            theme === "dark" ? "border-accent" : "border-border",
          )}
        >
          <div
            data-theme-preview="dark"
            className="mb-3 h-20 w-32 rounded-input bg-bg"
          >
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded-micro bg-border" />
              <div className="h-2 w-10 rounded-micro bg-accent" />
            </div>
          </div>
          <span className="text-sm text-text">Dark</span>
        </button>
        <button
          type="button"
          // biome-ignore lint/a11y/useSemanticElements: rich visual preview card can't be a native <input type="radio">; button is already focusable/keyboard-operable.
          role="radio"
          aria-checked={theme === "light"}
          onClick={() => setTheme("light")}
          className={cn(
            "rounded-card border-2 p-6 transition-colors duration-[var(--motion-duration-base)]",
            theme === "light" ? "border-accent" : "border-border",
          )}
        >
          <div
            data-theme-preview="light"
            className="mb-3 h-20 w-32 rounded-input bg-bg"
          >
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded-micro bg-border" />
              <div className="h-2 w-10 rounded-micro bg-accent" />
            </div>
          </div>
          <span className="text-sm text-text">Light</span>
        </button>
      </div>
      <label className="mb-6 flex items-center justify-center gap-3">
        <input
          type="checkbox"
          defaultChecked={localStorage.getItem("aria-ambience") !== "off"}
          onChange={(event) =>
            localStorage.setItem(
              "aria-ambience",
              event.target.checked ? "rain" : "off",
            )
          }
          className="h-5 w-5 rounded-micro border-border accent-accent"
        />
        <span className="text-sm text-text">
          Rain on the window — a quiet ambient scene behind your work
        </span>
      </label>
      <div className="text-center">
        <Button onClick={onNext}>Continue</Button>
      </div>
    </div>
  );
}
