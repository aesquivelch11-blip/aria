# Layout Relayout — Plan 2: Home

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Relayout the HomeView so the reading path flows from intention to action, sections have clear visual hierarchy, the right rail adapts when empty, and the daily check-in sits above the schedule.

**Architecture:** Four structural changes to `src/views/HomeView.tsx`: relocate IntentionLine inside the primary column, reorder DailyCheckInCard above CalendarEventList, add `onEmpty` callbacks for rail collapse, and adjust spacing to group daily-action items. Two child components (`GoalPulse`, `RecentNotesCard`) gain an `onEmpty` prop.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest

## Global Constraints

- Bricolage Grotesque + Crimson Pro font system unchanged
- Sage-mist accent (`--accent: #9fc0ad` dark / `#4a6b5c` light) unchanged
- Motion durations: `120ms` (fast), `180ms` (base), `220ms` (slow) unchanged
- Spacing rhythm: 4/16/36 multiples unchanged
- Component library (Card, Button, EmptyState, etc.) unchanged
- `prefers-reduced-motion` must be respected

---

## File Structure

| File | Responsibility | Action |
|------|---------------|--------|
| `src/views/HomeView.tsx` | Home screen — greeting, tasks, habits, schedule, check-in, rail | Modify: relocate IntentionLine, reorder sections, add rail collapse logic |
| `src/components/home/GoalPulse.tsx` | Goals summary card for home rail | Modify: add `onEmpty` prop |
| `src/components/home/RecentNotesCard.tsx` | Recent notes card for home rail | Modify: add `onEmpty` prop |

---

### Task 1: Add `onEmpty` prop to GoalPulse

**Files:**
- Modify: `src/components/home/GoalPulse.tsx`

**Interfaces:**
- Consumes: nothing new
- Produces: `GoalPulseProps.onEmpty?: () => void` — called after loading completes and the component determines it has no goals to display

- [ ] **Step 1: Read GoalPulse**

Read `src/components/home/GoalPulse.tsx`. Identify:
- Lines 14–16: `GoalPulseProps` interface
- Lines 48–60: loading state (returns skeleton, does NOT call onEmpty)
- Lines 62–70: error state (returns error card, does NOT call onEmpty)
- Line 73: empty state `if (goals.length === 0) return null;` — this is where `onEmpty` should be called

- [ ] **Step 2: Add `onEmpty` to the props interface**

Change the interface from:
```tsx
interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
}
```
to:
```tsx
interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
  onEmpty?: () => void;
}
```

- [ ] **Step 3: Destructure `onEmpty` in the component**

Change line 18 from:
```tsx
export function GoalPulse({ onOpenGoal }: GoalPulseProps) {
```
to:
```tsx
export function GoalPulse({ onOpenGoal, onEmpty }: GoalPulseProps) {
```

- [ ] **Step 4: Call `onEmpty` when the component determines emptiness**

The empty check is at line 73: `if (goals.length === 0) return null;`

This runs on every render. We need to call `onEmpty` only after loading is complete and there's no error. Add a `useEffect` after the existing `useEffect` that loads data (around line 46):

```tsx
useEffect(() => {
  if (!loading && !error && goals.length === 0) {
    onEmpty?.();
  }
}, [loading, error, goals.length, onEmpty]);
```

This fires after the load completes and the component determines it has nothing. It does NOT fire during loading (the skeleton is shown) or on error (the error card is shown).

- [ ] **Step 5: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 6: Run GoalPulse-related tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS (GoalPulse is rendered inside HomeView; its tests exercise the Home integration)

- [ ] **Step 7: Commit**

```bash
git add src/components/home/GoalPulse.tsx
git commit -m "feat(home): add onEmpty callback to GoalPulse"
```

---

### Task 2: Add `onEmpty` prop to RecentNotesCard

**Files:**
- Modify: `src/components/home/RecentNotesCard.tsx`

**Interfaces:**
- Consumes: nothing new
- Produces: `RecentNotesCardProps.onEmpty?: () => void` — called after loading when no notes are visible

- [ ] **Step 1: Read RecentNotesCard**

Read `src/components/home/RecentNotesCard.tsx`. Identify:
- Lines 9–11: `RecentNotesCardProps` interface
- Lines 53–65: loading state (returns skeleton)
- Line 67: `if (!visible) return null;` — hidden by user preference
- Line 78: `if (notes.length === 0) return null;` — no notes exist

`onEmpty` should fire when either: (a) `!visible` after loading, or (b) `notes.length === 0` after loading.

- [ ] **Step 2: Add `onEmpty` to the props interface**

Change from:
```tsx
interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
}
```
to:
```tsx
interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
  onEmpty?: () => void;
}
```

- [ ] **Step 3: Destructure `onEmpty` in the component**

Change line 28 from:
```tsx
export function RecentNotesCard({ onOpenNote }: RecentNotesCardProps) {
```
to:
```tsx
export function RecentNotesCard({ onOpenNote, onEmpty }: RecentNotesCardProps) {
```

- [ ] **Step 4: Call `onEmpty` when the component determines emptiness**

Add a `useEffect` after the existing load effect (around line 51):

```tsx
useEffect(() => {
  if (!loading && (!visible || notes.length === 0)) {
    onEmpty?.();
  }
}, [loading, visible, notes.length, onEmpty]);
```

This fires after loading completes and either the user hid recent notes or there are no notes.

- [ ] **Step 5: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 6: Run HomeView tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/components/home/RecentNotesCard.tsx
git commit -m "feat(home): add onEmpty callback to RecentNotesCard"
```

---

### Task 3: Relocate IntentionLine inside primary column

**Files:**
- Modify: `src/views/HomeView.tsx`

**Interfaces:**
- Consumes: `IntentionLine` (already imported, no change)
- Produces: IntentionLine now renders inside `home-primary` div, above the task Card

- [ ] **Step 1: Read HomeView to find the current IntentionLine position**

Read `src/views/HomeView.tsx`. Identify:
- Line 215: `<IntentionLine />` — currently sits between the `<header>` and the `<div data-testid="home-grid">`
- Line 221: `<div data-testid="home-primary">` — the primary column starts here

- [ ] **Step 2: Move IntentionLine inside the primary column**

Remove `<IntentionLine />` from line 215 (between header and grid).

Add it as the first child inside `<div data-testid="home-primary">`, before the task loading/error/card block:

```tsx
<div data-testid="home-primary" className="min-w-0 space-y-8">
  <IntentionLine />
  {tasksLoading ? (
    ...
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run HomeView tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/HomeView.tsx
git commit -m "feat(home): move IntentionLine inside primary column"
```

---

### Task 4: Reorder DailyCheckInCard above CalendarEventList

**Files:**
- Modify: `src/views/HomeView.tsx`

**Interfaces:**
- Consumes: `DailyCheckInCard`, `CalendarEventList` (already imported)
- Produces: New section order in primary column

- [ ] **Step 1: Find the current section order**

In `src/views/HomeView.tsx`, find the primary column children (around lines 416–423):

```tsx
<TodayHabits />
<ReminderIndicator onOpenTask={onOpenTask} />
<CalendarEventList
  date={formatLocalDateKey(now)}
  heading="Schedule"
  variant="plain"
/>
<DailyCheckInCard />
```

- [ ] **Step 2: Reorder to put DailyCheckInCard above CalendarEventList**

Replace with:
```tsx
<TodayHabits />
<DailyCheckInCard />
<CalendarEventList
  date={formatLocalDateKey(now)}
  heading="Schedule"
  variant="plain"
/>
<ReminderIndicator onOpenTask={onOpenTask} />
```

New order:
1. Task Card (with IntentionLine above it)
2. TodayHabits
3. DailyCheckInCard
4. CalendarEventList
5. ReminderIndicator

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run HomeView tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/HomeView.tsx
git commit -m "feat(home): reorder DailyCheckInCard above CalendarEventList"
```

---

### Task 5: Add accent border to DailyCheckInCard

**Files:**
- Modify: `src/views/HomeView.tsx` (add className to DailyCheckInCard usage)

**Interfaces:**
- Consumes: DailyCheckInCard already renders a Card internally
- Produces: Visual accent border on the check-in card

- [ ] **Step 1: Check if DailyCheckInCard accepts a `className` prop**

Read `src/components/goals/DailyCheckInCard.tsx`. Check if it forwards a `className` prop to its Card wrapper.

If it does NOT accept `className`, we need to add it. Find the outermost element and add `className` forwarding.

If it wraps a `<Card>`, check if `<Card>` accepts `className` (it does — Card.tsx line 25 accepts `className`).

- [ ] **Step 2: Add className to DailyCheckInCard usage**

In `src/views/HomeView.tsx`, change:
```tsx
<DailyCheckInCard />
```
to:
```tsx
<DailyCheckInCard className="border-l-2 border-l-accent" />
```

If `DailyCheckInCard` does NOT accept `className`, add it to its props interface and forward to the Card:

```tsx
// In DailyCheckInCard.tsx, add to props:
interface DailyCheckInCardProps {
  className?: string;
  // ... existing props
}

// Forward to Card:
<Card className={className} ...>
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/views/HomeView.tsx src/components/goals/DailyCheckInCard.tsx
git commit -m "feat(home): add accent border to DailyCheckInCard"
```

---

### Task 6: Add rail collapse logic to HomeView

**Files:**
- Modify: `src/views/HomeView.tsx`

**Interfaces:**
- Consumes: `onEmpty` callbacks from GoalPulse and RecentNotesCard (Tasks 1–2)
- Produces: Conditional grid class and aside rendering based on rail content

- [ ] **Step 1: Add state for tracking rail emptiness**

In `src/views/HomeView.tsx`, add two state variables after the existing state declarations (around line 51):

```tsx
const [goalPulseEmpty, setGoalPulseEmpty] = useState(false);
const [recentNotesEmpty, setRecentNotesEmpty] = useState(false);
```

- [ ] **Step 2: Compute `hasSecondaryContent`**

After the state declarations, add:

```tsx
const hasSecondaryContent = !(goalPulseEmpty && recentNotesEmpty);
```

- [ ] **Step 3: Make the grid class conditional**

Find the grid div (line ~219):
```tsx
<div
  data-testid="home-grid"
  className="grid grid-cols-1 gap-8 desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]"
>
```

Replace with:
```tsx
<div
  data-testid="home-grid"
  className={`grid grid-cols-1 gap-8 ${hasSecondaryContent ? "desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]" : ""}`}
>
```

- [ ] **Step 4: Conditionally render the aside**

Find the aside (around lines 426–433):
```tsx
<aside
  data-testid="home-secondary"
  className="min-w-0 space-y-8"
  aria-label="Home supporting information"
>
  <GoalPulse onOpenGoal={onOpenGoal} />
  <RecentNotesCard onOpenNote={onOpenNote} />
</aside>
```

Replace with:
```tsx
{hasSecondaryContent && (
  <aside
    data-testid="home-secondary"
    className="min-w-0 space-y-8"
    aria-label="Home supporting information"
  >
    <GoalPulse
      onOpenGoal={onOpenGoal}
      onEmpty={() => setGoalPulseEmpty(true)}
    />
    <RecentNotesCard
      onOpenNote={onOpenNote}
      onEmpty={() => setRecentNotesEmpty(true)}
    />
  </aside>
)}
```

When `hasSecondaryContent` is false, the aside is not rendered and the grid has no two-column class, so the primary column fills the full width.

- [ ] **Step 5: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 6: Run HomeView tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS

- [ ] **Step 7: Run full lint**

Run: `npx biome lint src/views/HomeView.tsx src/components/home/GoalPulse.tsx src/components/home/RecentNotesCard.tsx`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add src/views/HomeView.tsx
git commit -m "feat(home): collapse right rail when secondary content is empty"
```

---

### Task 7: Adjust spacing to group daily-action items

**Files:**
- Modify: `src/views/HomeView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Tighter visual grouping between TodayHabits and DailyCheckInCard

- [ ] **Step 1: Wrap TodayHabits and DailyCheckInCard in a group div**

In the primary column, find:
```tsx
<TodayHabits />
<DailyCheckInCard />
<CalendarEventList ... />
```

Wrap the first two in a div with reduced gap:
```tsx
<div className="space-y-6">
  <TodayHabits />
  <DailyCheckInCard />
</div>
<CalendarEventList
  date={formatLocalDateKey(now)}
  heading="Schedule"
  variant="plain"
/>
<ReminderIndicator onOpenTask={onOpenTask} />
```

The outer `space-y-8` on the primary column provides the standard gap between this group and the CalendarEventList. The inner `space-y-6` tightens the gap between habits and check-in, signaling they're related "daily action" items.

- [ ] **Step 2: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 3: Run HomeView tests**

Run: `npx vitest run src/views/HomeView.test.tsx`
Expected: PASS

- [ ] **Step 4: Run build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/HomeView.tsx
git commit -m "feat(home): group daily-action items with tighter spacing"
```
