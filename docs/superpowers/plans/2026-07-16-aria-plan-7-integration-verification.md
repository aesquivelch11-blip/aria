# Plan 7 — Cross-Feature Integration Verification Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove that all audited fixes work together in the real Aria desktop app without data loss, broken relationships, misleading calendar state, inaccessible destructive actions, or excessive motion.

**Architecture:** This is a verification-only plan after Plans 1–6. Run focused storage and UI suites first, then full frontend/Rust checks, then exercise one backed-up desktop dataset through notes, project links, hard deletion, goal cascades, motion, Google OAuth, cache fallback, and restart persistence.

**Tech Stack:** Tauri 2, Rust 2021, SQLite/rusqlite, React 18, TypeScript 5.5, Tailwind CSS 4, Vitest 2, Testing Library, Vite 5, Google Calendar API v3

## Global Constraints

- This is Plan 7. Execute Plans 1, 2, 3, 4, 5, and 6 in numerical order before starting.
- This plan adds no feature and should normally modify no source file.
- Do not create an empty verification commit.
- Before manual destructive testing, export a fresh backup from Settings and confirm its file exists.
- Use disposable test entities for every manual deletion. Never delete the user’s only real mission, goal, project, note, or calendar connection merely to complete a checklist.
- Hard deletes have no trash and no undo. Every allowed deletion must require confirmation.
- Preserve all unrelated dirty work. Never run `git reset`, `git restore`, `git checkout`, or `git clean`.
- Do not stage with `git add .` or `git add -A`.
- Every shell command is prefixed with `rtk`. Prefix every segment separately if adding a chained command.
- Do not weaken a test, remove an assertion, make a required field optional, skip a checker, or relabel cached data as live to obtain a green result.
- If verification exposes a defect, use the ownership table below, return to the owning plan/task, add a focused failing regression test, implement the smallest correction, rerun that plan’s focused verification, and then restart this plan from Task 2.

---

## Prerequisite Files and Ownership

All seven plan files must exist:

```text
docs/superpowers/plans/2026-07-16-aria-plan-1-note-project-data-foundation.md
docs/superpowers/plans/2026-07-16-aria-plan-2-notes-workspace-editor.md
docs/superpowers/plans/2026-07-16-aria-plan-3-core-entity-deletion.md
docs/superpowers/plans/2026-07-16-aria-plan-4-goal-hierarchy-deletion.md
docs/superpowers/plans/2026-07-16-aria-plan-5-calm-local-motion.md
docs/superpowers/plans/2026-07-16-aria-plan-6-google-calendar-truthful-sync.md
docs/superpowers/plans/2026-07-16-aria-plan-7-integration-verification.md
```

Failure ownership:

| Failure area | Owning plan |
|---|---|
| `notes.project_id`, migration 8, note repository, backups, Markdown project identity | Plan 1 |
| Notes layout, rich-text/Markdown conversion, toolbar, search/filter/project picker, project linked-notes panel | Plan 2 |
| ConfirmDialog busy state, note/task/project deletion and note autosave cancellation | Plan 3 |
| Mission, big-goal, checkpoint, daily-system, anti-goal, and check-in deletion | Plan 4 |
| Whole-view fade policy, dialog/note/disclosure motion, reduced motion | Plan 5 |
| Migration 9, Calendar provider result, configuration, OAuth reconnect, Refresh/cache/last-sync UI | Plan 6 |

### Task 1: Confirm prerequisites and preserve the baseline

**Files:**
- Verify only.

**Interfaces:**
- Consumes: completed Plans 1–6.
- Produces: an execution log proving the expected contracts exist before tests begin.

- [ ] **Step 1: Confirm every plan document exists**

Run:

```powershell
rtk proxy powershell -NoProfile -Command "(Get-ChildItem 'docs\superpowers\plans\2026-07-16-aria-plan-*.md').Count"
```

Expected output:

```text
7
```

If the value is not 7, stop. Locate and execute the missing plan before continuing.

- [ ] **Step 2: Confirm storage and provider contracts**

Run:

```powershell
rtk grep "version: 8" src-tauri/src/migrations.rs
rtk grep "version: 9" src-tauri/src/migrations.rs
rtk grep "project_id: number | null" src/db/types.ts
rtk grep "CalendarDayResult" src/lib/calendar/calendarProvider.ts
rtk grep "check:motion" package.json
```

Expected: every grep prints at least one match. Version 8 is note-project linking; version 9 is calendar sync state.

- [ ] **Step 3: Record the dirty worktree and recent history**

Run:

```powershell
rtk git status --short
rtk git diff --check
rtk git log -n 20 --oneline
```

Expected:

- `git diff --check` prints nothing.
- The status may contain user-owned unrelated changes; save this output for Task 7 comparison.
- Recent history contains the feature commits from Plans 1–6 if the executor committed task-by-task.

### Task 2: Verify migrations, relationships, backups, and cache persistence

**Files:**
- Verify only.

**Interfaces:**
- Consumes: migrations 1–9 and repository/backup contracts.
- Produces: automated proof for optional note-project links, unlink-on-delete, cascade behavior, backup round trips, and empty-day calendar sync state.

- [ ] **Step 1: Run real-SQLite migration tests**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml --test migrations
```

Expected: exit code 0. Passing tests include:

```text
note_project_link_is_optional_and_project_delete_unlinks_note
calendar_sync_state_records_success_for_an_empty_day
```

The existing foreign-key cascade and FTS backfill tests must also pass.

- [ ] **Step 2: Run database singleton and repository tests**

Run:

```powershell
rtk npm run test:run -- src/db/index.test.ts src/db/repositories/notes.test.ts src/db/repositories/tasks.test.ts src/db/repositories/calendar_events.test.ts src/db/repositories/daily_systems.test.ts src/db/repositories/meta.test.ts src/db/repositories/search.test.ts
```

Expected: exit code 0 for every listed test file.

- [ ] **Step 3: Run backup and Markdown round-trip tests**

Run:

```powershell
rtk npm run test:run -- src/lib/backupSchema.test.ts src/lib/dataExport.test.ts src/lib/notesPort.test.ts src/lib/markdown.test.ts src/lib/noteAutosave.test.ts
```

Expected: exit code 0. Assertions prove:

```text
- JSON backup validation accepts and restores note project_id.
- Missing/deleted projects restore linked notes with project_id null rather than losing notes.
- Markdown export/import preserves project identity when the project exists.
- Note autosave can flush and cancel without a late update recreating a deleted note.
```

### Task 3: Verify all focused UI behavior

**Files:**
- Verify only.

**Interfaces:**
- Consumes: complete frontend implementation from Plans 2–6.
- Produces: focused automated evidence before the full suite.

- [ ] **Step 1: Verify Notes workspace and project linking**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx src/components/notes/NoteToolbar.test.tsx src/components/projects/ProjectDetail.test.tsx
```

Expected: exit code 0. Tests cover note search, project filtering, one optional project picker, linked-note display in project detail, rich-text controls, and editor-local motion.

- [ ] **Step 2: Verify core deletion**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx src/components/projects/ProjectDetail.test.tsx src/views/ProjectsView.test.tsx src/views/NotesView.test.tsx
```

Expected: exit code 0. Tests cover confirmation, busy-state duplicate blocking, note cancellation-before-delete, task deletion from both contexts, project unlink copy, and deletion failure states.

- [ ] **Step 3: Verify goal-hierarchy deletion**

Run:

```powershell
rtk npm run test:run -- src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx src/components/goals/DailySystemList.test.tsx src/components/goals/AntiGoalList.test.tsx src/db/repositories/check_ins.test.ts src/components/goals/rituals/CheckInHistory.test.tsx
```

Expected: exit code 0, including repository and UI coverage for check-in history deletion.

- [ ] **Step 4: Verify motion**

Run:

```powershell
rtk npm run test:run -- src/views/HomeView.test.tsx src/components/ui/ConfirmDialog.test.tsx src/views/NotesView.test.tsx src/views/GoalsView.test.tsx src/components/goals/CheckpointList.test.tsx
rtk npm run check:motion
```

Expected: tests exit 0 and the checker prints `Motion contract check passed.`.

- [ ] **Step 5: Verify Calendar**

Run:

```powershell
rtk npm run test:run -- src/lib/calendar/googleAuth.test.ts src/lib/calendar/googleCalendar.test.ts src/db/repositories/calendar_events.test.ts src/components/calendar/CalendarConnect.test.tsx src/components/calendar/CalendarEventList.test.tsx src/views/CalendarView.test.tsx src/views/SettingsView.test.tsx src/components/onboarding/steps/CalendarStep.test.tsx
```

Expected: exit code 0. Tests cover configured/unconfigured builds, PKCE token exchange without client secret, network results, empty live days, cached/offline fallback, expired auth, reconnect, Refresh, and last-sync display.

### Task 4: Run the complete automated gate

**Files:**
- Verify only.

**Interfaces:**
- Consumes: every frontend and Rust unit.
- Produces: final automated release-candidate evidence.

- [ ] **Step 1: Run the aggregate frontend gate**

Run:

```powershell
rtk npm run check
```

Expected: exit code 0 with these outcomes in order:

```text
TypeScript and Vite production build succeeds.
Contrast checker succeeds.
UI pattern checker prints UI pattern check passed.
Motion checker prints Motion contract check passed.
Full Vitest suite succeeds.
```

- [ ] **Step 2: Run all Rust tests and checks**

Run:

```powershell
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: both commands exit 0 with no failed tests or compiler errors.

- [ ] **Step 3: Verify production output exists**

Run:

```powershell
rtk proxy powershell -NoProfile -Command "Test-Path 'dist\index.html'"
rtk proxy powershell -NoProfile -Command "Test-Path 'dist\capture.html'"
```

Expected:

```text
True
True
```

### Task 5: Back up data and verify integrated desktop workflows

**Files:**
- Verify only against disposable test entities.

**Interfaces:**
- Consumes: the packaged behavior of Plans 1–4.
- Produces: manual proof that persistence and destructive workflows compose correctly.

- [ ] **Step 1: Start Aria and create a safety backup**

Run:

```powershell
rtk npm run tauri -- dev
```

Expected: Vite starts on port 1420 and the Aria desktop window opens.

In Settings, select **Export data (backup)**. Save to a temporary test location. Verify the UI says **Backup saved.** and verify the file exists in File Explorer. Do not continue with deletion tests until the backup exists.

- [ ] **Step 2: Verify Notes writing quality and note-project relationships**

Create a disposable project named `Plan 7 verification` and two disposable notes. Complete:

```text
[ ] Notes shows a 280px desktop rail and a centered editor no wider than approximately 720px.
[ ] Search matches note title and body text.
[ ] Project filter offers All projects, No project, and Plan 7 verification.
[ ] The toolbar offers H1, H2, H3, bold, italic, strikethrough, bullet list, numbered list, task list, quote, inline code, code block, divider, link, undo, and redo.
[ ] Paste formatted text containing headings, paragraphs, lists, and a safe link; the result remains structured and readable.
[ ] Paragraph spacing, heading hierarchy, list indentation, code, quotes, and task-list alignment feel comparable to Apple Notes, Notion, or Obsidian.
[ ] Link note A to Plan 7 verification; leave note B unlinked.
[ ] The note rail shows the project chip on note A only.
[ ] Project detail lists note A under linked notes and does not list note B.
[ ] Close and restart Aria; both notes and note A’s project link persist.
```

- [ ] **Step 3: Verify project deletion unlinks instead of deleting**

Add one disposable task to `Plan 7 verification`. Delete the project through its confirmation dialog.

Expected:

```text
[ ] Confirmation says linked notes and tasks will be kept and unlinked.
[ ] Confirm cannot be triggered twice while deletion is busy.
[ ] Project disappears.
[ ] Note A still exists and now says No project.
[ ] The disposable task still exists and has no project.
[ ] Note B is unchanged.
```

- [ ] **Step 4: Verify note and task hard deletion**

Use disposable note A and the disposable task:

```text
[ ] Note delete is available in the active editor header.
[ ] Cancelling the note dialog preserves the note and returns focus to the trigger.
[ ] Confirming deletes the note permanently and selects a safe remaining state.
[ ] Waiting longer than the autosave delay does not recreate or update the deleted note.
[ ] Task delete appears only while editing an existing task, not while creating one.
[ ] Cancelling preserves the task.
[ ] Confirming from Tasks deletes the task.
[ ] Create a second disposable project task; deleting it from Project detail removes it from both Project detail and Tasks.
[ ] A failed repository action, if deliberately simulated in a test build, keeps the entity and displays stable error copy.
```

- [ ] **Step 5: Verify goal hierarchy deletion rules**

Create one disposable hierarchy: mission `Verification mission`, big goal `Verification goal`, checkpoint `Verification checkpoint`, daily system `Verification system`, one system log, one anti-goal, and disposable task/project links to the big goal.

Complete in this order:

```text
[ ] Deleting Verification mission is blocked while Verification goal exists; no confirmation that could delete it is offered.
[ ] Delete and recreate the daily system; confirmation states logs are deleted, and the system/log disappear.
[ ] Delete and recreate the checkpoint; confirmation states child systems/logs are deleted, and all disappear.
[ ] Delete and recreate the anti-goal; cancel preserves it and confirm removes it.
[ ] Delete Verification goal; copy gives exact checkpoint/guardrail consequences and states linked tasks/projects are kept and unlinked.
[ ] Goal, checkpoints, systems, logs, and anti-goals are gone.
[ ] Linked disposable task and project still exist with goal_id null.
[ ] Verification mission now has zero goals and can be deleted after confirmation.
```

- [ ] **Step 6: Verify check-in history deletion**

Create one disposable check-in of each supported type: monthly, annual, and wants review. For each:

```text
[ ] Completed history is visible with date/type.
[ ] Cancel keeps the entry.
[ ] Confirm permanently deletes only the selected entry.
[ ] Remaining history stays visible and unchanged.
```

### Task 6: Verify motion and Calendar in the integrated desktop app

**Files:**
- Verify only.

**Interfaces:**
- Consumes: Plans 5 and 6 plus the running app from Task 5.
- Produces: normal/reduced-motion and live/cached-calendar evidence after other features have mutated the dataset.

- [ ] **Step 1: Verify normal motion in context**

With Windows Animation effects enabled, complete:

```text
[ ] Navigating between application views is immediate; no entire view fades, slides, or staggers.
[ ] Delete confirmation moves only the overlay/dialog layers and preserves focus behavior.
[ ] Selecting a note moves only the active editor; the rail stays still.
[ ] Goal and checkpoint disclosures move only newly opened content and rotate only their chevrons.
[ ] Closing disclosure content does not leave invisible content intercepting input.
[ ] Motion never bounces, overshoots, or delays destructive persistence.
```

- [ ] **Step 2: Verify reduced motion in context**

Record the current Windows **Accessibility → Visual effects → Animation effects** value, turn it Off, restart Aria, and repeat the dialog, note selection, goal disclosure, checkpoint disclosure, task completion, and Sidebar interactions.

Expected:

```text
[ ] Translation, scale, rotation transitions, and ripples are absent.
[ ] Any entrance feedback is opacity-only and effectively immediate.
[ ] Keyboard focus, focus restoration, and visible focus outlines are unchanged.
```

Restore the original Windows setting after the check.

- [ ] **Step 3: Verify configured Google Calendar**

Follow `docs/google-calendar-setup.md` and use a disposable/test Google account when possible. Never commit `.env.local`.

```text
[ ] Without VITE_GOOGLE_CLIENT_ID, Calendar/Settings/onboarding show truthful not-configured states and no broken Connect button.
[ ] With a Desktop OAuth client ID, Connect opens Google authorization and returns successfully through 127.0.0.1.
[ ] The connected Gmail/Google account’s primary calendar events load read-only.
[ ] Timed events use the local locale; all-day events say All day.
[ ] A successful live load shows Last synced.
[ ] A successful empty live day says No events today and still shows Last synced.
[ ] Refresh is disabled while loading and updates the selected local date.
```

- [ ] **Step 4: Verify cache and authentication truth**

```text
[ ] Load a date with events, note Last synced, disconnect the network, and Refresh.
[ ] Offline · showing cached events appears; cached events remain; Last synced does not advance.
[ ] An uncached offline date says No cached events for this date.
[ ] Restore the network, revoke Aria’s Google access, and Refresh.
[ ] Google Calendar needs to be reconnected appears even when cached events remain.
[ ] Reconnect Google Calendar completes OAuth and clears the warning after live sync.
[ ] Settings continues to say Connected (read-only) only after valid connection.
```

Stop the Tauri dev process when all manual checks are complete.

### Task 7: Close the verification without hiding failures

**Files:**
- Verify only unless an earlier step exposed a defect.

**Interfaces:**
- Consumes: all automated/manual evidence.
- Produces: a clean handoff with exact remaining dirty state and no empty commit.

- [ ] **Step 1: Re-run the automated gate after manual mutations**

Run:

```powershell
rtk npm run check
rtk cargo test --manifest-path src-tauri/Cargo.toml
rtk cargo check --manifest-path src-tauri/Cargo.toml
```

Expected: every command exits 0. Manual database contents do not affect deterministic tests.

- [ ] **Step 2: Inspect the final diff and status**

Run:

```powershell
rtk git diff --check
rtk git status --short
rtk git diff
rtk git log -n 20 --oneline
```

Expected:

- No whitespace errors.
- No `.env.local`, OAuth token, authorization code, or generated backup is tracked.
- Every unrelated baseline entry from Task 1 remains unless its exact hunk was intentionally implemented and committed by Plans 1–6.
- Plan 7 itself created no source diff and no empty commit.

- [ ] **Step 3: Apply explicit failure decision logic**

If every check passed, stop; Plan 7 is complete with no commit.

If any check failed:

1. Use the ownership table at the top of this plan.
2. Open the owning plan and identify the exact task for the failed behavior.
3. Add one focused regression test that fails for the observed defect.
4. Run that single test and record the expected failure.
5. Implement the smallest correction in the owning files; do not broaden scope.
6. Run the focused test, the owning task’s listed verification, `rtk npm run check`, and the Rust commands when storage/native code is involved.
7. Stage only the corrected files explicitly and inspect `rtk git diff --cached` before committing.
8. Use a commit subject describing the actual correction; never use `verify`, `cleanup`, or `misc` as the subject.
9. Restart Plan 7 at Task 2.
