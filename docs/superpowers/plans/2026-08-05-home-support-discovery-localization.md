# Home Support Discovery and Localization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make empty Goals and Notes states discoverable from Home while ensuring Home's date and time labels use the user's runtime locale consistently.

**Architecture:** Keep Home's existing view-state router in `App.tsx`. Replace the current `onEmpty` support-rail collapse contract with explicit navigation callbacks, so the rail offers compact entry actions instead of silently disappearing. Keep locale handling simple: use the existing `Intl` calls but pass `undefined` as the locale everywhere in the Home flow, matching Calendar's current runtime-locale behavior.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, `Intl`, Tailwind v4, existing UI primitives.

## Global Constraints

- This plan assumes Plan 1 is already merged or present in the worktree. Do not overwrite its Home recovery, heading, tab, or retry changes.
- Do not add packages, a global i18n framework, route changes, persistent settings, or new storage schema.
- Preserve existing `NavigationIntent` behavior for opening specific notes and goals.
- Empty-state actions must navigate to existing Home destinations. Do not create a note, goal, habit, or any persistent record automatically.
- Use `Button` with `variant="ghost"` for the compact entry actions. Do not add raised cards inside the support rail.
- Preserve `RecentNotesCard`'s existing persisted hidden preference: when `metaRepo.getMeta("home-show-recent-notes")` resolves to `"false"`, the component must still render nothing and must not load notes.
- Use `undefined`, not a hard-coded locale such as `"en-US"`, in Home-adjacent `Intl` formatters.
- Do not use an em dash or en dash in visible copy.
- Stage only the task's listed files. Never use `git add .`.

---

## File map

| File | Responsibility after this plan |
|---|---|
| `src/App.tsx` | Provides Home callbacks that switch to the existing Goals and Notes views. |
| `src/views/HomeView.tsx` | Always renders the desktop support rail and passes its explicit navigation callbacks to support modules. |
| `src/views/HomeView.test.tsx` | Verifies Home passes and executes support entry actions. |
| `src/components/home/GoalPulse.tsx` | Renders existing goals or a compact `Open Goals` entry action. It no longer reports emptiness upward. |
| `src/components/home/GoalPulse.test.tsx` | Covers loading, populated, error, and empty-entry behavior. |
| `src/components/home/RecentNotesCard.tsx` | Renders existing notes, nothing for an explicitly hidden module, or a compact `Open Notes` entry action for an empty visible module. It no longer reports emptiness upward. |
| `src/components/home/RecentNotesCard.test.tsx` | Covers hidden, populated, error, and empty-entry behavior. |
| `src/lib/utils.ts` | Formats the Home greeting date using the runtime locale. |
| `src/components/home/RecentNotesCard.tsx` | Formats the note update date using the runtime locale. |
| `src/components/reminders/ReminderIndicator.tsx` | Formats reminder time and fallback date with the runtime locale. |
| `src/lib/utils.test.ts` | Pins the `formatDate` locale contract without depending on a machine's configured locale. |

## Interfaces

```ts
// src/views/HomeView.tsx
export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
  onOpenTask: (taskId: number) => void;
  onOpenTasks: () => void;
  onOpenGoal: (goalId: number) => void;
  onOpenGoals: () => void;
  onOpenNotes: () => void;
}

// src/components/home/GoalPulse.tsx
interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
  onOpenGoals: () => void;
}

// src/components/home/RecentNotesCard.tsx
interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
  onOpenNotes: () => void;
}
```

---

### Task 1: Replace silent support-rail collapse with explicit entry actions

**Files:**
- Modify: `src/App.tsx:129-137`
- Modify: `src/views/HomeView.tsx:25-30, 47-49, 158-161, 371-385`
- Modify: `src/views/HomeView.test.tsx`
- Modify: `src/components/home/GoalPulse.tsx`
- Modify: `src/components/home/GoalPulse.test.tsx`
- Modify: `src/components/home/RecentNotesCard.tsx`
- Modify: `src/components/home/RecentNotesCard.test.tsx`

**Consumes:** Existing active view IDs `goals` and `notes`, plus existing `Button`, `Card`, and `CardTitle` primitives.

**Produces:** The support rail stays present on desktop. An empty goal list shows `Open Goals`; an empty visible notes list shows `Open Notes`; an intentionally hidden notes module still renders nothing.

- [ ] **Step 1: Add failing GoalPulse empty-entry tests**

In `src/components/home/GoalPulse.test.tsx`, replace any test that expects an empty result to call `onEmpty`. Add this test instead:

```tsx
it("offers the Goals workspace when no goals exist", async () => {
  const onOpenGoals = vi.fn();
  vi.mocked(bigGoalsRepo.getAllBigGoals).mockResolvedValue([]);

  render(<GoalPulse onOpenGoals={onOpenGoals} />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Open Goals" }),
  );
  expect(onOpenGoals).toHaveBeenCalledOnce();
});
```

Update every other GoalPulse render in this file to pass `onOpenGoals={vi.fn()}`. This prop is required after this task.

- [ ] **Step 2: Add failing RecentNotesCard empty-entry tests**

In `src/components/home/RecentNotesCard.test.tsx`, preserve the existing hidden-preference test. Add this separate test for a visible empty list:

```tsx
it("offers the Notes workspace when the visible list is empty", async () => {
  const onOpenNotes = vi.fn();
  vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
  vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([]);

  render(
    <RecentNotesCard onOpenNote={vi.fn()} onOpenNotes={onOpenNotes} />,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Open Notes" }),
  );
  expect(onOpenNotes).toHaveBeenCalledOnce();
});
```

Update every other non-hidden `RecentNotesCard` render in this file to pass `onOpenNotes={vi.fn()}`.

- [ ] **Step 3: Add failing Home navigation tests**

Extend the `renderHome` helper's override type in `src/views/HomeView.test.tsx` with these callback types:

```tsx
onOpenGoals: () => void;
onOpenNotes: () => void;
```

Give both defaults `vi.fn()`. Update the two mocked support components so they accept the new callbacks and expose test buttons:

```tsx
// GoalPulse mock
GoalPulse: ({
  onOpenGoal,
  onOpenGoals,
}: {
  onOpenGoal?: (id: number) => void;
  onOpenGoals: () => void;
}) => (
  <>
    <button type="button" onClick={() => onOpenGoal?.(4)}>
      Open mocked goal
    </button>
    <button type="button" onClick={onOpenGoals}>
      Open Goals
    </button>
  </>
),

// RecentNotesCard mock
RecentNotesCard: ({
  onOpenNote,
  onOpenNotes,
}: {
  onOpenNote: (id: number) => void;
  onOpenNotes: () => void;
}) => (
  <>
    <button type="button" onClick={() => onOpenNote(9)}>
      Open mocked note
    </button>
    <button type="button" onClick={onOpenNotes}>
      Open Notes
    </button>
  </>
),
```

Add this test:

```tsx
it("opens support workspaces from Home", async () => {
  const onOpenGoals = vi.fn();
  const onOpenNotes = vi.fn();
  renderHome({ onOpenGoals, onOpenNotes });

  await screen.findByRole("button", { name: "Open Goals" });
  fireEvent.click(screen.getByRole("button", { name: "Open Goals" }));
  fireEvent.click(screen.getByRole("button", { name: "Open Notes" }));

  expect(onOpenGoals).toHaveBeenCalledOnce();
  expect(onOpenNotes).toHaveBeenCalledOnce();
});
```

- [ ] **Step 4: Run the support and Home tests to verify they fail**

Run:

```bash
rtk npm run test:run -- src/components/home/GoalPulse.test.tsx src/components/home/RecentNotesCard.test.tsx src/views/HomeView.test.tsx
```

Expected: FAIL because the new callbacks are not declared or passed and the empty components return `null`.

- [ ] **Step 5: Implement the new support component contracts**

In `GoalPulse.tsx`:

1. Import `Button` from `../ui/Button`.
2. Replace the props interface with:

```tsx
interface GoalPulseProps {
  onOpenGoal?: (goalId: number) => void;
  onOpenGoals: () => void;
}
```

3. Remove the `onEmpty` prop, its effect, and its dependency-suppression comment.
4. Replace `if (goals.length === 0) return null;` with:

```tsx
if (goals.length === 0) {
  return (
    <Card variant="plain">
      <CardTitle>Goals</CardTitle>
      <p className="mb-2 text-sm text-text-secondary">
        Set a direction for the work that matters beyond today.
      </p>
      <Button type="button" variant="ghost" onClick={onOpenGoals}>
        Open Goals
      </Button>
    </Card>
  );
}
```

In `RecentNotesCard.tsx`:

1. Import `Button` from `../ui/Button`.
2. Replace the props interface with:

```tsx
interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
  onOpenNotes: () => void;
}
```

3. Remove the `onEmpty` prop, its effect, and its dependency-suppression comment.
4. Keep `if (!visible) return null;` exactly as it is.
5. Replace `if (notes.length === 0) return null;` with:

```tsx
if (notes.length === 0) {
  return (
    <Card variant="plain">
      <CardTitle>Recent Notes</CardTitle>
      <p className="mb-2 text-sm text-text-secondary">
        Keep a thought, decision, or reference close at hand.
      </p>
      <Button type="button" variant="ghost" onClick={onOpenNotes}>
        Open Notes
      </Button>
    </Card>
  );
}
```

- [ ] **Step 6: Wire Home's existing router to the new support callbacks**

In `App.tsx`, change only the HomeView call to:

```tsx
<HomeView
  onOpenNote={onOpenNote}
  onOpenTask={onOpenTask}
  onOpenTasks={() => setActiveView("tasks")}
  onOpenGoal={onOpenGoal}
  onOpenGoals={() => setActiveView("goals")}
  onOpenNotes={() => setActiveView("notes")}
/>
```

In `HomeView.tsx`:

1. Add `onOpenGoals` and `onOpenNotes` to `HomeViewProps` and the destructured parameter.
2. Remove `goalPulseEmpty`, `recentNotesEmpty`, and `hasSecondaryContent` state.
3. Replace the grid class string with the stable desktop layout:

```tsx
className="grid grid-cols-1 gap-8 desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]"
```

4. Always render the existing `<aside>`.
5. Replace the support component calls with:

```tsx
<GoalPulse onOpenGoal={onOpenGoal} onOpenGoals={onOpenGoals} />
<RecentNotesCard onOpenNote={onOpenNote} onOpenNotes={onOpenNotes} />
```

- [ ] **Step 7: Run the support and Home tests to verify they pass**

Run the command from Step 4.

Expected: PASS. The support rail does not vanish merely because both lists are empty. The explicit hidden-notes preference still produces no Notes block and no note repository call.

- [ ] **Step 8: Commit the support-discovery slice**

```bash
git add src/App.tsx src/views/HomeView.tsx src/views/HomeView.test.tsx src/components/home/GoalPulse.tsx src/components/home/GoalPulse.test.tsx src/components/home/RecentNotesCard.tsx src/components/home/RecentNotesCard.test.tsx
git commit -m "feat: make empty Home support modules discoverable"
```

---

### Task 2: Use runtime locale formatting across Home

**Files:**
- Modify: `src/lib/utils.ts:5-10`
- Create: `src/lib/utils.test.ts`
- Modify: `src/components/home/RecentNotesCard.tsx:22-26`
- Modify: `src/components/home/RecentNotesCard.test.tsx`
- Modify: `src/components/reminders/ReminderIndicator.tsx:20-34`
- Modify: `src/components/reminders/ReminderIndicator.test.tsx`

**Consumes:** The browser and Tauri runtime locale through `Intl` APIs. Calendar already uses `undefined` and requires no code change.

**Produces:** Home header dates, recent-note update dates, reminder times, and reminder fallback dates all use the same runtime locale policy.

- [ ] **Step 1: Add failing locale-source tests**

Create `src/lib/utils.test.ts`:

```tsx
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDate } from "./utils";

const utilsSource = readFileSync(resolve(process.cwd(), "src/lib/utils.ts"), "utf8");

describe("formatDate", () => {
  it("formats a date with the runtime locale", () => {
    const formatted = formatDate(new Date("2026-07-17T12:00:00"));
    expect(formatted).not.toBe("");
    expect(utilsSource).toContain("new Intl.DateTimeFormat(undefined");
    expect(utilsSource).not.toContain('new Intl.DateTimeFormat("en-US"');
  });
});
```

At the top of `RecentNotesCard.test.tsx`, read the source as the project does in `ThemeStep.test.tsx`:

```tsx
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const recentNotesSource = readFileSync(
  resolve(process.cwd(), "src/components/home/RecentNotesCard.tsx"),
  "utf8",
);
```

Add this assertion in a new test:

```tsx
expect(recentNotesSource).not.toContain('toLocaleDateString("en-US"');
expect(recentNotesSource).toContain("toLocaleDateString(undefined");
```

Do the same in `ReminderIndicator.test.tsx` with `reminderIndicatorSource`, asserting that the source contains both `toLocaleTimeString(undefined` and `toLocaleDateString(undefined`, and does not contain `"en-US"`.

- [ ] **Step 2: Run the locale tests to verify they fail**

Run:

```bash
rtk npm run test:run -- src/lib/utils.test.ts src/components/home/RecentNotesCard.test.tsx src/components/reminders/ReminderIndicator.test.tsx
```

Expected: FAIL because the current source hard-codes `"en-US"` in all three Home paths.

- [ ] **Step 3: Replace the hard-coded locale values only in the Home flow**

Make these literal replacements:

```tsx
// src/lib/utils.ts
new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
}).format(date);

// src/components/home/RecentNotesCard.tsx
new Date(value).toLocaleDateString(undefined, {
  month: "short",
  day: "numeric",
});

// src/components/reminders/ReminderIndicator.tsx
// The existing formatTime function has two en-US formatter calls: one in the
// "today" branch (time only) and one in the fallback branch (month, day, hour,
// minute). Replace only the locale argument in both. The full function becomes:
function formatTime(iso: string): string {
  const date = new Date(iso);
  if (formatLocalDateKey(date) === formatLocalDateKey()) {
    return `Today ${date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
```

Do not alter date keys, the `formatLocalDateKey` comparison, timezone calculations, or Calendar formatting logic.

- [ ] **Step 4: Run localization, Home, lint, and build checks**

Run:

```bash
rtk npm run test:run -- src/lib/utils.test.ts src/components/home/RecentNotesCard.test.tsx src/components/reminders/ReminderIndicator.test.tsx src/views/HomeView.test.tsx
rtk npm run source:lint
rtk npm run build
```

Expected: PASS. Existing English test output may still be `Updated Jul 16` on an English test runtime; the source tests prove the implementation does not force that locale.

- [ ] **Step 5: Commit the locale slice**

```bash
git add src/lib/utils.ts src/lib/utils.test.ts src/components/home/RecentNotesCard.tsx src/components/home/RecentNotesCard.test.tsx src/components/reminders/ReminderIndicator.tsx src/components/reminders/ReminderIndicator.test.tsx
git commit -m "fix: localize Home date and time labels"
```

## Final manual verification

- Launch `rtk npm run tauri dev`.
- With no goals, verify the right rail shows `Goals` and `Open Goals`; clicking it opens the existing Goals view.
- With a visible empty notes list, verify the rail shows `Recent Notes` and `Open Notes`; clicking it opens the existing Notes view.
- Set `home-recent-notes-visible` to `false` through the existing product control or test setup. Verify that no Notes entry block is rendered and notes are not loaded.
- Verify the support rail remains a narrow, calm aid rather than a stack of elevated cards.
- In an environment whose OS locale differs from English, verify Home header dates, note update dates, and reminder times use that locale's order and conventions.
