---
timestamp: 2026-07-18T01-16-31Z
slug: src-views-goalsview-tsx
target: GoalsView
total_score: 27
p0_count: 0
p1_count: 2
---
Method: dual-agent (A: /root/goals_impeccable_critique/assessment_a · B: /root/goals_impeccable_critique/assessment_b_post_a)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---|---:|---|
| 1 | Visibility of System Status | 2/4 | Goal loading/saves have no status; switching can leave prior cards visible (`src/views/GoalsView.tsx:76-93`, `128-161`). |
| 2 | Match System / Real World | 3/4 | Human terms and empty-state explanation work, but the Mission → Goal → Checkpoint → System model lacks a concise map. |
| 3 | User Control and Freedom | 3/4 | Forms cancel and destructive actions confirm; there is no undo after the cascading goal deletion. |
| 4 | Consistency and Standards | 3/4 | Shared visual system is coherent, but mission cards select while similarly styled goal cards edit (`:200-206`, `:299-301`). |
| 5 | Error Prevention | 2/4 | Form guards and cascade copy are good, but unguarded async responses can attach stale goals to the newly selected mission (`:76-93`). |
| 6 | Recognition Rather Than Recall | 3/4 | Counts, labels, and disclosure help, yet users must infer full-card edit and retain the hierarchy across child views. |
| 7 | Flexibility and Efficiency | 2/4 | No visible shortcuts, bulk management, or rapid path; Ctrl+Enter is present but undiscoverable in the forms. |
| 8 | Aesthetic and Minimalist Design | 3/4 | Calm, restrained design and progressive disclosure; rituals, management, selection, and content compete in the established state. |
| 9 | Error Recovery | 3/4 | Plain errors/retry and preserved form work are good, but errors do not identify the failed operation/entity. |
| 10 | Help and Documentation | 3/4 | Empty state and form guidance are good; the working hierarchy is not persistently explained at the management point. |
| **Total** | | **27/40** | **Acceptable — significant improvement needed before the experience feels effortless.** |

## Anti-Patterns Verdict

**LLM assessment:** This does not read as AI-generated at a glance. It has a coherent product register: a restrained graphite/sage palette, compact typography, tokenized components, semantic cards, and purposeful disclosure. It avoids gradient text, decorative glass, warm-cream default surfaces, hero metrics, generic repeated-card grids, decorative grids, and blanket page choreography.

The risk is product genericness rather than AI slop. The interface gives nearly equal weight to the page title, three rituals, mission selection, mission administration, goal cards, and substructures. It does not make direction → goal → checkpoint → daily system feel immediate. A technical tension also exists: inline forms use `Card variant="elevated"` at `src/views/GoalsView.tsx:251-290`, whose definition combines a border and `shadow-lift` (`src/components/ui/Card.tsx:12-15`). That matches the project elevation ladder but conflicts with the critique skill's strict wide-shadow anti-pattern; treat it as a system-level P3, not the surface's main defect.

**Deterministic scan:** Assessment B reran `detect.mjs --json src/views/GoalsView.tsx` after Assessment A. Raw result: `[]`; 0 findings, locations, or rule names. No detector false positives. The clean scan corroborates the absence of mechanical anti-patterns, but does not test hierarchy, async truthfulness, or interaction semantics.

**Visual overlays:** No reliable user-visible overlay is available. No callable browser/Chrome control tool was exposed, so mutable script injection, `[Human]` visibility, console logs, and screenshots could not be performed. Static review plus the clean deterministic scan were the fallback signals.

## Overall Impression

This is a careful, calm foundation with unusually responsible destructive flows. Its single biggest opportunity is to turn a competent management surface into a legible planning flow: make the current mission and next meaningful move unmistakable, then subordinate reviews and administration.

## What's Working

1. **The first-run state is excellent.** `Define your directions` offers plain language and one low-pressure action (`src/views/GoalsView.tsx:184-191`).
2. **Destructive work earns trust.** Mission deletion is blocked while it has goals (`:230-240`); goal deletion names exact cascading effects (`:164-166`); `ConfirmDialog` provides focus management, Escape, cancel, and busy handling (`src/components/ui/ConfirmDialog.tsx:28-83`).
3. **The surface speaks the project system.** It consistently uses `PageHeader`, `Button`, `Card`, tokenized colors, focus styling, compact motion, and semantic disclosure attributes (`src/views/GoalsView.tsx:168-178`, `:299-335`; `src/index.css:203-224`, `:285-311`).

## Priority Issues

### P1 — Mission switching can show and act on the wrong goals

- **What:** `loadBigGoals` neither clears old cards nor guards results with a request identity (`src/views/GoalsView.tsx:76-93`). Mission A’s enrichment can finish after Mission B is selected and render A’s cards under B’s heading (`:217-222`, `:299-301`).
- **Why it matters:** It breaks the mental model and can cause editing/deleting a goal the person believes belongs to the selected mission.
- **Fix:** Clear/mark goals pending on selection; guard commits by mission id/abort sequence; render a goal-list skeleton and “Loading goals for [mission],” never old cards.
- **Suggested command:** `$impeccable harden`

### P1 — Creating a mission leaves the user in the old mission context

- **What:** Creation reloads missions (`:128-141`), but selection is only initialized on first load (`:65-68`); the new mission is neither selected nor confirmed.
- **Why it matters:** A first-timer can add their next goal to the previous mission or think the new mission vanished.
- **Fix:** Return/select the created mission (or find it after reload), focus/scroll its card, announce “Mission created — now planning [name],” and present the next natural action.
- **Suggested command:** `$impeccable onboard`

### P2 — The screen has no dominant planning task

- **What:** Three periodic rituals precede the workspace (`:178`) and seven high-level actions compete in the established state (`:170-178`, `:217-247`).
- **Why it matters:** Reflection becomes a distraction for someone arriving to inspect or advance a goal. The calm tone becomes indecisive.
- **Fix:** Move rituals into a quiet Reviews section/menu; foreground the selected mission, its next checkpoint, and one clear action. Put Edit/Delete in low-emphasis overflow; reserve the accent-filled action for New Goal.
- **Suggested command:** `$impeccable layout`

### P2 — The hierarchy is taught locally, not made legible globally

- **What:** Mission, Goal, Checkpoint, Guardrail, daily system, and logs span nested components (`:164-166`, `:299-335`; `src/components/goals/CheckpointList.tsx:70-95`) without a compact relationship model. “Show checkpoints” reveals guardrails too (`:302-335`).
- **Why it matters:** People must retain taxonomy while deciding what to add. The disclosure label promises less than it reveals.
- **Fix:** Add a one-line trail below the selected mission: “Mission → goals → checkpoints → daily systems,” calling out guardrails as protection, not a peer step. Rename disclosure to “Show plan” or split the sections.
- **Suggested command:** `$impeccable clarify`

### P2 — Selection and edit affordances rely on visual inference

- **What:** `MissionCard` shows state only with CSS (`src/components/goals/MissionCard.tsx:25-33`) and lacks `aria-pressed`/current-state semantics. `BigGoalCard` is a full-button editor (`src/components/goals/BigGoalCard.tsx:11-14`) while a nearby text control opens the plan (`src/views/GoalsView.tsx:299-316`).
- **Why it matters:** Keyboard/screen-reader users are not told which mission is selected; all users must learn that similar cards have different jobs.
- **Fix:** Use a single-choice tablist/radio pattern or at minimum `aria-pressed`; label goal-card intent “Edit goal: …”; make “View plan” explicit.
- **Suggested command:** `$impeccable audit`

## Persona Red Flags

### Alex — impatient power user

- Mission switching can show stale cards (`src/views/GoalsView.tsx:76-93`), which destroys trust.
- There are no visible shortcuts, rapid switching, or bulk management. Ctrl+Enter exists but is undiscoverable (`MissionForm.tsx:46`; `BigGoalForm.tsx:42`).
- New-mission creation needs a manual reselect before the natural next step (`GoalsView.tsx:128-141`, `:65-68`).

### Jordan — confused first-timer

- The empty state defines a mission, but the next action after creating one is not confirmed or guided.
- Monthly Check-in, Wants Review, and Annual Review appear before their relationship to goals is explained (`RitualLauncher.tsx:38-61`).
- Jordan must infer that mission cards select, goal cards edit, and the smaller control reveals the actionable plan.

### Sam — accessibility-dependent user

- Mission selection state is visual only; buttons do not expose `aria-pressed`, `aria-current`, tab semantics, or a selection announcement (`MissionCard.tsx:25-33`; `GoalsView.tsx:194-208`).
- Goal disclosure is correctly labeled with `aria-expanded`/`aria-controls` (`GoalsView.tsx:302-316`), and dialogs handle focus/Escape well.
- Async changes are not announced. Add an `aria-live="polite"` status for loading, creation, and completion (`GoalsView.tsx:76-93`, `:128-161`).

## Minor Observations

- The below-`desk` mission strip has 14rem cards and horizontal overflow but no continuation cue (`src/views/GoalsView.tsx:194-208`).
- Delete mission is nearby even though missions with goals cannot be deleted; its recovery copy refers to moving goals but the view provides no move-goal affordance (`:230-240`).
- The selected category is too weak at `text-xs text-text-tertiary` (`:220-221`) to orient someone moving across life areas.
- Form closure is the only success feedback; that is too subtle for a first-time goal-setting flow.
- Goal descriptions truncate at two lines (`src/components/goals/BigGoalCard.tsx:21`); make full reflective context easy to reach.
- N+1 goal enrichment calls three repositories per goal (`src/views/GoalsView.tsx:80-87`), amplifying the status/race issue.
- Checkpoint completion has a good accessible role/label but no local busy state (`src/components/goals/CheckpointList.tsx:56-66`).
- Existing tests cover responsive classes, errors, delete dialogs, and disclosure ARIA, but not mission-switch race, post-create selection, selected-mission semantics, or save announcements (`GoalsView.test.tsx:74-354`).

## Questions to Consider

- Is the primary job here to plan the next step, maintain the whole life map, or initiate a review ritual? It currently tries to do all three.
- Should a mission be a durable sidebar-level context rather than a horizontal card carousel, especially with an 800px minimum window?
- What changes if the page leads with “the next meaningful move” instead of management controls and reviews?
- Can guardrails become a visible promise on each goal instead of a hidden subtree?
- If someone creates a mission to state a direction, why should the product ever leave them looking at a different one?
