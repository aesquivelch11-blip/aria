# Layout Relayout Design Spec

**Date:** 2026-07-29
**Branch:** aria-redesign
**Scope:** Structural layout improvements across all 7 tabs + shared foundation primitives
**Register:** Product (app UI, daily-use dashboard)
**Design system:** Existing Aria tokens — Bricolage Grotesque / Crimson Pro, sage-mist accent, `--shadow-lift`, 4/16/36 spacing rhythm, motion-duration-fast/base/slow easing system.

---

## Problem Statement

The Life-tracker app has a consistent visual identity (fonts, colors, motion) but several layout patterns undermine usability:

1. **Cross-cutting:** Inline forms in Goals and Projects cause jarring content shifts (no animation). Empty states use inconsistent components. Two-column grids don't adapt when the secondary column is empty.
2. **Home:** The IntentionLine is disconnected from the task surface it frames. Today's Habits, CalendarEvents, and DailyCheckInCard have equal visual weight. The right rail can go completely empty with no layout adaptation.
3. **Calendar:** The "Add entry" button is in the PageHeader, disconnected from the board toolbar. The mode selector + navigation wrap awkwardly. Week view has excessive vertical height. Month view cells are too short.
4. **Tasks/Goals/Habits/Notes/Projects:** Form insertion pushes content down without animation (Goals, Projects). The Overdue task group lacks urgency differentiation. HabitGrid header has an unbalanced three-zone layout. Notes loses orientation on mobile when editing. Projects' ProjectDetail breaks out of PageContainer.

---

## Plan Decomposition

| Plan | Scope | Dependencies |
|------|-------|-------------|
| Plan 1: Foundation | Shared layout primitives | None |
| Plan 2: Home | HomeView relayout | Plan 1 (rail collapse pattern) |
| Plan 3: Calendar | CalendarView relayout | None |
| Plan 4: Tasks, Goals, Habits, Notes, Projects | Remaining 5 tabs | Plan 1 (AnimatedInlineForm, EmptyState) |

---

## Plan 1: Foundation

### 1.1 Two-Column Rail Collapse Pattern

**What:** When a two-column layout (primary + secondary rail) has no content in the secondary column, the primary column should expand to full width.

**How:** Each view that uses a secondary rail computes a boolean (`hasSecondaryContent`). The grid class switches between `grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]` (two-column) and `grid-cols-1` (single-column). This is not a shared component — each view applies the pattern locally since the secondary content source differs per view.

**Affected views:** HomeView (GoalPulse + RecentNotesCard).

### 1.2 AnimatedInlineForm Promotion

**What:** Goals and Projects currently use bare `InlineForm` for mission/goal/project creation. This causes content to shift abruptly when the form opens/closes.

**How:** Switch GoalsView and ProjectsView to use `AnimatedInlineForm` (already exists at `src/components/ui/InlineForm.tsx`). `AnimatedInlineForm` wraps `InlineForm` with enter/exit animation using `motion-inline-form-enter`/`motion-inline-form-exit` CSS classes.

**Behavior change:** Form slides in from below (translateY 6px → 0, 180ms) and slides out on close. Content below smoothly reflows instead of jumping.

### 1.3 Consistent EmptyState Usage

**What:** GoalsView renders "No goals yet for this mission. Add one to get started." as a plain `<p>` tag. All other views use the `EmptyState` component.

**How:** Replace the raw `<p>` in GoalsView (line ~509-511) with `<EmptyState>`:
- `icon`: `Target` (from lucide-react, already imported)
- `title`: "No goals yet"
- `description`: "Add a goal to this mission to start tracking progress."
- `actionLabel`: "New goal"
- `onAction`: opens the goal form

---

## Plan 2: Home

### 2.1 Move IntentionLine Inside Primary Column

**What:** The IntentionLine currently renders above the two-column grid (`<div data-testid="home-grid">`). It has no visual relationship to the task card it's meant to frame.

**How:** Move `<IntentionLine />` from its current position (line 215, above the grid) to inside `<div data-testid="home-primary">` (line 221), as the first child before the task Card.

**Reading path after change:** Greeting → Grid starts → Primary column: Intention → Tasks → Habits → Check-in → Schedule. The intention now directly precedes the task surface.

### 2.2 Visual Hierarchy Between Primary Sections

**What:** TodayHabits, CalendarEventList, and DailyCheckInCard all render as equal-weight elevated cards with uniform `space-y-8` gaps. No section is visually subordinate.

**How:**
- **TodayHabits:** Keep `variant="elevated"` (no change).
- **CalendarEventList:** The `variant="plain"` prop is already passed (line 421). Verify it renders without elevation. No change needed.
- **DailyCheckInCard:** Currently uses its own Card internally. Add a `className` prop to give it a left accent border: `border-l-2 border-l-accent`. This signals "ritual action" without changing the card system.

**Spacing adjustment:** Reduce gap between TodayHabits and DailyCheckInCard to `gap-6` (from `space-y-8`) to visually group the "daily action" items (habits + check-in) vs the informational items (schedule, reminders).

### 2.3 Right Rail Collapse

**What:** When GoalPulse returns null (no goals) and RecentNotesCard returns null (no notes or hidden), the right aside renders empty. The grid still reserves `var(--layout-rail-standard)` width, wasting primary column space.

**How:** Add `onEmpty` callback props to GoalPulse and RecentNotesCard. Each component already determines emptiness internally (GoalPulse returns null when `goals.length === 0`; RecentNotesCard returns null when `notes.length === 0` or `!visible`). They call `onEmpty` in those paths.

In HomeView:
- Track `goalPulseEmpty` and `recentNotesEmpty` as state (default `false`).
- GoalPulse and RecentNotesCard call their respective setter when they determine emptiness.
- Compute `hasSecondaryContent = !(goalPulseEmpty && recentNotesEmpty)`.
- Conditionally apply grid class: `hasSecondaryContent ? "desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]" : "grid-cols-1"`.
- Conditionally render the `<aside>` only when `hasSecondaryContent` is true.

**Note:** These components also return null during loading (they show their own skeletons). The `onEmpty` callback should only fire after loading completes and the component determines it has no data.

### 2.4 DailyCheckInCard Repositioning

**What:** DailyCheckInCard currently sits below CalendarEventList in the primary column. Check-in is an action the user should take before reviewing their schedule.

**How:** Move DailyCheckInCard above CalendarEventList in the JSX. New order in primary column:
1. Task Card (with IntentionLine above it)
2. TodayHabits
3. DailyCheckInCard
4. CalendarEventList
5. ReminderIndicator (stays below CalendarEventList)

---

## Plan 3: Calendar

### 3.1 Move "Add Entry" Button to Board Toolbar

**What:** The "Add entry" button is in `<PageHeader action={...}>`, disconnected from the mode selector and navigation where the user interacts with the calendar.

**How:**
- Remove the `action` prop from `<PageHeader>`.
- Add a `<Button>` inside the navigation row (line 255–275), after the "Today" button and chevron-right.
- Use the same `variant="primary"` with a Plus icon.

### 3.2 Stabilize Mode Selector + Navigation Layout

**What:** The current `flex-wrap items-center justify-between gap-3` layout causes the prev/today/next buttons to wrap to a second line on narrow viewports.

**How:** Replace the layout with a three-zone flex container:
- Left: mode selector (segmented control)
- Center: prev/today/next navigation
- Right: "Add entry" button

Use `flex items-center justify-between gap-3` without `flex-wrap`. If space is truly insufficient, the mode selector and nav should compress (shorter labels) rather than wrap.

### 3.3 Move Sync Timestamp

**What:** "Last synced {date}" sits below the entire CalendarBoard. On the month/week view, this is below the fold.

**How:** Move the sync timestamp (line 291–295) to directly below the mode selector/navigation bar. Render it as a subtle `text-xs text-text-tertiary` line. Only show when `syncedAt` is truthy and not loading.

### 3.4 Reduce Week View Vertical Excess

**What:** Each day column has `min-h-[720px]` for the timed-events container. On a standard laptop viewport (~800px height), this creates ~720px of mostly empty space per day.

**How:** Change `min-h-[720px]` to `min-h-[480px]` in the WeekView's timed-events container (CalendarBoard.tsx, line 351). This still provides meaningful time granularity without forcing excessive scroll.

### 3.5 Increase Month View Cell Height

**What:** Month view cells have `min-h-[80px]`. With a date header and 3 event cards, this is cramped.

**How:** Change `min-h-[80px]` to `min-h-[100px]` in MonthView's gridcell div (CalendarBoard.tsx, line 456). This gives ~25% more room for event cards and the "+N more" overflow indicator.

---

## Plan 4: Tasks, Goals, Habits, Notes, Projects

### 4.1 Tasks — Overdue Group Urgency

**What:** Overdue tasks have a `<h4>` with `text-warning` color, but the group section itself is structurally identical to Today/Upcoming/Someday.

**How:** Add a left accent border to the Overdue group section. In TasksView (line 337–345), when `group.label === "Overdue"`, add `className="border-l-2 border-l-warning pl-3"` to the wrapping `<div>`. This creates a visual urgency signal that's consistent with how DailyCheckInCard uses accent borders.

### 4.2 Goals — Mission-to-Goal Bridge

**What:** The mission selector is on the left rail; the selected mission's title appears on the right panel. The user's eye has to cross the gap to connect them.

**How:** Add a small "Showing goals for" label above the mission title in the right panel. In GoalsView (line 356–365), above the `<h3 id="selected-mission-title">`, add:
```
<p className="text-xs text-text-tertiary">Showing goals for</p>
```
This creates a textual bridge between the selector and the content.

### 4.3 Habits — Header Rebalance

**What:** The HabitGrid header has three zones: prev/next buttons left, month label centered, "Today" right. This feels mechanical and unbalanced.

**How:** Restructure to two zones in HabitGrid.tsx (line 87–111):
- Left zone: prev/next buttons + month label (grouped together)
- Right zone: "Today" button

Replace the current three-child flex with:
```
<div className="flex items-center justify-between border-b border-border px-4 py-3">
  <div className="flex items-center gap-2">
    <IconButton ...prev... />
    <h2 className="text-sm font-medium text-text">{monthLabel}</h2>
    <IconButton ...next... />
  </div>
  <button ...Today... />
</div>
```

This puts navigation controls next to the label they affect, which is a natural reading pattern.

### 4.4 Notes — Mobile Back Header

**What:** When editing a note on mobile, the sidebar (including the "Notes" heading and search) hides entirely. The user loses orientation.

**How:** In NotesView, when `showMobileEditor` is true on mobile, render a compact header above the editor. The existing back button (ArrowLeft, line 434–440) already exists but is inside the editor header row. Enhance it: add "Notes" text next to the back arrow so the user knows where "back" goes.

Change the back button content from just `<ArrowLeft size={18} />` to:
```
<ArrowLeft size={18} />
<span className="text-sm text-text-secondary">Notes</span>
```

This is desktop-hidden (`desk:hidden`) so it only appears on mobile.

### 4.5 Notes — Sidebar Search/Filter Horizontal Layout

**What:** The search input and project filter dropdown stack vertically in the sidebar, consuming ~120px before the note list.

**How:** On desktop (where the sidebar is always visible), place the search and filter side-by-side. In NotesView (line 363–388), change the container from `space-y-2` to `flex gap-2` on desk breakpoint:
```
<div className="flex flex-col gap-2 desk:flex-row">
  <TextInput ... className="desk:flex-1" />
  <SelectInput ... className="desk:w-auto" />
</div>
```

On mobile, they stack vertically (default). On desktop, they share a row, saving ~40px of vertical space.

### 4.6 Projects — ProjectDetail PageContainer Wrap

**What:** When a project is selected, `<ProjectDetail>` replaces the entire view without a `<PageContainer>`. This means inconsistent max-width and spacing compared to the project list.

**How:** In ProjectsView (line 98–151), wrap the `selectedProject` return in a `<PageContainer width="roomy">`:
```
<PageContainer width="roomy">
  <ProjectDetail ... />
  {actionError && ...}
  <ConfirmDialog ... />
</PageContainer>
```

This ensures the detail view has the same `max-w-5xl` constraint and `space-y-6` rhythm as the list view.

### 4.7 Projects — Active vs Idle Card Differentiation

**What:** All project cards render identically regardless of activity. There's no way to distinguish active projects from idle ones at a glance.

**How:** In ProjectCard (`src/components/projects/ProjectCard.tsx`), add a left accent border to active projects. The component already receives `task_count` and `completed_task_count` (lines 12–13).

- If `task_count > 0` and `done < total`: add `border-l-2 border-l-accent` to the InteractiveCard's className. This is active.
- Otherwise: no left border (default styling). This is idle or empty.

This is consistent with the accent border-left pattern used for Overdue tasks (Plan 4.1) and DailyCheckInCard (Plan 2.2). The accent border signals "needs attention" across the app.

---

## Files Modified Per Plan

### Plan 1: Foundation
- `src/views/GoalsView.tsx` — AnimatedInlineForm, EmptyState
- `src/views/ProjectsView.tsx` — AnimatedInlineForm (if applicable)

### Plan 2: Home
- `src/views/HomeView.tsx` — IntentionLine move, section reorder, rail collapse

### Plan 3: Calendar
- `src/views/CalendarView.tsx` — button relocation, toolbar layout, sync timestamp
- `src/components/calendar/CalendarBoard.tsx` — week height, month cell height

### Plan 4: Tasks, Goals, Habits, Notes, Projects
- `src/views/TasksView.tsx` — Overdue group accent
- `src/views/GoalsView.tsx` — mission bridge label
- `src/components/habits/HabitGrid.tsx` — header rebalance
- `src/views/NotesView.tsx` — mobile back header, sidebar horizontal layout
- `src/views/ProjectsView.tsx` — PageContainer wrap
- `src/components/projects/ProjectCard.tsx` — active/idle indicator

---

## Design Invariants

These are NOT changed by this relayout:
- Color palette (sage-mist accent, dark/light tokens)
- Font system (Bricolage Grotesque + Crimson Pro)
- Motion system (durations, easings, keyframes)
- Border radius tokens
- Shadow system
- Component library (Card, Button, EmptyState, etc.)
- PageContainer width variants
- Focus ring system
- prefers-reduced-motion handling
