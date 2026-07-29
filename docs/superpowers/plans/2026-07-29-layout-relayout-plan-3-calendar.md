# Layout Relayout — Plan 3: Calendar

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Relayout the CalendarView so the "Add entry" button sits with the board toolbar, the mode selector + navigation don't wrap, the sync timestamp is near the top, and the week/month views have better vertical proportions.

**Architecture:** Five targeted changes — one in `CalendarView.tsx` (button relocation, toolbar layout, sync timestamp) and two in `CalendarBoard.tsx` (week height, month cell height). No new files.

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
| `src/views/CalendarView.tsx` | Calendar screen — auth, navigation, form, board | Modify: move "Add entry" to toolbar, stabilize layout, move sync timestamp |
| `src/components/calendar/CalendarBoard.tsx` | Calendar grid rendering (today/week/month) | Modify: reduce week view height, increase month cell height |

---

### Task 1: Move "Add entry" button to the board toolbar

**Files:**
- Modify: `src/views/CalendarView.tsx`

**Interfaces:**
- Consumes: `Button` from `src/components/ui/Button`, `Plus` from `lucide-react` (already imported)
- Produces: "Add entry" button now lives in the mode selector/navigation row

- [ ] **Step 1: Read CalendarView to understand the current layout**

Read `src/views/CalendarView.tsx`. Identify:
- Lines 199–210: `<PageHeader title="Calendar" action={<Button ...>Add entry</Button>} />`
- Lines 237–276: Mode selector + navigation flex container

- [ ] **Step 2: Remove `action` from PageHeader**

Change lines 199–210 from:
```tsx
<PageHeader
  title="Calendar"
  action={
    <Button
      variant="primary"
      onClick={handleAddEntry}
      trailingIcon={<Plus size={16} strokeWidth={1.5} />}
    >
      Add entry
    </Button>
  }
/>
```
to:
```tsx
<PageHeader title="Calendar" />
```

- [ ] **Step 3: Add "Add entry" button to the navigation row**

Find the navigation section (lines 255–275):
```tsx
<div className="flex items-center gap-2">
  <Button
    variant="ghost"
    aria-label="Previous"
    onClick={() => navigate("prev")}
  >
    <ChevronLeft size={16} strokeWidth={1.5} />
  </Button>

  <Button variant="secondary" onClick={goToToday}>
    Today
  </Button>

  <Button
    variant="ghost"
    aria-label="Next"
    onClick={() => navigate("next")}
  >
    <ChevronRight size={16} strokeWidth={1.5} />
  </Button>
</div>
```

Add the "Add entry" button after the chevron-right:
```tsx
<div className="flex items-center gap-2">
  <Button
    variant="ghost"
    aria-label="Previous"
    onClick={() => navigate("prev")}
  >
    <ChevronLeft size={16} strokeWidth={1.5} />
  </Button>

  <Button variant="secondary" onClick={goToToday}>
    Today
  </Button>

  <Button
    variant="ghost"
    aria-label="Next"
    onClick={() => navigate("next")}
  >
    <ChevronRight size={16} strokeWidth={1.5} />
  </Button>

  <Button
    variant="primary"
    onClick={handleAddEntry}
    trailingIcon={<Plus size={16} strokeWidth={1.5} />}
  >
    Add entry
  </Button>
</div>
```

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Run CalendarView tests**

Run: `npx vitest run src/views/CalendarView.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/views/CalendarView.tsx
git commit -m "feat(calendar): move Add entry button to board toolbar"
```

---

### Task 2: Stabilize mode selector + navigation layout

**Files:**
- Modify: `src/views/CalendarView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Three-zone layout that doesn't wrap

- [ ] **Step 1: Find the mode selector + navigation container**

In `src/views/CalendarView.tsx`, find (around lines 237–276):
```tsx
<div className="flex flex-wrap items-center justify-between gap-3">
  <div className="flex items-center gap-1 rounded-button border border-border bg-surface p-0.5">
    {modeLabels.map(...)}
  </div>

  <div className="flex items-center gap-2">
    ...prev/today/next/add entry...
  </div>
</div>
```

- [ ] **Step 2: Remove `flex-wrap` and ensure three-zone layout**

Change the outer container from:
```tsx
<div className="flex flex-wrap items-center justify-between gap-3">
```
to:
```tsx
<div className="flex items-center justify-between gap-3">
```

This prevents wrapping. The three zones are:
- Left: mode selector (segmented control)
- Center: (implicit — the justify-between spaces them)
- Right: navigation + "Add entry" button (already in one flex group)

If the mode selector needs to shrink on narrow viewports, add `shrink-0` to the nav group and `min-w-0` to the mode selector so it compresses rather than wraps.

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run CalendarView tests**

Run: `npx vitest run src/views/CalendarView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/CalendarView.tsx
git commit -m "feat(calendar): stabilize mode selector + navigation layout"
```

---

### Task 3: Move sync timestamp near the board header

**Files:**
- Modify: `src/views/CalendarView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Sync timestamp renders below the mode selector/navigation bar instead of below the board

- [ ] **Step 1: Find the current sync timestamp position**

In `src/views/CalendarView.tsx`, find (around lines 291–295):
```tsx
{syncedAt && !loading && (
  <p className="text-xs text-text-tertiary">
    Last synced {new Date(syncedAt).toLocaleString()}
  </p>
)}
```

This is currently inside the `<div key="data">` block, after the `<CalendarBoard />`.

- [ ] **Step 2: Move the sync timestamp above the CalendarBoard**

Move the sync timestamp block to just after the mode selector/navigation container (around line 276) and before the `<CalendarBoard />`:

```tsx
</div>
{/* end of mode selector + navigation container */}

{syncedAt && !loading && (
  <p className="text-xs text-text-tertiary">
    Last synced {new Date(syncedAt).toLocaleString()}
  </p>
)}

{/* Board */}
<CalendarBoard
  mode={mode}
  anchorDate={anchorDate}
  events={events}
  loading={loading}
  issue={issue}
  onEdit={handleEdit}
  onDelete={handleDelete}
  onRetry={handleRetry}
/>
```

- [ ] **Step 3: Remove the old sync timestamp position**

Delete the sync timestamp block that was after `<CalendarBoard />` (around lines 291–295).

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Run CalendarView tests**

Run: `npx vitest run src/views/CalendarView.test.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/views/CalendarView.tsx
git commit -m "feat(calendar): move sync timestamp near board header"
```

---

### Task 4: Reduce week view vertical excess

**Files:**
- Modify: `src/components/calendar/CalendarBoard.tsx`

**Interfaces:**
- No new interfaces
- Produces: Week view timed-events container has `min-h-[480px]` instead of `min-h-[720px]`

- [ ] **Step 1: Find the week view timed-events container**

In `src/components/calendar/CalendarBoard.tsx`, find the `WeekView` component. Locate the timed-events container (around line 351):

```tsx
<div className="relative min-h-[720px] border-t border-border bg-surface px-1 py-1">
```

- [ ] **Step 2: Change min-height from 720px to 480px**

Replace:
```tsx
<div className="relative min-h-[720px] border-t border-border bg-surface px-1 py-1">
```
with:
```tsx
<div className="relative min-h-[480px] border-t border-border bg-surface px-1 py-1">
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run CalendarBoard tests**

Run: `npx vitest run src/components/calendar/CalendarBoard.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/calendar/CalendarBoard.tsx
git commit -m "feat(calendar): reduce week view timed-events height to 480px"
```

---

### Task 5: Increase month view cell height

**Files:**
- Modify: `src/components/calendar/CalendarBoard.tsx`

**Interfaces:**
- No new interfaces
- Produces: Month view cells have `min-h-[100px]` instead of `min-h-[80px]`

- [ ] **Step 1: Find the month view gridcell**

In `src/components/calendar/CalendarBoard.tsx`, find the `MonthView` component. Locate the gridcell div (around line 456):

```tsx
<div
  key={dk}
  role="gridcell"
  aria-label={...}
  className={cn(
    "min-h-[80px] border-b border-r border-border px-1 py-1",
    !inMonth && "opacity-50",
  )}
>
```

- [ ] **Step 2: Change min-height from 80px to 100px**

Replace:
```tsx
"min-h-[80px] border-b border-r border-border px-1 py-1",
```
with:
```tsx
"min-h-[100px] border-b border-r border-border px-1 py-1",
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run CalendarBoard tests**

Run: `npx vitest run src/components/calendar/CalendarBoard.test.tsx`
Expected: PASS

- [ ] **Step 5: Run build**

Run: `npm run build`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/components/calendar/CalendarBoard.tsx
git commit -m "feat(calendar): increase month view cell height to 100px"
```
