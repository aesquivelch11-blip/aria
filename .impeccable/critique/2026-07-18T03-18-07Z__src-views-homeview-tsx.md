---
target: src/views/HomeView.tsx
total_score: 23
p0_count: 0
p1_count: 2
timestamp: 2026-07-18T03-18-07Z
slug: src-views-homeview-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---|---:|---|
| 1 | Visibility of System Status | 2/4 | Supporting widgets can fail or load with no visible status. |
| 2 | Match System / Real World | 3/4 | “Today’s Tasks” is clear; “Your Directions” and A/B/C systems require learned product language. |
| 3 | User Control and Freedom | 2/4 | Task completion is reversible, but Home summaries do not reliably continue into their underlying work. |
| 4 | Consistency and Standards | 3/4 | Tokens and card system are cohesive; Home bypasses the PageContainer contract and click feedback varies. |
| 5 | Error Prevention | 2/4 | Blank quick-add is prevented, but state-writing controls lack visible in-flight protection and confirmation. |
| 6 | Recognition Rather Than Recall | 3/4 | Scan-friendly labels; compact task rows hide the overdue/due-today cue. |
| 7 | Flexibility and Efficiency | 2/4 | Quick capture helps, but task opening is broad and goals/reminders are dead-end summaries. |
| 8 | Aesthetic and Minimalist Design | 3/4 | Calm, disciplined system; populated Home becomes a same-weight widget stack. |
| 9 | Error Recovery | 2/4 | Root, focus, quick-add, and calendar recover; supporting widgets fail silently. |
| 10 | Help and Documentation | 1/4 | No Home-level explanation of Daily Systems or its A/B/C choice. |
| **Total** | | **23/40** | **Acceptable — significant improvements needed before users are happy.** |

## Anti-Patterns Verdict

**Does this look AI-generated?** **No, with a structural caution.** The graphite/sage palette, restrained serif greeting, semantic icons, modest radii, and lack of gradients/glass/hero metrics avoid the usual AI tells. The risk is the generic rounded-card dashboard: Tasks, Calendar, Daily Systems, Goals, Reminders, and Notes accrue as similarly weighted widgets with no decisive Home composition.

**Deterministic scan:** `detect.mjs --json src/views/HomeView.tsx` returned `[]` (0 findings, 0 rules, 0 locations). There were no false positives. This clean scan validates the absence of detector-recognized anti-patterns; it does not detect hierarchy, dead ends, or task urgency.

**Visual overlay:** no reliable overlay exists. Browser automation reported `No browser is available`, so no fresh tab, local server, mutable-injection preflight, `detect.js` injection, `[Human]` overlay, or console output was possible.

## Overall Impression

This is a calm, credible life-planning home with a genuinely good arrival ritual. Its weakness is not visual noise but attention policy: the interface has not chosen what a person should do first when their life data is populated. The single biggest opportunity is to make the day’s next action unmistakable, especially when work is overdue.

## What's Working

1. **Arrival has personality without journal cliche.** The serif greeting and one-line focus prompt in `HomeView.tsx` / `IntentionLine.tsx` create a personal reset before task management.
2. **The component and token discipline is strong.** Shared cards, graphite/sage palette, limited elevation, semantic Lucide icons, and no whole-view entrance motion produce calm without being inert.
3. **Core states are thoughtfully covered.** Home has shaped loading, a retry state, a considerate clear-day empty state, and concise focus/quick-add feedback.

## Priority Issues

### [P1] Today has no singular next action

**Why it matters:** `HomeView.tsx` gives Tasks, Calendar, Daily Systems, Goals, Reminders, and Notes comparable card treatment. A person must decide what counts before acting; this turns the Home tab into monitoring instead of help.

**Fix:** Establish an explicit action hierarchy. Let the most consequential item (overdue task, time-bound event, or chosen focus) lead; subordinate summaries should support that decision rather than compete with it.

**Suggested command:** `$impeccable layout`

### [P1] Overdue tasks lose urgency in the compact list

**Why it matters:** `HomeView.tsx` merges overdue and today tasks then uses compact `TaskItem`s. Compact mode suppresses the due label in `TaskItem.tsx`, so an overdue task can look identical to one due today.

**Fix:** Preserve the overdue label and a restrained semantic warning treatment in the Home row; do not bury it inside the general task list.

**Suggested command:** `$impeccable polish`

### [P2] Supporting summaries are dead ends

**Why it matters:** `GoalPulse.tsx` and `ReminderIndicator.tsx` show context but provide no route into the corresponding goals/reminders. Recent Notes does open, but that makes the inconsistency conspicuous.

**Fix:** Make each surfaced summary intentionally actionable, or remove it from Home until it earns an action. Opening a specific goal/reminder is stronger than a generic screen jump.

**Suggested command:** `$impeccable polish`

### [P2] Daily Systems is a dense, unexplained decision cluster

**Why it matters:** Each active system exposes A/B/C choices, multiplying the most demanding decision on the page. The Home surface does not explain the consequence or why this ritual should outrank today’s work.

**Fix:** Supply concise orientation and defer/collapse the ritual until it is relevant, or promote it only when the user has selected a focus.

**Suggested command:** `$impeccable clarify`

### [P3] Home drifts from system contracts and interaction feedback

**Why it matters:** `HomeView.tsx` recreates its container despite the design-system PageContainer contract. Recent-note and Daily System buttons also omit the prescribed `pressable` feedback, making interaction feel less coherent.

**Fix:** Rejoin the shared layout primitive and interaction vocabulary; preserve the existing calm visual register.

**Suggested command:** `$impeccable polish`

## Persona Red Flags

**Alex (Power User):** Quick capture is efficient but hard-wired to today. Opening a Home task only goes to the general Tasks view, while goals/reminders surfaced on Home have no continuation; both require avoidable re-finding.

**Sam (Accessibility-Dependent / planner):** The task row’s compact presentation removes the overdue/due-today distinction, leaving urgency dependent on hidden context. Supporting-widget loads and failures lack announced states or retry affordances.

**Jordan (First-Timer):** “Your Directions” and “Daily Systems” are product-internal concepts. A sparse first Home screen offers no explanation of how goals, reminders, and daily systems connect to the primary task/focus workflow.

**Casey (Distracted small-window user):** Below `desk:` (1088px), the contextual rail follows Tasks, Calendar, and Daily Systems. On a short or interrupted planning session, goals/reminders/notes may never be reached.

## Minor Observations

- Goal, reminder, and daily-system fetches resolve independently of Home’s main loading state, so the composition can populate unevenly.
- Goal and calendar rows add bordered sub-surfaces inside cards; this is restrained but risks the nested-card look as data grows.
- Recent-note previews strip Markdown and truncate at 60 characters without date/project context, limiting recognition.
- “Your Directions” has a gentle voice but is semantically vague beside concrete labels such as “Today’s Tasks.”

## Questions to Consider

1. Should Home primarily choose one next action, or summarize every life area with equal weight?
2. When an overdue task exists, should anything else visually compete with it?
3. Are A/B/C Daily System choices an arrival ritual, or something to defer until the day’s priority is clear?
