# Home Resilience and Accessibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep Home's primary task workflow available during read failures and make Home's state changes understandable through complete heading, tab, and status semantics.

**Architecture:** Keep task state in `HomeView` and retain the existing `useTaskCompletion` hook. Extend the shared `LoadErrorNotice` only with optional presentation and announcement inputs so all existing non-Home consumers preserve their current behavior. Home-specific callers opt into polite announcements and contextual retry copy.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, Tailwind v4, existing UI primitives.

## Global Constraints

- Work from the post-Biome-cleanup baseline. Do not revert or reformat unrelated user changes.
- Do not add packages or a new state library.
- Preserve Home's existing repository calls, task ordering, completion delay, and `useTaskCompletion` interface.
- Preserve the design-system token contract: no raw UI colors in TSX, no `transition-all`, no new shadow token, and no bare `rounded` class.
- Every visible user-facing string added or changed in this plan must contain no em dash or en dash. Use `Overdue. Start here.` instead of a dash separator.
- Use `type="button"` on every new non-submit button.
- Do not use a broad lint suppression. Existing targeted Biome suppressions remain untouched unless the exact guarded behavior changes.
- Stage only the files listed for each task. Never use `git add .` in this repository because unrelated work is already present.

---

## File map

| File | Responsibility after this plan |
|---|---|
| `src/components/ui/LoadErrorNotice.tsx` | Render an error notice with optional contextual retry copy and either assertive or polite live-region semantics. |
| `src/components/ui/LoadErrorNotice.test.tsx` | Verify the default legacy behavior and the new explicit Home behavior. |
| `src/components/home/IntentionLine.tsx` | Distinguish passive initial-load failure from an explicit save failure. |
| `src/components/home/IntentionLine.test.tsx` | Verify the focus field's load and save announcement behavior. |
| `src/components/home/GoalPulse.tsx` | Use a polite, contextual retry control for Home's goals failure. |
| `src/components/home/GoalPulse.test.tsx` | Verify the goals retry control name and live-region role. |
| `src/components/home/RecentNotesCard.tsx` | Use a polite, contextual retry control for Home's notes failure. |
| `src/components/home/RecentNotesCard.test.tsx` | Verify the notes retry control name and live-region role. |
| `src/components/goals/DailyCheckInCard.tsx` | Use a polite, contextual retry control for Home's daily check-in failure. |
| `src/components/goals/DailyCheckInCard.test.tsx` | Verify the daily check-in retry control name and live-region role. |
| `src/components/calendar/CalendarEventList.tsx` | Use a polite, contextual retry control for Home's schedule failure. |
| `src/components/calendar/CalendarEventList.test.tsx` | Verify the schedule retry control name and live-region role. |
| `src/components/reminders/ReminderIndicator.tsx` | Use a polite, contextual retry control for Home's reminders failure. |
| `src/components/reminders/ReminderIndicator.test.tsx` | Verify the reminders retry control name and live-region role. |
| `src/views/HomeView.tsx` | Keep the task surface mounted after a read failure; provide complete tab semantics and a page-level Home heading. |
| `src/views/HomeView.test.tsx` | Cover failure continuity, keyboard tabs, heading hierarchy, contextual task retry copy, and no-dash copy. |
| `src/components/layout/Sidebar.tsx` | Render the Aria wordmark as branding rather than the document's page heading. |
| `src/components/layout/Sidebar.test.tsx` | Verify the sidebar exposes the brand without contributing an `h1`. |

## Interfaces

```ts
// src/components/ui/LoadErrorNotice.tsx
interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
  retryLabel?: string; // defaults to "Retry"
  announce?: "assertive" | "polite"; // defaults to "assertive"
}

// No public HomeView prop changes in this plan.
```

---

### Task 1: Add contextual, polite retry support to the shared notice

**Files:**
- Modify: `src/components/ui/LoadErrorNotice.tsx`
- Modify: `src/components/ui/LoadErrorNotice.test.tsx`

**Consumes:** Existing `Button` and `Notice` components.

**Produces:** `LoadErrorNotice` optional `retryLabel` and `announce` props. Existing call sites compile without modification because defaults preserve the current visible label and assertive behavior.

- [ ] **Step 1: Add failing tests for the explicit Home configuration**

Append these cases to `src/components/ui/LoadErrorNotice.test.tsx` while retaining the existing legacy test:

```tsx
it("uses contextual copy and a polite status region when requested", () => {
  const onRetry = vi.fn();
  render(
    <LoadErrorNotice
      message="Couldn't load today's tasks."
      onRetry={onRetry}
      retryLabel="Retry tasks"
      announce="polite"
    />,
  );

  expect(screen.getByRole("status")).toHaveTextContent(
    "Couldn't load today's tasks.",
  );
  const retry = screen.getByRole("button", { name: "Retry tasks" });
  fireEvent.click(retry);
  expect(onRetry).toHaveBeenCalledOnce();
});

it("keeps assertive Retry behavior by default", () => {
  render(<LoadErrorNotice message="Couldn't load." onRetry={vi.fn()} />);
  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run:

```bash
rtk npm run test:run -- src/components/ui/LoadErrorNotice.test.tsx
```

Expected: FAIL because `retryLabel` and `announce` are not valid props and no `status` region exists.

- [ ] **Step 3: Implement the optional props without changing legacy callers**

Replace `src/components/ui/LoadErrorNotice.tsx` with this implementation:

```tsx
import { Button } from "./Button";
import { Notice } from "./Notice";

interface LoadErrorNoticeProps {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
  announce?: "assertive" | "polite";
}

export function LoadErrorNotice({
  message,
  onRetry,
  retryLabel = "Retry",
  announce = "assertive",
}: LoadErrorNoticeProps) {
  return (
    <Notice
      role={announce === "assertive" ? "alert" : "status"}
      aria-live={announce}
      className="space-y-3 text-center"
    >
      <p className="text-sm">{message}</p>
      <Button type="button" variant="secondary" onClick={onRetry}>
        {retryLabel}
      </Button>
    </Notice>
  );
}
```

- [ ] **Step 4: Run the focused test to verify it passes**

Run:

```bash
rtk npm run test:run -- src/components/ui/LoadErrorNotice.test.tsx
```

Expected: PASS. The existing default test still finds `alert` and `Retry`; the new test finds `status` and `Retry tasks`.

- [ ] **Step 5: Commit the isolated primitive change**

```bash
git add src/components/ui/LoadErrorNotice.tsx src/components/ui/LoadErrorNotice.test.tsx
git commit -m "feat: support contextual retry notices"
```

Expected: only the two staged files are committed.

---

### Task 2: Convert passive Home load failures into contextual polite statuses

**Files:**
- Modify: `src/components/home/IntentionLine.tsx`
- Modify: `src/components/home/IntentionLine.test.tsx`
- Modify: `src/components/home/GoalPulse.tsx`
- Modify: `src/components/home/GoalPulse.test.tsx`
- Modify: `src/components/home/RecentNotesCard.tsx`
- Modify: `src/components/home/RecentNotesCard.test.tsx`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/goals/DailyCheckInCard.test.tsx`
- Modify: `src/components/calendar/CalendarEventList.tsx`
- Modify: `src/components/calendar/CalendarEventList.test.tsx`
- Modify: `src/components/reminders/ReminderIndicator.tsx`
- Modify: `src/components/reminders/ReminderIndicator.test.tsx`

**Consumes:** Task 1's `LoadErrorNotice` optional props.

**Produces:** Home background read failures use a polite status region and unique visible retry labels. An explicit focus save failure stays assertive.

- [ ] **Step 1: Write failing component tests for the six Home error paths**

In each error-path test, replace the existing assertions that reference `screen.findByRole("alert")` or a button whose accessible name is exactly `"Retry"` with the new assertions below. Do not leave the old `alert`/`Retry` assertions in place, because these paths now render a polite `status` region with a contextual retry label and the old assertions would fail. Keep each test's existing rejected repository mock and retry-success flow.

```tsx
// GoalPulse.test.tsx
expect(await screen.findByRole("status")).toHaveTextContent("Couldn't load goals.");
expect(screen.getByRole("button", { name: "Retry goals" })).toBeInTheDocument();

// RecentNotesCard.test.tsx
expect(await screen.findByRole("status")).toHaveTextContent("Couldn't load recent notes.");
expect(screen.getByRole("button", { name: "Retry notes" })).toBeInTheDocument();

// DailyCheckInCard.test.tsx
expect(await screen.findByRole("status")).toHaveTextContent("Couldn't load daily check-in.");
expect(screen.getByRole("button", { name: "Retry daily check-in" })).toBeInTheDocument();

// CalendarEventList.test.tsx
expect(await screen.findByRole("status")).toHaveTextContent(
  "Couldn't load calendar events or cached data.",
);
expect(screen.getByRole("button", { name: "Retry schedule" })).toBeInTheDocument();

// ReminderIndicator.test.tsx
expect(await screen.findByRole("status")).toHaveTextContent("Couldn't load upcoming reminders.");
expect(screen.getByRole("button", { name: "Retry reminders" })).toBeInTheDocument();
```

In `IntentionLine.test.tsx`, add one test that rejects `metaRepo.getMeta` and one that rejects `metaRepo.setMeta`. Assert:

```tsx
expect(await screen.findByRole("status")).toHaveTextContent("Couldn't load focus.");
expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save focus.");
```

- [ ] **Step 2: Run the Home support tests to verify they fail**

Run:

```bash
rtk npm run test:run -- src/components/home/GoalPulse.test.tsx src/components/home/RecentNotesCard.test.tsx src/components/home/IntentionLine.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/calendar/CalendarEventList.test.tsx src/components/reminders/ReminderIndicator.test.tsx
```

Expected: FAIL because these components currently render default assertive `Retry` notices and the focus component has one undifferentiated error status.

- [ ] **Step 3: Update each Home `LoadErrorNotice` call site**

Use these exact prop combinations. Do not change `LoadErrorNotice` call sites outside the files named in this task.

```tsx
// GoalPulse.tsx
<LoadErrorNotice
  message={error}
  onRetry={() => void load()}
  retryLabel="Retry goals"
  announce="polite"
/>

// RecentNotesCard.tsx
<LoadErrorNotice
  message={error}
  onRetry={() => void load()}
  retryLabel="Retry notes"
  announce="polite"
/>

// DailyCheckInCard.tsx
<LoadErrorNotice
  message={loadError}
  onRetry={() => void load()}
  retryLabel="Retry daily check-in"
  announce="polite"
/>

// CalendarEventList.tsx
<LoadErrorNotice
  message={error}
  onRetry={() => void load()}
  retryLabel="Retry schedule"
  announce="polite"
/>

// ReminderIndicator.tsx
<LoadErrorNotice
  message={error}
  onRetry={() => void load(true)}
  retryLabel="Retry reminders"
  announce="polite"
/>
```

- [ ] **Step 4: Split focus-load and focus-save error states**

In `src/components/home/IntentionLine.tsx`, replace the status union and error assignments with these exact values:

```tsx
type SaveStatus = "idle" | "saving" | "saved" | "load-error" | "save-error";

// In the initial load catch block:
setStatus("load-error");
setMessage("Couldn't load focus.");

// In the save catch block:
setStatus("save-error");
setMessage("Couldn't save focus.");
```

Replace the status paragraph with:

```tsx
<p
  aria-live={status === "save-error" ? "assertive" : "polite"}
  role={status === "save-error" ? "alert" : "status"}
  className="mt-1 min-h-4 text-xs text-text-tertiary"
>
  {message}
</p>
```

The initial read failure is passive and must be polite. The save failure follows a direct user action and remains assertive.

- [ ] **Step 5: Run the support tests to verify they pass**

Run the command from Step 2.

Expected: PASS. The retry action in each Home module has distinct text; passive read failures use `status`; focus save failure still uses `alert`.

- [ ] **Step 6: Commit the Home status semantics change**

```bash
git add src/components/home/IntentionLine.tsx src/components/home/IntentionLine.test.tsx src/components/home/GoalPulse.tsx src/components/home/GoalPulse.test.tsx src/components/home/RecentNotesCard.tsx src/components/home/RecentNotesCard.test.tsx src/components/goals/DailyCheckInCard.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/calendar/CalendarEventList.tsx src/components/calendar/CalendarEventList.test.tsx src/components/reminders/ReminderIndicator.tsx src/components/reminders/ReminderIndicator.test.tsx
git commit -m "fix: clarify Home load recovery"
```

---

### Task 3: Preserve the task workflow during task-list failures

**Files:**
- Modify: `src/views/HomeView.tsx:147-357`
- Modify: `src/views/HomeView.test.tsx`

**Consumes:** Task 1's shared notice API.

**Produces:** A task read failure shows an inline polite status and `Retry tasks`, but the task-surface header, timeline controls, and QuickTaskInput remain available. The body does not misleadingly claim the day is clear while data is unavailable.

- [ ] **Step 1: Add a failing continuity test**

Add this test to the existing `describe("HomeView")` block:

```tsx
it("keeps task capture and timeline controls available after an initial task read failure", async () => {
  vi.mocked(tasksRepo.getTodaysTasks).mockRejectedValue(new Error("read failed"));
  vi.mocked(tasksRepo.getOverdueTasks).mockRejectedValue(new Error("read failed"));
  vi.mocked(tasksRepo.getTomorrowsTasks).mockRejectedValue(new Error("read failed"));

  renderHome();

  expect(await screen.findByRole("status")).toHaveTextContent(
    "Couldn't load today's tasks.",
  );
  expect(screen.getByRole("button", { name: "Retry tasks" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Today" })).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Tomorrow" })).toBeInTheDocument();
  expect(screen.getByText("Quick task input")).toBeInTheDocument();
  expect(screen.queryByText("A clear day")).not.toBeInTheDocument();
});
```

If the current QuickTaskInput test mock does not render `Quick task input`, update only that mock to render `<div>Quick task input</div>` while retaining its existing simulated-create control.

- [ ] **Step 2: Run the failing Home test**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx
```

Expected: FAIL because the current `tasksError && totalTaskCount === 0` branch replaces the whole task surface.

- [ ] **Step 3: Replace the full-surface failure branch with an inline failure branch**

In `HomeView.tsx`, remove this conditional branch entirely:

```tsx
) : tasksError && totalTaskCount === 0 ? (
  <Card variant="elevated">
    <LoadErrorNotice
      message={tasksError}
      onRetry={() => void loadTasks(true)}
    />
  </Card>
) : (
```

The normal task `<Card>` must render whenever `tasksLoading` is false, including when `tasksError` is set.

Inside that Card, replace the existing `tasksError` block with:

```tsx
{tasksError && (
  <LoadErrorNotice
    message={tasksError}
    onRetry={() => void loadTasks(true)}
    retryLabel="Retry tasks"
    announce="polite"
  />
)}
```

Then prevent the normal empty state from appearing when task data is unavailable. Replace the current final `else` that renders `EmptyState` with:

```tsx
) : tasksError ? null : (
  <EmptyState
    icon={CheckSquare}
    title={activeTab === "today" ? "A clear day" : "Tomorrow is clear"}
    description={
      activeTab === "today"
        ? "No tasks scheduled for today. Add one below or leave the space open."
        : "No tasks scheduled for tomorrow yet. Add one below to get a head start."
    }
  />
)}
```

Leave the existing QuickTaskInput block after this content unchanged. It must render even when `tasksError` is present.

- [ ] **Step 4: Verify the failed read, retry, and quick-capture paths**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx
```

Expected: PASS. Existing tests for independent modules, successful retry, optimistic completion, and quick-add continue to pass.

- [ ] **Step 5: Commit the resilient task surface**

```bash
git add src/views/HomeView.tsx src/views/HomeView.test.tsx
git commit -m "fix: retain Home task capture on read failure"
```

---

### Task 4: Complete the Home document and tab semantics

**Files:**
- Modify: `src/views/HomeView.tsx:147-357`
- Modify: `src/views/HomeView.test.tsx`
- Modify: `src/components/layout/Sidebar.tsx:77-87`
- Modify: `src/components/layout/Sidebar.test.tsx`

**Consumes:** The resilient task Card from Task 3.

**Produces:** The page greeting is the document `h1`; the sidebar wordmark is branding, not a competing page heading; the task range selector is a complete two-tab interface with keyboard navigation and a labeled panel.

- [ ] **Step 1: Add failing heading and tab tests**

Add these tests to `HomeView.test.tsx`:

```tsx
it("uses the greeting as Home's page heading", async () => {
  renderHome();
  expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
    /Good (morning|afternoon|evening|night)/,
  );
});

it("connects Today and Tomorrow tabs to a labelled task panel and supports arrow keys", async () => {
  renderHome();
  const today = await screen.findByRole("tab", { name: "Today" });
  const tomorrow = screen.getByRole("tab", { name: "Tomorrow" });
  const panel = screen.getByRole("tabpanel");

  expect(today).toHaveAttribute("aria-controls", panel.id);
  expect(panel).toHaveAttribute("aria-labelledby", today.id);
  expect(today).toHaveAttribute("tabindex", "0");
  expect(tomorrow).toHaveAttribute("tabindex", "-1");

  fireEvent.keyDown(today, { key: "ArrowRight" });
  await waitFor(() => expect(tomorrow).toHaveAttribute("aria-selected", "true"));
  expect(tomorrow).toHaveAttribute("tabindex", "0");
  expect(panel).toHaveAttribute("aria-labelledby", tomorrow.id);

  fireEvent.keyDown(tomorrow, { key: "ArrowLeft" });
  await waitFor(() => expect(today).toHaveAttribute("aria-selected", "true"));
});

it("uses plain overdue copy without an em dash", async () => {
  vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([overdueTask]);
  renderHome();
  expect(await screen.findByText("Overdue. Start here.")).toBeInTheDocument();
});
```

In `Sidebar.test.tsx`, add a render-level assertion appropriate to that file's current helper:

```tsx
expect(screen.queryByRole("heading", { level: 1, name: "Aria" })).not.toBeInTheDocument();
expect(screen.getByText("Aria")).toBeInTheDocument();
```

- [ ] **Step 2: Run the heading and tab tests to verify they fail**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx src/components/layout/Sidebar.test.tsx
```

Expected: FAIL because the greeting is `h2`, the sidebar owns `h1`, and tabs lack IDs, `aria-controls`, panel linkage, roving tab stops, and arrow handling.

- [ ] **Step 3: Make the greeting the Home `h1` and remove the sidebar document heading**

In `HomeView.tsx`, change only this element:

```tsx
<h1 className="mt-1 font-serif text-4xl text-text">
  {getGreeting(now)}
</h1>
```

In `Sidebar.tsx`, replace the current `<h1>` wrapper with a non-heading brand wrapper while retaining the same collapsed/expanded accessibility text:

```tsx
<div className="font-serif text-2xl text-text" aria-label="Aria">
  {expanded ? <span>Aria</span> : <span aria-hidden="true">A</span>}
  {!expanded && <span className="sr-only">Aria</span>}
</div>
```

Do not alter the navigation labels or active-route behavior.

- [ ] **Step 4: Add the complete tab contract**

Add these constants and handler inside `HomeView`, before `return`:

```tsx
const taskPanelId = "home-task-panel";
const taskTabId = (tab: "today" | "tomorrow") => `home-task-tab-${tab}`;

const selectTaskTab = (tab: "today" | "tomorrow") => {
  setActiveTab(tab);
  window.requestAnimationFrame(() => {
    document.getElementById(taskTabId(tab))?.focus();
  });
};

const handleTaskTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  selectTaskTab(activeTab === "today" ? "tomorrow" : "today");
};
```

If the file does not already import the `React` namespace, replace the type with a type-only import at the first line:

```tsx
import { type KeyboardEvent, useCallback, useEffect, useState } from "react";
```

Then use `KeyboardEvent<HTMLButtonElement>` in the handler instead of `React.KeyboardEvent<HTMLButtonElement>`.

Update both tab buttons to use this exact pattern, changing only the `tab` literal and visible label:

```tsx
<button
  id={taskTabId("today")}
  type="button"
  role="tab"
  aria-selected={activeTab === "today"}
  aria-controls={taskPanelId}
  tabIndex={activeTab === "today" ? 0 : -1}
  onClick={() => selectTaskTab("today")}
  onKeyDown={handleTaskTabKeyDown}
  className={/* preserve the existing conditional class string */}
>
  Today
</button>
```

Wrap the dynamic task content currently held by the keyed `<div>` at lines 252-339 in this panel element:

```tsx
<div
  id={taskPanelId}
  role="tabpanel"
  aria-labelledby={taskTabId(activeTab)}
  key={activeTab}
  className={updateFade}
>
  {/* preserve the existing task content, including the Task 3 error guard */}
</div>
```

Finally replace the visible overdue label string with:

```tsx
"Overdue. Start here."
```

- [ ] **Step 5: Run Home and sidebar tests to verify they pass**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx src/components/layout/Sidebar.test.tsx
```

Expected: PASS. Today and Tomorrow receive one tab stop at a time, arrow keys change the selected tab, the panel relationship follows the selected tab, and no `h1` belongs to the sidebar.

- [ ] **Step 6: Run the focused resilience suite and design guardrails**

Run:

```bash
rtk npm run test:run -- src/views/HomeView.test.tsx src/components/home src/components/goals/DailyCheckInCard.test.tsx src/components/calendar/CalendarEventList.test.tsx src/components/reminders/ReminderIndicator.test.tsx src/components/ui/LoadErrorNotice.test.tsx src/components/layout/Sidebar.test.tsx
rtk npm run source:lint
rtk npm run check:design
```

Expected: all tests and checks PASS. Any React `act(...)` warnings must be fixed in the affected test before proceeding; do not treat warnings as a successful completion.

- [ ] **Step 7: Commit the completed Home recovery and accessibility slice**

```bash
git add src/views/HomeView.tsx src/views/HomeView.test.tsx src/components/layout/Sidebar.tsx src/components/layout/Sidebar.test.tsx
git commit -m "feat: harden Home recovery and tab semantics"
```

## Final manual verification

- Start the native app with `rtk npm run tauri dev`.
- Force or simulate each Home module's initial read failure using the existing test mocks or a temporary local database fault. Do not commit any fault injection.
- Confirm that Home never shows several visually identical `Retry` buttons.
- Confirm that the task read-failure state still exposes Today, Tomorrow, and Add task.
- Use Tab, Arrow Right, and Arrow Left on the task range selector. Confirm the active tab receives focus and its panel changes.
- Use a screen reader or the browser accessibility tree. Confirm exactly one page-level `h1` contains the greeting and the Aria brand is not a second page heading.
- Confirm the visible overdue copy is `Overdue. Start here.`.
