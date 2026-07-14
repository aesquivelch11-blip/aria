# Aria Goals — Anti-Goals & Guidance System Polish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Anti-Goals (guardrails — things you don't want to sacrifice) and polish the guidance system across all goal-creation surfaces (Missions, Big Goals, Checkpoints, Daily Systems, Anti-Goals).

**Architecture:** Anti-Goals component in `src/components/goals/AntiGoalList.tsx`. Guidance panels use the `GuidancePanel` component from Plan 6, with per-surface dismissable state. Anti-Goals repository from Plan 2.

**Tech Stack:** React 18, lucide-react

---

## Prerequisites
- Plans 1-2, 6-7 complete (foundation, DB schema, Missions/Big Goals, Checkpoints/Daily Systems)

---

## File Structure
```
src/components/goals/AntiGoalList.tsx, AntiGoalForm.tsx
src/views/GoalsView.tsx (modify — add Anti-Goals to BigGoal expansion)
src/lib/goalGuidance.ts (modify — add anti-goal guidance text)
```

---

### Task 1: Create AntiGoalList with inline form

**Files:** Create `src/components/goals/AntiGoalList.tsx`

- [ ] **Step 1: Create src/components/goals/AntiGoalList.tsx`

```tsx
import { useState, useEffect } from "react";
import { Shield, Plus, X } from "lucide-react";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import type { AntiGoal } from "../../db/types";
import * as antiGoalsRepo from "../../db/repositories/anti_goals";

interface AntiGoalListProps {
  bigGoalId: number;
}

export function AntiGoalList({ bigGoalId }: AntiGoalListProps) {
  const [antiGoals, setAntiGoals] = useState<AntiGoal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");

  const load = async () => {
    setAntiGoals(await antiGoalsRepo.getAntiGoalsByBigGoal(bigGoalId));
  };

  useEffect(() => { load(); }, [bigGoalId]);

  const handleAdd = async () => {
    if (!title.trim()) return;
    await antiGoalsRepo.createAntiGoal({ big_goal_id: bigGoalId, title: title.trim() });
    setTitle("");
    setShowForm(false);
    load();
  };

  const handleDelete = async (id: number) => {
    await antiGoalsRepo.deleteAntiGoal(id);
    load();
  };

  return (
    <div className="space-y-2">
      <div className="rounded-button border border-accent/20 bg-accent/5 p-2">
        <p className="flex items-center gap-1 text-xs text-text-secondary">
          <Shield size={12} strokeWidth={1.5} className="text-accent" />
          Anti-Goals are guardrails — things you don't want to sacrifice while pursuing your goal.
          Example: "Never travel more than 10 nights per month."
        </p>
      </div>

      {antiGoals.map((ag) => (
        <div key={ag.id} className="flex items-center gap-2 rounded-button border border-border bg-surface p-2">
          <Shield size={14} strokeWidth={1.5} className="text-accent" />
          <span className="flex-1 text-sm text-text">{ag.title}</span>
          <button onClick={() => handleDelete(ag.id)} className="text-text-tertiary hover:text-accent">
            <X size={14} />
          </button>
        </div>
      ))}

      {showForm ? (
        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What don't you want to sacrifice?"
            autoFocus
            className="flex-1 rounded-input border border-border bg-surface px-3 py-1.5 text-sm text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
            onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
          />
          <Button size="sm" onClick={handleAdd} disabled={!title.trim()}>Add</Button>
          <Button variant="ghost" onClick={() => { setShowForm(false); setTitle(""); }}>Cancel</Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Guardrail
        </Button>
      )}
    </div>
  );
}
```

---

### Task 2: Wire Anti-Goals into GoalsView BigGoal expansion

**Files:** Modify `src/views/GoalsView.tsx`

- [ ] **Step 1: Add AntiGoalList import and rendering**

In `src/views/GoalsView.tsx`, add import:

```tsx
import { AntiGoalList } from "../components/goals/AntiGoalList";
```

In the BigGoalCard rendering section (where `expandedGoalId === g.id`), add AntiGoalList below CheckpointList:

```tsx
{expandedGoalId === g.id && (
  <div className="mt-2 space-y-4">
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">Checkpoints</h4>
      <CheckpointList bigGoalId={g.id} />
    </div>
    <div>
      <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">Guardrails</h4>
      <AntiGoalList bigGoalId={g.id} />
    </div>
  </div>
)}
```

- [ ] **Step 2: Verify and commit**

Run: `npm run tauri dev`
Expected: Create a Big Goal → expand it → see Checkpoints and Guardrails sections. Add an anti-goal → it appears with a shield icon. Delete it → removed.

```bash
git add -A
git commit -m "feat: anti-goals — guardrails with inline add/delete"
```

---

## Self-Review

**Spec coverage:**
- ✅ Anti-Goals (guardrails) — create, list, delete
- ✅ Guidance: "things you don't want to sacrifice"
- ✅ Example: "Never travel more than 10 nights per month"
- ✅ Inline form (no separate modal)
- ✅ Shield icon for visual distinction
- ✅ Shown in BigGoal expansion alongside checkpoints
