import { useState } from "react";
import { cn } from "../../lib/utils";
import { ThemeProvider } from "../../stores/theme";
import { CalendarStep } from "./steps/CalendarStep";
import { HotkeyStep } from "./steps/HotkeyStep";
import { MissionsStep } from "./steps/MissionsStep";
import { ThemeStep } from "./steps/ThemeStep";
import { WelcomeStep } from "./steps/WelcomeStep";

interface OnboardingWizardProps {
  onComplete: () => void;
}

const STEPS = ["welcome", "theme", "missions", "calendar", "hotkey"];

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));

  return (
    <ThemeProvider>
      <div className="flex h-screen w-screen items-center justify-center bg-bg">
        <div className="w-full max-w-xl px-8">
          {/* Progress dots */}
          <div className="mb-8 flex justify-center gap-2">
            {STEPS.map((s, i) => (
              <div
                key={s}
                className={cn(
                  "h-2 w-2 rounded-full transition-colors duration-[var(--motion-duration-base)]",
                  i <= step ? "bg-accent" : "bg-border",
                )}
              />
            ))}
          </div>

          <div className="rounded-card border border-border bg-surface p-8 shadow-lift">
            <div className="motion-fade-in" key={step}>
              {step === 0 && <WelcomeStep onNext={next} />}
              {step === 1 && <ThemeStep onNext={next} />}
              {step === 2 && <MissionsStep onNext={next} />}
              {step === 3 && <CalendarStep onNext={next} />}
              {step === 4 && <HotkeyStep onComplete={onComplete} />}
            </div>
          </div>
        </div>
      </div>
    </ThemeProvider>
  );
}
