# Aria — Habits Feature Design

**Date:** 2026-07-20
**Status:** Approved design, pending plan

## Purpose

Aria tracks goals, tasks, projects, notes, and rituals, but has no standalone
habit tracker. Existing `daily_systems` are sub-objects of checkpoint goals and
use an A/B/C "level hit" model — not a repeatable, schedulable habit with a
continuity view.

This feature adds a **dedicated Habits view** built on the "string of pearls"
/ Sahil Bloom "never miss twice" philosophy: each habit is a single continuous
chain of beads; one missed scheduled day is a dim bead, but **two consecutive
scheduled misses break the chain**. The zoomed-out view should read as one
unbroken strand when kept well.

## Design decisions (from brainstorming)

- **Model:** Flexible schedules — each habit uses either fixed weekdays or a
  frequency target (both modes supported).
- **Completion:** Binary done / not-done per scheduled day. No quantified values.
- **Chain rule:** Strict consecutive *scheduled* misses; chain breaks at two.
- **Placement:** New top-level `HabitsView` in the nav.
- **Continuity view:** Detail panel offers a strand renderer **and** a
  month / quarter / year matrix, with month markers.
- **Aesthetic:** Calm continuity — inside Aria's anti-gamification contract. No
  streak counters, no red badges, no urgency theater.

## Approach

New `habits` + `habit_logs` SQLite tables, a pure `habitChains.ts` logic module,
a `habits` repository mirroring `daily_systems.ts`, and a `HabitsView`. Approach
A (standalone tables) chosen over extending `daily_systems` (coupled to goals +
A/B/C levels) or reusing recurring tasks (different UX + chain math anyway).

---

## Section 1 — Data model & migration

Two new tables, following Aria's SQL migration style (`src-tauri/migrations`):

```sql
CREATE TABLE habits (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  schedule_type TEXT NOT NULL,        -- 'fixed' | 'frequency'
  schedule_config TEXT NOT NULL,      -- JSON, see below
  created_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE habit_logs (
  id INTEGER PRIMARY KEY,
  habit_id INTEGER NOT NULL,
  log_date TEXT NOT NULL,             -- YYYY-MM-DD
  done INTEGER NOT NULL DEFAULT 1,
  UNIQUE(habit_id, log_date)
);
```

`schedule_config` JSON:
- **fixed:** `{ "days": [1,3,5] }` (0=Sun … 6=Sat); `[0,1,2,3,4,5,6]` = daily.
- **frequency:** `{ "per": "week", "count": 3 }` → 3×/week, OR
  `{ "per": "days", "count": 1, "every": 2 }` → every 2 days.

**Scheduled-day resolution:**
- fixed → weekday ∈ `days`.
- frequency/week → distribute `count` days evenly across the week, deterministic
  by ISO-week (e.g. 3×/week → Mon/Wed/Fri anchor, stable per week).
- frequency/days → date is on the every-N cadence from `created_at`.

Repository `src/db/repositories/habits.ts` (mirrors `daily_systems.ts`):
`createHabit`, `updateHabit`, `getHabit`, `listActiveHabits`, `deleteHabit`
(soft `active=0`), `logHabitDone`, `clearHabitLog`, `getLogs(habitId, from, to)`.

`habitChainState` type in `types.ts`:
`{ currentChain: number; longestChain: number; broken: boolean; lastMissDate: string | null }`.

## Section 2 — Chain logic (string of pearls)

Pure module `src/lib/habitChains.ts`, no DB, fully unit-tested.

Inputs: habit `schedule_config` + sorted list of `done` `log_date`s.

Definitions:
- **scheduledDays(habit, range):** dates the habit should happen.
- **miss:** a scheduled day with no `done` log.
- **run:** consecutive scheduled days all `done`. A single miss between runs is a
  dim bead, not a break.
- **break:** two *consecutive scheduled* misses → chain counter resets; a new
  chain starts after the gap.

Functions:
- `computeChains(habit, logs, range)` →
  `{ beads: Bead[], currentChain, longestChain, broken, atRisk }`
  - `Bead = { date, scheduled, done, isBreak }`
  - `atRisk` = exactly one consecutive scheduled miss so far (the "don't miss
    again" warning state).
- `currentStreak(habit, logs, today)` → consecutive *scheduled* done days ending
  at the last scheduled day ≤ today.

All "never miss twice" philosophy lives in this one tested module.

## Section 3 — UI: Habits view

New `src/views/HabitsView.tsx`, registered in `App.tsx` nav + sidebar (mirror
`TasksView`/`GoalsView`). Three regions:

1. **Today list:** each row = habit title, today's bead (tap to toggle done),
   compact inline chain strip (~14 recent scheduled days as small beads).
   `atRisk` habits get a subtle `warning` ring on the today bead.
2. **Add / edit habit:** modal dialog (reuse `DialogBackdrop`/`DialogSurface`,
   `useEscapeKey`, `useDiscardConfirmation`) capturing title, optional
   description, and schedule mode (fixed weekday checkboxes or frequency
   controls). Follows Aria dialog/escape/focus patterns.
3. **Detail / zoom-out:** tapping a habit opens a detail panel showing the full
   chain as a scrollable bead timeline (continuity feel) with a toggle to a
   **matrix** view (month / quarter / year) — see Section 5.

Empty / loading / error states follow `TasksView`/`GoalsView` conventions.
Reuse `lucide-react` icons and existing `Button`/dialog primitives. No new
component library.

## Section 4 — Matrix view & month markers

The matrix renders the *same* `beads[]` from `computeChains`, just gridded:
- **Month:** 7-col weekday grid (rows = weeks), one bead per day.
- **Quarter:** 3 month-grids side by side, or a 7-col grid spanning ~13 weeks.
- **Year:** 53 cols × 7 rows (one bead/day), GitHub-style.

**Month markers:** month boundaries rendered with `border` hairlines plus
`text-tertiary` month labels (e.g. "Jul") along the top — no new color role.
This keeps a year view scannable.

Strand ↔ matrix toggle uses `motion-disclosure-enter`.

## Section 5 — UI aesthetic & design tokens

Follows Aria's token contract (DESIGN.md). No raw hex, no new colors, no banned
patterns. **Calm continuity** — reconciles the chain concept with Aria's
no-gamification rule.

- **Beads:** done = `accent` fill (sage pearl); single miss = `text-tertiary`
  (dim bead); scheduled-off = empty cell. A *break* is a visible gap in the
  strand — no color, no label.
- **at-risk:** `warning` token (#d0ad72) soft ring on today's bead + quiet
  `Notice` copy. No red, no badge.
- **Completion tap:** reuses `motion-glow-pulse` (sanctioned "meaningful moment"
  glow) + `pressable` press; 220ms.
- **Chain counts:** quiet `text-secondary` text only (e.g. "current 12 ·
  longest 40"). Never prominent numerals or charts — consistent with Home's
  qualitative "3/5 engaged today" rule.
- **Layout:** `HabitsView` uses `PageContainer` `roomy` (max-w-5xl) + `PageHeader`
  (title + "New habit" action). Cards: `surface-elevated` + `border` +
  `shadow-lift`. Add/edit: `motion-inline-form-enter`; dialogs:
  `motion-dialog-enter`. Schedule weekday toggles reuse existing toggle/checkbox
  primitives.
- **Month markers:** `border` hairlines + `text-tertiary` labels.
- **Motion:** no `transition-all`, no `animation-delay`; all `motion-*` classes in
  reduced-motion block; durations 120/180/220ms only.
- **A11y:** beads are buttons with `aria-label`
  ("Meditate, Jul 14, done / missed / not scheduled"); at-risk announced via
  `aria-live`.

Stays inside `npm run check` (tokens, contrast, motion, ui-patterns).

## Section 6 — Testing, integration & guardrails

**Tests** (vitest, beside each module per Aria convention):
- `habitChains.test.ts`: single miss doesn't break; two consecutive scheduled
  misses break; frequency-week distribution; fixed weekdays; `atRisk`
  exactly-one-miss; current/longest chain counts.
- `repositories/habits.test.ts`: create/list/soft-delete/log/clear (mirror
  `daily_systems.test.ts`).
- `HabitsView.test.tsx`: render list, toggle done updates bead, add-habit form
  (discard confirmation), schedule mode switch, matrix toggle + month markers.

**Migration:** new `.sql` in `src-tauri/migrations`.

**Backup/export:** `dataExport.ts` + `backupSchema.ts` gain `habits` +
`habit_logs`; update `BackupTableName` + `BackupRowByTable` in `types.ts` so
import/export/restore preserve habit data.

**Quality gates:** passes `npm run check` (token/contrast/motion/ui-patterns/
biome/build/tests) and Rust `cargo` checks for the migration. No new
dependencies.

## Out of scope (YAGNI, v1)

- No reminders/notifications for habits (Aria has a reminder engine; add later).
- No quantified values (minutes/reps).
- No goal-linking to habits.
- No cloud sync (repository seam already sync-ready).
