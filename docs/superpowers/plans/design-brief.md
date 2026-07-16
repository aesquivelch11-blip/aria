> **SUPERSEDED (2026-07-16):** This was the original vision document. The shipped design system diverged deliberately (graphite-mist palette, restrained glass, Crimson Pro). The living source of truth is now [`DESIGN.md`](../../../DESIGN.md).

# Aria — Design Brief

## Vision
Aria is a Windows desktop app (Tauri v2 + React + Tailwind v4 + SQLite) for tracking goals, tasks, projects, reminders, and notes — integrated with Google Calendar and built around Sahil Bloom's goal framework, audited against Arthur Brooks' happiness research. Local-first, private, MIT-licensed, zero telemetry. Feels like a personal sanctuary, not a SaaS productivity tool.

## Tech Stack
- **Shell:** Tauri v2 (Rust core)
- **Frontend:** React + TypeScript + Tailwind CSS v4
- **Database:** SQLite via tauri-plugin-sql (frontend repository pattern, sync-ready)
- **Editor:** Tiptap (WYSIWYG, markdown storage)
- **Search:** SQLite FTS5
- **Notifications:** tauri-plugin-notification (Windows toast)
- **Secrets:** keyring crate → Windows Credential Manager
- **Calendar:** Google Calendar API, read-only v1, adapter interface for write/other providers
- **License:** MIT, open source, GitHub from day one
- **Telemetry:** Zero. Nothing leaves the machine ever.

## Data Model (Hybrid — all nesting optional)

```
Mission (optional, infinite life direction)
  └── Category (Bloom's: Health/Personal/Professional; Brooks': Faith/Family/Friends/Work; + custom)
        └── Big Goal (proxy goal / "star", 1-3 per category, year-long)
              ├── "Who does this serve?" field (optional)
              ├── Checkpoint Goal (1-2 per Big Goal — milestones)
              │     └── Daily System (2-3 per Checkpoint Goal)
              │           └── ABC levels (A=ambitious, B=base, C=minimum viable)
              └── Anti-Goal (1-2 per Big Goal — guardrails, things not to sacrifice)

Project (optional, can link to a Big Goal or Checkpoint Goal)
  └── Task (optional, can belong to a project, a goal, or be standalone)

Note (independent, markdown storage, Tiptap WYSIWYG)
Reminder (attached to a task, triggers system notification)
```

### Task Properties
- Essential: title, id, created_date, completed_status + completion_date
- Important: due_date/time, notes (markdown inline), project_link (optional), goal_link (optional), reminder (date+time)
- Tags: free-form labels
- Recurrence: daily, weekly, monthly
- NO priority field (urgency via due dates + goal hierarchy)
- NO subtasks (use linked tasks)

### Goal-Progress Representation (Brooks: "stop keeping score")
- Qualitative only: show next checkpoint name + journey ("Your direction: Training for the half-marathon")
- NO fractions, NO percentages, NO progress bars, NO scorecards

### Goal-Writing Guidance System (just-in-time, dismissable, never blocking)
- Big Goal creation shows Brooks' three criteria: non-zero-sum, approach-oriented, non-positional
- Examples of mastery vs. performance, intrinsic vs. extrinsic
- Templates per Mission category
- Same pattern for Daily Systems (ABC examples), Anti-Goals ("what don't you want to sacrifice?"), Missions
- Never a hard gate — guidance is there if lost, invisible if not

## Feature Scope (v1)
1. Goals — full Bloom framework (Missions → Big Goals → Checkpoints → Daily Systems ABC + Anti-Goals) + Brooks adjustments
2. Tasks — list-based, tags, recurrence, due dates, reminders, optional project/goal links
3. Projects — grouping for tasks, optional Kanban toggle, optional goal link
4. Reminders — system toast notifications + gentle in-app indicator (no red badges, no alarms)
5. Notes — Tiptap WYSIWYG, markdown storage, Obsidian export/import
6. Google Calendar — read-only, today's events on Home dashboard, adapter interface
7. Monthly check-in — last Friday, 4 questions (Bloom's 3 + Brooks' intention-without-attachment)
8. Annual review — 7 questions (Bloom) + Wants Review section (Brooks' reverse bucket list)
9. Wants Review — quarterly reflection: list wants/attachments, decide keep/release/reframe

## Design Aesthetic (Zen Browser-inspired)
- **Both warm dark + warm light themes** from day one, toggleable, shared design tokens
- **Warm dark:** charcoal `#1a1816`-ish (not pure black), glassmorphism panels with backdrop blur
- **Warm light:** cream `#f5f1e8`-ish (not pure white), glass panels, same geometry
- **Accent:** coral `#f76f53`, used sparingly (never as alarm badges)
- **Text:** soft charcoal `#2e2e2e` (light) / warm off-white (dark), never pure black/white
- **Typography:** Bricolage Grotesque (body) + Junicode or similar serif (display/headings)
- **Icons:** Lucide (thin, consistent, calm)
- **Geometry:** 14-16px rounded corners, gentle shadows, soft depth
- **Glassmorphism:** translucent panels with backdrop blur (subtle, not heavy)
- **Motion:** 200-300ms ease transitions, gentle fades/slides, no bouncy/springy
- **Whitespace:** generous padding, breathing room
- **NO gamification:** no streaks, no scores, no analytics charts, no red badges, no urgency theater

## App Structure
### Sidebar (left, vertical, glassmorphism, collapsible to icons)
- Home (dashboard), Goals, Projects, Tasks, Notes, Calendar, Settings (gear at bottom)

### Home Dashboard (default landing)
1. Date + greeting ("Monday, July 13 · Good morning" — time-appropriate)
2. Intention line (toggleable — daily intention or quote)
3. Today's tasks (due today or overdue, max 5-6, checkbox to complete inline)
4. Today's calendar (Google Calendar events, read-only, time + title)
5. Daily Systems check-in card (A/B/C buttons per system, tap level hit today, 10 seconds, no guilt/streaks)
6. Goal progress pulse (qualitative: next checkpoint + journey, NOT counts)
7. *(Toggleable)* Recent notes (last 2-3)
8. *(Toggleable)* Upcoming reminders (next 2-3)

## Key Interactions
- **Quick Capture:** Global hotkey (Ctrl+Space, configurable) → floating window → prefix `t:`/`n:`/`r:` → Enter → saved. No NLP for v1.
- **Global Search:** Ctrl+F → search palette → SQLite FTS5 → results grouped by type → click to jump
- **Task Management:** List view (group by today/upcoming/someday, by project, or by due date). Projects get optional Kanban toggle.
- **Notes:** Tiptap WYSIWYG, markdown storage. Export to .md folder, import from .md folder (Obsidian-compatible).
- **Reminders:** Task reminder (date+time) → Windows toast when app in background → click opens task. Gentle in-app indicator on Home.
- **Daily Systems:** Home dashboard shows active systems with A/B/C buttons. Tap level hit today. Empty is fine. Soft "3/5 engaged today" text only.
- **Monthly Check-in:** Last Friday, gentle prompt, 4 questions, stored as note tagged "check-in"
- **Annual Review:** 7 questions + Wants Review, stored as note tagged "annual review"

## First-Run Experience (guided, 2-3 min, all skippable except theme + hotkey)
1. Welcome — "Aria. A calm space for your goals, tasks, and thoughts." → "Begin"
2. Theme choice — both warm dark/light side by side → pick one
3. Set Missions (optional, skippable) — pre-seeded with Bloom's 3 + Brooks' 4 pillars as options
4. Connect Google Calendar (optional, skippable) — OAuth flow
5. Set global hotkey — default Ctrl+Space, test it there
6. Done → land on Home dashboard (empty, gentle "Add your first task", intention line: "What matters today?")

No account creation, no email, no password — it's a local app.

## Desktop Behavior
- Normal window (minimize, maximize, close)
- Close button minimizes to system tray (app stays running for reminders + hotkey)
- System tray icon with right-click menu: New Task, Open Aria, Quit
- Optional "launch on Windows startup" toggle in Settings
- Quick capture floating window works independently of main window state

## Security & Privacy
- All data in local SQLite file — no cloud, no third-party servers
- Google OAuth refresh token in Windows Credential Manager (keyring crate)
- SQLite = data only (no secrets) — safe to back up/copy
- Zero telemetry, zero analytics, zero crash reports
- Architecture: repository interface abstracts data access (sync-ready seam)

## Architecture Notes
- **Data layer:** tauri-plugin-sql, TypeScript repository pattern, migrations in Rust
- **Calendar:** adapter interface, Google Calendar first impl, read-only v1
- **Notes:** Tiptap → markdown → SQLite; export = dump to .md files; import = read .md files
- **Theme:** CSS custom properties (design tokens), shared between dark/light, Tailwind v4 @theme
- **Sync readiness:** repository interface abstracts data access; future sync adapter plugs in

## NOT in v1 (deliberately)
Email wrapping, cloud sync, mobile app, calendar write, NLP quick-capture, priority field, subtasks, gamification/streaks/scores/analytics, team/multi-user, Obsidian live sync (export/import only).
