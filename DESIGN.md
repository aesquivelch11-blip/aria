# Aria Design System — Source of Truth

This file describes the SHIPPED aesthetic. If code and this file disagree, fix one of them — never let them drift. The historical vision doc (`docs/superpowers/plans/design-brief.md`) is superseded.

## Identity

Premium, soothing, calm — never dull. Quiet graphite-mist base; life comes from the rain ambience, responsive motion, accent glow-moments, and layered depth. Not a journal: serif is an accent voice, not the app's voice.

## Color

All editable UI palette values live in `src/index.css` (`:root[data-theme="dark"]` / `:root[data-theme="light"]`, with matching scoped selectors for onboarding previews). Tailwind aliases, previews, and validation consume those values; they must not maintain copied palettes. `scripts/check-contrast.mjs` parses the CSS and enforces WCAG AA. `scripts/check-identity-sync.mjs` verifies standalone native/rain assets that cannot consume runtime CSS variables.

| Token | Dark | Light | Role |
|---|---|---|---|
| bg | #171917 | #f5f3f1 | app background |
| surface | #1e211f | #fafaf8 | cards, sidebar |
| surface-elevated | #262a27 | #fefefe | raised cards, inputs |
| border | #39403b | #d8d9d5 | hairlines |
| text | #e6e9e6 | #2a2f2b | primary text |
| text-secondary | #b2b8b3 | #5a6058 | supporting text |
| text-tertiary | #9ba19c | #676d65 | captions, labels |
| accent | #9fc0ad | #4a6b5c | THE accent (sage-mist); one per app |
| accent-hover | #b0cdbc | #3d5a4c | hover state |
| accent-foreground | #17211b | #ffffff | text on accent fills |
| success / warning / danger | #8fb39a / #d0ad72 / #d09a9a | #4d7659 / #8a642b / #8b3c42 | status only |
| danger-foreground | #17211b | #ffffff | text/icons on filled danger controls |
| scrim | rgba(0,0,0,0.30) | rgba(0,0,0,0.30) | modal/search backdrop only |

Rules: one accent, desaturated at rest, allowed to glow only at meaningful moments (task complete, system logged). Category colors (`--cat-*`) are decorative-only inline-style variables. Never hardcode a hex in a component. Never use a Tailwind color class without a matching `--color-*` token (`check-ui-patterns.mjs` fails the build).

## Typography

- Sans (Bricolage Grotesque) is the app's voice: all chrome, headings, controls.
- Serif (Crimson Pro) is reserved for emotional beats ONLY: sidebar logo, Home greeting, daily focus input, ritual headings/prompts, onboarding welcome, notes content (`.note-prose`).
- Scale: greeting/welcome `text-4xl` (serif) → page titles `text-2xl font-semibold tracking-tight` (via `PageHeader`) → section/card titles `text-lg font-semibold` (via `CardTitle`) → body `text-sm` → captions `text-xs`.
- Bricolage Grotesque ships real 400/500/600/700 faces; never synthesize a requested UI weight.
- Notes prose body is sans; prose headings and blockquotes use serif. This is the intended emotional-accent split.
- Body uses `font-variant-numeric: tabular-nums`. Headings and empty-state titles use `text-balance`.

## Layout

- `PageContainer` (src/components/layout/PageContainer.tsx) wraps every page: width tiers `narrow`(max-w-3xl: Tasks, Calendar, Settings, rituals) / `roomy`(max-w-5xl: Goals, Projects) / `wide`(max-w-7xl: Home, Notes). Vertical rhythm `space-y-6`.
- `PageHeader` renders every page title + right-aligned action. Title first, actions beside — never actions above title.
- App-shell splits use the `desk:` breakpoint (68rem / 1088px) — NOT `xl:` (1280px is wider than the default 1200px window; layouts gated on it never render). Tauri window: 1200×800 default, 800×600 min.
- Card padding: `md` (p-6, default), `compact` (px-4 py-3), `none` — via the `padding` prop, never className overrides.
- Radius primitives: `rounded-full` is reserved for shape semantics (pills, avatars, indicators); `rounded-micro` (4px) is pure detail geometry (bars, checkboxes, skeleton glints). Standard controls consume `rounded-sm`/`rounded-md`/`rounded-lg` through their component aliases (`--radius-input`, `--radius-button`, `--radius-card`) — never applied directly in TSX. Never write a bare `rounded` class.
- Repeated 20px interactive-card/section insets use `--spacing-card-comfortable`; Card defaults remain 24px and compact remains 16px × 12px.
- Support rails use compact 16rem or standard 18rem. Do not introduce near-neighbor rail widths.

## Depth

- Elevation ladder: bg → surface (+border) → surface-elevated (+border +`shadow-lift`).
- `shadow-lift` is the only drop shadow (theme-tinted, defined in `@theme inline`). Generic black `shadow-lg`/`hover:shadow-lg` are banned.
- Glass (`@utility glass`) is allowed in SearchPalette only (enforced).
- `shadow-lift` is the only drop-shadow token. Primary buttons have no drop shadow.

## Motion

Vocabulary in `src/index.css`, enforced by `scripts/check-motion-contract.mjs`:

| Class | Use |
|---|---|
| motion-overlay-enter / motion-dialog-enter | modals + scrims |
| motion-inline-form-enter | inline create/edit forms |
| motion-view-enter | retained for CI contract only (see scripts/check-motion-contract.mjs); rituals/onboarding now use the route wrapper's motion-route-enter (180ms) |
| motion-disclosure-enter / -icon | expand/collapse |
| motion-task-check-enter / -ripple | task completion |
| motion-glow-pulse | daily-system logged (accent glow, 500ms) |
| motion-icon-swap | icon state swaps (theme toggle) |
| motion-skeleton | loading skeletons |
| motion-sidebar-width / -label | sidebar expand |
| motion-sortable-item | drag pickup + sortable list reordering |
| pressable | every clickable (scale 0.98 on press) |

- Routine interaction motion uses 120/180/220ms and standard/emphasized easing only. Glow 500ms, skeleton 1.1s, and reduced-motion fallbacks remain named exceptions.
- Rules: durations only 120/180/220ms tokens (+500ms glow, 1.1s skeleton loop); easing only the two `--motion-ease-*` tokens; NO `animation-delay` (no staggering — a standing decision); NO `transition-all`; NO whole-view fades inside `src/views/`; every `.motion-*` class must appear in the reduced-motion block; hover color changes always carry `transition-colors duration-200`.

Sortable transforms use `motion-sortable-item`; the active item drops transform interpolation so it follows the pointer directly, while peer movement, pickup opacity, surface, and elevation use the named tokens.

## Ambience

Rain-on-the-window scene = the signature. On by default (explicit off honored), toggled in sidebar or Settings, offered at onboarding. Scene colors are hardcoded artwork in `rainScene.ts` (deliberately outside the token system) but must harmonize with the palette: `scrim` equals the theme `--bg`; rain/droplet tints derive from accent/text.

`rainScene.ts` remains an artwork exception. Only its two `scrim` values are mechanically required to equal the matching `--bg` token.

## Focus & interaction states

One global accent outline (`:focus-visible`, index.css) — never stack Tailwind rings (enforced). Every interactive element: visible hover + `pressable` press. Errors: `text-danger` on `bg-danger/10` with `border-danger/40`, inline, no alert() ever. Loading: skeletons matching layout shape. Empty: `EmptyState` with icon + action.

## Component token recipes

- Standard fields use `TextInput`, `TextArea`, or `SelectInput` with explicit `density` and `surface` props. Raw controls are reserved for transparent editor/search/tag inputs, checkboxes/radios, and controls whose structure cannot match the field primitive.
- Inline status containers use `Notice`; callers own copy, role, and actions.
- Daily A/B/C choices use `DailyLevelChoice` everywhere.
- Project and Mission selectable surfaces use `InteractiveCard` with the 20px comfortable inset.
- Modal/search backdrops and elevated surfaces use `DialogBackdrop` and `DialogSurface`; Search alone adds `glass`.
- Home and Notes support rails use 18rem; Goals' mission rail uses 16rem. Interactive task and habit rows use the accent-surface-subtle hover treatment so feedback remains visible on both surface tiers.

## Goals workspace contract

- Mission selection is explicit state: mission controls announce `aria-pressed`, and mission switches replace old goal content with a mission-named loading skeleton.
- Only the newest mission goal request may update the visible workspace. Late responses are ignored.
- Creating a mission selects it immediately. Editing a goal may reassign it to another mission; the destination is confirmed in the status region.
- Goal and mission saves render a polite status message. Failed saves keep the form and user input mounted.
- Checkpoint completion disables only the checkpoint being written and announces the resulting state. No decorative whole-list animation is added.
- Goal deletion remains confirm-before-delete. Mission deletion stays blocked until goals are moved or deleted.
- The selected mission is the workspace focal point: category and mission meaning precede one primary New Goal action. Edit is secondary; Delete exists inside mission editing.
- Review rituals are collapsed behind Reviews unless a monthly check-in is due.
- Below `desk:`, missions use a labeled native select. At `desk:` and wider, they use the vertical `aria-pressed` mission rail.
- Goal summaries separate View Plan from Edit. Existing next-checkpoint text is promoted as "Next move"; no charts or new progress metrics are introduced.
- Expanded goals own one bordered surface. Checkpoints and guardrails use divided rows inside that surface rather than nested cards.
- Goal-writing guidance is collapsed by default and permanently dismissible.
- Category color remains decorative and restrained. Goals hierarchy is carried by composition, typography, and spacing—not additional color roles.

## Home tab contract

- Greeting and daily focus remain the open emotional entry: spacious, bare, immediate, and personalized by the current date/time. No card surrounds them and Home has no whole-view arrival animation.
- The elevated Day overview is Home's single visual anchor. Its header keeps the selected-day title and honest rendered count on the left, with the Today/Tomorrow switch and Open Tasks action on the right.
- The Today/Tomorrow tabs switch one complete selected day: tasks first, then schedule, followed by due reminders.
- The first overdue task leads Today; otherwise the first task due on the selected day leads. The lead task uses a slightly stronger title treatment; overdue tasks always retain their due-date metadata and warning semantics, including compact rows.
- Task completion is local and stable: the row confirms completion, remains for the 220ms completion motion, then leaves. Home never swaps to a full-page skeleton for a task mutation.
- Task and Schedule loading/errors stay contained within the Day overview; their failures do not hide its remaining content. Daily check-in, Goals, and Recent Notes retain independent loading/error states.
- Quick Task follows the selected Day overview tab: Today captures due today; Tomorrow captures due tomorrow. A successful add refreshes only task data without hiding the rest of Home.
- Event rows are accessible links into Calendar's selected-date context. Task/reminder rows open the exact task, goal rows open the exact goal, and note rows open the exact note.
- Schedule uses a concise compact section heading and shows all events for the selected day, including all-day events. Calendar's full-date default remains unchanged outside Home.
- The Day overview uses one continuous elevated surface with compact, divided task, schedule, and reminder sections rather than nested bordered mini-cards. Section boundaries use the standard 20px divider rhythm. Today Habits and Daily check-in remain separate sections below it.
- Below `desk:`, Home is one column: arrival, Day overview, habits, Daily check-in, goals, recent notes. At `desk:` and wider, the supporting 18rem column contains goals/recent notes.
- Daily check-in uses native disclosure per system, disables only the system being written, restores failed writes, and announces successful logging.

## Guardrails (npm run check)

1. `check-contrast.mjs` — pins palette hexes + AA contrast.
2. `check-ui-patterns.mjs` — bans transition-all, stray glass, universal fades, hover:shadow-lg, ring stacking, undefined color-token classes.
3. `check-motion-contract.mjs` — motion vocabulary + reduced-motion completeness + no animation-delay.
4. `check:identity` — native mark and rain scrims match theme identity.
5. `check:tokens` — production source contains no raw UI colors, noncanonical shadows, semantic `/N` color classes, bare radii, or arbitrary type sizes.

Raw colors are permitted only in `src/index.css`, the documented `rainScene.ts` artwork, and the native SVG guarded by `check:identity`. Tests may mention forbidden classes only to assert their absence. New exceptions require updating this document and a dedicated mechanical check; never add a silent allowlist entry.

Run `npm run check` before every merge. Extend the scripts when adding vocabulary — the contract is the design system's test suite.
