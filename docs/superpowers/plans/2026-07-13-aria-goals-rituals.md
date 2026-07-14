# Aria Goals — Rituals (Monthly Check-in, Annual Review, Wants Review) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the reflection rituals: Monthly Check-in (4 questions, last Friday of each month), Annual Review (7 questions + Wants Review section), and quarterly Wants Review (Brooks' reverse bucket list).

**Architecture:** Components in `src/components/goals/`. Each ritual is a guided multi-step form that saves its output as a CheckIn (type: monthly/annual/wants_review) via the check_ins repository. The monthly check-in includes Brooks' "intention without attachment" question. The Wants Review includes Brooks' "reverse bucket list" — list wants/attachments, decide keep/release/reframe.

**Tech Stack:** React 18, lucide-react, Tiptap (from Plan 10 if available; otherwise plain textarea)

---

## Prerequisites
- Plans 1-2, 6-8 complete (foundation, DB schema, Missions/Big Goals/Checkpoints/Daily Systems/Anti-Goals)
- Plan 10 (Notes/Tiptap) should ideally be done first for the rich text editor, but this plan works with plain textarea if Notes isn't ready yet

---

## File Structure
```
src/components/goals/rituals/
  MonthlyCheckIn.tsx, AnnualReview.tsx, WantsReview.tsx, RitualLauncher.tsx
src/lib/rituals.ts (helper: isLastFridayOfMonth, shouldPromptMonthly)
src/views/GoalsView.tsx (modify — add ritual launcher)
```

---

### Task 1: Create ritual helper functions

**Files:** Create `src/lib/rituals.ts`

- [ ] **Step 1: Create src/lib/rituals.ts**

```ts
/**
 * Check if a given date is the last Friday of its month.
 */
export function isLastFridayOfMonth(date: Date = new Date()): boolean {
  if (date.getDay() !== 5) return false; // Not Friday (0=Sunday, 5=Friday)
  // Check if there's another Friday after this one in the same month
  const nextWeek = new Date(date);
  nextWeek.setDate(date.getDate() + 7);
  return nextWeek.getMonth() !== date.getMonth();
}

/**
 * Check if the monthly check-in should be prompted today.
 * Returns true if it's the last Friday of the month and the user hasn't done a check-in this month.
 * (The "hasn't done" check is done by the caller using the check_ins repo.)
 */
export function shouldPromptMonthlyCheckIn(date: Date = new Date()): boolean {
  return isLastFridayOfMonth(date);
}

/**
 * Format a date as YYYY-MM-DD.
 */
export function formatDateISO(date: Date = new Date()): string {
  return date.toISOString().split("T")[0];
}

/**
 * Get the current month key (YYYY-MM) for checking if a monthly check-in exists.
 */
export function getMonthKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export const MONTHLY_CHECKIN_QUESTIONS = [
  "What really matters right now? Are my Big Goals still aligned with this?",
  "Are my Daily Systems aligned with my Big Goals?",
  "Am I in danger of running afoul of my Anti-Goals?",
  "Am I attached to the outcome of my goals, or holding the intention while letting go of the outcome?",
];

export const ANNUAL_REVIEW_QUESTIONS = [
  "What did I change my mind on this year?",
  "What created energy this year?",
  "What drained energy this year?",
  "What were the Boat Anchors in my life?",
  "What did I not do because of fear?",
  "What were my greatest hits and worst misses?",
  "What did I learn this year?",
];
```

---

### Task 2: Create MonthlyCheckIn component

**Files:** Create `src/components/goals/rituals/MonthlyCheckIn.tsx`

- [ ] **Step 1: Create src/components/goals/rituals/MonthlyCheckIn.tsx`

```tsx
import { useState } from "react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { MONTHLY_CHECKIN_QUESTIONS, formatDateISO, getMonthKey } from "../../../lib/rituals";
import { X, ChevronRight } from "lucide-react";
import * as checkInsRepo from "../../../db/repositories/check_ins";

interface MonthlyCheckInProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function MonthlyCheckIn({ onComplete, onCancel }: MonthlyCheckInProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(Array(MONTHLY_CHECKIN_QUESTIONS.length).fill(""));

  const handleNext = () => {
    if (step < MONTHLY_CHECKIN_QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      handleSave();
    }
  };

  const handleSave = async () => {
    const content = MONTHLY_CHECKIN_QUESTIONS.map((q, i) =>
      `## ${q}\n\n${answers[i] || "_(no answer)_"}\n`
    ).join("\n");
    await checkInsRepo.createCheckIn({
      type: "monthly",
      date: formatDateISO(),
      content_markdown: content,
    });
    onComplete();
  };

  const progress = `${step + 1} / ${MONTHLY_CHECKIN_QUESTIONS.length}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-2xl text-text">Monthly Check-in</h2>
          <p className="text-xs text-text-tertiary">{progress}</p>
        </div>
        <button onClick={onCancel} className="text-text-tertiary hover:text-text"><X size={18} /></button>
      </div>

      <Card elevated>
        <p className="mb-4 font-serif text-lg text-text">{MONTHLY_CHECKIN_QUESTIONS[step]}</p>
        <textarea
          value={answers[step]}
          onChange={(e) => {
            const next = [...answers]; next[step] = e.target.value; setAnswers(next);
          }}
          placeholder="Take a moment to reflect..."
          autoFocus
          rows={6}
          className="w-full rounded-input border border-border bg-surface px-4 py-3 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
        />
        <div className="mt-4 flex justify-end gap-2">
          {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
          <Button onClick={handleNext}>
            {step < MONTHLY_CHECKIN_QUESTIONS.length - 1 ? (
              <>Next <ChevronRight size={14} strokeWidth={1.5} /></>
            ) : "Complete"}</Button>
        </div>
      </Card>
    </div>
  );
}
```

---

### Task 3: Create AnnualReview component

**Files:** Create `src/components/goals/rituals/AnnualReview.tsx`

- [ ] **Step 1: Create src/components/goals/rituals/AnnualReview.tsx`

```tsx
import { useState } from "react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ANNUAL_REVIEW_QUESTIONS, formatDateISO } from "../../../lib/rituals";
import { X, ChevronRight } from "lucide-react";
import * as checkInsRepo from "../../../db/repositories/check_ins";

interface AnnualReviewProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function AnnualReview({ onComplete, onCancel }: AnnualReviewProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(Array(ANNUAL_REVIEW_QUESTIONS.length).fill(""));

  const handleSave = async () => {
    const content = ANNUAL_REVIEW_QUESTIONS.map((q, i) =>
      `## ${q}\n\n${answers[i] || "_(no answer)_"}\n`
    ).join("\n");
    await checkInsRepo.createCheckIn({ type: "annual", date: formatDateISO(), content_markdown: content });
    onComplete();
  };

  const progress = `${step + 1} / ${ANNUAL_REVIEW_QUESTIONS.length}`;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-2xl text-text">Annual Review</h2>
          <p className="text-xs text-text-tertiary">{progress}</p>
        </div>
        <button onClick={onCancel} className="text-text-tertiary hover:text-text"><X size={18} /></button>
      </div>
      <Card elevated>
        <p className="mb-4 font-serif text-lg text-text">{ANNUAL_REVIEW_QUESTIONS[step]}</p>
        <textarea
          value={answers[step]} onChange={(e) => { const n = [...answers]; n[step] = e.target.value; setAnswers(n); }}
          placeholder="Reflect on your year..." autoFocus rows={6}
          className="w-full rounded-input border border-border bg-surface px-4 py-3 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none" />
        <div className="mt-4 flex justify-end gap-2">
          {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
          <Button onClick={() => step < ANNUAL_REVIEW_QUESTIONS.length - 1 ? setStep(step + 1) : handleSave()}>
            {step < ANNUAL_REVIEW_QUESTIONS.length - 1 ? <>Next <ChevronRight size={14} /></> : "Complete"}</Button>
        </div>
      </Card>
    </div>
  );
}
```

---

### Task 4: Create WantsReview component (Brooks' reverse bucket list)

**Files:** Create `src/components/goals/rituals/WantsReview.tsx`

- [ ] **Step 1: Create src/components/goals/rituals/WantsReview.tsx`

```tsx
import { useState } from "react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { X, Plus, Check, RotateCcw, Trash2 } from "lucide-react";
import { formatDateISO } from "../../../lib/rituals";
import * as checkInsRepo from "../../../db/repositories/check_ins";

interface WantEntry {
  text: string;
  category: "money" | "power" | "pleasure" | "honor" | "other";
  decision: "keep" | "release" | "reframe" | "";
}

const IDOLS = ["money", "power", "pleasure", "honor", "other"];

interface WantsReviewProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function WantsReview({ onComplete, onCancel }: WantsReviewProps) {
  const [wants, setWants] = useState<WantEntry[]>([{ text: "", category: "money", decision: "" }]);
  const [reflection, setReflection] = useState("");

  const handleSave = async () => {
    let content = "## Wants Review — Reverse Bucket List\n\n";
    content += "Listed my current wants and attachments. For each, decided: keep, release, or reframe.\n\n";
    for (const w of wants) {
      if (w.text.trim()) {
        content += `- **${w.text}** (${w.category}) → ${w.decision || "undecided"}\n`;
      }
    }
    content += `\n## Reflection\n\n${reflection || "_(no reflection)_"}\n`;
    await checkInsRepo.createCheckIn({ type: "wants_review", date: formatDateISO(), content_markdown: content });
    onComplete();
  };

  const addWant = () => {
    setWants([...wants, { text: "", category: "other", decision: "" }]);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Wants Review</h2>
        <button onClick={onCancel} className="text-text-tertiary hover:text-text"><X size={18} /></button>
      </div>

      <div className="rounded-card border border-accent/20 bg-accent/5 p-4">
        <p className="text-sm text-text-secondary">
          List your current wants and attachments — the things you find yourself craving.
          For each, decide: <strong>keep</strong> (it serves you), <strong>release</strong> (let it go), or <strong>reframe</strong> (shift from extrinsic to intrinsic).
          This is Arthur Brooks' reverse bucket list — manage your wants, not your haves.
        </p>
      </div>

      <Card elevated>
        <div className="space-y-3">
          {wants.map((want, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                value={want.category}
                onChange={(e) => { const n = [...wants]; n[i].category = e.target.value as any; setWants(n); }}
                className="rounded-button border border-border bg-surface px-2 py-1.5 text-xs text-text focus:outline-none"
              >
                {IDOLS.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
              <input
                type="text" value={want.text}
                onChange={(e) => { const n = [...wants]; n[i].text = e.target.value; setWants(n); }}
                placeholder="What do you want?" className="flex-1 rounded-input border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none"
              />
              <div className="flex gap-1">
                {(["keep", "release", "reframe"] as const).map((d) => (
                  <button key={d} onClick={() => { const n = [...wants]; n[i].decision = n[i].decision === d ? "" : d; setWants(n); }}
                    className={`rounded-button px-2 py-1.5 text-xs transition-colors ${
                      want.decision === d ? "bg-accent text-white" : "bg-surface text-text-secondary hover:text-text"
                    }`}>{d}</button>
                ))}
              </div>
            </div>
          ))}
          <Button variant="ghost" onClick={addWant}><Plus size={14} strokeWidth={1.5} /> Add Want</Button>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-text-secondary">Reflection</label>
          <textarea value={reflection} onChange={(e) => setReflection(e.target.value)}
            placeholder="What did you notice? What will you release?" rows={3}
            className="w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none" />
        </div>

        <div className="mt-4 flex justify-end">
          <Button onClick={handleSave}>Complete Review</Button>
        </div>
      </Card>
    </div>
  );
}
```

---

### Task 5: Create RitualLauncher and wire into GoalsView

**Files:** Create `src/components/goals/rituals/RitualLauncher.tsx`, modify `src/views/GoalsView.tsx`

- [ ] **Step 1: Create src/components/goals/rituals/RitualLauncher.tsx`

```tsx
import { useState, useEffect } from "react";
import { Calendar, BookOpen, Heart, Bell } from "lucide-react";
import { Button } from "../../ui/Button";
import { MonthlyCheckIn } from "./MonthlyCheckIn";
import { AnnualReview } from "./AnnualReview";
import { WantsReview } from "./WantsReview";
import { shouldPromptMonthlyCheckIn, getMonthKey, formatDateISO } from "../../../lib/rituals";
import * as checkInsRepo from "../../../db/repositories/check_ins";

type RitualType = "monthly" | "annual" | "wants" | null;

export function RitualLauncher() {
  const [activeRitual, setActiveRitual] = useState<RitualType>(null);
  const [showMonthlyPrompt, setShowMonthlyPrompt] = useState(false);

  useEffect(() => {
    const checkPrompt = async () => {
      if (shouldPromptMonthlyCheckIn()) {
        const monthKey = getMonthKey();
        const monthlyCheckIns = await checkInsRepo.getCheckInsByType("monthly");
        const doneThisMonth = monthlyCheckIns.some(ci => ci.date.startsWith(monthKey));
        if (!doneThisMonth) setShowMonthlyPrompt(true);
      }
    };
    checkPrompt();
  }, []);

  if (activeRitual === "monthly") {
    return <MonthlyCheckIn onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "annual") {
    return <AnnualReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "wants") {
    return <WantsReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }

  return (
    <div className="space-y-3">
      {showMonthlyPrompt && (
        <div className="rounded-card border border-accent/30 bg-accent/10 p-4">
          <div className="flex items-center gap-2">
            <Bell size={16} strokeWidth={1.5} className="text-accent" />
            <span className="text-sm text-text">It's the last Friday of the month — time for a check-in.</span>
          </div>
          <Button className="mt-2" onClick={() => { setActiveRitual("monthly"); setShowMonthlyPrompt(false); }}>Start Check-in</Button>
        </div>
      )}

      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setActiveRitual("monthly")}>
          <Calendar size={14} strokeWidth={1.5} /> Monthly Check-in
        </Button>
        <Button variant="secondary" onClick={() => setActiveRitual("wants")}>
          <Heart size={14} strokeWidth={1.5} /> Wants Review
        </Button>
        <Button variant="secondary" onClick={() => setActiveRitual("annual")}>
          <BookOpen size={14} strokeWidth={1.5} /> Annual Review
        </Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Wire into GoalsView**

In `src/views/GoalsView.tsx`, add import: `import { RitualLauncher } from "../components/goals/rituals/RitualLauncher";`

Add `<RitualLauncher />` at the top of the goals view, just below the header `<div className="flex items-center justify-between">...</div>`:

```tsx
<div className="flex items-center justify-between">
  <h2 className="font-serif text-2xl text-text">Goals</h2>
  <Button onClick={() => setShowMissionForm(true)}>...</Button>
</div>
<RitualLauncher />
```

- [ ] **Step 3: Verify and commit**

Run: `npm run tauri dev`
Expected: Goals view shows ritual launcher buttons. Click Monthly Check-in → step through 4 questions (including the "intention without attachment" question). Click Wants Review → add wants with categories (money/power/pleasure/honor/other), decide keep/release/reframe. Click Annual Review → step through 7 questions. All saved as check_ins.

```bash
git add -A
git commit -m "feat: rituals — monthly check-in, annual review, wants review"
```

---

## Self-Review

**Spec coverage:**
- ✅ Monthly check-in: 4 questions (Bloom's 3 + Brooks' intention-without-attachment)
- ✅ Monthly check-in prompts on last Friday of the month if not done
- ✅ Annual review: 7 questions (Bloom's framework)
- ✅ Wants Review: Brooks' reverse bucket list — list wants/attachments, decide keep/release/reframe
- ✅ Wants Review categories: money, power, pleasure, honor, other (Brooks' four false idols)
- ✅ All rituals saved as check_ins with proper type
- ✅ Multi-step form UX with progress indicator
- ✅ Gentle prompt (not forced) for monthly check-in
