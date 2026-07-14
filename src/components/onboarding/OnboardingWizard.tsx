import { ThemeProvider, useTheme } from "../../stores/theme";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { cn } from "../../lib/utils";

export function OnboardingWizard({ onComplete }: { onComplete: () => void }) {
  const { setTheme, theme } = useTheme();
  return (
    <ThemeProvider>
      <div className="flex h-screen w-screen items-center justify-center bg-bg">
        <Card className="max-w-lg text-center" elevated>
          <h1 className="mb-2 font-serif text-3xl text-text">Aria</h1>
          <p className="mb-8 text-text-secondary">A calm space for your goals, tasks, and thoughts.</p>
          <p className="mb-6 text-sm text-text-secondary">Choose your theme:</p>
          <div className="mb-8 flex justify-center gap-4">
            <button onClick={() => setTheme("dark")} className={cn("rounded-card border-2 p-6 transition-all", theme === "dark" ? "border-accent" : "border-border")}>
              <div className="mb-2 h-16 w-24 rounded-lg" style={{ background: "#1a1816" }} />
              <span className="text-sm text-text">Dark</span>
            </button>
            <button onClick={() => setTheme("light")} className={cn("rounded-card border-2 p-6 transition-all", theme === "light" ? "border-accent" : "border-border")}>
              <div className="mb-2 h-16 w-24 rounded-lg" style={{ background: "#f5f1e8" }} />
              <span className="text-sm text-text">Light</span>
            </button>
          </div>
          <Button onClick={onComplete}>Begin</Button>
        </Card>
      </div>
    </ThemeProvider>
  );
}
