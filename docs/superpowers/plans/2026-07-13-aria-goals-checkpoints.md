# Aria Goals — Checkpoints, Daily Systems & ABC Check-in — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Checkpoint Goals (milestones), Daily Systems with ABC levels, and the daily check-in card for the Home dashboard.

**Architecture:** Components in `src/components/goals/`. Daily Systems use the daily_systems + daily_system_logs repositories from Plan 2. The ABC check-in card is a standalone component that the Home Dashboard (Plan 16) will include. No streaks, no guilt — empty is fine.

**Tech Stack:** React 18, lucide-react, Vitest

---

## Prerequisites
- Plans 1-2, 6 complete (foundation, DB schema, Missions + Big Goals)

---

## File Structure
```
src/components/goals/
  CheckpointForm.tsx, CheckpointList.tsx
  DailySystemForm.tsx, DailySystemList.tsx
  DailyCheckInCard.tsx (for Home Dashboard)
src/views/GoalsView.tsx (modify — expand BigGoal detail)
```

---

### Task 1: Create CheckpointForm

**Files:** Create `src/components/goals/CheckpointForm.tsx`

- [ ] **Step 1: Create src/components/goals/CheckpointForm.tsx**

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";

export interface CheckpointFormData {
  title: string;
  description: string;
}

interface CheckpointFormProps {
  onSave: (data: CheckpointFormData) => void;
  onCancel: () => void;
}

export function CheckpointForm({ onSave, onCancel }: CheckpointFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";

  return (
    <div className="space-y-3">
      <div className="rounded-button border border-accent/20 bg-accent/5 p-2">
        <p className="text-xs text-text-secondary">
          Checkpoints are the campsites on the climb. Work backwards from your Big Goal to find them.
        </p>
      </div>
      <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
        placeholder="Checkpoint title" autoFocus className={inputClass}
        onKeyDown={(e) => { if (e.key === "Enter" && title.trim()) onSave({ title: title.trim(), description }); }} />
      <textarea value={description} onChange={(e) => setDescription(e.target.value)}
        placeholder="What does this checkpoint look like?" rows={2} className={inputClass} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), description })} disabled={!title.trim()}>Add Checkpoint</Button>
      </div>
    </div>
  );
}
```

---

### Task 2: Create CheckpointList

**Files:** Create `src/components/goals/CheckpointList.tsx`

- [ ] **Step 1: Create src/components/goals/CheckpointList.tsx**

```tsx
import { useState, useEffect } from "react";
import { Check, Circle, Plus, X } from "lucide-react";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { CheckpointForm, type CheckpointFormData } from "./CheckpointForm";
import { cn } from "../../lib/utils";
import type { CheckpointGoal, DailySystem } from "../../db/types";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailySystemForm } from "./DailySystemForm";
import { DailySystemList } from "./DailySystemList";

interface CheckpointListProps {
  bigGoalId: number;
}

export function CheckpointList({ bigGoalId }: CheckpointListProps) {
  const [checkpoints, setCheckpoints] = useState<CheckpointGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const load = async () => {
    setCheckpoints(await checkpointsRepo.getCheckpointsByBigGoal(bigGoalId));
  };

  useEffect(() => { load(); }, [bigGoalId]);

  const handleAdd = async (data: CheckpointFormData) => {
    await checkpointsRepo.createCheckpoint({ big_goal_id: bigGoalId, title: data.title, description: data.description, sort_order: checkpoints.length });
    setShowForm(false);
    load();
  };

  const handleToggle = async (id: number, completed: number) => {
    if (completed === 0) await checkpointsRepo.markCheckpointComplete(id);
    else await checkpointsRepo.markCheckpointIncomplete(id);
    load();
  };

  return (
    <div className="space-y-2">
      {checkpoints.map((cp) => (
        <Card key={cp.id} className="py-3">
          <div className="flex items-start gap-3">
            <button onClick={() => handleToggle(cp.id, cp.completed)} className="mt-0.5">
              {cp.completed === 1 ? (
                <Check size={18} strokeWidth={2} className="text-accent" />
              ) : (
                <Circle size={18} strokeWidth={1.5} className="text-text-tertiary" />
              )}
            </button>
            <div className="flex-1">
              <p className={cn("text-sm text-text", cp.completed === 1 && "text-text-tertiary line-through")}>{cp.title}</p>
              {cp.description && <p className="text-xs text-text-secondary">{cp.description}</p>}
              <button
                onClick={() => setExpandedId(expandedId === cp.id ? null : cp.id)}
                className="mt-1 text-xs text-accent hover:text-accent-hover"
              >
                {expandedId === cp.id ? "Hide daily systems" : "Show daily systems"}
              </button>
            </div>
          </div>
          {expandedId === cp.id && (
            <div className="mt-3 ml-7">
              <DailySystemList checkpointId={cp.id} />
            </div>
          )}
        </Card>
      ))}
      {showForm ? (
        <Card className="py-4">
          <CheckpointForm onSave={handleAdd} onCancel={() => setShowForm(false)} />
        </Card>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Checkpoint
        </Button>
      )}
    </div>
  );
}
```

---

### Task 3: Create DailySystemForm

**Files:** Create `src/components/goals/DailySystemForm.tsx`

- [ ] **Step 1: Create src/components/goals/DailySystemForm.tsx`

```tsx
import { useState } from "react";
import { Button } from "../ui/Button";

export interface DailySystemFormData {
  title: string;
  level_a: string;
  level_b: string;
  level_c: string;
}

interface DailySystemFormProps {
  onSave: (data: DailySystemFormData) => void;
  onCancel: () => void;
}

export function DailySystemForm({ onSave, onCancel }: DailySystemFormProps) {
  const [title, setTitle] = useState("");
  const [levelA, setLevelA] = useState("");
  const [levelB, setLevelB] = useState("");
  const [levelC, setLevelC] = useState("");
  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  return (
    <div className="space-y-3">
      <div className="rounded-button border border-accent/20 bg-accent/5 p-2">
        <p className="text-xs text-text-secondary">
          Daily Systems are the simplest daily actions that compound. A=ambitious, B=base, C=minimum viable.
          On great days hit A, on bad days hit C. Anything above zero compounds.
        </p>
      </div>
      <div>
        <label className={labelClass}>System name</label>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Write" autoFocus className={inputClass} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className={labelClass}>A (ambitious)</label>
          <input type="text" value={levelA} onChange={(e) => setLevelA(e.target.value)}
            placeholder="2 hours" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>B (base)</label>
          <input type="text" value={levelB} onChange={(e) => setLevelB(e.target.value)}
            placeholder="1 hour" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>C (minimum)</label>
          <input type="text" value={levelC} onChange={(e) => setLevelC(e.target.value)}
            placeholder="15 min" className={inputClass} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onSave({ title: title.trim(), level_a: levelA, level_b: levelB, level_c: levelC })}
          disabled={!title.trim() || !levelA || !levelB || !levelC}>Add System</Button>
      </div>
    </div>
  );
}
```

---

### Task 4: Create DailySystemList

**Files:** Create `src/components/goals/DailySystemList.tsx`

- [ ] **Step 1: Create src/components/goals/DailySystemList.tsx**

```tsx
import { useState, useEffect } from "react";
import { Plus } from "lucide-react";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DailySystemForm, type DailySystemFormData } from "./DailySystemForm";
import { cn } from "../../lib/utils";
import type { DailySystem, DailySystemLog } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";

interface DailySystemListProps {
  checkpointId: number;
}

export function DailySystemList({ checkpointId }: DailySystemListProps) {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [logs, setLogs] = useState<Record<number, string | null>>({});

  const load = async () => {
    const sys = await dailySystemsRepo.getDailySystemsByCheckpoint(checkpointId);
    setSystems(sys);
    const today = new Date().toISOString().split("T")[0];
    const logMap: Record<number, string | null> = {};
    for (const s of sys) {
      const log = await dailySystemsRepo.getTodayLog(s.id);
      logMap[s.id] = log?.level_hit ?? null;
    }
    setLogs(logMap);
  };

  useEffect(() => { load(); }, [checkpointId]);

  const handleAdd = async (data: DailySystemFormData) => {
    await dailySystemsRepo.createDailySystem({
      checkpoint_goal_id: checkpointId,
      title: data.title, level_a: data.level_a, level_b: data.level_b, level_c: data.level_c,
    });
    setShowForm(false);
    load();
  };

  const handleLog = async (systemId: number, level: 'A' | 'B' | 'C') => {
    const today = new Date().toISOString().split("T")[0];
    if (logs[systemId] === level) {
      await dailySystemsRepo.clearDailyLevel(systemId, today);
    } else {
      await dailySystemsRepo.logDailyLevel(systemId, today, level);
    }
    load();
  };

  if (systems.length === 0 && !showForm) {
    return (
      <Button variant="ghost" onClick={() => setShowForm(true)}>
        <Plus size={14} strokeWidth={1.5} /> Add Daily System
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      {systems.map((sys) => (
        <div key={sys.id} className="rounded-button border border-border bg-surface p-3">
          <p className="mb-2 text-sm font-medium text-text">{sys.title}</p>
          <div className="flex gap-2">
            {(['A', 'B', 'C'] as const).map((level) => {
              const desc = level === 'A' ? sys.level_a : level === 'B' ? sys.level_b : sys.level_c;
              const isHit = logs[sys.id] === level;
              return (
                <button
                  key={level}
                  onClick={() => handleLog(sys.id, level)}
                  className={cn(
                    "flex-1 rounded-button border px-2 py-1.5 text-center transition-all duration-200",
                    isHit
                      ? "border-accent bg-accent text-white"
                      : "border-border bg-surface text-text-secondary hover:border-accent/50"
                  )}
                >
                  <span className="block text-xs font-bold">{level}</span>
                  <span className="block text-xs">{desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {showForm && (
        <Card className="py-4">
          <DailySystemForm onSave={handleAdd} onCancel={() => setShowForm(false)} />
        </Card>
      )}
      {!showForm && systems.length > 0 && (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Another System
        </Button>
      )}
    </div>
  );
}
```

---

### Task 5: Create DailyCheckInCard (for Home Dashboard)

**Files:** Create `src/components/goals/DailyCheckInCard.tsx`

- [ ] **Step 1: Create src/components/goals/DailyCheckInCard.tsx**

```tsx
import { useState, useEffect } from "react";
import { Card, CardTitle } from "../ui/Card";
import { cn } from "../../lib/utils";
import { Zap } from "lucide-react";
import type { DailySystem } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";

export function DailyCheckInCard() {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [logs, setLogs] = useState<Record<number, string | null>>({});
  const [engagedCount, setEngagedCount] = useState(0);

  const load = async () => {
    const sys = await dailySystemsRepo.getActiveDailySystems();
    setSystems(sys);
    const today = new Date().toISOString().split("T")[0];
    const logMap: Record<number, string | null> = {};
    for (const s of sys) {
      const log = await dailySystemsRepo.getTodayLog(s.id);
      logMap[s.id] = log?.level_hit ?? null;
    }
    setLogs(logMap);
    setEngagedCount(await dailySystemsRepo.getEngagedCountForDate(today));
  };

  useEffect(() => { load(); }, []);

  const handleLog = async (systemId: number, level: 'A' | 'B' | 'C') => {
    const today = new Date().toISOString().split("T")[0];
    if (logs[systemId] === level) {
      await dailySystemsRepo.clearDailyLevel(systemId, today);
    } else {
      await dailySystemsRepo.logDailyLevel(systemId, today, level);
    }
    load();
  };

  if (systems.length === 0) return null;

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap size={18} strokeWidth={1.5} className="text-accent" />
            Daily Systems
          </div>
          <span className="text-xs font-normal text-text-tertiary">
            {engagedCount}/{systems.length} engaged today
          </span>
        </div>
      </CardTitle>
      <div className="space-y-3">
        {systems.map((sys) => (
          <div key={sys.id}>
            <p className="mb-1.5 text-sm text-text">{sys.title}</p>
            <div className="flex gap-2">
              {(['A', 'B', 'C'] as const).map((level) => {
                const desc = level === 'A' ? sys.level_a : level === 'B' ? sys.level_b : sys.level_c;
                const isHit = logs[sys.id] === level;
                return (
                  <button
                    key={level}
                    onClick={() => handleLog(sys.id, level)}
                    className={cn(
                      "flex-1 rounded-button border px-2 py-1.5 text-center transition-all duration-200",
                      isHit ? "border-accent bg-accent text-white" : "border-border bg-surface text-text-secondary hover:border-accent/50"
                    )}
                  >
                    <span className="block text-xs font-bold">{level}</span>
                    <span className="block text-xs">{desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
```

---

### Task 6: Wire CheckpointList into GoalsView

**Files:** Modify `src/views/GoalsView.tsx`

- [ ] **Step 1: Add CheckpointList import and expand BigGoalCard click**

In `src/views/GoalsView.tsx`, add this import at the top:

```tsx
import { CheckpointList } from "../components/goals/CheckpointList";
import { useState as useState2 } from "react";
```

Add a `expandedGoalId` state: `const [expandedGoalId, setExpandedGoalId] = useState<number | null>(null);`

Then change the `BigGoalCard` rendering at the bottom to wrap it:

```tsx
{bigGoals.map((g) => (
  <div key={g.id}>
    <BigGoalCard goal={g} onClick={() => { setEditingGoal(g); setShowGoalForm(true); }} />
    <button
      onClick={() => setExpandedGoalId(expandedGoalId === g.id ? null : g.id)}
      className="ml-2 mt-1 text-xs text-accent hover:text-accent-hover"
    >
      {expandedGoalId === g.id ? "Hide checkpoints" : "Show checkpoints"}
    </button>
    {expandedGoalId === g.id && (
      <div className="mt-2">
        <CheckpointList bigGoalId={g.id} />
      </div>
    )}
  </div>
))}
```

- [ ] **Step 2: Verify and commit**

Run: `npm run tauri dev`
Expected: Create a mission → create a big goal → expand it → see CheckpointList. Add a checkpoint → expand it → see DailySystemList. Add a daily system with A/B/C levels. Go to Home (if DailyCheckInCard is wired) → see the system with A/B/C buttons. Tap A → it highlights coral. Tap again → clears. The "engaged today" count updates.

```bash
git add -A
git commit -m "feat: goals — checkpoints, daily systems, ABC check-in card"
```

---

## Self-Review

**Spec coverage:**
- ✅ Checkpoint Goals (milestones) — create, list, mark complete/incomplete
- ✅ Daily Systems with ABC levels (A=ambitious, B=base, C=minimum viable)
- ✅ Daily check-in card: tap A/B/C, 10 seconds, no guilt
- ✅ No streaks, no scores — empty is fine, "engaged today" count is soft awareness only
- ✅ Checkpoint guidance: "campsites on the climb"
- ✅ Daily System guidance: "simplest daily actions that compound"
- ✅ ABC levels are pre-defined when creating the system
- ✅ Tapping a level again clears it (toggle off)
- ✅ DailyCheckInCard for Home Dashboard integration
