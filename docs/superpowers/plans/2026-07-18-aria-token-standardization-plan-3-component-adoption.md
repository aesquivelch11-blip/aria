# Plan 3: Aria Component Token Adoption Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace screen-local token recipes with shared field, notice, daily-level, interactive-card, dialog, and layout contracts without redesigning Aria.

**Architecture:** Shared components own visual recipes; domain components continue owning data, copy, behavior, and accessibility state. Introduce only components backed by repeated existing patterns. Specialized editor/search inputs may remain raw when their affordance genuinely differs, but every retained exception must be named in Plan 4 enforcement.

**Tech Stack:** React 18, TypeScript 5.5, Tailwind CSS 4, Vitest 2, Testing Library, Tauri 2. Repository root: `C:\Users\aesqu\projects\Life-tracker`. Shell: PowerShell.

## Global Constraints

- This is **Plan 3 of 4**. Plans 1 and 2 must be merged and green first.
- Run every command from the repository root; prefix every shell command with `rtk`.
- Use `apply_patch`; preserve unrelated changes; stage only current-task files.
- Preserve existing copy, data flows, ARIA behavior, keyboard behavior, focus traps, theme values, and layout ordering.
- Do not turn specialized product surfaces into generic card grids.
- Do not add dependencies, routes, features, database work, or new aesthetic effects.
- Use named semantic state composites from Plan 2; do not add new opacity fractions.
- Use `duration-[var(--motion-duration-base)]`, never `duration-200`.
- Use TDD and one commit per task.
- Final gate: `rtk npm run check`, exit `0`.

## File Map

- Modify `src/components/ui/InputField.tsx` and `src/index.css`: field density/surface recipes.
- Create `src/components/ui/Notice.tsx`: status surface recipe.
- Create `src/components/goals/DailyLevelChoice.tsx`: shared A/B/C control.
- Create `src/components/ui/InteractiveCard.tsx`: shared interactive surface.
- Create `src/components/ui/DialogSurface.tsx`: shared overlay/surface geometry.
- Modify Notes, Calendar, Goals, Tasks, onboarding, rituals, Project/Mission, Search, ConfirmDialog consumers.
- Modify Home/Notes/Goals rail classes and Calendar state composition.
- Update tests beside every migrated component.

## Required Task Order

1. Task 1 — field variants and field migrations.
2. Task 2 — Notice component and status migrations.
3. Task 3 — daily-level selector consolidation.
4. Task 4 — interactive-card consolidation.
5. Task 5 — dialog-surface consolidation.
6. Task 6 — layout-width and Calendar-state adoption.
7. Task 7 — documentation and release gate.

---

### Task 1: Give fields explicit density and surface variants

**Files:**
- Modify: `src/components/ui/InputField.tsx`
- Modify: `src/index.css`
- Create: `src/components/ui/InputField.test.tsx`
- Modify consumers: `src/views/CalendarView.tsx`, `src/views/GoalsView.tsx`, `src/views/NotesView.tsx`, `src/components/onboarding/steps/MissionsStep.tsx`, `src/components/goals/rituals/AnnualReview.tsx`, `src/components/goals/rituals/MonthlyCheckIn.tsx`, `src/components/goals/rituals/WantsReview.tsx`
- Modify matching existing tests.

**Interfaces:**
- `FieldDensity = "default" | "compact" | "roomy"`.
- `FieldSurface = "surface" | "elevated" | "transparent"`.
- All TextInput/TextArea/SelectInput wrappers accept `density?` and `surface?` without colliding with native input `size`.

- [ ] **Step 1: Add failing primitive tests**

Create `src/components/ui/InputField.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SelectInput, TextArea, TextInput } from "./InputField";

describe("field primitives", () => {
  it("uses default density and surface", () => {
    render(<TextInput aria-label="Name" />);
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveClass(
      "field-input",
      "px-3",
      "py-2",
      "text-sm",
      "bg-surface",
    );
  });

  it("supports compact elevated controls", () => {
    render(<SelectInput aria-label="Project" density="compact" surface="elevated" />);
    expect(screen.getByRole("combobox", { name: "Project" })).toHaveClass(
      "px-3",
      "py-1.5",
      "text-sm",
      "bg-surface-elevated",
    );
  });

  it("supports roomy text areas", () => {
    render(<TextArea aria-label="Reflection" density="roomy" />);
    expect(screen.getByRole("textbox", { name: "Reflection" })).toHaveClass(
      "px-4",
      "py-3",
      "text-sm",
      "resize-y",
    );
  });
});
```

Run `rtk npx vitest run src/components/ui/InputField.test.tsx`.

Expected: TypeScript/test failure because `density` and `surface` do not exist.

- [ ] **Step 2: Refactor the CSS utility to structural rules only**

In `.field-input`, keep width, radius, border, color, and transition. Remove its `background-color`, `padding`, and `font-size` declarations. Final utility:

```css
@utility field-input {
  width: 100%;
  border-radius: var(--radius-input);
  border: 1px solid var(--border);
  color: var(--text);
  transition: border-color var(--motion-duration-base) var(--motion-ease-standard);
}
```

- [ ] **Step 3: Implement typed field recipes**

In `InputField.tsx`, add:

```tsx
export type FieldDensity = "default" | "compact" | "roomy";
export type FieldSurface = "surface" | "elevated" | "transparent";

interface FieldStyleProps {
  density?: FieldDensity;
  surface?: FieldSurface;
}

const FIELD_DENSITY: Record<FieldDensity, string> = {
  default: "px-3 py-2 text-sm",
  compact: "px-3 py-1.5 text-sm",
  roomy: "px-4 py-3 text-sm",
};

const FIELD_SURFACE: Record<FieldSurface, string> = {
  surface: "bg-surface",
  elevated: "bg-surface-elevated",
  transparent: "border-transparent bg-transparent",
};
```

Change wrapper prop types to intersections with `FieldStyleProps`. Each wrapper destructures `density = "default"` and `surface = "surface"`, then uses:

```tsx
className={cn(
  "field-input",
  FIELD_DENSITY[density],
  FIELD_SURFACE[surface],
  className,
)}
```

TextArea also includes `resize-y` before `className`.

- [ ] **Step 4: Run primitive tests**

`rtk npx vitest run src/components/ui/InputField.test.tsx`

Expected: 3 tests PASS.

- [ ] **Step 5: Migrate standard controls**

Apply these exact decisions:

- `CalendarView.tsx`: import `TextInput`; replace date `<input>` with `<TextInput density="compact" className="w-auto" ... />`.
- `GoalsView.tsx`: import `SelectInput`; replace mobile mission `<select>` with `<SelectInput ...>` and preserve options/handlers.
- `NotesView.tsx`: import `TextInput` and `SelectInput`; search uses `surface="elevated"`; project filter uses `surface="elevated"`; compact editor project select uses `density="compact"`. Leave the transparent serif title input raw.
- `MissionsStep.tsx`: import `TextInput`/`SelectInput`; category uses `density="compact" className="w-32"`; title uses default TextInput.
- `AnnualReview.tsx` and `MonthlyCheckIn.tsx`: replace reflection textarea with `<TextArea density="roomy" ... />`.
- `WantsReview.tsx`: replace standard select/input/textarea with wrappers; use `density="compact"` for row controls and `density="roomy"` for Reflection.

Delete duplicated radius/border/background/padding/type classes from migrated controls. Preserve widths, flex behavior, placeholders, focus behavior supplied by the primitive, and all handlers/ARIA labels.

- [ ] **Step 6: Run affected tests**

```powershell
rtk npx vitest run src/components/ui/InputField.test.tsx src/views/CalendarView.test.tsx src/views/GoalsView.test.tsx src/views/NotesView.test.tsx src/components/goals/rituals/WantsReview.test.tsx
```

`src/components/onboarding/steps/MissionsStep.test.tsx` does not exist in the audited baseline. Do not create it: the primitive contract and existing onboarding flow tests cover this migration.

Expected: all existing and new tests PASS.

- [ ] **Step 7: Commit Task 1**

Stage only files listed in Task 1, run `rtk git diff --cached --check`, then commit:

```powershell
rtk git commit -m "refactor: standardize field recipes"
```

---

### Task 2: Consolidate inline status surfaces with `Notice`

**Files:**
- Create: `src/components/ui/Notice.tsx`
- Create: `src/components/ui/Notice.test.tsx`
- Modify: `src/components/ui/LoadErrorNotice.tsx`
- Modify: `src/components/ui/LoadErrorNotice.test.tsx`
- Modify: `src/views/TasksView.tsx`
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/components/calendar/CalendarConnect.tsx`
- Modify affected tests.

**Interfaces:**
- `NoticeTone = "danger" | "warning" | "accent"`.
- Default role remains caller-controlled; errors pass `role="alert"`.
- Notice owns tint, border, radius, and density—not domain copy or actions.

- [ ] **Step 1: Add failing Notice tests**

Create:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Notice } from "./Notice";

describe("Notice", () => {
  it("renders a danger surface from named semantic composites", () => {
    render(<Notice role="alert">Save failed.</Notice>);
    expect(screen.getByRole("alert")).toHaveClass(
      "rounded-md",
      "border-danger-border",
      "bg-danger-surface",
      "text-danger",
    );
  });

  it("supports warning and accent tones", () => {
    const { rerender } = render(<Notice tone="warning">Reconnect.</Notice>);
    expect(screen.getByText("Reconnect.")).toHaveClass(
      "border-warning-border",
      "bg-warning-surface",
      "text-warning",
    );
    rerender(<Notice tone="accent">Guidance.</Notice>);
    expect(screen.getByText("Guidance.")).toHaveClass(
      "border-accent-border-subtle",
      "bg-accent-surface-subtle",
      "text-text",
    );
  });
});
```

Run `rtk npx vitest run src/components/ui/Notice.test.tsx`.

Expected: FAIL because component is absent.

- [ ] **Step 2: Implement Notice**

Create `Notice.tsx`:

```tsx
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

export type NoticeTone = "danger" | "warning" | "accent";

const TONES: Record<NoticeTone, string> = {
  danger: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warning-border bg-warning-surface text-warning",
  accent: "border-accent-border-subtle bg-accent-surface-subtle text-text",
};

interface NoticeProps extends HTMLAttributes<HTMLDivElement> {
  tone?: NoticeTone;
}

export function Notice({ tone = "danger", className, ...props }: NoticeProps) {
  return (
    <div
      className={cn("rounded-md border px-4 py-3 text-sm", TONES[tone], className)}
      {...props}
    />
  );
}
```

- [ ] **Step 3: Migrate existing notices**

- `LoadErrorNotice`: wrap its contents in `<Notice role="alert" className="space-y-3 text-center">`; remove `py-4` and nested `text-danger` because Notice supplies tone.
- `TasksView` and `ProjectDetail`: replace duplicated danger container class stacks with `<Notice role="alert">` while preserving exact text.
- `CalendarConnect`: wrap connection error in `<Notice tone="warning" role="alert" className="mb-4">`.

Do not change success/status messages or form validation placement.

- [ ] **Step 4: Run affected tests**

```powershell
rtk npx vitest run src/components/ui/Notice.test.tsx src/components/ui/LoadErrorNotice.test.tsx src/views/TasksView.test.tsx src/components/projects/ProjectDetail.test.tsx src/components/calendar/CalendarConnect.test.tsx
```

Expected: all PASS; duplicated `border-danger/40 bg-danger/10` uses in TasksView/ProjectDetail are gone.

- [ ] **Step 5: Commit Task 2**

Stage Task 2 files, run `rtk git diff --cached --check`, then:

```powershell
rtk git commit -m "refactor: standardize status notices"
```

---

### Task 3: Share one daily-level selector

**Files:**
- Create: `src/components/goals/DailyLevelChoice.tsx`
- Create: `src/components/goals/DailyLevelChoice.test.tsx`
- Modify: `src/components/goals/DailyCheckInCard.tsx`
- Modify: `src/components/goals/DailySystemList.tsx`
- Modify their tests.

**Interfaces:**
- Exports `DailyLevel = "A" | "B" | "C"`.
- Props: `system`, `selectedLevel`, `pending`, `onSelect`.
- Same pressed, pending, label, glow, press, and transition behavior in both parents.

- [ ] **Step 1: Add failing component tests**

Create:

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DailyLevelChoice } from "./DailyLevelChoice";

const system = {
  id: 7,
  checkpoint_goal_id: 3,
  title: "Move",
  level_a: "Walk",
  level_b: "Train",
  level_c: "Compete",
  active: 1 as const,
  created_at: "2026-07-18",
};

describe("DailyLevelChoice", () => {
  it("announces selection and forwards the chosen level", () => {
    const onSelect = vi.fn();
    render(<DailyLevelChoice system={system} selectedLevel="B" pending={false} onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: "B — Train" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "A — Walk" }));
    expect(onSelect).toHaveBeenCalledWith("A");
  });

  it("disables every choice while its system is pending", () => {
    render(<DailyLevelChoice system={system} selectedLevel={null} pending onSelect={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(3);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("aria-busy", "true");
    }
  });
});
```

Run `rtk npx vitest run src/components/goals/DailyLevelChoice.test.tsx`.

Expected: FAIL because component is absent.

- [ ] **Step 2: Implement the shared selector**

Create:

```tsx
import type { DailySystem } from "../../db/types";
import { cn } from "../../lib/utils";

export type DailyLevel = "A" | "B" | "C";

interface DailyLevelChoiceProps {
  system: DailySystem;
  selectedLevel: DailyLevel | null;
  pending: boolean;
  onSelect: (level: DailyLevel) => void;
}

export function DailyLevelChoice({ system, selectedLevel, pending, onSelect }: DailyLevelChoiceProps) {
  return (
    <div className="flex gap-2" role="group" aria-label={`${system.title} level`}>
      {(["A", "B", "C"] as const).map((level) => {
        const description = level === "A" ? system.level_a : level === "B" ? system.level_b : system.level_c;
        const selected = selectedLevel === level;
        return (
          <button
            key={level}
            type="button"
            disabled={pending}
            aria-busy={pending || undefined}
            aria-pressed={selected}
            aria-label={`${level} — ${description}`}
            onClick={() => onSelect(level)}
            className={cn(
              "pressable flex-1 rounded-md border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-[var(--motion-duration-base)] disabled:cursor-wait",
              selected
                ? "motion-glow-pulse border-accent bg-accent text-accent-foreground"
                : "border-border bg-surface text-text-secondary hover:border-accent-border-hover",
            )}
          >
            <span className="block text-xs font-bold">{level}</span>
            <span className="block text-xs">{description}</span>
          </button>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 3: Migrate `DailyCheckInCard`**

Import the shared component/type:

```tsx
import { DailyLevelChoice, type DailyLevel } from "./DailyLevelChoice";
```

Delete the local `type Level` and change the `logs` state and `handleLog` parameter from `Level` to `DailyLevel`. Inside the existing details disclosure, replace the entire `div` whose `role="group"` wraps the local A/B/C map with:

```tsx
<div className="mt-3">
  <DailyLevelChoice
    system={system}
    selectedLevel={selectedLevel}
    pending={pending}
    onSelect={(level) => void handleLog(system, level)}
  />
</div>
```

Keep the existing `cn` import because the engaged-count text still uses it.

- [ ] **Step 4: Migrate `DailySystemList` with an explicit pending-write contract**

Change its type import and add the shared import:

```tsx
import type { DailySystem } from "../../db/types";
import { DailyLevelChoice, type DailyLevel } from "./DailyLevelChoice";
```

Delete the `cn` import. Change the logs state and add pending state:

```tsx
const [logs, setLogs] = useState<Record<number, DailyLevel | null>>({});
const [pendingSystemIds, setPendingSystemIds] = useState<Set<number>>(
  () => new Set(),
);
```

Inside `load`, change `logMap` to `Record<number, DailyLevel | null>`. Replace `handleLog` completely with:

```tsx
const handleLog = async (systemId: number, level: DailyLevel) => {
  if (pendingSystemIds.has(systemId)) return;

  const previousLevel = logs[systemId] ?? null;
  const nextLevel = previousLevel === level ? null : level;
  const systemTitle = systems.find((system) => system.id === systemId)?.title ?? "daily system";
  const today = formatLocalDateKey();

  setError(null);
  setLogs((current) => ({ ...current, [systemId]: nextLevel }));
  setPendingSystemIds((current) => new Set(current).add(systemId));

  try {
    if (nextLevel === null) {
      await dailySystemsRepo.clearDailyLevel(systemId, today);
    } else {
      await dailySystemsRepo.logDailyLevel(systemId, today, nextLevel);
    }
  } catch {
    setLogs((current) => ({ ...current, [systemId]: previousLevel }));
    setError(`Couldn't save ${systemTitle}. Try again.`);
  } finally {
    setPendingSystemIds((current) => {
      const next = new Set(current);
      next.delete(systemId);
      return next;
    });
  }
};
```

Replace the local A/B/C button-map `div` with:

```tsx
<DailyLevelChoice
  system={sys}
  selectedLevel={logs[sys.id] ?? null}
  pending={pendingSystemIds.has(sys.id)}
  onSelect={(level) => void handleLog(sys.id, level)}
/>
```

- [ ] **Step 5: Run focused behavior tests**

```powershell
rtk npx vitest run src/components/goals/DailyLevelChoice.test.tsx src/components/goals/DailyCheckInCard.test.tsx src/components/goals/DailySystemList.test.tsx
```

Expected: all PASS; both parents render the same three-button contract; repeated clicks during a pending write are ignored.

- [ ] **Step 6: Commit Task 3**

Stage Task 3 files, run `rtk git diff --cached --check`, then:

```powershell
rtk git commit -m "refactor: share daily level choice contract"
```

---

### Task 4: Consolidate Project and Mission interactive cards

**Files:**
- Create: `src/components/ui/InteractiveCard.tsx`
- Create: `src/components/ui/InteractiveCard.test.tsx`
- Modify: `src/components/projects/ProjectCard.tsx`
- Modify: `src/components/projects/ProjectCard.test.tsx`
- Modify: `src/components/goals/MissionCard.tsx`
- Modify: `src/components/goals/MissionCard.test.tsx`

**Interfaces:**
- `InteractiveCard` is a button, not a generic div.
- Props include optional `selected?: boolean` and standard button props.
- Owns 20px comfortable inset, surface, border, radius, transition, press, hover, selected styling.

- [ ] **Step 1: Add failing primitive tests**

Create:

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InteractiveCard } from "./InteractiveCard";

describe("InteractiveCard", () => {
  it("owns the standard interactive surface recipe", () => {
    render(<InteractiveCard>Project</InteractiveCard>);
    expect(screen.getByRole("button", { name: "Project" })).toHaveClass(
      "rounded-lg",
      "border-border",
      "bg-surface",
      "p-card-comfortable",
      "pressable",
    );
  });

  it("uses named selected-state composites", () => {
    render(<InteractiveCard selected>Mission</InteractiveCard>);
    expect(screen.getByRole("button", { name: "Mission" })).toHaveClass(
      "border-accent-border-hover",
      "bg-accent-surface-subtle",
    );
  });
});
```

- [ ] **Step 2: Implement the primitive**

```tsx
import { forwardRef } from "react";
import { cn } from "../../lib/utils";

interface InteractiveCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export const InteractiveCard = forwardRef<HTMLButtonElement, InteractiveCardProps>(
  ({ selected = false, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn(
        "pressable rounded-lg border bg-surface p-card-comfortable text-left transition-[background-color,border-color,color] duration-[var(--motion-duration-base)]",
        selected
          ? "border-accent-border-hover bg-accent-surface-subtle"
          : "border-border hover:border-accent-border-hover hover:bg-surface-elevated",
        className,
      )}
      {...props}
    />
  ),
);
InteractiveCard.displayName = "InteractiveCard";
```

- [ ] **Step 3: Migrate ProjectCard and MissionCard**

Replace each root `<button>` with `InteractiveCard`, preserving handlers, ARIA, and children. Mission passes `selected={isActive}` and retains `aria-pressed={isActive}`. Delete root recipe classes and imports no longer used. Neither domain component may contain `p-5`, `rounded-card`, `border-accent/50`, `bg-accent/5`, or `hover:border-accent/40` afterward.

- [ ] **Step 4: Update and run tests**

Update ProjectCard/MissionCard tests to assert `p-card-comfortable`, `rounded-lg`, and named state composites. Run:

```powershell
rtk npx vitest run src/components/ui/InteractiveCard.test.tsx src/components/projects/ProjectCard.test.tsx src/components/goals/MissionCard.test.tsx
```

Expected: all PASS.

- [ ] **Step 5: Commit Task 4**

Stage Task 4 files, check staged diff, commit:

```powershell
rtk git commit -m "refactor: standardize interactive cards"
```

---

### Task 5: Share dialog backdrop and surface geometry

**Files:**
- Create: `src/components/ui/DialogSurface.tsx`
- Create: `src/components/ui/DialogSurface.test.tsx`
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`
- Modify: `src/components/search/SearchPalette.tsx`
- Modify: `src/components/search/SearchPalette.test.tsx`

**Interfaces:**
- `DialogBackdrop` owns overlay entry and semantic scrim.
- `DialogSurface` forwards a div ref and owns dialog radius/border/elevation/motion.
- Search remains the sole caller adding `glass`.

- [ ] **Step 1: Add failing primitive tests**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DialogBackdrop, DialogSurface } from "./DialogSurface";

describe("dialog surfaces", () => {
  it("uses the semantic scrim", () => {
    render(<DialogBackdrop data-testid="backdrop" />);
    expect(screen.getByTestId("backdrop")).toHaveClass("motion-overlay-enter", "bg-scrim");
  });

  it("uses the canonical elevated surface", () => {
    render(<DialogSurface role="dialog">Dialog</DialogSurface>);
    expect(screen.getByRole("dialog")).toHaveClass(
      "motion-dialog-enter",
      "rounded-lg",
      "border-border",
      "shadow-lift",
    );
  });
});
```

- [ ] **Step 2: Implement the primitives**

```tsx
import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

export function DialogBackdrop({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("motion-overlay-enter absolute inset-0 bg-scrim", className)} {...props} />;
}

export const DialogSurface = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("motion-dialog-enter rounded-lg border border-border shadow-lift", className)}
      {...props}
    />
  ),
);
DialogSurface.displayName = "DialogSurface";
```

- [ ] **Step 3: Migrate ConfirmDialog and SearchPalette**

- Both retain their fixed positioning wrapper.
- Replace local backdrop divs with `DialogBackdrop` and preserve `onMouseDown` behavior.
- Replace dialog surface divs with `DialogSurface`; preserve refs, roles, ARIA, key handlers, and click propagation.
- Confirm adds `bg-surface p-6`.
- Search adds `glass relative w-full max-w-xl`; only Search source contains `glass`.

- [ ] **Step 4: Run focused tests and UI guard**

```powershell
rtk npx vitest run src/components/ui/DialogSurface.test.tsx src/components/ui/ConfirmDialog.test.tsx src/components/search/SearchPalette.test.tsx
rtk npm run check:ui-patterns
```

Expected: all PASS; focus-trap and Escape tests remain green; glass allowlist remains satisfied.

- [ ] **Step 5: Commit Task 5**

Stage Task 5 files, check staged diff, commit:

```powershell
rtk git commit -m "refactor: share dialog surface tokens"
```

---

### Task 6: Adopt standard rail widths and stable Calendar page composition

**Files:**
- Modify: `src/views/HomeView.tsx`, `src/views/HomeView.test.tsx`
- Modify: `src/views/NotesView.tsx`, `src/views/NotesView.test.tsx`
- Modify: `src/views/GoalsView.tsx`, `src/views/GoalsView.test.tsx`
- Modify: `src/views/CalendarView.tsx`, `src/views/CalendarView.test.tsx`
- Modify: `src/components/calendar/CalendarConnect.tsx`, `src/components/calendar/CalendarConnect.test.tsx`

**Interfaces:**
- Home and Notes use `--layout-rail-standard:18rem`.
- Goals uses `--layout-rail-compact:16rem`.
- Every Calendar connection state stays inside PageContainer and keeps one PageHeader.

- [ ] **Step 1: Add failing layout assertions**

Make these exact test edits:

1. In `HomeView.test.tsx`, inside `uses the shared wide container and stable responsive composition`, replace the existing `expect(grid).toHaveClass(...)` call with:

```tsx
expect(grid).toHaveClass(
  "grid-cols-1",
  "gap-8",
  "desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]",
);
```

2. In `NotesView.test.tsx`, append this test inside `describe("NotesView discovery and project links", ...)`, whose `beforeEach` already supplies notes and projects:

```tsx
it("uses the standard notes rail width", async () => {
  render(<NotesView />);
  const notesList = await screen.findByRole("complementary", {
    name: "Notes list",
  });
  expect(notesList.parentElement).toHaveClass(
    "desk:grid-cols-[var(--layout-rail-standard)_minmax(0,1fr)]",
  );
});
```

3. In `GoalsView.test.tsx`, inside `uses a native mission switcher below desk and a vertical rail at desk`, replace the existing `expect(desktopRail).toHaveClass(...)` call with:

```tsx
expect(desktopRail).toHaveClass(
  "hidden",
  "desk:flex",
  "desk:w-[var(--layout-rail-compact)]",
  "desk:flex-col",
);
```

4. In `CalendarView.test.tsx`, add this assertion to the existing `renders loading status while authentication is checked` test after `render(<CalendarView />)`:

```tsx
expect(screen.getByRole("heading", { name: "Calendar" })).toBeInTheDocument();
```

5. In both existing `CalendarConnect.test.tsx` tests, assert the state heading has level 3. Add the matching assertion immediately after rendering:

```tsx
expect(
  screen.getByRole("heading", { name: "Connect Google Calendar", level: 3 }),
).toBeInTheDocument();
```

For the not-configured test, use the same assertion shape with the exact name `Google Calendar isn't configured in this build.`.

Expected: layout assertions and Calendar header test FAIL.

- [ ] **Step 2: Replace rail values**

- Home: `18rem` → `var(--layout-rail-standard)` in its desktop grid template.
- Notes: `280px` → `var(--layout-rail-standard)`.
- Goals: `desk:w-64` → `desk:w-[var(--layout-rail-compact)]`.

- [ ] **Step 3: Make Calendar composition stable**

Delete all early return branches after the `useEffect`. Keep the state and `checkConnection` logic unchanged. Replace the remaining render body with this complete composition. Task 1 already imported `TextInput`; do not restore a raw date input:

```tsx
return (
  <PageContainer>
    <PageHeader
      title="Calendar"
      action={
        status === "connected" ? (
          <TextInput
            type="date"
            aria-label="Choose date"
            value={today}
            onChange={(event) => setToday(event.target.value)}
            density="compact"
            className="w-auto"
          />
        ) : undefined
      }
    />
    {status === "loading" && (
      <div role="status" className="text-center text-sm text-text-tertiary">
        Checking Calendar connection…
      </div>
    )}
    {status === "error" && (
      <LoadErrorNotice
        message="Couldn't check Calendar connection."
        onRetry={() => void checkConnection()}
      />
    )}
    {(status === "disconnected" || status === "not-configured") && (
      <CalendarConnect onConnected={() => setStatus("connected")} />
    )}
    {status === "connected" && <CalendarEventList date={today} />}
  </PageContainer>
);
```

Remove early returns. CalendarConnect keeps its internal `max-w-md` content measure but changes both `<h2>` elements to `<h3 className="mb-2 text-lg font-semibold text-text">`, because PageHeader now owns the page title.

- [ ] **Step 4: Run layout/state tests**

```powershell
rtk npx vitest run src/views/HomeView.test.tsx src/views/NotesView.test.tsx src/views/GoalsView.test.tsx src/views/CalendarView.test.tsx src/components/calendar/CalendarConnect.test.tsx
```

Expected: all PASS; Calendar has one stable page heading in all states.

- [ ] **Step 5: Commit Task 6**

Stage Task 6 files, check staged diff, commit:

```powershell
rtk git commit -m "refactor: standardize page and rail placement"
```

---

### Task 7: Document component contracts and run release verification

**Files:**
- Modify: `DESIGN.md`

- [ ] **Step 1: Add the component-token contract**

Add under Layout/Focus rules:

```markdown
## Component token recipes

- Standard fields use `TextInput`, `TextArea`, or `SelectInput` with explicit `density` and `surface` props. Raw controls are reserved for transparent editor/search/tag inputs, checkboxes/radios, and controls whose structure cannot match the field primitive.
- Inline status containers use `Notice`; callers own copy, role, and actions.
- Daily A/B/C choices use `DailyLevelChoice` everywhere.
- Project and Mission selectable surfaces use `InteractiveCard` with the 20px comfortable inset.
- Modal/search backdrops and elevated surfaces use `DialogBackdrop` and `DialogSurface`; Search alone adds `glass`.
- Home/Notes support rails use 18rem; Goals' mission rail uses 16rem.
```

- [ ] **Step 2: Run focused integration tests**

```powershell
rtk npx vitest run src/components/ui/InputField.test.tsx src/components/ui/Notice.test.tsx src/components/goals/DailyLevelChoice.test.tsx src/components/ui/InteractiveCard.test.tsx src/components/ui/DialogSurface.test.tsx src/views/CalendarView.test.tsx
```

Expected: all PASS.

- [ ] **Step 3: Run the complete gate**

```powershell
rtk npm run check
```

Expected: full build and all checks/tests exit `0`.

- [ ] **Step 4: Commit documentation**

```powershell
rtk git add DESIGN.md
rtk git diff --cached --check
rtk git commit -m "docs: define component token recipes"
```

## Plan 3 Completion Gate

- Repeated standard fields use typed recipes.
- Repeated notices, daily choices, interactive cards, and dialog surfaces have one owner each.
- Home/Notes/Goals rail widths use named values.
- Calendar state changes no longer replace page placement/header vocabulary.
- Existing behavior/ARIA tests remain green.
- `rtk npm run check` exits `0`.

Stop after this gate. Execute Plan 4 only from a clean review checkpoint.
