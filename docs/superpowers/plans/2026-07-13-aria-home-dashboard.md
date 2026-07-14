# Aria Home Dashboard — Full Implementation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the HomeView stub with the full dashboard: date+greeting, intention line, today's tasks (with inline completion), today's calendar events, Daily Systems check-in card, goal progress pulse (qualitative), and toggleable recent notes + upcoming reminders.

**Architecture:** HomeView orchestrates data loading from multiple repositories. Reuses TaskItem (Plan 3), DailyCheckInCard (Plan 7), ReminderIndicator (Plan 5), and CalendarEventList (Plan 14). Goal progress is qualitative — shows next checkpoint name, NOT a fraction or percentage.

**Tech Stack:** React 18, lucide-react

---

## Prerequisites
- Plans 1-14 complete (all features built: Tasks, Projects, Reminders, Goals, Notes, Search, Quick Capture, Calendar)

---

## File Structure
```
src/views/HomeView.tsx (replace stub)
src/components/home/GoalPulse.tsx (new — qualitative goal progress)
src/components/home/IntentionLine.tsx (new — daily intention, saved to _meta)
```

---

### Task 1: Create IntentionLine component

**Files:** Create `src/components/home/IntentionLine.tsx`

- [ ] **Step 1: Create IntentionLine.tsx`

```tsx
import { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import * as metaRepo from "../../db/repositories/meta";

export function IntentionLine() {
  const [intention, setIntention] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    metaRepo.getMeta("daily-intention").then((val) => {
      const today = new Date().toISOString().split("T")[0];
      const data = val ? JSON.parse(val) : null;
      if (data && data.date === today) {
        setIntention(data.text);
      }
      setLoaded(true);
    });
  }, []);

  const save = async (text: string) => {
    const today = new Date().toISOString().split("T")[0];
    await metaRepo.setMeta("daily-intention", JSON.stringify({ date: today, text }));
  };

  if (!loaded) return null;

  return (
    <div className="rounded-card border border-border bg-surface px-6 py-4">
      <div className="flex items-center gap-2">
        <Sparkles size={16} strokeWidth={1.5} className="text-accent" />
        <input
          type="text"
          value={intention}
          onChange={(e) => setIntention(e.target.value)}
          onBlur={() => save(intention)}
          placeholder="What matters today?"
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="w-full bg-transparent font-serif text-lg text-text placeholder:text-text-tertiary focus:outline-none"
        />
      </div>
    </div>
  );
}
```

---

### Task 2: Create GoalPulse component (qualitative)

**Files:** Create `src/components/home/GoalPulse.tsx`

- [ ] **Step 1: Create GoalPulse.tsx`

```tsx
import { useState, useEffect } from "react";
import { Card, CardTitle } from "../ui/Card";
import { Target, Compass } from "lucide-react";
import * as bigGoalsRepo from "../../db/repositories/big_goals";
import * as checkpointsRepo from "../../db/repositories/checkpoint_goals";
import type { BigGoal, CheckpointGoal } from "../../db/types";

interface GoalWithNext extends BigGoal { nextCheckpoint: CheckpointGoal | null }

export function GoalPulse() {
  const [goals, setGoals] = useState<GoalWithNext[]>([]);

  useEffect(() => {
    const load = async () => {
      const allGoals = await bigGoalsRepo.getAllBigGoals();
      const enriched = await Promise.all(
        allGoals.map(async (g) => ({
          ...g,
          nextCheckpoint: await checkpointsRepo.getNextIncompleteCheckpoint(g.id),
        }))
      );
      setGoals(enriched.slice(0, 3)); // Show top 3 goals
    };
    load();
  }, []);

  if (goals.length === 0) return null;

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center gap-2">
          <Target size={18} strokeWidth={1.5} className="text-accent" />
          Your Directions
        </div>
      </CardTitle>
      <div className="space-y-3">
        {goals.map((g) => (
          <div key={g.id} className="rounded-button border border-border p-3">
            <p className="font-serif text-sm text-text">{g.title}</p>
            {g.nextCheckpoint ? (
              <p className="mt-1 flex items-center gap-1 text-xs text-accent">
                <Compass size={10} strokeWidth={1.5} />
                Next: {g.nextCheckpoint.title}
              </p>
            ) : (
              <p className="mt-1 text-xs text-text-tertiary">All checkpoints complete</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
```

---

### Task 3: Create full HomeView

**Files:** Replace `src/views/HomeView.tsx`

- [ ] **Step 1: Replace HomeView.tsx`

```tsx
import { useState, useEffect } from "react";
import { Card, CardTitle } from "../components/ui/Card";
import { IntentionLine } from "../components/home/IntentionLine";
import { GoalPulse } from "../components/home/GoalPulse";
import { DailyCheckInCard } from "../components/goals/DailyCheckInCard";
import { ReminderIndicator } from "../components/reminders/ReminderIndicator";
import { TaskItem } from "../components/tasks/TaskItem";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { formatDate, getGreeting } from "../lib/utils";
import { CheckSquare } from "lucide-react";
import * as tasksRepo from "../db/repositories/tasks";
import * as notesRepo from "../db/repositories/notes";
import * as metaRepo from "../db/repositories/meta";
import type { Task, Note } from "../db/types";

export function HomeView() {
  const [todaysTasks, setTodaysTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [recentNotes, setRecentNotes] = useState<Note[]>([]);
  const [showRecentNotes, setShowRecentNotes] = useState(true);
  const [showReminders, setShowReminders] = useState(true);
  const now = new Date();

  const load = async () => {
    setTodaysTasks(await tasksRepo.getTodaysTasks());
    setOverdueTasks(await tasksRepo.getOverdueTasks());
    const showNotes = await metaRepo.getMeta("home-show-recent-notes");
    setShowRecentNotes(showNotes !== "false");
    const showRem = await metaRepo.getMeta("home-show-reminders");
    setShowReminders(showRem !== "false");
    if (showNotes !== "false") {
      setRecentNotes(await notesRepo.getRecentNotes(3));
    }
  };

  useEffect(() => { load(); }, []);

  const handleToggleComplete = async (id: number) => {
    const task = [...todaysTasks, ...overdueTasks].find(t => t.id === id);
    if (task?.completed === 0) await tasksRepo.completeTask(id);
    else await tasksRepo.uncompleteTask(id);
    load();
  };

  const allTodayTasks = [...overdueTasks, ...todaysTasks].slice(0, 6);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Date + greeting */}
      <div>
        <p className="text-sm text-text-tertiary">{formatDate(now)}</p>
        <h2 className="font-serif text-3xl text-text">{getGreeting(now)}</h2>
      </div>

      {/* Intention line */}
      <IntentionLine />

      {/* Today's tasks */}
      <Card>
        <CardTitle>
          <div className="flex items-center gap-2">
            <CheckSquare size={18} strokeWidth={1.5} />
            Today's Tasks
          </div>
        </CardTitle>
        {allTodayTasks.length === 0 ? (
          <p className="text-sm text-text-tertiary">No tasks for today. Add one to get started.</p>
        ) : (
          <div className="space-y-1">
            {allTodayTasks.map((task) => (
              <TaskItem key={task.id} task={task} onToggleComplete={handleToggleComplete} onClick={() => {}} compact />
            ))}
          </div>
        )}
      </Card>

      {/* Today's calendar */}
      <CalendarEventList date={now.toISOString().split("T")[0]} />

      {/* Daily Systems check-in */}
      <DailyCheckInCard />

      {/* Goal progress pulse (qualitative) */}
      <GoalPulse />

      {/* Toggleable: upcoming reminders */}
      {showReminders && <ReminderIndicator />}

      {/* Toggleable: recent notes */}
      {showRecentNotes && recentNotes.length > 0 && (
        <Card>
          <CardTitle>Recent Notes</CardTitle>
          <div className="space-y-2">
            {recentNotes.map((n) => (
              <div key={n.id} className="rounded-button border border-border p-2">
                <p className="text-sm text-text">{n.title || "Untitled"}</p>
                <p className="truncate text-xs text-text-tertiary">
                  {n.content_markdown.replace(/[#*`>\-]/g, "").slice(0, 60)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify and commit**

Run: `npm run tauri dev`
Expected: Home dashboard shows date+greeting, intention line (saves to _meta, persists per day), today's tasks (with inline checkboxes), today's calendar events, Daily Systems ABC check-in card, goal progress pulse (shows next checkpoint name, no counts/percentages), optional recent notes and upcoming reminders. All calm, no red badges, no urgency.

```bash
git add -A
git commit -m "feat: full home dashboard — tasks, calendar, daily systems, goal pulse, intention line"
```

---

## Self-Review

**Spec coverage:**
- ✅ Date + greeting (time-appropriate)
- ✅ Intention line (saves to _meta, persists per day, toggleable concept)
- ✅ Today's tasks (due today or overdue, max 5-6, checkbox to complete inline)
- ✅ Today's calendar (Google Calendar events, read-only)
- ✅ Daily Systems check-in card (A/B/C buttons, tap level hit, no guilt/streaks)
- ✅ Goal progress pulse (QUALITATIVE: next checkpoint name + journey, NOT counts/fractions/percentages)
- ✅ Toggleable recent notes (last 2-3, controlled by _meta flag)
- ✅ Toggleable upcoming reminders (controlled by _meta flag)
- ✅ No analytics, no streaks, no scores, no red badges
- ✅ Calm, soothing layout with breathing whitespace
