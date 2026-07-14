# Aria Onboarding Wizard & First-Run Experience — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the placeholder onboarding from Plan 1 with the full guided setup: Welcome → Theme → Missions (optional) → Calendar (optional) → Hotkey → Home. All steps skippable except theme + hotkey.

**Architecture:** Multi-step wizard component in `src/components/onboarding/`. Each step is a panel. State tracked in the wizard. On completion, sets `aria-onboarded` in localStorage and optionally creates Missions / connects Calendar.

**Tech Stack:** React 18, lucide-react

---

## Prerequisites
- Plans 1-8 complete (foundation, themes, Missions/Big Goals, Calendar)

---

## File Structure
```
src/components/onboarding/
  OnboardingWizard.tsx (replace placeholder from Plan 1)
  steps/WelcomeStep.tsx, ThemeStep.tsx, MissionsStep.tsx, CalendarStep.tsx, HotkeyStep.tsx
```

---

### Task 1: Create WelcomeStep

**Files:** Create `src/components/onboarding/steps/WelcomeStep.tsx`

- [ ] **Step 1: Create WelcomeStep.tsx`

```tsx
import { Button } from "../../ui/Button";

interface WelcomeStepProps { onNext: () => void; }

export function WelcomeStep({ onNext }: WelcomeStepProps) {
  return (
    <div className="text-center">
      <h1 className="mb-2 font-serif text-4xl text-text">Aria</h1>
      <p className="mb-8 text-text-secondary">A calm space for your goals, tasks, and thoughts.</p>
      <p className="mb-6 text-sm text-text-tertiary">Let's set things up. This takes about two minutes.</p>
      <Button onClick={onNext}>Begin</Button>
    </div>
  );
}
```

---

### Task 2: Create ThemeStep

**Files:** Create `src/components/onboarding/steps/ThemeStep.tsx`

- [ ] **Step 1: Create ThemeStep.tsx`

```tsx
import { useTheme } from "../../../stores/theme";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/Button";

interface ThemeStepProps { onNext: () => void; }

export function ThemeStep({ onNext }: ThemeStepProps) {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <h2 className="mb-2 text-center font-serif text-2xl text-text">Choose your theme</h2>
      <p className="mb-6 text-center text-sm text-text-secondary">You can switch anytime.</p>
      <div className="mb-6 flex justify-center gap-4">
        <button onClick={() => setTheme("dark")}
          className={cn("rounded-card border-2 p-6 transition-all", theme === "dark" ? "border-accent" : "border-border")}>
          <div className="mb-3 h-20 w-32 rounded-lg" style={{ background: "#1a1816" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#3a3633]" />
              <div className="h-2 w-10 rounded bg-[#f76f53]" />
            </div>
          </div>
          <span className="text-sm text-text">Warm Dark</span>
        </button>
        <button onClick={() => setTheme("light")}
          className={cn("rounded-card border-2 p-6 transition-all", theme === "light" ? "border-accent" : "border-border")}>
          <div className="mb-3 h-20 w-32 rounded-lg" style={{ background: "#f5f1e8" }}>
            <div className="flex h-full flex-col justify-end p-2">
              <div className="mb-1 h-2 w-16 rounded bg-[#e0d9cc]" />
              <div className="h-2 w-10 rounded bg-[#f76f53]" />
            </div>
          </div>
          <span className="text-sm text-text">Warm Light</span>
        </button>
      </div>
      <div className="text-center">
        <Button onClick={onNext}>Continue</Button>
      </div>
    </div>
  );
}
```

---

### Task 3: Create MissionsStep (optional, skippable)

**Files:** Create `src/components/onboarding/steps/MissionsStep.tsx`

- [ ] **Step 1: Create MissionsStep.tsx`

```tsx
import { useState } from "react";
import { Button } from "../../ui/Button";
import { MISSION_CATEGORIES } from "../../../lib/goalGuidance";
import * as missionsRepo from "../../../db/repositories/missions";
import { Plus, X } from "lucide-react";

interface MissionsStepProps { onNext: () => void; }

export function MissionsStep({ onNext }: MissionsStepProps) {
  const [missions, setMissions] = useState<{ title: string; category: string }[]>([
    { title: "", category: "Health" },
  ]);

  const handleSave = async () => {
    for (const m of missions) {
      if (m.title.trim()) {
        await missionsRepo.createMission({ title: m.title.trim(), description: "", category: m.category });
      }
    }
    onNext();
  };

  const addMission = () => setMissions([...missions, { title: "", category: "Personal" }]);
  const removeMission = (i: number) => setMissions(missions.filter((_, idx) => idx !== i));

  return (
    <div>
      <h2 className="mb-2 text-center font-serif text-2xl text-text">What are your life directions?</h2>
      <p className="mb-2 text-center text-sm text-text-secondary">Missions are infinite — you don't reach them, you live them.</p>
      <p className="mb-6 text-center text-xs text-text-tertiary">Optional — skip if you want to start with just tasks.</p>

      <div className="space-y-3">
        {missions.map((m, i) => (
          <div key={i} className="flex items-center gap-2">
            <select value={m.category} onChange={(e) => { const n = [...missions]; n[i].category = e.target.value; setMissions(n); }}
              className="rounded-button border border-border bg-surface px-2 py-2 text-xs text-text focus:outline-none w-32">
              {MISSION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="text" value={m.title} placeholder="e.g., Build my fitness and vitality"
              onChange={(e) => { const n = [...missions]; n[i].title = e.target.value; setMissions(n); }}
              onKeyDown={(e) => { if (e.key === "Enter" && i === missions.length - 1) addMission(); }}
              className="flex-1 rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none" />
            {missions.length > 1 && (
              <button onClick={() => removeMission(i)} className="text-text-tertiary hover:text-text"><X size={14} /></button>
            )}
          </div>
        ))}
        <Button variant="ghost" onClick={addMission}><Plus size={14} strokeWidth={1.5} /> Add another</Button>
      </div>

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" onClick={onNext}>Skip for now</Button>
        <Button onClick={handleSave}>Continue</Button>
      </div>
    </div>
  );
}
```

---

### Task 4: Create CalendarStep (optional, skippable)

**Files:** Create `src/components/onboarding/steps/CalendarStep.tsx`

- [ ] **Step 1: Create CalendarStep.tsx`

```tsx
import { useState } from "react";
import { Button } from "../../ui/Button";
import { googleCalendarProvider } from "../../../lib/calendar/googleCalendar";
import { Calendar, Check } from "lucide-react";

interface CalendarStepProps { onNext: () => void; }

export function CalendarStep({ onNext }: CalendarStepProps) {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const success = await googleCalendarProvider.authenticate();
      if (success) setConnected(true);
      else setError("Authorization failed. You can connect later in Settings.");
    } catch (e) { setError(`Error: ${e}`); }
    setConnecting(false);
  };

  return (
    <div className="text-center">
      <Calendar size={32} strokeWidth={1.5} className="mx-auto mb-4 text-accent" />
      <h2 className="mb-2 font-serif text-2xl text-text">Connect Google Calendar</h2>
      <p className="mb-6 text-sm text-text-secondary">See your schedule alongside your tasks. Read-only access.</p>

      {connected ? (
        <div className="mb-6 flex items-center justify-center gap-2 text-success">
          <Check size={18} strokeWidth={2} /> Calendar connected!
        </div>
      ) : (
        error && <p className="mb-4 text-sm text-warning">{error}</p>
      )}

      <div className="flex justify-center gap-2">
        <Button variant="ghost" onClick={onNext}>Skip for now</Button>
        {!connected && <Button onClick={handleConnect} disabled={connecting}>
          {connecting ? "Connecting..." : "Connect Calendar"}
        </Button>}
        {connected && <Button onClick={onNext}>Continue</Button>}
      </div>
    </div>
  );
}
```

---

### Task 5: Create HotkeyStep

**Files:** Create `src/components/onboarding/steps/HotkeyStep.tsx`

- [ ] **Step 1: Create HotkeyStep.tsx`

```tsx
import { useState, useEffect } from "react";
import { Button } from "../../ui/Button";
import { Keyboard } from "lucide-react";

interface HotkeyStepProps { onComplete: () => void; }

export function HotkeyStep({ onComplete }: HotkeyStepProps) {
  const [hotkey, setHotkey] = useState("Ctrl+Shift+Space");
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!testing) return;
    e.preventDefault();
    const parts: string[] = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.shiftKey) parts.push("Shift");
    if (e.altKey) parts.push("Alt");
    if (e.key !== "Control" && e.key !== "Shift" && e.key !== "Alt" && e.key !== "Meta") {
      parts.push(e.key === " " ? "Space" : e.key.toUpperCase());
      setHotkey(parts.join("+"));
      setTesting(false);
    }
  };

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [testing]);

  // Save the hotkey preference to localStorage (the actual registration is in Rust)
  const saveHotkey = () => {
    localStorage.setItem("aria-hotkey", hotkey);
    onComplete();
  };

  return (
    <div className="text-center">
      <Keyboard size={32} strokeWidth={1.5} className="mx-auto mb-4 text-accent" />
      <h2 className="mb-2 font-serif text-2xl text-text">Set your quick-capture hotkey</h2>
      <p className="mb-6 text-sm text-text-secondary">Press this from anywhere to capture a thought instantly.</p>

      <div className="mb-6">
        <div className="mb-2 inline-flex items-center gap-2 rounded-card border border-border bg-surface px-6 py-3">
          <span className="font-mono text-lg text-text">{hotkey}</span>
        </div>
        <div>
          <Button variant="secondary" onClick={() => { setTesting(true); setTested(false); }}>
            {testing ? "Press keys..." : "Change hotkey"}
          </Button>
        </div>
      </div>

      <Button onClick={saveHotkey}>Finish Setup</Button>
    </div>
  );
}
```

---

### Task 6: Create full OnboardingWizard

**Files:** Replace `src/components/onboarding/OnboardingWizard.tsx`

- [ ] **Step 1: Replace OnboardingWizard.tsx**

```tsx
import { useState } from "react";
import { ThemeProvider } from "../../stores/theme";
import { WelcomeStep } from "./steps/WelcomeStep";
import { ThemeStep } from "./steps/ThemeStep";
import { MissionsStep } from "./steps/MissionsStep";
import { CalendarStep } from "./steps/CalendarStep";
import { HotkeyStep } from "./steps/HotkeyStep";
import { cn } from "../../lib/utils";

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
              <div key={s} className={cn(
                "h-2 w-2 rounded-full transition-all duration-300",
                i <= step ? "bg-accent" : "bg-border"
              )} />
            ))}
          </div>

          <div className="rounded-card border border-border bg-surface p-8 shadow-lg">
            {step === 0 && <WelcomeStep onNext={next} />}
            {step === 1 && <ThemeStep onNext={next} />}
            {step === 2 && <MissionsStep onNext={next} />}
            {step === 3 && <CalendarStep onNext={next} />}
            {step === 4 && <HotkeyStep onComplete={onComplete} />}
          </div>
        </div>
      </div>
    </ThemeProvider>
  );
}
```

- [ ] **Step 2: Verify and commit**

Run: `npm run tauri dev`
Expected: Clear localStorage (`aria-onboarded`) → reload → full wizard appears. Welcome → Begin. Theme choice (both shown with mini previews). Missions (optional, can add multiple with category dropdown, or skip). Calendar (optional, connect or skip). Hotkey (shows default, can change by pressing keys, Finish). Lands on Home dashboard.

```bash
git add -A
git commit -m "feat: full onboarding wizard — welcome, theme, missions, calendar, hotkey"
```

---

## Self-Review

**Spec coverage:**
- ✅ Guided setup, 2-3 minutes
- ✅ Welcome screen with "Aria. A calm space for your goals, tasks, and thoughts."
- ✅ Theme choice (both warm dark/light side by side, with mini previews)
- ✅ Missions setup (optional, skippable, pre-seeded with both Bloom's + Brooks' categories)
- ✅ Google Calendar connect (optional, skippable)
- ✅ Global hotkey setup (default Ctrl+Shift+Space, can change by pressing keys)
- ✅ Progress dots showing step progress
- ✅ Every step skippable (except theme + hotkey are "Continue" not "Skip")
- ✅ No account creation, no email, no password
- ✅ Lands on Home dashboard on completion
