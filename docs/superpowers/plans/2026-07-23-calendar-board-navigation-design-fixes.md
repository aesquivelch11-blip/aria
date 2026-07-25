# Calendar Board, Navigation, and Design Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Today/Week/Month calendar views navigable at month boundaries, editable in every view, correctly positioned, valid for all-day events, and compliant with the app's design-token contract.

**Architecture:** Keep view-range calculation in src/lib/dateTime.ts, keep state orchestration in CalendarView.tsx, and keep rendering in CalendarBoard.tsx. Use native CSS grid/positioning and existing UI primitives; do not add a calendar package or invent a second design-token vocabulary.

**Tech Stack:** React 18, TypeScript, Tailwind utility classes, existing UI primitives, Vitest, Testing Library.

## Global Constraints

- Do not add a dependency.
- Use existing named radius tokens (rounded-button, rounded-card, rounded-sm, or rounded-full); never use bare rounded in production source.
- Week and Month views must expose semantic grid/day labels and working edit/delete actions.
- Today/Week/Month navigation must use local calendar arithmetic, not UTC parsing or a fixed 30-day approximation.
- All-day endDate is exclusive and must be strictly after date.
- Do not reopen the form after a local save; remote failure remains visible as retry state.
- This plan can run independently. If Plan 1 has already changed CalendarEvent or eventTimedOffset, preserve those signatures and add the UI changes around them; never revert the sync fields.
- Run every command from C:\Users\aesqu\projects\Life-tracker and prefix commands with rtk.

---

### Task 1: Add calendar navigation helpers with boundary tests

Files:
- Modify: src/lib/dateTime.ts
- Modify: src/lib/dateTime.test.ts
- Modify: src/views/CalendarView.tsx

Interfaces:
- Produces shiftCalendarAnchor(anchorDate: string, mode: CalendarViewMode, direction: -1 | 1): string.
- Produces valid local date keys for day, week, and month navigation.

- [ ] Step 1: Add failing tests for navigation boundaries.

Add these assertions to src/lib/dateTime.test.ts:

    expect(shiftCalendarAnchor("2026-01-31", "month", 1)).toBe("2026-02-01");
    expect(shiftCalendarAnchor("2026-03-01", "month", -1)).toBe("2026-02-01");
    expect(shiftCalendarAnchor("2026-07-23", "today", 1)).toBe("2026-07-24");
    expect(shiftCalendarAnchor("2026-07-23", "week", -1)).toBe("2026-07-16");

Month results must always be the first day of the destination month. Day and Week results preserve the anchor date shifted by one or seven local days.

- [ ] Step 2: Run date tests and verify the helper is missing.

    rtk vitest run src/lib/dateTime.test.ts

Expected: compilation fails because shiftCalendarAnchor is not exported.

- [ ] Step 3: Implement local month/day/week shifting.

Add to src/lib/dateTime.ts:

    export function shiftCalendarAnchor(
      anchorDate: string,
      mode: CalendarViewMode,
      direction: -1 | 1,
    ): string {
      const [year, month, day] = anchorDate.split("-").map(Number);
      const date = new Date(year, month - 1, day, 12);
      if (mode === "today") {
        return formatLocalDateKey(addLocalDays(date, direction));
      }
      if (mode === "week") {
        return formatLocalDateKey(addLocalDays(date, direction * 7));
      }
      return formatLocalDateKey(new Date(year, month - 1 + direction, 1, 12));
    }

Use shiftCalendarAnchor in CalendarView.navigate. Remove the current date constructor, unconditional setMonth(-1), and direction * 30 logic.

- [ ] Step 4: Run date and CalendarView tests.

    rtk vitest run src/lib/dateTime.test.ts src/views/CalendarView.test.tsx

Expected: all listed tests pass, including January/February and March/February cases.

- [ ] Step 5: Commit navigation.

    rtk git add src/lib/dateTime.ts src/lib/dateTime.test.ts src/views/CalendarView.tsx
    rtk git commit -m "fix: use local calendar arithmetic for navigation"

---

### Task 2: Make Week and Month event actions and placement usable

Files:
- Modify: src/components/calendar/CalendarBoard.tsx
- Modify: src/components/calendar/CalendarBoard.test.tsx
- Modify: src/lib/dateTime.ts
- Modify: src/lib/dateTime.test.ts

Interfaces:
- CalendarBoard continues accepting onEdit, onDelete, and onRetry.
- Every event card in Today, Week, and Month exposes supplied edit/delete callbacks.
- Week day columns expose semantic labels and event placement based on local minutes.

- [ ] Step 1: Add failing action and accessibility tests.

In CalendarBoard.test.tsx, render Week and Month with one event and callbacks. Assert:

    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(screen.getByRole("gridcell", {
      name: /Thursday, July 23/i,
    })).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", {
      name: "Edit Planning",
    })[0]);
    expect(onEdit).toHaveBeenCalledWith(event);

    await user.click(screen.getAllByRole("button", {
      name: "Delete Planning",
    })[0]);
    expect(onDelete).toHaveBeenCalledWith(event);

Add a Week test with a 10:00 event and assert its positioned wrapper has a style.top value near 41.67% of a 24-hour day. Add a multi-event test proving the second event does not accumulate the first event's margin.

- [ ] Step 2: Run Board tests and verify the current implementation fails.

    rtk vitest run src/components/calendar/CalendarBoard.test.tsx

Expected: Month/Week action buttons are absent because compact cards suppress actions; the current markup has no grid roles.

- [ ] Step 3: Make event actions visible and keyboard reachable in every view.

On the root EventCard element, add group/event to the class list. Render the action span whenever onEdit or onDelete, regardless of compact:

    <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover/event:opacity-100 focus-within:opacity-100 focus-visible:opacity-100">

Use explicit labels:

    aria-label={"Edit " + event.title}
    aria-label={"Delete " + event.title}

For compact cards keep icon-only controls, but do not remove them. Keep the action span visible on keyboard focus.

- [ ] Step 4: Add semantic Week and Month grid markup.

For Week use role="grid" aria-label="Week calendar", one role="row" for the header and one role="row" containing seven role="gridcell" elements. Each gridcell's aria-label must contain the weekday name, month name, and numeric date.

For Month use role="grid" aria-label="Month calendar", one role="row" per week, and one role="gridcell" per date. Include adjacent-month dates in the grid and keep their existing opacity treatment.

- [ ] Step 5: Replace cumulative margins with bounded absolute placement.

In each Week day column use a positioned timeline container:

    <div className="relative min-h-[720px] border-t border-border bg-surface px-1 py-1">

Change eventTimedOffset in src/lib/dateTime.ts to accept the visible day key: eventTimedOffset(event, dayKey). It must return startMinutes and endMinutes relative to that local day. If the event starts before dayKey, return startMinutes: 0; if it ends after the day, return endMinutes: 1440. Add tests for an event crossing midnight in both directions before changing the Board.

For each timed event calculate eventTimedOffset(event, dayKey), then render:

    const top = Math.max(
      0,
      Math.min(100, (offset.startMinutes / 1440) * 100),
    );
    const duration = Math.max(1, offset.endMinutes - offset.startMinutes);
    const height = Math.max(
      4,
      Math.min(100 - top, (duration / 1440) * 100),
    );

    <div
      className="absolute inset-x-1"
      style={{ top: top + "%", height: height + "%" }}
    >
      <EventCard ... />
    </div>

Clamp negative starts to 0 and end times past midnight to the day bottom. Keep all-day events in normal flow above the timeline. Do not use cumulative marginTop for timed events.

- [ ] Step 6: Run Board tests and TypeScript.

    rtk vitest run src/components/calendar/CalendarBoard.test.tsx
    rtk tsc --noEmit

Expected: Board action, grid, multi-day, and placement tests pass with no TypeScript errors.

- [ ] Step 7: Commit Board fixes.

    rtk git add src/components/calendar/CalendarBoard.tsx src/components/calendar/CalendarBoard.test.tsx
    rtk git commit -m "fix: make calendar board actions and placement reliable"

---

### Task 3: Enforce valid all-day form ranges

Files:
- Modify: src/components/calendar/CalendarEntryForm.tsx
- Modify: src/components/calendar/CalendarEntryForm.test.tsx

Interfaces:
- All-day save requires endDate > date using ISO date-key comparison.
- Timed save keeps the existing startTime < endTime rule.

- [ ] Step 1: Add failing all-day validation tests.

Select All day, set both dates to 2026-07-23, and assert:

    expect(screen.getByRole("alert")).toHaveTextContent(
      "End date must be after start date.",
    );
    expect(onSave).not.toHaveBeenCalled();

Add a second test with end date 2026-07-22 and the same expectations. Add a valid one-day test with date=2026-07-23 and endDate=2026-07-24 that submits endDate: "2026-07-24".

- [ ] Step 2: Run form tests and verify invalid ranges are accepted.

    rtk vitest run src/components/calendar/CalendarEntryForm.test.tsx

Expected: invalid all-day ranges currently submit because only timed values are validated.

- [ ] Step 3: Add all-day validation and disable invalid submits.

In CalendarEntryForm.tsx add:

    const allDayInvalid = allDay && (!endDate || endDate <= date);
    const formInvalid = titleInvalid || timeInvalid || allDayInvalid;

In handleSubmit, return before setSaving when formInvalid is true. Render:

    {allDayInvalid && (
      <p role="alert" className="text-sm text-danger">
        End date must be after start date.
      </p>
    )}

Set Save to disabled={formInvalid || isSaving}. Keep endDate exclusive in the data sent to onSave.

- [ ] Step 4: Run form tests and TypeScript.

    rtk vitest run src/components/calendar/CalendarEntryForm.test.tsx
    rtk tsc --noEmit

Expected: all form tests pass and TypeScript has no errors.

- [ ] Step 5: Commit form validation.

    rtk git add src/components/calendar/CalendarEntryForm.tsx src/components/calendar/CalendarEntryForm.test.tsx
    rtk git commit -m "fix: reject zero-length all-day calendar entries"

---

### Task 4: Replace bare radius utilities with app tokens

Files:
- Modify: src/components/calendar/CalendarBoard.tsx
- Modify: src/components/calendar/CalendarEntryForm.tsx

Interfaces: None; this task changes only production class names and must not alter behavior.

- [ ] Step 1: Replace every reported bare radius.

In CalendarBoard.tsx make these exact substitutions:

    rounded px-2 py-1 text-xs
    -> rounded-card px-2 py-1 text-xs

    rounded p-0.5 text-text-tertiary
    -> rounded-button p-0.5 text-text-tertiary

    rounded p-0.5 text-text-tertiary hover:text-danger
    -> rounded-button p-0.5 text-text-tertiary hover:text-danger

    rounded px-1 py-0.5 text-accent
    -> rounded-button px-1 py-0.5 text-accent

In CalendarEntryForm.tsx change both checkbox classes:

    h-4 w-4 rounded border-border accent-accent

to:

    h-4 w-4 rounded-sm border-border accent-accent

Do not introduce raw colors, arbitrary type sizes, or noncanonical shadows.

- [ ] Step 2: Run the design check.

    rtk npm run check:design

Expected: Token contract check passed and identity/contrast/motion checks pass.

- [ ] Step 3: Run Calendar component tests.

    rtk vitest run src/components/calendar/CalendarBoard.test.tsx src/components/calendar/CalendarEntryForm.test.tsx src/views/CalendarView.test.tsx

Expected: all listed tests pass.

- [ ] Step 4: Commit token corrections.

    rtk git add src/components/calendar/CalendarBoard.tsx src/components/calendar/CalendarEntryForm.tsx
    rtk git commit -m "fix: use calendar design radius tokens"

---

### Task 5: Run Plan 2 acceptance gates

- [ ] Step 1: Run all Calendar-focused tests.

    rtk vitest run src/components/calendar/CalendarBoard.test.tsx src/components/calendar/CalendarEntryForm.test.tsx src/views/CalendarView.test.tsx src/lib/dateTime.test.ts

Expected: every listed test passes.

- [ ] Step 2: Run TypeScript and design gates.

    rtk tsc --noEmit
    rtk npm run check:design

Expected: TypeScript has no errors and all design checks pass.

- [ ] Step 3: Verify changed behaviors through passing assertions.

The test output must cover:

    January 31 -> February 1 in Month mode
    Week and Month expose Edit/Delete buttons
    10:00 is positioned near 41.67% of the day timeline
    same-day and earlier all-day ends are rejected
    no [bare-radius] violations remain

If any item is missing, add the named test before declaring Plan 2 complete.
