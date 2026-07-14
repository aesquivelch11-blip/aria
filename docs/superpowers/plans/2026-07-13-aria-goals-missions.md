# Aria Goals — Missions, Categories & Big Goals — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the top two layers of the Bloom+Brooks goal framework: Missions (infinite life directions) and Big Goals (proxy goals / "stars") with the Brooks guidance system.

**Architecture:** React components in `src/components/goals/` and `src/views/GoalsView.tsx`. Goal guidance constants in `src/lib/goalGuidance.ts`. Uses missions + big_goals repositories from Plan 2. The guidance system is just-in-time, dismissable, never blocking — Brooks' three criteria (non-zero-sum, approach, non-positional) are surfaced in the Big Goal form.

**Tech Stack:** React 18, lucide-react, Vitest

---

## Prerequisites
- Plans 1-2 complete (foundation, DB schema with missions + big_goals tables + repositories)

---

## File Structure
```
src/lib/goalGuidance.ts, goalGuidance.test.ts
src/components/goals/
  MissionForm.tsx, MissionCard.tsx, BigGoalForm.tsx, BigGoalCard.tsx, GuidancePanel.tsx
src/views/GoalsView.tsx (replace stub)
```

---

### Task 1: Create goal guidance constants (TDD)

**Files:** Create `src/lib/goalGuidance.ts`, `src/lib/goalGuidance.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/lib/goalGuidance.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { PROXY_GOAL_CRITERIA, EXAMPLE_GOALS_BY_CATEGORY, MISSION_CATEGORIES, getExampleGoals } from "./goalGuidance";

describe("goalGuidance", () => {
  it("PROXY_GOAL_CRITERIA has 3 criteria with all fields", () => {
    expect(PROXY_GOAL_CRITERIA).toHaveLength(3);
    for (const c of PROXY_GOAL_CRITERIA) {
      expect(c.name).toBeTruthy();
      expect(c.description).toBeTruthy();
      expect(c.good).toBeTruthy();
      expect(c.bad).toBeTruthy();
    }
  });

  it("EXAMPLE_GOALS_BY_CATEGORY has entries for all default categories", () => {
    for (const cat of MISSION_CATEGORIES) {
      expect(EXAMPLE_GOALS_BY_CATEGORY[cat]).toBeDefined();
      expect(EXAMPLE_GOALS_BY_CATEGORY[cat].length).toBeGreaterThan(0);
    }
  });

  it("getExampleGoals returns array for known category", () => {
    const goals = getExampleGoals("Health");
    expect(goals.length).toBeGreaterThan(0);
  });

  it("getExampleGoals returns empty array for unknown category", () => {
    const goals = getExampleGoals("UnknownCategory");
    expect(goals).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/goalGuidance.test.ts`
Expected: FAIL — module `./goalGuidance` not found.

- [ ] **Step 3: Create src/lib/goalGuidance.ts**

```ts
export const MISSION_CATEGORIES = [
  // Bloom's three
  "Health", "Personal", "Professional",
  // Brooks' four pillars
  "Faith/Transcendence", "Family", "Friends", "Work",
] as const;

export const PROXY_GOAL_CRITERIA = [
  {
    name: "Non-zero-sum",
    description: "Achieving this doesn't require someone else to lose.",
    good: "Run a half-marathon",
    bad: "Be #1 in my company",
  },
  {
    name: "Approach-oriented",
    description: "Toward something positive, not away from something negative.",
    good: "I want to learn new skills",
    bad: "I don't want to be poor",
  },
  {
    name: "Non-positional",
    description: "Not based on social comparison with others.",
    good: "A home to raise a family with love",
    bad: "A house that impresses others",
  },
];

export const EXAMPLE_GOALS_BY_CATEGORY: Record<string, string[]> = {
  "Health": ["Run a half-marathon", "Meditate daily for 90 days", "Cook 5 meals per week at home", "Sleep 8 hours nightly for a month"],
  "Personal": ["Read 24 books this year", "Write in my journal every morning", "Learn to play the guitar", "Take a photo every day for a year"],
  "Professional": ["Master React and TypeScript", "Publish 12 blog posts", "Speak at one conference", "Mentor a junior developer"],
  "Faith/Transcendence": ["Daily contemplative practice for 30 minutes", "Volunteer weekly at a soup kitchen", "Study the fugues of Bach", "Walk an hour before dawn"],
  "Family": ["Weekly date night with my partner", "Call my parents every Sunday", "Monthly family dinner", "Write a letter to my future self"],
  "Friends": ["Reach out to one friend every week", "Host a dinner party quarterly", "Reconnect with an old friend", "Plan a trip with friends"],
  "Work": ["Earn my success through mastery, not comparison", "Serve my team by mentoring", "Build something that helps 100 people", "Write about what I learn"],
};

export function getExampleGoals(category: string): string[] {
  return EXAMPLE_GOALS_BY_CATEGORY[category] ?? [];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/goalGuidance.test.ts`
Expected: PASS — all 4 tests pass.

---

### Task 2: Create GuidancePanel component

**Files:** Create `src/components/goals/GuidancePanel.tsx`

- [ ] **Step 1: Create src/components/goals/GuidancePanel.tsx**

```tsx
import { useState } from "react";
import { ChevronDown, ChevronUp, X, Check, Lightbulb } from "lucide-react";
import { cn } from "../../lib/utils";
import { PROXY_GOAL_CRITERIA, getExampleGoals } from "../../lib/goalGuidance";

interface GuidancePanelProps {
  category?: string;
  storageKey?: string;
}

export function GuidancePanel({ category, storageKey = "guidance-big-goal-dismissed" }: GuidancePanelProps) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(storageKey) === "true");
  const [showExamples, setShowExamples] = useState(false);

  if (dismissed) return null;

  return (
    <div className="rounded-card border border-accent/20 bg-accent/5 p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lightbulb size={14} strokeWidth={1.5} className="text-accent" />
          <span className="text-xs font-medium text-accent">Goal Writing Guide</span>
        </div>
        <button onClick={() => { setDismissed(true); localStorage.setItem(storageKey, "true"); }}
          className="text-text-tertiary hover:text-text">
          <X size={14} />
        </button>
      </div>

      <p className="mb-3 text-xs text-text-secondary">
        Good proxy goals point toward a direction. Check yours against these three criteria:
      </p>

      <div className="space-y-2">
        {PROXY_GOAL_CRITERIA.map((c) => (
          <div key={c.name} className="rounded-button bg-surface/50 p-2">
            <p className="text-xs font-medium text-text">{c.name}</p>
            <p className="text-xs text-text-secondary">{c.description}</p>
            <div className="mt-1 flex gap-3 text-xs">
              <span className="flex items-center gap-1 text-success"><Check size={10} />{c.good}</span>
              <span className="flex items-center gap-1 text-text-tertiary"><X size={10} />{c.bad}</span>
            </div>
          </div>
        ))}
      </div>

      {category && getExampleGoals(category).length > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowExamples(!showExamples)}
            className="flex items-center gap-1 text-xs text-accent hover:text-accent-hover"
          >
            {showExamples ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Need help? See example goals for {category}
          </button>
          {showExamples && (
            <ul className="mt-2 space-y-1">
              {getExampleGoals(category).map((g) => (
                <li key={g} className="text-xs text-text-secondary">— {g}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
```

---

### Task 3: Create MissionForm

**Files:** Create `src/components/goals/MissionForm.tsx`

- [ ] **Step 1: Create src/components/goals/MissionForm.tsx**

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";
import { MISSION_CATEGORIES } from "../../lib/goalGuidance";
import type { Mission } from "../../db/types";

export interface MissionFormData {
  title: string;
  description: string;
  category: string;
}

interface MissionFormProps {
  initial?: Mission | null;
  onSave: (data: MissionFormData) => void;
  onCancel: () => void;
}

export function MissionForm({ initial, onSave, onCancel }: MissionFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [category, setCategory] = useState(initial?.category ?? "Personal");

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-4">
      <div className="rounded-button border border-accent/20 bg-accent/5 p-3">
        <p className="text-xs text-text-secondary">
          A Mission is an infinite life direction — you don't reach it, you live it.
          Example: "To build and maintain my fitness and vitality."
        </p>
      </div>
      <div>
        <label className={labelClass}>Title</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="Your life direction" autoFocus className={inputClass}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) onSave({ title: title.trim(), description, category }); }} />
      </div>
      <div>
        <label className={labelClass}>Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this direction mean to you?" rows={2} className={inputClass} />
      </div>
      <div>
        <label className={labelClass}>Category</label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          {MISSION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), description, category })} disabled={!title.trim()}>Save</Button>
      </div>
    </div>
  );
}
```

---

### Task 4: Create MissionCard

**Files:** Create `src/components/goals/MissionCard.tsx`

- [ ] **Step 1: Create src/components/goals/MissionCard.tsx`

```tsx
import { cn } from "../../lib/utils";
import { ChevronRight, Compass } from "lucide-react";
import type { Mission } from "../../db/types";

interface MissionCardProps {
  mission: Mission & { goal_count?: number };
  isActive: boolean;
  onClick: () => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  "Health": "#7ca982",
  "Personal": "#f76f53",
  "Professional": "#d4a574",
  "Faith/Transcendence": "#9b8dc4",
  "Family": "#e07a8b",
  "Friends": "#6ba3c0",
  "Work": "#c4a96a",
};

export function MissionCard({ mission, isActive, onClick }: MissionCardProps) {
  const color = CATEGORY_COLORS[mission.category] ?? "#a09a91";

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full rounded-card border p-4 text-left transition-all duration-200",
        isActive ? "border-accent bg-accent/5" : "border-border bg-surface hover:bg-surface-elevated"
      )}
    >
      <div className="mb-1 flex items-center gap-2">
        <Compass size={16} strokeWidth={1.5} style={{ color }} />
        <h3 className="font-serif text-base text-text">{mission.title}</h3>
      </div>
      {mission.description && <p className="text-xs text-text-secondary line-clamp-2">{mission.description}</p>}
      <div className="mt-2 flex items-center justify-between">
        <span className="rounded-full px-2 py-0.5 text-xs" style={{ backgroundColor: `${color}20`, color }}>
          {mission.category}
        </span>
        <span className="text-xs text-text-tertiary">
          {mission.goal_count ?? 0} {(mission.goal_count ?? 0) === 1 ? "goal" : "goals"}
        </span>
      </div>
    </button>
  );
}
```

---

### Task 5: Create BigGoalForm

**Files:** Create `src/components/goals/BigGoalForm.tsx`

- [ ] **Step 1: Create src/components/goals/BigGoalForm.tsx**

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";
import { GuidancePanel } from "./GuidancePanel";
import type { BigGoal } from "../../db/types";

export interface BigGoalFormData {
  title: string;
  description: string;
  who_does_this_serve: string;
  mission_id: number | null;
}

interface BigGoalFormProps {
  initial?: BigGoal | null;
  missionCategory?: string;
  onSave: (data: BigGoalFormData) => void;
  onCancel: () => void;
}

export function BigGoalForm({ initial, missionCategory, onSave, onCancel }: BigGoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [whoServes, setWhoServes] = useState(initial?.who_does_this_serve ?? "");

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-4">
      <GuidancePanel category={missionCategory} storageKey="guidance-big-goal-dismissed" />

      <div>
        <label className={labelClass}>Goal (your "star" to follow)</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="What are you working toward?" autoFocus className={inputClass}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) onSave({ title: title.trim(), description, who_does_this_serve: whoServes, mission_id: initial?.mission_id ?? null }); }} />
      </div>

      <textarea value={description} onChange={(e) => setDescription(e.target.value)}
        placeholder="Describe this goal in your own words" rows={3} className={inputClass} />

      <div>
        <label className={labelClass}>Who does this serve? (optional)</label>
        <input type="text" value={whoServes} onChange={(e) => setWhoServes(e.target.value)}
          placeholder="Beyond yourself, who benefits from this goal?" className={inputClass} />
        <p className="mt-1 text-xs text-text-tertiary">Encourages goals that benefit others, not just you.</p>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), description, who_does_this_serve: whoServes, mission_id: initial?.mission_id ?? null })}
          disabled={!title.trim()}>Save Goal</Button>
      </div>
    </div>
  );
}
```

---

### Task 6: Create BigGoalCard

**Files:** Create `src/components/goals/BigGoalCard.tsx`

- [ ] **Step 1: Create src/components/goals/BigGoalCard.tsx`

```tsx
import { Target, Shield, Compass } from "lucide-react";
import type { BigGoal } from "../../db/types";

interface BigGoalCardProps {
  goal: BigGoal & { checkpoint_count?: number; anti_goal_count?: number; next_checkpoint_title?: string | null };
  onClick: () => void;
}

export function BigGoalCard({ goal, onClick }: BigGoalCardProps) {
  return (
    <button
      onClick={onClick}
      className="w-full rounded-card border border-border bg-surface p-5 text-left shadow-sm transition-all duration-200 hover:shadow-lg hover:bg-surface-elevated"
    >
      <div className="mb-2 flex items-center gap-2">
        <Target size={18} strokeWidth={1.5} className="text-accent" />
        <h3 className="font-serif text-lg text-text">{goal.title}</h3>
      </div>

      {goal.description && <p className="mb-3 text-sm text-text-secondary line-clamp-2">{goal.description}</p>}

      {goal.who_does_this_serve && (
        <p className="mb-2 flex items-center gap-1 text-xs text-text-tertiary">
          <Compass size={12} strokeWidth={1.5} /> Serves: {goal.who_does_this_serve}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-text-tertiary">
        <span>{goal.checkpoint_count ?? 0} checkpoints</span>
        {(goal.anti_goal_count ?? 0) > 0 && (
          <span className="flex items-center gap-1">
            <Shield size={10} strokeWidth={1.5} /> {goal.anti_goal_count} guardrails
          </span>
        )}
        {goal.next_checkpoint_title && (
          <span className="text-accent">Next: {goal.next_checkpoint_title}</span>
        )}
      </div>
    </button>
  );
}
```

---

### Task 7: Create GoalsView (replace stub)

**Files:** Modify `src/views/GoalsView.tsx`

- [ ] **Step 1: Replace src/views/GoalsView.tsx`

```tsx
import { useState, useEffect, useCallback } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { MissionForm, type MissionFormData } from "../components/goals/MissionForm";
import { MissionCard } from "../components/goals/MissionCard";
import { BigGoalForm, type BigGoalFormData } from "../components/goals/BigGoalForm";
import { BigGoalCard } from "../components/goals/BigGoalCard";
import { Plus, X } from "lucide-react";
import type { Mission, BigGoal } from "../db/types";
import * as missionsRepo from "../db/repositories/missions";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as antiGoalsRepo from "../db/repositories/anti_goals";

export function GoalsView() {
  const [missions, setMissions] = useState<(Mission & { goal_count: number })[]>([]);
  const [selectedMission, setSelectedMission] = useState<(Mission & { goal_count: number }) | null>(null);
  const [bigGoals, setBigGoals] = useState<(BigGoal & { checkpoint_count: number; anti_goal_count: number; next_checkpoint_title: string | null })[]>([]);
  const [showMissionForm, setShowMissionForm] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<BigGoal | null>(null);

  const loadMissions = useCallback(async () => {
    const m = await missionsRepo.getMissionsWithGoalCount();
    setMissions(m);
    if (m.length > 0 && !selectedMission) setSelectedMission(m[0]);
  }, []);

  const loadBigGoals = useCallback(async () => {
    if (!selectedMission) return;
    const goals = await bigGoalsRepo.getBigGoalsByMission(selectedMission.id);
    const enriched = await Promise.all(
      goals.map(async (g) => {
        const checkpoints = await checkpointsRepo.getCheckpointsByBigGoal(g.id);
        const antiGoals = await antiGoalsRepo.getAntiGoalsByBigGoal(g.id);
        const next = await checkpointsRepo.getNextIncompleteCheckpoint(g.id);
        return { ...g, checkpoint_count: checkpoints.length, anti_goal_count: antiGoals.length, next_checkpoint_title: next?.title ?? null };
      })
    );
    setBigGoals(enriched);
  }, [selectedMission]);

  useEffect(() => { loadMissions(); }, [loadMissions]);
  useEffect(() => { loadBigGoals(); }, [loadBigGoals]);

  const handleSaveMission = async (data: MissionFormData) => {
    await missionsRepo.createMission(data);
    setShowMissionForm(false);
    loadMissions();
  };

  const handleSaveGoal = async (data: BigGoalFormData) => {
    if (editingGoal) {
      await bigGoalsRepo.updateBigGoal(editingGoal.id, data);
    } else {
      await bigGoalsRepo.createBigGoal({ ...data, mission_id: selectedMission?.id ?? null });
    }
    setShowGoalForm(false);
    setEditingGoal(null);
    loadBigGoals();
    loadMissions();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Goals</h2>
        <Button onClick={() => setShowMissionForm(true)}>
          <Plus size={16} strokeWidth={1.5} /> New Mission
        </Button>
      </div>

      {missions.length === 0 && !showMissionForm && (
        <p className="py-12 text-center text-text-tertiary">Define your life directions. What are you working toward?</p>
      )}

      <div className="flex gap-6">
        {/* Mission list (left) */}
        <div className="w-64 space-y-2 flex-shrink-0">
          {missions.map((m) => (
            <MissionCard
              key={m.id}
              mission={m}
              isActive={selectedMission?.id === m.id}
              onClick={() => setSelectedMission(m)}
            />
          ))}
        </div>

        {/* Big goals for selected mission (right) */}
        <div className="flex-1 space-y-4">
          {selectedMission && (
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl text-text">{selectedMission.title}</h3>
                <p className="text-xs text-text-tertiary">{selectedMission.category}</p>
              </div>
              <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                <Plus size={14} strokeWidth={1.5} /> New Goal
              </Button>
            </div>
          )}

          {showMissionForm && (
            <Card elevated>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg text-text">New Mission</h3>
                <button onClick={() => setShowMissionForm(false)} className="text-text-tertiary hover:text-text"><X size={18} /></button>
              </div>
              <MissionForm onSave={handleSaveMission} onCancel={() => setShowMissionForm(false)} />
            </Card>
          )}

          {showGoalForm && (
            <Card elevated>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-serif text-lg text-text">{editingGoal ? "Edit Goal" : "New Goal"}</h3>
                <button onClick={() => { setShowGoalForm(false); setEditingGoal(null); }} className="text-text-tertiary hover:text-text"><X size={18} /></button>
              </div>
              <BigGoalForm
                initial={editingGoal}
                missionCategory={selectedMission?.category}
                onSave={handleSaveGoal}
                onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}
              />
            </Card>
          )}

          {bigGoals.length === 0 && !showGoalForm && selectedMission && (
            <p className="py-8 text-center text-text-tertiary">No goals yet for this mission. Add one to get started.</p>
          )}

          {bigGoals.map((g) => (
            <BigGoalCard key={g.id} goal={g} onClick={() => setEditingGoal(g)} />
          ))}
        </div>
      </div>
    </div>
  );
}
```

---

### Task 8: Verify and commit

- [ ] **Step 1: Run all tests**

Run: `npx vitest run`
Expected: all tests pass.

- [ ] **Step 2: Run tauri dev and test**

Run: `npm run tauri dev`
Expected: Goals view shows two-column layout. Create a mission (with category dropdown showing both Bloom's + Brooks' categories). Select mission → see its goals. Create a big goal → guidance panel appears with Brooks' three criteria, dismissable. Goal card shows checkpoint count as TEXT, not a progress bar. "Who does this serve?" field appears in form.

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: goals — missions, categories, big goals with Brooks guidance system"
```

---

## Self-Review

**Spec coverage:**
- ✅ Two-column layout: Missions list (left) + Big Goals (right)
- ✅ Mission form with both Bloom's 3 + Brooks' 4 pillar categories
- ✅ Mission form guidance: "A Mission is an infinite life direction"
- ✅ Big Goal form with Brooks' guidance panel (non-zero-sum, approach, non-positional)
- ✅ Guidance panel is dismissable, never blocks saving
- ✅ "Who does this serve?" field with gentle tooltip
- ✅ Goal progress is QUALITATIVE: checkpoint count as text, next checkpoint title — NO progress bar, NO percentage
- ✅ Mission category badges with gentle colors
- ✅ Empty states
- ✅ All layers optional
