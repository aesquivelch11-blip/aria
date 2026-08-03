# Goals Tab Layout Redesign

**Date:** 2026-07-30
**Scope:** Structural redesign of the Goals tab
**Mode:** Operate
**Design system:** Existing Aria system in `DESIGN.md`

## Problem

The Goals tab has the right domain objects but presents them as a generic CRUD
screen. A user selects a mission, sees a goal card, and must open several
disclosures to discover the plan. The page header, mission rail, goal actions,
and Reviews section compete for attention. Repeated labels also make it unclear
which item is the current context.

The product model already describes a clear method:

```text
life direction -> proxy goal -> milestone -> daily system
```

Guardrails protect the goal, and Reviews provide periodic reflection. The
layout must make this path visible without adding new metrics or new domain
persistence.

The existing methodology data is the source of truth:

- `src/lib/goalGuidance.ts` defines Bloom's three areas and Brooks' four pillars.
- `PROXY_GOAL_CRITERIA` defines non-zero-sum, approach-oriented, and
  non-positional goal guidance.
- `BigGoalForm` stores the goal, description, and who the goal serves.
- `BigGoalCard` already exposes the next checkpoint, milestone count, and
  guardrail count.
- `CheckpointList` already owns ordered milestones and their daily systems.

## Goals

1. Make the active life direction unmistakable.
2. Put one primary next action beside the selected direction's goals.
3. Expose the next milestone in each collapsed goal summary.
4. Keep detailed planning progressive rather than rendering every control at
   once.
5. Separate planning, administration, and periodic review.
6. Preserve the existing visual identity, data model, deep links, and error
   behavior.

## Non-goals

- Do not add a progress score, chart, balance metric, or goal-quality rating.
- Do not persist methodology criteria as new goal fields.
- Do not add a new database table, repository boundary, or navigation system.
- Do not replace the Aria visual world, typography, color tokens, or ambience.
- Do not redesign the review ritual content itself.

## Spatial Thesis

The selected direction owns the page. The reading order is:

```text
direction selector -> selected direction -> goals -> next milestone -> plan
```

The desktop layout uses a compact mission rail and a single linear workspace.
The rail provides orientation; the workspace provides action. Related goal
information stays together, while Reviews and mission administration remain
secondary.

The page uses deliberate density contrast:

- Compact direction rows support scanning and switching.
- The selected direction receives generous context spacing.
- Goal summaries remain dense enough to compare.
- Only one goal plan expands at a time.

## Layout

### Page Header

The header remains `Goals`, but its action hierarchy changes:

- `New mission` remains the secondary page-header action for direction
  management.
- At desktop widths, `Reviews` moves into a quiet secondary region directly
  below the page header, before the direction workspace. Its closed state
  remains one compact trigger.
- `Add goal` is not a page-level action. It belongs beside `Goals in this
  direction` in the selected workspace.

The existing `PageHeader` action slot remains sufficient. No shared page-header
abstraction is required.

### Direction Navigator

Keep the existing desktop rail width, `var(--layout-rail-compact)`, and the
existing `desk:` breakpoint.

- Label the group `Missions` and place the supporting text `Your directions`
  directly beneath that label. Keep the product term `Mission` in forms and
  existing deep-link semantics.
- Render missions as compact selectable rows rather than equally weighted
  content cards.
- Each row shows the category marker, mission title, and goal count.
- The active row uses the accent selected state and retains `aria-pressed`.
- The entire row selects the mission. Edit remains an explicit action in the
  selected context, not an ambiguous card affordance.

Below `desk:`, retain a labeled native mission selector. The DOM order must
remain direction selector followed by the selected workspace.

### Selected Direction Context

The main workspace begins with one context block containing:

- category;
- mission title;
- mission description, when present;
- explicit mission edit action.

The block is followed by a distinct section heading:

```text
Goals in this direction                         Add goal
```

This creates the bridge between the selected mission and the goal list. The
selected mission remains the focal point, as required by the existing Goals
workspace contract.

### Goal Summaries

Keep one summary surface per goal, but remove ambiguity between selection,
editing, and plan disclosure.

Each collapsed summary exposes, in this order:

1. goal title;
2. description, when present;
3. `Serves: ...`, when present;
4. `Next milestone: ...`, when present;
5. milestone and guardrail counts;
6. `Open plan` and an explicitly labeled edit action.

Use `Next milestone` as the visible label for the existing
`next_checkpoint_title` field. Do not calculate or display a new progress
value.

The summary is not itself an edit control. `Open plan` is the plan disclosure;
the edit button edits the goal fields. Keep one expanded goal at a time.

### Expanded Plan

The expanded plan keeps the existing child-list ownership but makes the order
explicit:

1. Milestones
2. Guardrails
3. Daily systems within each milestone

The visible control is `Open plan` / `Close plan`, not `View plan`, because the
disclosure opens an actionable plan rather than a read-only preview.

Milestone rows continue to support completion, ordering, editing, moving, and
deletion. Daily systems remain nested under their owning milestone. Guardrails
remain associated with the goal and do not appear as a competing goal type.

### Reviews

Move the existing `RitualLauncher` from the bottom of the page to directly
below `PageHeader` at desktop widths, before the direction navigator and
selected workspace. At widths below `desk:`, render it after the selected
workspace so the direction and goals remain the first task path. Its closed
`Reviews` trigger is the quiet top-level review affordance. Keep the current
disclosure and ritual implementations.

- Show the monthly prompt in this region only when a check-in is due.
- Keep Monthly Check-in, Wants Review, Annual Review, and history behind the
  existing Reviews disclosure.
- Do not let Reviews push the active planning workspace below the fold when no
  prompt is due.

## User Flows

### First Setup

1. The empty page explains that missions are life directions.
2. The user creates a mission.
3. The new mission becomes selected immediately.
4. The selected workspace presents the empty goal state and `Add goal`.
5. The user creates a proxy goal using the existing guidance panel.
6. The new goal appears in the selected direction.
7. The user opens its plan, adds a milestone, and adds a daily system to that
   milestone.

The post-save state must preserve the user's context and make the next step
obvious. It must not leave a newly created mission hidden behind the previous
selection.

### Daily Planning

1. The user opens Goals and returns to the last selected direction when it
   still exists.
2. The selected direction's goals are visible without opening a plan.
3. The next milestone leads the scan.
4. The user opens one plan and acts on a milestone or daily system.

Persist only the selected mission ID using the platform's existing local
storage capability. If it is missing or invalid, fall back to the current
valid mission and then the first mission.

### Review

1. The user activates Reviews from the quiet header action.
2. A due monthly check-in receives the strongest emphasis in that region.
3. Other review types remain one level behind the disclosure.
4. Closing or completing a review returns the user to the same direction and
   goal context.

### Edit and Delete

- Mission editing is initiated from the selected direction context.
- Goal editing is initiated from the goal summary.
- Milestone editing and ordering stay inside the expanded plan.
- Destructive actions retain the existing confirmation, consequence copy, and
  repository integrity guards.

## Responsive Behavior

At desktop widths, use the vertical mission rail and main workspace.

At widths below `desk:`:

1. labeled native mission selector;
2. selected direction context;
3. `Goals in this direction` heading and `Add goal`;
4. goal summaries and the optional expanded plan;
5. Reviews.

The primary action must remain visible beside the goals heading or immediately
below it when the viewport is narrow. Long mission and goal titles wrap rather
than overflow. Touch targets remain at least the existing component minimum.

The visual order, DOM order, keyboard order, and assistive-technology order
must match. Mission switching replaces old goal content with the existing
mission-named skeleton; stale responses must not reattach goals to a new
selection.

## Accessibility

- Keep the mission group labeled and its controls `aria-pressed`.
- Give the selected workspace a stable heading relationship.
- Keep `aria-expanded` and `aria-controls` on plan disclosures.
- Use labels that distinguish `Edit mission`, `Edit goal`, and `Edit milestone`.
- Announce mission switches, saves, failures, and plan mutations through the
  existing live-region patterns.
- Preserve the global focus ring and keyboard reachability of every action.
- Do not use category color as the only indicator of the selected direction.

## Data and Error Behavior

No repository or schema change is required for the layout.

- Mission loading remains independent from goal loading.
- Goal loading remains scoped to the selected mission and uses the existing
  request sequence guard.
- New missions select themselves after a successful save.
- Goal and mission forms remain mounted after failed saves so user input is not
  lost.
- Child milestone and guardrail mutations refresh the parent goal summary.
- Empty states remain actionable and use the existing `EmptyState` component.
- Deep links to missions, goals, and milestones override the stored selected
  mission and preserve the existing expansion behavior.

## Implementation Surface

Expected files:

- Modify `src/views/GoalsView.tsx` for the page structure, action placement,
  selected-mission persistence, and review placement.
- Modify `src/components/goals/MissionCard.tsx` for compact direction-row
  presentation. Keep it as the existing mission-selector component; do not add
  a second direction-card component.
- Modify `src/components/goals/BigGoalCard.tsx` for the summary order and
  `Open plan` / `Next milestone` labels.
- Modify `src/components/goals/rituals/RitualLauncher.tsx` only if its current
  wrapper needs a placement-neutral presentation.
- Update `src/views/GoalsView.test.tsx` and focused component tests for the new
  flows and labels.

Do not introduce a new layout component for a single use. Reuse the existing
`PageContainer`, `PageHeader`, `MissionCard`, `BigGoalCard`, `EmptyState`,
`InlineForm`, and input primitives.

## Verification

Automated coverage should prove:

- a newly created mission becomes selected;
- the selected mission ID is restored when valid and ignored when stale;
- `Add goal` appears in the selected-direction context;
- the next milestone appears in the collapsed summary;
- only one goal plan is expanded;
- Reviews remains available without competing with the primary goal action;
- mobile uses the native mission selector and preserves the specified DOM order;
- loading, empty, save-error, and stale-request states retain their current
  behavior;
- deep links still select the owning mission and expand the owning goal.

Manual checks should cover the default 1200x800 window, the 800x600 minimum
window, a narrow phone-sized viewport, long localized titles, seven missions,
empty missions, many goals, and keyboard-only navigation.

Run the repository's existing checks and the Impeccable layout detector over
the changed UI before implementation is considered complete.

## Approval Boundary

This document describes the approved layout direction only. It does not
authorize implementation changes until the written spec has been reviewed.
