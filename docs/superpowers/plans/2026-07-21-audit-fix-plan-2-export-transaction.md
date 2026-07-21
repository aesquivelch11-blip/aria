# Plan 2: Serialize Backup Export Against Restore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop `exportAllData` from producing a torn (partially pre-restore, partially post-restore) backup by routing its table reads through the same serialized transaction queue that restore uses.

**Architecture:** `src/db/index.ts` exposes `withTransaction` and `withRestoreExclusive`, both bound to the same `serialize` function — a queue (`writeTail`) that runs each unit of work inside `BEGIN IMMEDIATE` / `COMMIT` and chains them so they never interleave. `importAllData` (restore) already goes through `withRestoreExclusive`. But `exportAllData` reads every table with a bare `getDb().select(...)` OUTSIDE the queue, so a restore running concurrently can delete-then-reinsert a table between two of the export's reads, yielding a corrupt backup. The fix wraps the export's read loop in `withTransaction`, placing it in the same queue so it can only run before or after a restore, never during. No new dependency, no new file.

**Tech Stack:** TypeScript, Vitest (v2), jsdom env, globals enabled. Package manager: `pnpm`.

## Global Constraints

- Prefix every shell command with `rtk`. Example: `rtk vitest run <file>`.
- The repo runs on Windows with PowerShell as the primary shell.
- Vitest config: `vitest.config.ts` sets `environment: "jsdom"`, `globals: true`, `setupFiles: ["./src/test/setup.ts"]`. Do NOT modify this file.
- The shared SQL mock lives at `src/test/mocks/tauri-sql`; it exports `mockExecute` and `mockSelect` (both `vi.fn()`), and its `load()` returns an object whose `execute` is `mockExecute` and whose `select` is `mockSelect`. Reuse it — do NOT hand-roll a new `vi.mock("@tauri-apps/plugin-sql", ...)`.
- `serialize` runs work inside `BEGIN IMMEDIATE` ... `COMMIT` via `database.execute(...)`. Those two strings are the observable proof that a code path is serialized. `db.select(...)` calls go through `mockSelect`, `db.execute(...)` through `mockExecute`.

## Scope Note (read before starting)

This plan fixes ONLY the export-tear (audit finding #5). The broader finding #4 — that ordinary repository writes elsewhere call `getDb()` directly and thus also escape the serialize queue during a restore — is an architectural change (introduce a real reader/writer gate that all `getDb()` consumers respect) and is intentionally OUT OF SCOPE here. Task 3 leaves a documenting comment pointing at that limitation; do not attempt the architectural rework.

---

### Task 1: Add a failing test proving export is unserialized

**Files:**
- Modify: `src/lib/dataExport.test.ts` (add a new `describe("exportAllData", ...)` block; extend the import on line 23)

**Interfaces:**
- Consumes: `exportAllData(): Promise<string | null>` from `./dataExport`; `mockExecute`, `mockSelect` from `../test/mocks/tauri-sql`; the `mocks.save` / `mocks.writeTextFile` spies already declared at the top of the file (lines 5-11).
- Produces: nothing later tasks consume. This test is the guard Task 2 must satisfy.

**Background:** The existing file already mocks `@tauri-apps/plugin-dialog` (`open`, `save`, `confirm`) and `@tauri-apps/plugin-fs` (`readTextFile`, `writeTextFile`) via the hoisted `mocks` object (lines 5-21), and imports the shared SQL mock on line 1. Vitest's `clearAllMocks` (used per-test) resets call history but NOT the module-level cached DB connection, so `BEGIN IMMEDIATE` only appears in a test's call log if THAT test's code path issues it.

- [ ] **Step 1: Extend the import to pull in `exportAllData`**

Line 23 of `src/lib/dataExport.test.ts` currently reads:

```ts
import { importAllData } from "./dataExport";
```

Change it to:

```ts
import { exportAllData, importAllData } from "./dataExport";
```

- [ ] **Step 2: Append the failing test block at the END of the file**

Append this AFTER the final closing `});` of the existing `describe("importAllData", ...)` block:

```ts
describe("exportAllData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.writeTextFile.mockResolvedValue(undefined);
    mockExecute.mockResolvedValue({ rowsAffected: 0 });
    mockSelect.mockResolvedValue([]);
  });

  it("returns null and touches no tables when the save dialog is cancelled", async () => {
    mocks.save.mockResolvedValue(null);
    expect(await exportAllData()).toBeNull();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mocks.writeTextFile).not.toHaveBeenCalled();
  });

  it("reads every table inside a serialized BEGIN IMMEDIATE / COMMIT transaction", async () => {
    const path = await exportAllData();

    expect(path).toBe("C:/backups/aria-backup.json");
    // Serialization proof: the reads run inside the shared write queue's
    // transaction, so a concurrent restore cannot interleave with them.
    expect(mockExecute).toHaveBeenCalledWith("BEGIN IMMEDIATE");
    expect(mockExecute).toHaveBeenCalledWith("COMMIT");
    // And it actually read at least one known table.
    expect(mockSelect).toHaveBeenCalledWith("SELECT * FROM tasks");
    expect(mocks.writeTextFile).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 3: Run the test to verify it FAILS**

Run:

```powershell
rtk vitest run src/lib/dataExport.test.ts
```

Expected: the cancellation test PASSES, but `reads every table inside a serialized BEGIN IMMEDIATE / COMMIT transaction` **FAILS** on:

```
expected "spy" to be called with arguments: [ 'BEGIN IMMEDIATE' ]
```

(Because current `exportAllData` reads via bare `getDb()` and never opens a transaction.) All other tests in the file must still PASS.

- [ ] **Step 4: Commit the failing test**

```powershell
rtk git add src/lib/dataExport.test.ts
rtk git commit -m "test(backup): add failing test for serialized export"
```

---

### Task 2: Route export reads through the transaction queue

**Files:**
- Modify: `src/lib/dataExport.ts` (import line 3; `exportAllData` body, lines 32-36)

**Interfaces:**
- Consumes: `withTransaction<T>(work: (db) => Promise<T>): Promise<T>` from `../db` (same signature as the `withRestoreExclusive` already imported).
- Produces: `exportAllData(): Promise<string | null>` — signature UNCHANGED.

**Background:** After this change `getDb` is no longer referenced in `dataExport.ts` (its only use was line 32). Remove it from the import to keep the module clean and satisfy the linter (`biome lint`).

- [ ] **Step 1: Update the import on line 3**

Line 3 currently reads:

```ts
import { getDb, withRestoreExclusive } from "../db";
```

Replace with (drop `getDb`, add `withTransaction`):

```ts
import { withRestoreExclusive, withTransaction } from "../db";
```

- [ ] **Step 2: Wrap the read loop in `withTransaction`**

In `exportAllData`, the current body (lines 32-36) reads:

```ts
  const db = await getDb();
  const data: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    data[table] = await db.select(`SELECT * FROM ${table}`);
  }
```

Replace those five lines with:

```ts
  const data: Record<string, unknown[]> = {};
  // Route reads through the shared write queue so a concurrent restore
  // (withRestoreExclusive) cannot interleave and produce a torn backup.
  await withTransaction(async (db) => {
    for (const table of TABLES) {
      data[table] = await db.select(`SELECT * FROM ${table}`);
    }
  });
```

Leave everything after (the `writeTextFile(...)` call and `return path`) unchanged.

- [ ] **Step 3: Run the test to verify it now PASSES**

Run:

```powershell
rtk vitest run src/lib/dataExport.test.ts
```

Expected: ALL tests in the file PASS.

- [ ] **Step 4: Run the full suite to confirm no regressions**

Run:

```powershell
rtk vitest run
```

Expected: all tests PASS.

- [ ] **Step 5: Commit the fix**

```powershell
rtk git add src/lib/dataExport.ts
rtk git commit -m "fix(backup): serialize export reads against restore"
```

---

### Task 3: Document the remaining unserialized-write limitation

**Files:**
- Modify: `src/db/index.ts` (the `withRestoreExclusive` alias, line 125)

**Interfaces:** none changed. Comment-only.

**Background:** `withRestoreExclusive` is a plain alias for `serialize` — it does NOT actually exclude the many repository modules that call `getDb()` directly and write outside the queue. Rather than delete the alias (it is the named seam where a real exclusive gate would later live), leave a comment recording the limitation and the upgrade path, so the next reader understands the name is aspirational.

- [ ] **Step 1: Add the explanatory comment**

Lines 124-125 of `src/db/index.ts` currently read:

```ts
  const withTransaction = serialize;
  const withRestoreExclusive = serialize;
```

Replace with:

```ts
  const withTransaction = serialize;
  // ponytail: alias, not a true exclusive gate. It serializes callers that opt
  // into the queue, but repository writes that call getDb() directly still run
  // outside it during a restore. Upgrade path if that races: a reader/writer
  // lock every getDb() consumer respects. Kept as the named seam for that work.
  const withRestoreExclusive = serialize;
```

- [ ] **Step 2: Confirm nothing broke (comment-only, but verify the module still compiles)**

Run:

```powershell
rtk vitest run src/db/index.test.ts
```

Expected: all tests PASS (no behavior change).

- [ ] **Step 3: Commit**

```powershell
rtk git add src/db/index.ts
rtk git commit -m "docs(db): document withRestoreExclusive seam limitation"
```

---

## Self-Review

- **Spec coverage:** Audit finding #5 (torn export) fixed by Tasks 1-2. Finding #4 (getDb writers escape the queue) is explicitly scoped out and documented by Task 3, per the Scope Note.
- **Placeholder scan:** No TBD/TODO. All code and assertions shown verbatim.
- **Type consistency:** `withTransaction` used with the same `(db) => Promise<T>` callback shape as `withRestoreExclusive` in the same file (`dataExport.ts` line 89). `exportAllData` return type unchanged. `mockExecute`/`mockSelect`/`mocks.save`/`mocks.writeTextFile` all reference spies that already exist in `dataExport.test.ts`.
