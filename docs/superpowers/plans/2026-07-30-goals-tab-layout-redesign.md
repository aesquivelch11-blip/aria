# Goals Tab Layout Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rework the Goals tab so the Brooks/Bloom planning method reads as direction -> goal -> milestone -> daily system while keeping planning, administration, and reviews distinct.

**Architecture:** Keep the existing SQLite repositories and component boundaries. Reorder the `GoalsView` workspace, add a small local-storage preference for the selected mission, add a compact density option to the existing `InteractiveCard`, and adjust goal-summary copy. No new domain fields, metrics, dependencies, or navigation system are required.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v4, Vitest, Testing Library, Lucide React, existing Aria design tokens.

---

## Preconditions

- Work only in the existing workspace. The worktree contains unrelated user changes; do not revert, stage, or modify them.
- Read `DESIGN.md` before editing UI. Preserve the existing Bricolage Grotesque / Crimson Pro typography, sage accent, `desk:` breakpoint, and motion vocabulary.
- Do not rename database tables, repository functions, internal `checkpoint` identifiers, search keys, or backup fields.
- Do not commit unless the user explicitly requests a commit.

## Files

### Modify

- `src/views/GoalsView.tsx` - selected-mission persistence, responsive review placement, context/goal heading hierarchy, and action placement.
- `src/views/GoalsView.test.tsx` - persistence, placement, action hierarchy, and one-expanded-plan regression coverage.
- `src/components/ui/InteractiveCard.tsx` - add a compact density recipe while preserving the current default recipe.
- `src/components/ui/InteractiveCard.test.tsx` - test the compact recipe and preserve default behavior coverage.
- `src/components/goals/MissionCard.tsx` - render a compact direction row using `InteractiveCard`.
- `src/components/goals/MissionCard.test.tsx` - update the surface contract and assert the compact row content.
- `src/components/goals/BigGoalCard.tsx` - expose `Next milestone` and `Open plan` / `Close plan` labels.
- `src/components/goals/BigGoalCard.test.tsx` - update disclosure and summary-label assertions.

### Do not modify

- `src/db/repositories/*` - the layout consumes the existing repository contracts.
- `src/components/goals/rituals/*` - `RitualLauncher` moves as a unit; its ritual behavior stays unchanged.
- `src/index.css` - use existing tokens and utilities; do not add a new visual system.

---

## Task 1: Persist the Selected Mission

**Files:**

- Modify: `src/views/GoalsView.tsx`
- Test: `src/views/GoalsView.test.tsx`

### Step 1: Add failing persistence tests

Add `afterEach` to the Vitest import and remove only the feature key after every
GoalsView test so one test's selected mission cannot affect another:

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  localStorage.removeItem("aria-goals-selected-mission-id");
});
```

Add this fixture and test to `src/views/GoalsView.test.tsx`:

```tsx
it("restores the last valid selected mission", async () => {
  vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
    {
      id: 1,
      title: "Health",
      description: "Protect energy",
      category: "Health",
      created_at: "2026-07-14T08:00:00Z",
      goal_count: 0,
    },
    {
      id: 2,
      title: "Craft",
      description: "Practice deliberate work",
      category: "Professional",
      created_at: "2026-07-14T08:00:01Z",
      goal_count: 1,
    },
  ]);
  localStorage.setItem("aria-goals-selected-mission-id", "2");

  render(<GoalsView />);

  expect(
    await screen.findByRole("heading", { name: "Craft" }),
  ).toBeInTheDocument();
  expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledWith(2);
});

it("falls back to the first mission when the stored mission no longer exists", async () => {
  localStorage.setItem("aria-goals-selected-mission-id", "404");

  render(<GoalsView />);

  expect(
    await screen.findByRole("heading", { name: "Health" }),
  ).toBeInTheDocument();
  expect(bigGoalsRepo.getGoalScreenRows).toHaveBeenCalledWith(1);
});
```

The tests must fail because `GoalsView` currently always chooses the first mission on initial load.

### Step 2: Run the focused tests and confirm failure

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected result: the two new tests fail because the stored mission ID is ignored.

### Step 3: Read and apply the stored mission during mission loading

Add this constant near the `GoalsView` type declarations:

```ts
const SELECTED_MISSION_STORAGE_KEY = "aria-goals-selected-mission-id";
```

Inside `loadMissions`, immediately after `nextMissions` is fetched, read the stored ID and resolve it against the fresh mission list:

```ts
const storedMissionId = Number.parseInt(
  localStorage.getItem(SELECTED_MISSION_STORAGE_KEY) ?? "",
  10,
);
const storedMission = Number.isInteger(storedMissionId)
  ? (nextMissions.find((mission) => mission.id === storedMissionId) ?? null)
  : null;
```

Keep the existing preferred-ID and current-selection behavior, but return the candidates in this order:

```ts
return preferred ?? preserved ?? storedMission ?? nextMissions[0] ?? null;
```

Add an effect after the existing status-message effect:

```ts
useEffect(() => {
  if (selectedMission) {
    localStorage.setItem(
      SELECTED_MISSION_STORAGE_KEY,
      String(selectedMission.id),
    );
  }
}, [selectedMission]);
```

Do not store a missing mission ID. The current `loadMissions(createdMissionId)` call already selects a newly created mission; the new effect persists that selection without changing the repository flow.

### Step 4: Run the focused tests and confirm they pass

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected result: all `GoalsView.test.tsx` tests pass, including valid restoration and stale-ID fallback.

---

## Task 2: Reorder Reviews and Clarify the Workspace Path

**Files:**

- Modify: `src/views/GoalsView.tsx`
- Test: `src/views/GoalsView.test.tsx`

### Step 1: Make the review mock and layout assertions explicit

Replace the current `RitualLauncher` test mock with a labeled region:

```tsx
vi.mock("../components/goals/rituals/RitualLauncher", () => ({
  RitualLauncher: () => (
    <section aria-label="Goal reviews">Reviews</section>
  ),
}));
```

Add `within` to the existing Testing Library import, then add this test:

```tsx
it("keeps the workspace before Reviews in DOM order for narrow screens", async () => {
  render(<GoalsView />);

  const missionSelector = await screen.findByRole("group", {
    name: "Mission selector",
  });
  const reviews = await screen.findByRole("region", {
    name: "Goal reviews",
  });

  expect(
    missionSelector.compareDocumentPosition(reviews) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(reviews.parentElement).toHaveClass("order-2", "desk:order-1");
});

it("labels the selected workspace action as Add goal", async () => {
  render(<GoalsView />);

  expect(
    await screen.findByRole("heading", {
      name: "Goals in this direction",
    }),
  ).toBeInTheDocument();
  const heading = screen.getByRole("heading", {
    name: "Goals in this direction",
  });
  expect(
    within(heading.parentElement as HTMLElement).getByRole("button", {
      name: "Add goal",
    }),
  ).toBeInTheDocument();
});
```

The first test proves DOM order, which is the source order for the mobile reading path. The responsive CSS order added in the next step places Reviews after the workspace below `desk:`.

### Step 2: Run the focused tests and confirm failure

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected result: the review-order test fails because the current review region has no responsive order class, and the new heading/action assertions fail because the current UI uses `New Goal` and has no `Goals in this direction` heading.

### Step 3: Move the review launcher into the responsive page structure

Remove the bottom block currently containing the review launcher. Wrap the mission workspace and review launcher in one flex column after the status message and before the dialog components. Keep the mission workspace first in DOM order so narrow-screen focus and reading order remain correct:

```tsx
<div
  data-testid="goals-workspace"
  className="order-1 flex flex-col gap-6 desk:order-2 desk:flex-row desk:items-start desk:gap-8"
>
```

Place the existing `missions.length > 0` mission-selector and
selected-workspace JSX inside that wrapper without changing its loading, error,
or request-sequencing logic. Close the wrapper before rendering this review
region:

```tsx
<div className="order-2 border-t border-border pt-5 desk:order-1 desk:border-b desk:border-t-0 desk:pb-5 desk:pt-0">
  <RitualLauncher />
</div>
```

The workspace wrapper must be the first child in the parent flex column. The
`order-*` classes make Reviews precede the workspace visually on desktop and
follow it visually on narrow screens while the DOM remains workspace-first.

### Step 4: Split mission context from the goal action

Inside the selected mission section, replace the current header action group with a context-only header:

```tsx
<div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
  <div className="min-w-0 max-w-2xl">
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary">
      <Compass aria-hidden="true" size={14} strokeWidth={1.5} className="text-accent" />
      {selectedMission.category}
    </span>
    <h3
      id="selected-mission-title"
      className="mt-1 break-words text-balance text-xl font-semibold tracking-tight text-text"
    >
      {selectedMission.title}
    </h3>
    {selectedMission.description && (
      <p className="mt-1 max-w-prose break-words text-pretty text-sm text-text-secondary">
        {selectedMission.description}
      </p>
    )}
  </div>
  <IconButton
    label={`Edit mission: ${selectedMission.title}`}
    onClick={() => {
      setEditingMission(selectedMission);
      setShowMissionForm(true);
    }}
    icon={<Pencil aria-hidden="true" size={16} strokeWidth={1.5} />}
  />
</div>
```

Immediately after the mission edit form, add the goal section heading and primary contextual action:

```tsx
<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
  <h4
    id={`mission-goals-${selectedMission.id}`}
    className="text-lg font-semibold text-text"
  >
    Goals in this direction
  </h4>
  <Button
    className="w-full sm:w-auto"
    onClick={() => {
      setEditingGoal(null);
      setShowGoalForm(true);
    }}
  >
    <Plus aria-hidden="true" size={14} strokeWidth={1.5} /> Add goal
  </Button>
</div>
```

Keep the goal form immediately below this heading, followed by goal loading/error states and the goal list. Remove the old `New Goal` button from the mission context header. Update the mission editing form placement only enough to keep it directly below the context block.

### Step 5: Update the empty-state action copy

Change the selected-mission empty state to:

```tsx
<EmptyState
  icon={Target}
  title="No goals yet"
  description="Choose one positive outcome that moves this direction forward."
  actionLabel="Add goal"
  onAction={() => {
    setEditingGoal(null);
    setShowGoalForm(true);
  }}
  className="py-8"
/>
```

Leave the no-missions empty state and its `New mission` action unchanged.

### Step 6: Update existing GoalsView copy assertions

Update every existing view-test occurrence of the old visible labels:

- `View plan` -> `Open plan`.
- `Hide plan` -> `Close plan`.
- `New Goal` -> `Add goal`.
- `No goals yet for this mission. Add one to get started.` ->
  `Choose one positive outcome that moves this direction forward.`.

Keep the existing newly-created-mission test and add this assertion after it
finds `Craft`:

```tsx
expect(localStorage.getItem("aria-goals-selected-mission-id")).toBe("2");
```

### Step 7: Run the focused tests and confirm they pass

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx
```

Expected result: all Goals view tests pass, including review placement, selected-context heading, Add goal action, updated empty-state copy, and the existing deep-link, loading, and delete contracts.

---

## Task 3: Add a Compact Mission-Row Recipe

**Files:**

- Modify: `src/components/ui/InteractiveCard.tsx`
- Test: `src/components/ui/InteractiveCard.test.tsx`
- Modify: `src/components/goals/MissionCard.tsx`
- Test: `src/components/goals/MissionCard.test.tsx`

### Step 1: Add a failing compact-density primitive test

Add this test to `src/components/ui/InteractiveCard.test.tsx`:

```tsx
it("supports a compact selected-surface recipe", () => {
  render(
    <InteractiveCard density="compact" selected>
      Mission
    </InteractiveCard>,
  );

  expect(screen.getByRole("button", { name: "Mission" })).toHaveClass(
    "min-h-11",
    "rounded-button",
    "px-3",
    "py-2.5",
    "border-accent-border-hover",
    "bg-accent-surface-subtle",
  );
});
```

Update `src/components/goals/MissionCard.test.tsx` so its surface test expects `min-h-11`, `rounded-button`, `px-3`, and `py-2.5` instead of `rounded-lg` and `p-card-comfortable`. Keep the `aria-pressed`, active-state, inactive-state, category, and decorative-icon assertions.

### Step 2: Run the focused tests and confirm failure

Run:

```bash
rtk npm run test:run -- src/components/ui/InteractiveCard.test.tsx src/components/goals/MissionCard.test.tsx
```

Expected result: TypeScript rejects the unknown `density` prop and the compact class assertions fail.

### Step 3: Add the minimal density option to InteractiveCard

Extend `InteractiveCardProps` and destructuring:

```tsx
interface InteractiveCardProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  density?: "comfortable" | "compact";
}

export const InteractiveCard = forwardRef<
  HTMLButtonElement,
  InteractiveCardProps
>(({ selected = false, density = "comfortable", className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      density === "compact"
        ? "pressable min-h-11 rounded-button border bg-surface px-3 py-2.5 text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]"
        : "pressable rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
      selected
        ? "border-accent-border-hover bg-accent-surface-subtle"
        : "border-border hover:border-accent-border-hover hover:bg-surface-elevated",
      className,
    )}
    {...props}
  />
));
```

The default branch must remain byte-for-byte equivalent in behavior to the current standard recipe. Do not change selected-state colors or interaction motion.

### Step 4: Render MissionCard as a compact direction row

Update the `InteractiveCard` call in `MissionCard.tsx`:

```tsx
<InteractiveCard
  density="compact"
  selected={isActive}
  aria-pressed={isActive}
  onClick={onClick}
>
```

Replace the current description and category-pill layout with the compact row content:

```tsx
<div className="flex min-w-0 items-center gap-2">
  <Compass
    aria-hidden="true"
    size={16}
    strokeWidth={1.5}
    style={{ color }}
    className="flex-shrink-0"
  />
  <h3 className="min-w-0 flex-1 break-words text-sm font-medium text-text">
    {mission.title}
  </h3>
</div>
<div className="mt-1 flex items-center gap-2 text-xs text-text-secondary">
  <span
    aria-hidden="true"
    className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
    style={{ backgroundColor: color }}
  />
  <span className="break-words">{mission.category}</span>
  <span className="ml-auto shrink-0 text-text-tertiary">
    {mission.goal_count ?? 0} {(mission.goal_count ?? 0) === 1 ? "goal" : "goals"}
  </span>
</div>
```

The mission description remains available in the selected-direction context; do not display it in every rail row.

### Step 5: Run the focused tests and confirm they pass

Run:

```bash
rtk npm run test:run -- src/components/ui/InteractiveCard.test.tsx src/components/goals/MissionCard.test.tsx
```

Expected result: all primitive and mission-row tests pass, and default `InteractiveCard` coverage still proves the comfortable recipe.

---

## Task 4: Clarify Goal Summary Actions

**Files:**

- Modify: `src/components/goals/BigGoalCard.tsx`
- Test: `src/components/goals/BigGoalCard.test.tsx`

### Step 1: Update the failing visible-contract assertions

Change the existing test expectations:

```tsx
const planButton = screen.getByRole("button", { name: "Open plan" });
expect(screen.getByText("Next milestone")).toBeInTheDocument();
expect(screen.getByRole("button", { name: "Close plan" })).toHaveAttribute(
  "aria-expanded",
  "true",
);
```

Update the button-order assertion to compare `Open plan` with the existing
`Edit goal: Be fit` button. The test must continue proving that opening the plan
does not invoke the edit callback.

In the expanded-description test, update `Hide plan` to `Close plan`. Update
the summary-label test from `Next move` to `Next milestone`.

### Step 2: Run the focused tests and confirm failure

Run:

```bash
rtk npm run test:run -- src/components/goals/BigGoalCard.test.tsx
```

Expected result: tests fail because the component currently says `View plan`, `Hide plan`, and `Next move`.

### Step 3: Change only the visible goal-summary labels

In `BigGoalCard.tsx`, make these exact replacements:

```tsx
<p className="text-xs font-medium text-accent">Next milestone</p>
```

```tsx
{expanded ? "Close plan" : "Open plan"}
```

Keep the existing `aria-expanded`, `aria-controls`, `onTogglePlan`, edit label, counts, and disclosure icon. Do not rename `next_checkpoint_title` or any repository identifier.

### Step 4: Run the focused tests and confirm they pass

Run:

```bash
rtk npm run test:run -- src/components/goals/BigGoalCard.test.tsx
```

Expected result: all BigGoalCard tests pass.

---

## Task 5: Add Integration Regression Coverage

**Files:**

- Test: `src/views/GoalsView.test.tsx`

### Step 1: Add the one-expanded-plan regression test

Use two goal rows in the existing mocked `getGoalScreenRows` response and add:

```tsx
it("keeps only one goal plan open at a time", async () => {
  vi.mocked(bigGoalsRepo.getGoalScreenRows).mockResolvedValue([
    {
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "Build endurance steadily",
      who_does_this_serve: "My health",
      created_at: "2026-07-14T08:00:00Z",
      checkpoint_count: 1,
      anti_goal_count: 0,
      next_checkpoint_title: "Run 5k",
    },
    {
      id: 10,
      mission_id: 1,
      title: "Sleep consistently",
      description: "Protect recovery",
      who_does_this_serve: "My future self",
      created_at: "2026-07-14T08:00:01Z",
      checkpoint_count: 1,
      anti_goal_count: 1,
      next_checkpoint_title: "Set a regular bedtime",
    },
  ]);

  render(<GoalsView />);

  const firstPlan = await screen.findByRole("button", {
    name: "Open plan",
  });
  const planButtons = screen.getAllByRole("button", { name: "Open plan" });
  fireEvent.click(firstPlan);
  expect(screen.getByRole("button", { name: "Close plan" })).toBeInTheDocument();

  fireEvent.click(planButtons[1]);

  expect(screen.getAllByRole("button", { name: "Close plan" })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: "Open plan" })).toHaveLength(1);
});
```

The test uses the existing `BigGoalCard` mock, so update that mock's disclosure label from `View plan` / `Hide plan` to `Open plan` / `Close plan` before running it.

### Step 2: Run the view and focused component suite

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/goals/MissionCard.test.tsx src/components/ui/InteractiveCard.test.tsx
```

Expected result: all tests pass and the integration suite covers the new reading path, action labels, persistence, review placement, and disclosure invariant.

---

## Task 6: Run Full Verification and the Layout Detector

### Step 1: Run the focused application tests

Run:

```bash
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/goals/MissionCard.test.tsx src/components/ui/InteractiveCard.test.tsx
```

Expected result: exit code `0` with no failed tests.

### Step 2: Run the production build

Run:

```bash
rtk npm run build
```

Expected result: TypeScript and Vite complete successfully.

### Step 3: Run repository design checks

Run:

```bash
rtk npm run check:design
```

Expected result: no contrast, token, UI-pattern, or motion-contract violations.

### Step 4: Run the Impeccable layout detector

Run once over the changed UI files:

```bash
rtk node C:\Users\aesqu\.opencode\skills\impeccable\scripts\detect.mjs --json src/views/GoalsView.tsx src/components/goals/MissionCard.tsx src/components/goals/BigGoalCard.tsx src/components/ui/InteractiveCard.tsx
```

Review every finding. Resolve unexplained layout, spacing, overflow, contrast, or interaction findings before calling the UI complete.

### Step 5: Perform manual viewport checks

Verify these states in the running app:

- 1200x800 default Tauri window: Reviews is above the desktop mission rail; the selected direction and Add goal action lead the workspace.
- 800x600 minimum window: mission selector, context, goal heading, and Add goal remain usable without horizontal overflow.
- Narrow phone-sized viewport: direction selector -> context -> goals -> Reviews is the visible order.
- Seven missions: the rail remains scannable without descriptions making rows excessively tall.
- Empty mission: the empty state explains the positive-outcome step and offers Add goal.
- Long mission and goal titles: text wraps without clipping or pushing controls off-screen.
- Keyboard-only use: mission selection, Reviews, Add goal, Open plan, Close plan, and edit controls receive visible focus in reading order.

### Step 6: Review the final diff

Run:

```bash
rtk git diff -- src/views/GoalsView.tsx src/views/GoalsView.test.tsx src/components/ui/InteractiveCard.tsx src/components/ui/InteractiveCard.test.tsx src/components/goals/MissionCard.tsx src/components/goals/MissionCard.test.tsx src/components/goals/BigGoalCard.tsx src/components/goals/BigGoalCard.test.tsx
rtk git status --short
```

Confirm that only the intended Goals-tab files changed. Do not stage or commit without an explicit user request.

---

## Plan Self-Review

- Spec coverage: selected-direction persistence is Task 1; Reviews placement, context hierarchy, empty-state flow, and responsive order are Task 2; compact navigation is Task 3; goal summary language is Task 4; one-plan behavior and integration contracts are Task 5; visual and mechanical verification are Task 6.
- Data boundary: no repository, schema, backup, search, or domain-type changes are included.
- Type consistency: `InteractiveCard` defaults to `density="comfortable"`; only `MissionCard` passes `density="compact"`. Existing consumers remain unchanged.
- Responsive consistency: the DOM keeps the direction workspace before Reviews for narrow screens, while CSS order places Reviews before it at desktop widths.
- Placeholder scan: no task depends on unspecified copy, an unnamed helper, a new dependency, or a future design decision.
