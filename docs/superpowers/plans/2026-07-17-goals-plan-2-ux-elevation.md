# Goals Plan 2: Information Hierarchy and Visual Elevation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Goals tab from a flat administration screen into a calm mission-planning workspace with one dominant action, explicit card behavior, compact reviews, responsive mission switching, legible plan depth, and restrained progress emphasis.

**Architecture:** This plan preserves Aria's graphite/sage tokens and existing motion vocabulary. `RitualLauncher` becomes a progressive disclosure; `GoalsView` establishes the selected mission as the focal region; `BigGoalCard` becomes a semantic summary with separate Edit and View Plan actions; expanded plan content shares one goal surface instead of accumulating nested cards. Narrow layouts use a native mission select while `desk:` layouts retain the vertical mission rail.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Lucide React, Vitest 2, Testing Library. Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Execute `2026-07-17-goals-plan-1-reliability-workflow.md` first. Stop if Plan 1's final `rtk npm run check` did not pass.
- Prefix every shell command with `rtk`. If `rtk` itself is unavailable, run the underlying command directly and report that fallback.
- Preserve all Plan 1 contracts: request-ID goal loading, preferred mission selection, `BigGoalForm` mission reassignment, status messages, and guarded checkpoint toggles.
- Preserve the existing palette. Do not add category background fills, new accent roles, raw hex colors, gradients, glass, or decorative shadows.
- Keep Bricolage Grotesque as product UI voice. Do not add serif to mission/goal controls.
- Use existing spacing/radius tokens and the `desk:` breakpoint at 68rem. Do not introduce new breakpoints.
- Use existing `motion-disclosure-enter` and `motion-disclosure-icon` only. Do not add whole-view fades, animation delays, new easing, or new durations.
- Every interactive element must retain visible hover, global focus-visible outline, and `pressable` behavior through `Button`, `IconButton`, or an explicit `pressable` class.
- Do not build a generic dropdown/menu component. Mission maintenance is accessed through the existing Edit form; Delete moves into that edit surface.
- Do not add bulk actions, an undo subsystem, progress charts, or repository/schema changes.
- Keep the empty state copy and single action unchanged: “Define your directions”.
- Focused tests: `rtk npx vitest run <test-path>`.
- Final gate: `rtk npm run check`; expected build, contrast, UI-pattern, motion-contract, and full tests all PASS.

---

### Task 1: Collapse dormant review rituals behind one Reviews action

**Files:**
- Modify: `src\components\goals\rituals\RitualLauncher.tsx`
- Create: `src\components\goals\rituals\RitualLauncher.test.tsx`

**Interfaces:**
- Keeps the exported `RitualLauncher()` signature unchanged.
- Default state exposes one secondary `Reviews` button.
- Due monthly prompt remains visible without opening Reviews.
- Expanded state exposes Monthly Check-in, Wants Review, Annual Review, and `CheckInHistory` in `#goal-reviews-panel`.
- Active ritual views continue replacing the launcher until complete/cancel.

- [ ] **Step 1: Create failing progressive-disclosure tests**

Create `src\components\goals\rituals\RitualLauncher.test.tsx` with exactly:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RitualLauncher } from "./RitualLauncher";

const shouldPromptMonthlyCheckIn = vi.hoisted(() => vi.fn());

vi.mock("../../../lib/rituals", () => ({
  shouldPromptMonthlyCheckIn,
  getMonthKey: () => "2026-07",
}));
vi.mock("../../../db/repositories/check_ins", () => ({
  getCheckInsByType: vi.fn().mockResolvedValue([]),
}));
vi.mock("./MonthlyCheckIn", () => ({ MonthlyCheckIn: () => <div>Monthly ritual</div> }));
vi.mock("./AnnualReview", () => ({ AnnualReview: () => <div>Annual ritual</div> }));
vi.mock("./WantsReview", () => ({ WantsReview: () => <div>Wants ritual</div> }));
vi.mock("./CheckInHistory", () => ({ CheckInHistory: () => <div>Saved reflections</div> }));

describe("RitualLauncher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldPromptMonthlyCheckIn.mockReturnValue(false);
  });

  it("keeps dormant rituals behind one Reviews disclosure", () => {
    render(<RitualLauncher />);

    const reviews = screen.getByRole("button", { name: "Reviews" });
    expect(reviews).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Monthly Check-in" })).not.toBeInTheDocument();
    expect(screen.queryByText("Saved reflections")).not.toBeInTheDocument();

    fireEvent.click(reviews);

    expect(reviews).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Monthly Check-in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Wants Review" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annual Review" })).toBeInTheDocument();
    expect(screen.getByText("Saved reflections")).toBeInTheDocument();
  });

  it("keeps a due monthly prompt visible while Reviews remains collapsed", async () => {
    shouldPromptMonthlyCheckIn.mockReturnValue(true);
    render(<RitualLauncher />);

    expect(await screen.findByText(/time for a check-in/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start Check-in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reviews" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/components/goals/rituals/RitualLauncher.test.tsx`

Expected: first test FAILS because all three ritual buttons and history render immediately; no Reviews control exists.

- [ ] **Step 3: Replace `RitualLauncher.tsx` with compact implementation**

Replace the entire file with:

```tsx
import { useEffect, useState } from "react";
import { Bell, BookOpen, Calendar, ChevronRight, Heart } from "lucide-react";
import { Button } from "../../ui/Button";
import { MonthlyCheckIn } from "./MonthlyCheckIn";
import { AnnualReview } from "./AnnualReview";
import { WantsReview } from "./WantsReview";
import { getMonthKey, shouldPromptMonthlyCheckIn } from "../../../lib/rituals";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { CheckInHistory } from "./CheckInHistory";

type RitualType = "monthly" | "annual" | "wants" | null;

export function RitualLauncher() {
  const [activeRitual, setActiveRitual] = useState<RitualType>(null);
  const [showMonthlyPrompt, setShowMonthlyPrompt] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  useEffect(() => {
    const checkPrompt = async () => {
      if (!shouldPromptMonthlyCheckIn()) return;
      const monthKey = getMonthKey();
      const monthlyCheckIns = await checkInsRepo.getCheckInsByType("monthly");
      const doneThisMonth = monthlyCheckIns.some((checkIn) => checkIn.date.startsWith(monthKey));
      if (!doneThisMonth) setShowMonthlyPrompt(true);
    };
    void checkPrompt();
  }, []);

  if (activeRitual === "monthly") {
    return <MonthlyCheckIn onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "annual") {
    return <AnnualReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "wants") {
    return <WantsReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }

  return (
    <section aria-label="Goal reviews" className="space-y-3">
      {showMonthlyPrompt && (
        <div className="rounded-card border border-accent/30 bg-accent/10 p-4">
          <div className="flex items-center gap-2">
            <Bell aria-hidden="true" size={16} strokeWidth={1.5} className="text-accent" />
            <span className="text-sm text-text">It’s the last Friday of the month — time for a check-in.</span>
          </div>
          <Button
            className="mt-2"
            onClick={() => { setActiveRitual("monthly"); setShowMonthlyPrompt(false); }}
          >
            Start Check-in
          </Button>
        </div>
      )}

      <Button
        variant="secondary"
        aria-expanded={reviewsOpen}
        aria-controls="goal-reviews-panel"
        onClick={() => setReviewsOpen((open) => !open)}
      >
        <BookOpen aria-hidden="true" size={14} strokeWidth={1.5} />
        Reviews
        <ChevronRight
          aria-hidden="true"
          size={14}
          data-open={reviewsOpen ? "true" : "false"}
          className="motion-disclosure-icon"
        />
      </Button>

      {reviewsOpen && (
        <div id="goal-reviews-panel" className="motion-disclosure-enter space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setActiveRitual("monthly")}>
              <Calendar aria-hidden="true" size={14} strokeWidth={1.5} /> Monthly Check-in
            </Button>
            <Button variant="secondary" onClick={() => setActiveRitual("wants")}>
              <Heart aria-hidden="true" size={14} strokeWidth={1.5} /> Wants Review
            </Button>
            <Button variant="secondary" onClick={() => setActiveRitual("annual")}>
              <BookOpen aria-hidden="true" size={14} strokeWidth={1.5} /> Annual Review
            </Button>
          </div>
          <CheckInHistory />
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 4: Rerun focused tests**

Run: `rtk npx vitest run src/components/goals/rituals/RitualLauncher.test.tsx`

Expected: 2 PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/rituals/RitualLauncher.tsx src/components/goals/rituals/RitualLauncher.test.tsx
rtk git commit -m "refactor(goals): quiet dormant review rituals"
```

---

### Task 2: Make the selected mission the workspace focal point

**Files:**
- Modify: `src\views\GoalsView.tsx:168-290`
- Modify: `src\views\GoalsView.test.tsx`

**Interfaces:**
- Preserves Plan 1 loading/save logic.
- Page-level `New Mission` becomes secondary.
- Selected mission header displays category, title, and full mission description.
- Header exposes one primary `New Goal` action and one icon-only `Edit mission: <title>` action.
- Delete Mission moves into the open mission-edit form. No generic overflow component is introduced.

- [ ] **Step 1: Add failing hierarchy tests**

Append to `src\views\GoalsView.test.tsx`:

```tsx
describe("GoalsView selected mission hierarchy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([{
      id: 1,
      title: "Health",
      description: "Protect energy and build durable strength.",
      category: "Health",
      created_at: "2026-07-17T00:00:00Z",
      goal_count: 0,
    }]);
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getCheckpointsByBigGoal).mockResolvedValue([]);
    vi.mocked(checkpointsRepo.getNextIncompleteCheckpoint).mockResolvedValue(null);
    vi.mocked(antiGoalsRepo.getAntiGoalsByBigGoal).mockResolvedValue([]);
  });

  it("centers mission meaning and keeps maintenance secondary", async () => {
    render(<GoalsView />);

    expect(await screen.findByRole("heading", { name: "Health" })).toBeInTheDocument();
    expect(screen.getByText("Protect energy and build durable strength.")).toBeInTheDocument();
    expect(screen.getByText("Health", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Goal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit mission: Health" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete mission" })).not.toBeInTheDocument();
  });

  it("places mission deletion inside the edit surface", async () => {
    render(<GoalsView />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit mission: Health" }));
    expect(screen.getByText("Mission form: editing Health")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete mission" })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected: new tests FAIL because description is absent, edit label differs, and Delete Mission remains in the selected-mission header.

- [ ] **Step 3: Demote the page-level New Mission action**

Change `PageHeader` action to:

```tsx
        action={
          <Button
            variant="secondary"
            onClick={() => { setEditingMission(null); setShowMissionForm(true); }}
          >
            <Plus aria-hidden="true" size={16} strokeWidth={1.5} /> New Mission
          </Button>
        }
```

- [ ] **Step 4: Replace the selected mission header**

Replace the current `{selectedMission && (...)}` block above the forms with:

```tsx
          {selectedMission && (
            <section aria-labelledby="selected-mission-title" className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
                    <Compass aria-hidden="true" size={14} strokeWidth={1.5} className="text-accent" />
                    {selectedMission.category}
                  </span>
                  <h3
                    id="selected-mission-title"
                    className="mt-1 text-balance text-xl font-semibold tracking-tight text-text"
                  >
                    {selectedMission.title}
                  </h3>
                  {selectedMission.description && (
                    <p className="mt-1 max-w-prose text-pretty text-sm text-text-secondary">
                      {selectedMission.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <IconButton
                    label={`Edit mission: ${selectedMission.title}`}
                    onClick={() => {
                      setEditingMission(selectedMission);
                      setShowMissionForm(true);
                    }}
                    icon={<Pencil aria-hidden="true" size={16} strokeWidth={1.5} />}
                  />
                  <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                    <Plus aria-hidden="true" size={14} strokeWidth={1.5} /> New Goal
                  </Button>
                </div>
              </div>
            </section>
          )}
```

Add `Compass` to the existing Lucide import. Remove the old selected-mission Edit/Delete/New Goal button group entirely.

- [ ] **Step 5: Move Delete Mission into the edit-form header**

Inside the mission-form card, replace its header `<div>` with:

```tsx
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-text">
                  {editingMission ? "Edit Mission" : "New Mission"}
                </h3>
                <div className="flex items-center gap-1">
                  {editingMission && (
                    <Button
                      variant="ghost"
                      className="text-danger"
                      onClick={() => {
                        const summary = missions.find((mission) => mission.id === editingMission.id);
                        if ((summary?.goal_count ?? 0) > 0) {
                          setActionError("Move or delete this mission's goals before deleting it. Edit a goal to change its mission.");
                          return;
                        }
                        setActionError(null);
                        setMissionPendingDelete(editingMission);
                      }}
                    >
                      <Trash2 aria-hidden="true" size={14} strokeWidth={1.5} /> Delete mission
                    </Button>
                  )}
                  <IconButton
                    label="Close mission form"
                    onClick={() => { setShowMissionForm(false); setEditingMission(null); }}
                    icon={<X aria-hidden="true" size={18} />}
                  />
                </div>
              </div>
```

Do not remove mission deletion confirmation dialogs or handlers.

- [ ] **Step 6: Run focused view tests**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected: all tests PASS after updating any legacy click from `Edit Mission` to accessible name `Edit mission: Health`. The non-empty mission deletion test must first open the mission edit form, then click Delete mission.

Use these exact interaction lines in that non-empty deletion test:

```tsx
    fireEvent.click(await screen.findByRole("button", { name: "Edit mission: Health" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete mission" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Move or delete this mission's goals before deleting it. Edit a goal to change its mission.",
    );
```

- [ ] **Step 7: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "refactor(goals): center selected mission workspace"
```

---

### Task 3: Replace narrow horizontal mission overflow with a native switcher

**Files:**
- Modify: `src\views\GoalsView.tsx:194-216`
- Modify: `src\views\GoalsView.test.tsx`

**Interfaces:**
- Below `desk:`: a labeled native select `#goals-mission-select` controls selected mission.
- At `desk:` and wider: existing vertical MissionCard group remains.
- Both controls call one local `selectMission(mission: MissionSummary)` function, preserving Plan 1 reset/status behavior.

- [ ] **Step 1: Replace the obsolete responsive-layout test**

Replace the test named `scrolls missions horizontally below xl and splits at xl` with:

```tsx
  it("uses a native mission switcher below desk and a vertical rail at desk", async () => {
    render(<GoalsView />);

    await screen.findByRole("heading", { name: "Health" });
    const compactSwitcher = screen.getByLabelText("Mission");
    const desktopRail = screen.getByRole("group", { name: "Mission selector" });

    expect(compactSwitcher.parentElement).toHaveClass("desk:hidden");
    expect(desktopRail).toHaveClass("hidden", "desk:flex", "desk:w-64", "desk:flex-col");
    expect(desktopRail).not.toHaveClass("overflow-x-auto");
  });
```

Add this interaction test beside it:

```tsx
  it("switches mission context through the compact selector", async () => {
    vi.mocked(missionsRepo.getMissionsWithGoalCount).mockResolvedValue([
      { id: 1, title: "Health", description: "", category: "Health", created_at: "2026-07-17T00:00:00Z", goal_count: 0 },
      { id: 2, title: "Craft", description: "", category: "Professional", created_at: "2026-07-17T00:00:01Z", goal_count: 0 },
    ]);
    render(<GoalsView />);

    await screen.findByRole("heading", { name: "Health" });
    fireEvent.change(screen.getByLabelText("Mission"), { target: { value: "2" } });

    expect(await screen.findByRole("heading", { name: "Craft" })).toBeInTheDocument();
    expect(screen.getByText("Showing goals for Craft.")).toHaveAttribute("role", "status");
  });
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected: tests FAIL because no labeled Mission select exists and the current group still uses horizontal overflow.

- [ ] **Step 3: Extract one mission-selection function**

Add this function after the initial-target effect and before save handlers:

```tsx
  const selectMission = (mission: MissionSummary) => {
    setSelectedMission(mission);
    setExpandedGoalId(null);
    setActionError(null);
    setStatusMessage(`Showing goals for ${mission.title}.`);
  };
```

Replace the inline MissionCard `onClick` function from Plan 1 with:

```tsx
onClick={() => selectMission(mission)}
```

- [ ] **Step 4: Replace mission-selector markup**

Replace the current selector `<div role="group" ...>` and its mission map with:

```tsx
        <div className="desk:hidden">
          <label
            htmlFor="goals-mission-select"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Mission
          </label>
          <select
            id="goals-mission-select"
            value={selectedMission?.id ?? ""}
            onChange={(event) => {
              const mission = missions.find((item) => item.id === Number(event.target.value));
              if (mission) selectMission(mission);
            }}
            className="w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text focus:border-accent"
          >
            {missions.map((mission) => (
              <option key={mission.id} value={mission.id}>{mission.title}</option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Mission selector"
          className="hidden desk:flex desk:w-64 desk:flex-shrink-0 desk:flex-col desk:space-y-2"
        >
          {missions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              isActive={selectedMission?.id === mission.id}
              onClick={() => selectMission(mission)}
            />
          ))}
        </div>
```

Keep the parent layout `className="flex flex-col gap-6 desk:flex-row"`. The compact selector becomes the first child above the goal workspace at narrow widths.

- [ ] **Step 5: Run focused tests**

Run: `rtk npx vitest run src/views/GoalsView.test.tsx`

Expected: all tests PASS; no duplicate labels or inaccessible select warnings.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "fix(goals): add intentional narrow mission switcher"
```

---

### Task 4: Separate View Plan from Edit and promote the next meaningful move

**Files:**
- Modify: `src\components\goals\BigGoalCard.tsx`
- Replace: `src\components\goals\BigGoalCard.test.tsx`
- Modify: `src\views\GoalsView.tsx:299-335`
- Modify: `src\views\GoalsView.test.tsx`

**Interfaces:**
- Replaces `BigGoalCardProps.onClick` with:
  - `expanded: boolean`
  - `detailsId: string`
  - `onTogglePlan(): void`
  - `onEdit(): void`
- Card surface is owned by the wrapper in `GoalsView`; `BigGoalCard` owns padded summary content.
- View Plan controls disclosure. Edit has explicit accessible label `Edit goal: <title>`.
- Full description appears when expanded; collapsed summary remains two lines.

- [ ] **Step 1: Replace card tests with the new interaction contract**

Replace all contents of `src\components\goals\BigGoalCard.test.tsx` with:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BigGoalCard } from "./BigGoalCard";

const goal = {
  id: 1,
  title: "Be fit",
  description: "Move daily with enough detail to verify expansion behavior.",
  who_does_this_serve: "My family",
  checkpoint_count: 2,
  anti_goal_count: 1,
  next_checkpoint_title: "Complete week one",
} as any;

function renderCard(expanded = false) {
  const onTogglePlan = vi.fn();
  const onEdit = vi.fn();
  const result = render(
    <BigGoalCard
      goal={goal}
      expanded={expanded}
      detailsId="goal-details-1"
      onTogglePlan={onTogglePlan}
      onEdit={onEdit}
    />,
  );
  return { ...result, onTogglePlan, onEdit };
}

describe("BigGoalCard", () => {
  it("makes plan disclosure and editing separate explicit actions", () => {
    const { onTogglePlan, onEdit } = renderCard();
    const planButton = screen.getByRole("button", { name: "View plan" });
    expect(planButton).toHaveAttribute("aria-expanded", "false");
    expect(planButton).toHaveAttribute("aria-controls", "goal-details-1");

    fireEvent.click(planButton);
    expect(onTogglePlan).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Edit goal: Be fit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("promotes the existing next checkpoint as the next move", () => {
    renderCard();
    expect(screen.getByText("Next move")).toBeInTheDocument();
    expect(screen.getByText("Complete week one")).toBeInTheDocument();
  });

  it("shows the full description only when the plan is expanded", () => {
    const { rerender } = renderCard();
    const description = screen.getByText(goal.description);
    expect(description).toHaveClass("line-clamp-2");

    rerender(
      <BigGoalCard
        goal={goal}
        expanded
        detailsId="goal-details-1"
        onTogglePlan={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByText(goal.description)).not.toHaveClass("line-clamp-2");
    expect(screen.getByRole("button", { name: "Hide plan" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
```

- [ ] **Step 2: Run card tests and verify interface failure**

Run: `rtk npx vitest run src/components/goals/BigGoalCard.test.tsx`

Expected: transform/type failure because new props do not exist, or all new behavior assertions FAIL.

- [ ] **Step 3: Replace `BigGoalCard.tsx`**

Replace the entire file with:

```tsx
import { ChevronRight, Compass, Pencil, Shield, Target } from "lucide-react";
import type { BigGoal } from "../../db/types";
import { cn } from "../../lib/utils";
import { IconButton } from "../ui/IconButton";

interface BigGoalCardProps {
  goal: BigGoal & {
    checkpoint_count?: number;
    anti_goal_count?: number;
    next_checkpoint_title?: string | null;
  };
  expanded: boolean;
  detailsId: string;
  onTogglePlan: () => void;
  onEdit: () => void;
}

export function BigGoalCard({
  goal,
  expanded,
  detailsId,
  onTogglePlan,
  onEdit,
}: BigGoalCardProps) {
  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Target aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
            <h3 id={`goal-title-${goal.id}`} className="text-balance text-lg font-semibold text-text">
              {goal.title}
            </h3>
          </div>
          {goal.description && (
            <p className={cn("mt-2 text-pretty text-sm text-text-secondary", !expanded && "line-clamp-2")}>
              {goal.description}
            </p>
          )}
        </div>
        <IconButton
          label={`Edit goal: ${goal.title}`}
          onClick={onEdit}
          icon={<Pencil aria-hidden="true" size={15} strokeWidth={1.5} />}
        />
      </div>

      {goal.who_does_this_serve && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-text-tertiary">
          <Compass aria-hidden="true" size={12} strokeWidth={1.5} />
          Serves: {goal.who_does_this_serve}
        </p>
      )}

      {goal.next_checkpoint_title && (
        <div className="mt-4 rounded-button bg-accent/5 px-3 py-2">
          <p className="text-xs font-medium text-accent">Next move</p>
          <p className="mt-0.5 text-sm text-text">{goal.next_checkpoint_title}</p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-text-tertiary">
          <span>{goal.checkpoint_count ?? 0} checkpoints</span>
          {(goal.anti_goal_count ?? 0) > 0 && (
            <span className="flex items-center gap-1">
              <Shield aria-hidden="true" size={11} strokeWidth={1.5} />
              {goal.anti_goal_count} guardrails
            </span>
          )}
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={onTogglePlan}
          className="pressable inline-flex items-center gap-1 rounded-button px-2 py-1 text-sm font-medium text-accent transition-colors duration-200 hover:bg-accent/5 hover:text-accent-hover"
        >
          <ChevronRight
            aria-hidden="true"
            size={15}
            data-open={expanded ? "true" : "false"}
            className="motion-disclosure-icon"
          />
          {expanded ? "Hide plan" : "View plan"}
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run card tests**

Run: `rtk npx vitest run src/components/goals/BigGoalCard.test.tsx`

Expected: 3 PASS.

- [ ] **Step 5: Update the `BigGoalCard` mock and legacy clicks in `GoalsView.test.tsx`**

Replace the mock with:

```tsx
vi.mock("../components/goals/BigGoalCard", () => ({
  BigGoalCard: ({
    goal,
    expanded,
    detailsId,
    onTogglePlan,
    onEdit,
  }: {
    goal: { title: string };
    expanded: boolean;
    detailsId: string;
    onTogglePlan: () => void;
    onEdit: () => void;
  }) => (
    <div>
      <span>{goal.title}</span>
      <button type="button" onClick={onEdit}>Edit goal: {goal.title}</button>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onTogglePlan}
      >
        <span
          data-open={expanded ? "true" : "false"}
          className="motion-disclosure-icon"
        />
        {expanded ? "Hide plan" : "View plan"}
      </button>
    </div>
  ),
}));
```

Update every test that clicks a goal card for editing:

```tsx
fireEvent.click(await screen.findByRole("button", { name: "Edit goal: Run a marathon" }));
```

Replace the existing `exposes and locally animates goal disclosure state` test with:

```tsx
  it("exposes and locally animates goal disclosure state", async () => {
    vi.mocked(bigGoalsRepo.getBigGoalsByMission).mockResolvedValue([{
      id: 9,
      mission_id: 1,
      title: "Run a marathon",
      description: "",
      who_does_this_serve: "",
      created_at: "2026-07-16T00:00:00Z",
    }]);

    render(<GoalsView />);

    const toggle = await screen.findByRole("button", { name: "View plan" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "goal-details-9");

    fireEvent.click(toggle);

    const closeToggle = screen.getByRole("button", { name: "Hide plan" });
    expect(closeToggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("goal-details-9")).toHaveClass("motion-disclosure-enter");
    expect(closeToggle.querySelector(".motion-disclosure-icon")).toHaveAttribute(
      "data-open",
      "true",
    );
  });
```

- [ ] **Step 6: Replace goal rendering in `GoalsView.tsx`**

Replace the complete goal-map body with:

```tsx
          {!goalLoadError && !goalLoading && bigGoals.map((goal) => {
            const detailsId = `goal-details-${goal.id}`;
            const expanded = expandedGoalId === goal.id;
            return (
              <section
                key={goal.id}
                aria-labelledby={`goal-title-${goal.id}`}
                className="overflow-hidden rounded-card border border-border bg-surface"
              >
                <BigGoalCard
                  goal={goal}
                  expanded={expanded}
                  detailsId={detailsId}
                  onTogglePlan={() => setExpandedGoalId(expanded ? null : goal.id)}
                  onEdit={() => { setEditingGoal(goal); setShowGoalForm(true); }}
                />
                {expanded && (
                  <div
                    id={detailsId}
                    className="motion-disclosure-enter space-y-6 border-t border-border px-5 py-4"
                  >
                    <section aria-labelledby={`goal-checkpoints-${goal.id}`} className="space-y-3">
                      <div>
                        <h4 id={`goal-checkpoints-${goal.id}`} className="text-sm font-semibold text-text">
                          Checkpoints
                        </h4>
                        <p className="mt-0.5 text-xs text-text-secondary">Milestones that show the path forward.</p>
                      </div>
                      <CheckpointList bigGoalId={goal.id} />
                    </section>
                    <section aria-labelledby={`goal-guardrails-${goal.id}`} className="space-y-3">
                      <div>
                        <h4 id={`goal-guardrails-${goal.id}`} className="text-sm font-semibold text-text">
                          Guardrails
                        </h4>
                        <p className="mt-0.5 text-xs text-text-secondary">Boundaries that protect what matters while you pursue this goal.</p>
                      </div>
                      <AntiGoalList bigGoalId={goal.id} />
                    </section>
                  </div>
                )}
              </section>
            );
          })}
```

Remove the old detached `Show checkpoints` button and old uppercase Checkpoints/Guardrails headings.

Also remove `ChevronRight` from the Lucide import in `GoalsView.tsx`; disclosure icons now belong to `BigGoalCard`.

- [ ] **Step 7: Run integrated tests**

Run:

```powershell
rtk npx vitest run src/components/goals/BigGoalCard.test.tsx src/views/GoalsView.test.tsx
```

Expected: all tests PASS. No test should treat the goal title itself as a button after this task.

- [ ] **Step 8: Commit**

```powershell
rtk git add src/components/goals/BigGoalCard.tsx src/components/goals/BigGoalCard.test.tsx src/views/GoalsView.tsx src/views/GoalsView.test.tsx
rtk git commit -m "refactor(goals): separate plan viewing from goal editing"
```

---

### Task 5: Flatten checkpoint and guardrail rows inside the shared plan surface

**Files:**
- Modify: `src\components\goals\CheckpointList.tsx`
- Modify: `src\components\goals\CheckpointList.test.tsx`
- Modify: `src\components\goals\AntiGoalList.tsx`
- Modify: `src\components\goals\AntiGoalList.test.tsx`

**Interfaces:**
- Checkpoint and guardrail collections render one list surface each with separated rows.
- Inline creation forms may still use compact `Card`; existing disclosure, busy, delete, and error contracts remain.
- Each collection exposes `role="list"`; each persisted row exposes `role="listitem"`.

- [ ] **Step 1: Add failing structural tests**

Append to `CheckpointList.test.tsx`:

```tsx
describe("CheckpointList plan surface", () => {
  it("groups checkpoint rows in one shared list surface", async () => {
    render(<CheckpointList bigGoalId={9} />);
    const list = await screen.findByRole("list", { name: "Checkpoints" });
    expect(list).toHaveClass("divide-y", "divide-border", "border", "border-border");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
```

Append to `AntiGoalList.test.tsx`:

```tsx
  it("groups guardrails in one shared list surface", async () => {
    render(<AntiGoalList bigGoalId={1} />);
    const list = await screen.findByRole("list", { name: "Guardrails" });
    expect(list).toHaveClass("divide-y", "divide-border", "border", "border-border");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
```

- [ ] **Step 2: Run both tests and verify failure**

Run:

```powershell
rtk npx vitest run src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx
```

Expected: new tests FAIL because neither component currently renders a labeled list.

- [ ] **Step 3: Replace checkpoint map wrapper with one list surface**

In `CheckpointList.tsx`, keep the `Card` import because the inline `CheckpointForm` still uses it. Replace only the current `checkpoints.map(...)` block with:

```tsx
      {checkpoints.length > 0 && (
        <div
          role="list"
          aria-label="Checkpoints"
          className="divide-y divide-border overflow-hidden rounded-card border border-border"
        >
          {checkpoints.map((cp) => (
            <div key={cp.id} role="listitem" className="px-4 py-3">
              <div className="flex items-start gap-3">
                <button
                  role="checkbox"
                  aria-checked={cp.completed === 1}
                  aria-busy={pendingToggleId === cp.id}
                  aria-label={cp.completed === 1 ? `Mark ${cp.title} incomplete` : `Mark ${cp.title} complete`}
                  disabled={pendingToggleId === cp.id}
                  onClick={() => { void handleToggle(cp); }}
                  className="mt-0.5 disabled:cursor-wait"
                >
                  {cp.completed === 1 ? (
                    <Check size={18} strokeWidth={2} className="text-accent" />
                  ) : (
                    <Circle size={18} strokeWidth={1.5} className="text-text-tertiary" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm text-text", cp.completed === 1 && "text-text-tertiary line-through")}>{cp.title}</p>
                  {cp.description && <p className="text-pretty text-xs text-text-secondary">{cp.description}</p>}
                  <button
                    type="button"
                    aria-expanded={expandedId === cp.id}
                    aria-controls={`checkpoint-systems-${cp.id}`}
                    onClick={() => setExpandedId(expandedId === cp.id ? null : cp.id)}
                    className="pressable mt-1 inline-flex items-center gap-1 rounded-button px-1 py-0.5 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"
                  >
                    <ChevronRight
                      aria-hidden="true"
                      size={14}
                      data-open={expandedId === cp.id ? "true" : "false"}
                      className="motion-disclosure-icon"
                    />
                    {expandedId === cp.id ? "Hide daily systems" : "Show daily systems"}
                  </button>
                </div>
                <IconButton
                  label="Delete checkpoint"
                  variant="danger"
                  size="sm"
                  onClick={() => setCheckpointPendingDelete(cp)}
                  icon={<Trash2 aria-hidden="true" size={14} />}
                />
              </div>
              {expandedId === cp.id && (
                <div
                  id={`checkpoint-systems-${cp.id}`}
                  className="motion-disclosure-enter ml-7 mt-3 border-t border-border pt-3"
                >
                  <DailySystemList checkpointId={cp.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
```

- [ ] **Step 4: Replace guardrail explanation and item map**

In `AntiGoalList.tsx`, replace the opening explanation block and `antiGoals.map(...)` with:

```tsx
      <p className="flex items-start gap-1.5 text-xs text-text-secondary">
        <Shield aria-hidden="true" size={13} strokeWidth={1.5} className="mt-0.5 flex-shrink-0 text-accent" />
        Guardrails name what you will not sacrifice. Example: “Never travel more than 10 nights per month.”
      </p>
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}

      {antiGoals.length > 0 && (
        <div
          role="list"
          aria-label="Guardrails"
          className="divide-y divide-border overflow-hidden rounded-card border border-border"
        >
          {antiGoals.map((antiGoal) => (
            <div key={antiGoal.id} role="listitem" className="flex items-center gap-2 px-4 py-3">
              <Shield aria-hidden="true" size={14} strokeWidth={1.5} className="text-accent" />
              <span className="min-w-0 flex-1 text-sm text-text">{antiGoal.title}</span>
              <IconButton
                variant="danger"
                label={`Delete guardrail: ${antiGoal.title}`}
                onClick={() => handleDeleteClick(antiGoal.id)}
                icon={<X aria-hidden="true" size={14} />}
              />
            </div>
          ))}
        </div>
      )}
```

Delete the old duplicate error render and old per-item bordered divs. Because accessible delete labels change, update existing AntiGoalList tests from exact name `Delete anti-goal` to regex `/Delete guardrail:/` where they collect delete buttons.

Make terminology consistent in the existing `ConfirmDialog` and error path by replacing its copy with:

```tsx
      <ConfirmDialog
        open={confirmingId !== null}
        busy={deleteBusy}
        title="Delete this guardrail?"
        message="This cannot be undone."
        confirmLabel="Delete guardrail permanently"
        cancelLabel="Keep guardrail"
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteBusy) handleDeleteCancel();
        }}
      />
```

Change the delete failure string to:

```tsx
setError("Couldn't delete the guardrail. Nothing was changed.");
```

In `AntiGoalList.test.tsx`, make these exact expectation changes:

```tsx
screen.getAllByRole("button", { name: /Delete guardrail:/ })
screen.getByRole("button", { name: "Delete guardrail permanently" })
screen.getByRole("button", { name: "Keep guardrail" })
expect(await screen.findByRole("alert")).toHaveTextContent(
  "Couldn't delete the guardrail. Nothing was changed.",
);
```

Remove the now-unused import:

```tsx
import { cn } from "../../lib/utils";
```

- [ ] **Step 5: Run both focused suites**

Run:

```powershell
rtk npx vitest run src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx
```

Expected: all tests PASS. Existing completion, disclosure, delete-confirmation, cancel, and failure tests must remain green.

- [ ] **Step 6: Commit**

```powershell
rtk git add src/components/goals/CheckpointList.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.tsx src/components/goals/AntiGoalList.test.tsx
rtk git commit -m "refactor(goals): flatten expanded plan hierarchy"
```

---

### Task 6: Make goal-writing guidance optional before it becomes dense

**Files:**
- Modify: `src\components\goals\GuidancePanel.tsx`
- Create: `src\components\goals\GuidancePanel.test.tsx`

**Interfaces:**
- Keeps `GuidancePanelProps` unchanged.
- Default state is one compact “Need help shaping this goal?” disclosure.
- Expanded state contains criteria and category examples.
- Existing permanent dismiss behavior remains.

- [ ] **Step 1: Create failing density tests**

Create `src\components\goals\GuidancePanel.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { GuidancePanel } from "./GuidancePanel";

describe("GuidancePanel progressive disclosure", () => {
  beforeEach(() => localStorage.clear());

  it("keeps criteria hidden until help is requested", () => {
    render(<GuidancePanel category="Health" storageKey="test-goal-guide" />);
    const toggle = screen.getByRole("button", { name: "Need help shaping this goal?" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/Good proxy goals point/)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Good proxy goals point/)).toBeInTheDocument();
  });

  it("retains the permanent dismiss behavior", () => {
    const { unmount } = render(<GuidancePanel storageKey="test-goal-guide" />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss goal-writing help" }));
    expect(screen.queryByRole("button", { name: "Need help shaping this goal?" })).not.toBeInTheDocument();

    unmount();
    render(<GuidancePanel storageKey="test-goal-guide" />);
    expect(screen.queryByRole("button", { name: "Need help shaping this goal?" })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `rtk npx vitest run src/components/goals/GuidancePanel.test.tsx`

Expected: tests FAIL because criteria are visible by default and accessible names differ.

- [ ] **Step 3: Replace `GuidancePanel.tsx` with compact disclosure**

Replace the entire file with:

```tsx
import { useState } from "react";
import { Check, ChevronRight, Lightbulb, X } from "lucide-react";
import { IconButton } from "../ui/IconButton";
import { PROXY_GOAL_CRITERIA, getExampleGoals } from "../../lib/goalGuidance";

interface GuidancePanelProps {
  category?: string;
  storageKey?: string;
}

export function GuidancePanel({
  category,
  storageKey = "guidance-big-goal-dismissed",
}: GuidancePanelProps) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(storageKey) === "true");
  const [expanded, setExpanded] = useState(false);

  if (dismissed) return null;

  const examples = category ? getExampleGoals(category) : [];

  return (
    <div className="rounded-button border border-accent/20 bg-accent/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="goal-writing-guidance"
          onClick={() => setExpanded((open) => !open)}
          className="pressable inline-flex items-center gap-2 rounded-button px-1 py-0.5 text-left text-sm font-medium text-text transition-colors duration-200 hover:text-accent"
        >
          <Lightbulb aria-hidden="true" size={14} strokeWidth={1.5} className="text-accent" />
          Need help shaping this goal?
          <ChevronRight
            aria-hidden="true"
            size={14}
            data-open={expanded ? "true" : "false"}
            className="motion-disclosure-icon"
          />
        </button>
        <IconButton
          label="Dismiss goal-writing help"
          size="sm"
          onClick={() => {
            setDismissed(true);
            localStorage.setItem(storageKey, "true");
          }}
          icon={<X aria-hidden="true" size={14} />}
        />
      </div>

      {expanded && (
        <div id="goal-writing-guidance" className="motion-disclosure-enter mt-3 border-t border-accent/20 pt-3">
          <p className="text-xs text-text-secondary">
            Good proxy goals point toward a direction. Check yours against these three criteria:
          </p>
          <div className="mt-3 divide-y divide-border">
            {PROXY_GOAL_CRITERIA.map((criterion) => (
              <div key={criterion.name} className="py-2 first:pt-0 last:pb-0">
                <p className="text-xs font-medium text-text">{criterion.name}</p>
                <p className="text-xs text-text-secondary">{criterion.description}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className="flex items-center gap-1 text-success">
                    <Check aria-hidden="true" size={10} />{criterion.good}
                  </span>
                  <span className="flex items-center gap-1 text-text-tertiary">
                    <X aria-hidden="true" size={10} />{criterion.bad}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {examples.length > 0 && (
            <div className="mt-3 border-t border-accent/20 pt-3">
              <p className="text-xs font-medium text-text">Examples for {category}</p>
              <ul className="mt-1 space-y-1">
                {examples.map((goal) => (
                  <li key={goal} className="text-xs text-text-secondary">— {goal}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run focused tests**

Run: `rtk npx vitest run src/components/goals/GuidancePanel.test.tsx src/components/goals/BigGoalForm.test.tsx`

Expected: GuidancePanel 2 PASS; BigGoalForm 2 PASS.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/components/goals/GuidancePanel.tsx src/components/goals/GuidancePanel.test.tsx
rtk git commit -m "refactor(goals): progressively disclose goal guidance"
```

---

### Task 7: Document, verify, and visually inspect the completed Goals workspace

**Files:**
- Modify: `DESIGN.md`
- Verify only: all files modified in Plans 1-2

**Interfaces:**
- Documents final Goals information hierarchy and prevents later drift back to flat action/card weight.
- No global `Card`, token, shadow, or motion changes are authorized by this task.

- [ ] **Step 1: Extend the Goals workspace contract in `DESIGN.md`**

Append these bullets to the `## Goals workspace contract` section created by Plan 1:

```markdown
- The selected mission is the workspace focal point: category and mission meaning precede one primary New Goal action. Edit is secondary; Delete exists inside mission editing.
- Review rituals are collapsed behind Reviews unless a monthly check-in is due.
- Below `desk:`, missions use a labeled native select. At `desk:` and wider, they use the vertical `aria-pressed` mission rail.
- Goal summaries separate View Plan from Edit. Existing next-checkpoint text is promoted as “Next move”; no charts or new progress metrics are introduced.
- Expanded goals own one bordered surface. Checkpoints and guardrails use divided rows inside that surface rather than nested cards.
- Goal-writing guidance is collapsed by default and permanently dismissible.
- Category color remains decorative and restrained. Goals hierarchy is carried by composition, typography, and spacing—not additional color roles.
```

- [ ] **Step 2: Run all focused Goals suites**

Run:

```powershell
rtk npx vitest run src/components/goals/MissionCard.test.tsx src/components/goals/MissionForm.test.tsx src/components/goals/BigGoalCard.test.tsx src/components/goals/BigGoalForm.test.tsx src/components/goals/GuidancePanel.test.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/AntiGoalList.test.tsx src/components/goals/rituals/RitualLauncher.test.tsx src/views/GoalsView.test.tsx
```

Expected: all focused suites PASS; no React `act(...)` warnings, duplicate accessible names, or unhandled promises.

- [ ] **Step 3: Run static and design-system gates before visual inspection**

Run: `rtk npm run check`

Expected: build, contrast, UI-pattern, motion-contract, and full test suite all PASS. Do not start visual review while any gate is red.

- [ ] **Step 4: Start the local app for visual review**

Start Vite in a background terminal from repo root:

```powershell
rtk npm run dev -- --host 127.0.0.1
```

Expected terminal output includes a local URL, normally `http://127.0.0.1:5173/`. Record the actual port. Keep that terminal/process handle so it can be stopped after review.

- [ ] **Step 5: Inspect exact states and apply explicit acceptance rules**

Open the Goals tab and inspect both themes at these viewport sizes:

```text
1200 × 800 — default Tauri window
800 × 600  — minimum Tauri window
```

Use seeded or manually entered content covering:

```text
3 missions, including one title at least 40 characters long
3 goals in the selected mission
one goal description at least 220 characters long
one goal with a next checkpoint and two guardrails
one expanded goal with 4 checkpoints and 3 guardrails
one open New Goal form with guidance collapsed, then expanded
Reviews collapsed, then expanded
```

Acceptance rules:

```text
PASS: selected mission title/description is the strongest content after page title.
PASS: only New Goal reads as primary inside the mission workspace.
PASS: Reviews is visually secondary when no review is due.
PASS: 800px viewport shows one full-width labeled mission select; no clipped horizontal card rail.
PASS: View Plan and Edit are visually and semantically distinct.
PASS: collapsed long description stays within two lines; expansion reveals full text without overflow.
PASS: expanded goal reads as one surface; checkpoint and guardrail rows do not look like nested cards.
PASS: dark/light text remains readable and category color remains a small orientation cue.
PASS: no content or heading overflows at either viewport.
```

Shadow decision logic:

```text
If elevated mission/goal forms show a crisp surface separation, preserve `Card variant="elevated"` unchanged.
If they show obvious wide haze or a double-outline effect, stop and report a separate global Card-system issue.
Do not modify `src/components/ui/Card.tsx` or `--shadow-lift` inside this Goals plan.
```

If browser automation is unavailable, perform the same review manually and record “manual visual verification” in the execution report. Do not claim screenshot/overlay verification without actual evidence.

- [ ] **Step 6: Stop the dev server**

Stop the exact Vite terminal/process started in Step 4 with Ctrl+C or the execution harness's process-stop command.

Expected: port no longer serves the app. Do not stop unrelated Node/Vite processes.

- [ ] **Step 7: Commit documentation**

```powershell
rtk git add DESIGN.md
rtk git commit -m "docs(goals): define elevated planning workspace"
```

- [ ] **Step 8: Record final execution handoff**

Report:

```text
Plan 2 complete.
Focused Goals tests: PASS count and command.
Full `rtk npm run check`: PASS.
Visual verification: automated or manual, actual URL, 1200x800 and 800x600 results.
Shadow decision: preserved; separate issue only if haze was actually observed.
No schema, palette, global Card, or new motion-token changes were made.
```
