# Plan 6: Dead Code Cleanup — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete verified-dead code: six repository functions with zero callers, one dead component state, and the never-used `note_tags` table (dropped via a new migration).

**Architecture:** Pure deletion plus one additive migration (`DROP TABLE IF EXISTS note_tags` as migration version 4 — SQLite migrations are forward-only here, so the drop is a new version, not an edit of migration 2). Every function deletion is guarded by a grep check so this plan stays safe even if another plan started using a function in the meantime.

**Tech Stack:** TypeScript 5.5, Rust (Tauri 2 `tauri-plugin-sql` migrations), Vitest 2.

This is Plan 6 of a 6-plan series. **Run it LAST (after Plans 1–5).** The grep guards below make it safe standalone too, but the intended order is last.

**Never delete these, even though they may look unused right now:**
- `updateMission` in `src/db/repositories/missions.ts` — used by Plan 4 (mission editing).
- `getCheckpointById` in `src/db/repositories/checkpoint_goals.ts` — used by Plan 3 (search deep-links).
- `getBigGoalById` in `src/db/repositories/big_goals.ts` — used by Plan 3.
- `getTaskById` in `src/db/repositories/tasks.ts` — used by Plan 3.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`**.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. The ONLY Rust command allowed is `cargo check` (Task 3).

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/db/repositories/missions.ts` | Modify | Delete `getMissionById`. |
| `src/db/repositories/checkpoint_goals.ts` | Modify | Delete `updateCheckpoint`. |
| `src/db/repositories/check_ins.ts` | Modify | Delete `getLatestCheckInByType`, `getCheckInById`, `updateCheckIn`. |
| `src/db/repositories/calendar_events.ts` | Modify | Delete `getCachedEventsForDateRange`. |
| `src/components/onboarding/steps/HotkeyStep.tsx` | Modify | Delete the never-read `tested` state. |
| `src-tauri/src/migrations.rs` | Modify | Migration 4: drop `note_tags`. |
| `src/lib/dataExport.ts` | Modify | Remove `note_tags` from the export `TABLES` list. |

---

### Task 0: Baseline

- [ ] **Step 1: Baseline guardrails**

```powershell
rtk git status
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: Delete unused repository functions (grep-guarded)

**Files:**
- Modify: `src/db/repositories/missions.ts`
- Modify: `src/db/repositories/checkpoint_goals.ts`
- Modify: `src/db/repositories/check_ins.ts`
- Modify: `src/db/repositories/calendar_events.ts`

**Interfaces:**
- Consumes/Produces: nothing — these exports have zero importers.

**Procedure — for EACH function below, run its guard grep first.** The deletion is allowed only if every match is inside the function's own repository file. If ANY match appears in another file (a view, component, lib, or test), SKIP that deletion and note it in the final report.

- [ ] **Step 1: `getMissionById`**

Guard:

```powershell
rtk grep -rn "getMissionById" src
```

Expected: matches only in `src/db/repositories/missions.ts`. If so, delete this block from `src/db/repositories/missions.ts`:

```ts
export async function getMissionById(id: number): Promise<Mission | null> {
  const db = await getDb();
  const rows = await db.select<Mission[]>("SELECT * FROM missions WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}
```

- [ ] **Step 2: `updateCheckpoint`**

Guard:

```powershell
rtk grep -rn "updateCheckpoint" src
```

Expected: matches only in `src/db/repositories/checkpoint_goals.ts`. If so, delete this block (do NOT touch `getCheckpointById`, `markCheckpointComplete`, or `markCheckpointIncomplete`):

```ts
export async function updateCheckpoint(id: number, fields: Partial<CheckpointGoal>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE checkpoint_goals SET ${setClause} WHERE id = $1`, [id, ...values]);
}
```

- [ ] **Step 3: `getLatestCheckInByType`, `getCheckInById`, `updateCheckIn`**

Guard (one at a time):

```powershell
rtk grep -rn "getLatestCheckInByType" src
rtk grep -rn "getCheckInById" src
rtk grep -rn "updateCheckIn" src
```

Caution on the last grep: `updateCheckIn` is a substring of nothing else in this repo, but verify each match line is the definition in `check_ins.ts`, not a call elsewhere. For each function whose matches are only in `src/db/repositories/check_ins.ts`, delete its block:

```ts
export async function getLatestCheckInByType(type: string): Promise<CheckIn | null> {
  const db = await getDb();
  const rows = await db.select<CheckIn[]>(
    "SELECT * FROM check_ins WHERE type = $1 ORDER BY date DESC LIMIT 1", [type]
  );
  return rows.length > 0 ? rows[0] : null;
}
```

```ts
export async function getCheckInById(id: number): Promise<CheckIn | null> {
  const db = await getDb();
  const rows = await db.select<CheckIn[]>("SELECT * FROM check_ins WHERE id = $1", [id]);
  return rows.length > 0 ? rows[0] : null;
}
```

```ts
export async function updateCheckIn(id: number, fields: Partial<CheckIn>): Promise<void> {
  const db = await getDb();
  const keys = Object.keys(fields);
  if (keys.length === 0) return;
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  const values = keys.map((k) => (fields as any)[k]);
  await db.execute(`UPDATE check_ins SET ${setClause} WHERE id = $1`, [id, ...values]);
}
```

Keep `createCheckIn`, `getCheckInsByType`, and `deleteCheckIn` — they have callers.

- [ ] **Step 4: `getCachedEventsForDateRange`**

Guard:

```powershell
rtk grep -rn "getCachedEventsForDateRange" src
```

Expected: matches only in `src/db/repositories/calendar_events.ts`. If so, delete this block (keep `getCachedEventsForDate`, `upsertCacheEvent`, `clearCache`):

```ts
export async function getCachedEventsForDateRange(startDate: string, endDate: string): Promise<CalendarEventCache[]> {
  const db = await getDb();
  return db.select<CalendarEventCache[]>(
    "SELECT * FROM calendar_events_cache WHERE date(start_time) >= $1 AND date(start_time) <= $2 ORDER BY start_time",
    [startDate, endDate]
  );
}
```

- [ ] **Step 5: Verify and commit**

```powershell
rtk npx tsc --noEmit
rtk npm run test:run
rtk git add src/db/repositories/missions.ts src/db/repositories/checkpoint_goals.ts src/db/repositories/check_ins.ts src/db/repositories/calendar_events.ts
rtk git commit -m "chore: delete repository functions with zero callers"
```

Expected: all pass. If a guard grep blocked a deletion, stage only the files you actually changed.

---

### Task 2: Delete the dead `tested` state in HotkeyStep

`src/components/onboarding/steps/HotkeyStep.tsx` declares `const [tested, setTested] = useState(false);` — `tested` is never read anywhere in the file; `setTested(false)` is called once, pointlessly.

**Files:**
- Modify: `src/components/onboarding/steps/HotkeyStep.tsx`

- [ ] **Step 1: Delete the state line**

Delete this line:

```tsx
  const [tested, setTested] = useState(false);
```

- [ ] **Step 2: Simplify the button handler**

Replace:

```tsx
          <Button variant="secondary" onClick={() => { setTesting(true); setTested(false); }}>
```

with:

```tsx
          <Button variant="secondary" onClick={() => setTesting(true)}>
```

- [ ] **Step 3: Verify and commit**

```powershell
rtk npx tsc --noEmit
rtk npm run test:run
rtk git add src/components/onboarding/steps/HotkeyStep.tsx
rtk git commit -m "chore: drop dead tested state in HotkeyStep"
```

Expected: all pass. (If Plan 2 ran earlier, `HotkeyStep.test.tsx` exists and must still pass — these edits don't touch the save flow.)

---

### Task 3: Drop the unused `note_tags` table

The table is created in migration 2 (`src-tauri/src/migrations.rs:113-118`) but nothing in `src/` reads or writes it — notes store tags as JSON in the `notes` table. Its only reference is the export list in `dataExport.ts`.

**Files:**
- Modify: `src-tauri/src/migrations.rs`
- Modify: `src/lib/dataExport.ts`

**Interfaces:**
- Produces: migration version 4. Existing databases apply it on next launch; the `IF EXISTS` guard makes it a no-op on databases that somehow lack the table.

- [ ] **Step 1: Confirm nothing uses the table**

```powershell
rtk grep -rn "note_tags" src src-tauri
```

Expected: matches only in `src-tauri/src/migrations.rs` (the CREATE TABLE) and `src/lib/dataExport.ts` (the export list). If any OTHER file matches, STOP this task and report.

- [ ] **Step 2: Add migration 4**

In `src-tauri/src/migrations.rs`, the file ends like this:

```rust
            kind: MigrationKind::Up,
        },
    ]
}
```

Replace that ending with:

```rust
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "drop_unused_note_tags",
            sql: "DROP TABLE IF EXISTS note_tags;",
            kind: MigrationKind::Up,
        },
    ]
}
```

(That is: insert the new `Migration { ... }` entry after the closing `},` of the version-3 migration, inside the `vec![ ... ]`.)

- [ ] **Step 3: Remove the table from the export list**

In `src/lib/dataExport.ts`, inside the `TABLES` array, delete this line:

```ts
  "note_tags",
```

- [ ] **Step 4: Verify**

```powershell
rtk cargo check --manifest-path src-tauri/Cargo.toml
rtk npx tsc --noEmit
rtk npm run test:run
```

Expected: all pass. `cargo check` may take a while on first run; do not abort it early.

- [ ] **Step 5: Commit**

```powershell
rtk git add src-tauri/src/migrations.rs src/lib/dataExport.ts
rtk git commit -m "chore: drop the never-used note_tags table (migration 4)"
```

---

### Task 4: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Report**

List the commits (`rtk git log --oneline -5`), confirm all four commands pass, and list any deletions that a guard grep blocked (with the file/line of the caller that blocked them).
