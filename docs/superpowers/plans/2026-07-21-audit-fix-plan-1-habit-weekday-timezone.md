# Plan 1: Fix Habit Weekday Timezone Bug Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the timezone bug in `src/lib/habitChains.ts` where date keys are parsed in local time but read via UTC methods, producing the wrong weekday (off by one day) for any user east of UTC.

**Architecture:** Three date-parsing sites parse a `YYYY-MM-DD` string as `new Date(\`${key}T00:00:00\`)` (local time) and then call `.getUTCDay()` / `.setUTCDate()` / `.getUTCDate()` on the result. Local midnight in a UTC+ zone is the *previous* UTC calendar day, so the UTC read returns the wrong day. The fix appends a `Z` suffix to every parse so it is interpreted as UTC — matching the read methods, and matching the already-correct `per: "days"` branch in the same file (which uses `\`${key}T00:00:00Z\``). No new files, no new dependencies.

**Tech Stack:** TypeScript, Vitest, React (Tauri desktop app). Package manager: `pnpm`.

## Global Constraints

- Prefix every shell command with `rtk` (repo convention; RTK compresses tool output). Example: `rtk vitest run <file>`.
- The repo runs on Windows with PowerShell as the primary shell. Commands below are given for PowerShell.
- Do NOT change the runtime behavior of `daysInRange` in the test file — it is a test-only helper. The new regression test hardcodes its date range instead of using it (see Task 1, Step 1 for why).
- Test framework is Vitest with globals enabled (`describe`, `it`, `expect` are available without import in existing tests, but the existing file imports them explicitly at line 1 — follow that existing style).

---

### Task 1: Add a failing timezone regression test

**Files:**
- Modify: `src/lib/habitChains.test.ts` (append a new `describe` block at the end of the file)

**Interfaces:**
- Consumes: `resolveScheduledDays(habit: HabitLike, range: string[]): string[]` and the `fixed(days: number[]): HabitLike` helper already defined at the top of the test file (lines 8-11).
- Produces: nothing consumed by later tasks. This test is the guard that Task 2's fix must make pass.

**Background the implementer needs:**
- Weekday numbering in this codebase is JavaScript's `getUTCDay()`: `0 = Sunday, 1 = Monday, ... 3 = Wednesday, ... 6 = Saturday`.
- `2026-07-15` is a **Wednesday** (weekday `3`).
- The existing `daysInRange(start, end)` helper (lines 27-36) parses dates in LOCAL time and emits UTC date strings. Under a forced non-UTC timezone it produces SHIFTED keys, so it CANNOT be used in this test. The range is therefore a hardcoded string array.
- The test sets `process.env.TZ` to a UTC+ zone (`Asia/Tokyo`, UTC+9) inside a scoped `beforeAll`/`afterAll` so it does NOT affect any other test in the file. Node re-evaluates `process.env.TZ` for subsequent `Date` operations, so this deterministically exposes the bug regardless of the CI machine's own timezone.

- [ ] **Step 1: Add the imports needed for lifecycle hooks**

The test file currently imports only `describe, it, expect` from vitest on line 1:

```ts
import { describe, it, expect } from "vitest";
```

Change line 1 to also import `beforeAll` and `afterAll`:

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
```

- [ ] **Step 2: Append the failing regression test to the END of the file**

Append this block at the very end of `src/lib/habitChains.test.ts` (after the last existing `});`):

```ts
describe("weekday timezone correctness (regression)", () => {
  // Force a UTC+ timezone so a local-parse / UTC-read mismatch surfaces.
  // Node re-reads process.env.TZ for subsequent Date operations.
  const originalTZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "Asia/Tokyo"; // UTC+9
  });
  afterAll(() => {
    process.env.TZ = originalTZ;
  });

  it("schedules a fixed-day habit on the correct local weekday under UTC+", () => {
    // 2026-07-15 is a Wednesday (weekday 3). Habit is fixed to Wednesdays only.
    // Range is hardcoded (Mon 2026-07-13 .. Sun 2026-07-19) because the
    // daysInRange helper is itself timezone-sensitive and would emit shifted
    // keys under a forced non-UTC timezone.
    const range = [
      "2026-07-13", // Mon
      "2026-07-14", // Tue
      "2026-07-15", // Wed
      "2026-07-16", // Thu
      "2026-07-17", // Fri
      "2026-07-18", // Sat
      "2026-07-19", // Sun
    ];

    expect(resolveScheduledDays(fixed([3]), range)).toEqual(["2026-07-15"]);
  });
});
```

- [ ] **Step 3: Run the test to verify it FAILS**

Run:

```powershell
rtk vitest run src/lib/habitChains.test.ts
```

Expected: the new test `schedules a fixed-day habit on the correct local weekday under UTC+` **FAILS**. The failure will show:

```
- Expected  ["2026-07-15"]
+ Received  ["2026-07-16"]
```

(Buggy `weekdayOf` under UTC+9 marks `2026-07-16` as weekday 3 instead of `2026-07-15`.) All OTHER tests in the file must still PASS. If the new test unexpectedly PASSES, STOP — the timezone was not applied; do not proceed to Task 2.

- [ ] **Step 4: Commit the failing test**

```powershell
rtk git add src/lib/habitChains.test.ts
rtk git commit -m "test(habits): add failing TZ regression for weekday parsing"
```

---

### Task 2: Fix the three timezone-sensitive parse sites

**Files:**
- Modify: `src/lib/habitChains.ts` (lines 58, 62, and the `per: "week"` branch's `wkStart` parse near line 116)

**Interfaces:**
- Consumes: nothing new.
- Produces: corrected `weekdayOf` / `isoWeekStart` used by `resolveScheduledDays` (already exported). No signature changes.

**Background:** All three sites parse without a `Z` and then use UTC read/write methods. The fix is uniform: append `Z` to the template literal so the parse is UTC. This matches the already-correct `per: "days"` branch (lines 130-132), which uses `\`${anchor}T00:00:00Z\``.

- [ ] **Step 1: Fix `weekdayOf` (line 57-59)**

Current code:

```ts
function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00`).getUTCDay();
}
```

Replace with (add `Z` before the closing backtick):

```ts
function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}
```

- [ ] **Step 2: Fix `isoWeekStart` (line 61-67)**

Current code:

```ts
function isoWeekStart(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  const day = d.getUTCDay();
  const diff = (day + 6) % 7; // make Monday day 0
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}
```

Replace with (add `Z` on the parse line only; leave the rest unchanged):

```ts
function isoWeekStart(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = (day + 6) % 7; // make Monday day 0
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}
```

- [ ] **Step 3: Fix the `wkStart` parse in the `per: "week"` branch**

Inside `resolveScheduledDays`, in the `if (cfg.per === "week")` branch, find this line (near line 116):

```ts
        const wkStart = new Date(`${wk}T00:00:00`);
```

Replace with (add `Z`):

```ts
        const wkStart = new Date(`${wk}T00:00:00Z`);
```

If you cannot find that exact line, search the file for `T00:00:00\`` (backtick-terminated, no `Z`). After this task there must be ZERO occurrences of `T00:00:00\`` without a `Z` in `src/lib/habitChains.ts`. Verify with:

```powershell
rtk grep "T00:00:00`\"" src/lib/habitChains.ts
```

Expected: no matches without `Z` remaining (only `T00:00:00Z` forms).

- [ ] **Step 4: Run the regression test to verify it now PASSES**

Run:

```powershell
rtk vitest run src/lib/habitChains.test.ts
```

Expected: ALL tests PASS, including `schedules a fixed-day habit on the correct local weekday under UTC+`.

- [ ] **Step 5: Run the full test suite to confirm no regressions**

Run:

```powershell
rtk vitest run
```

Expected: all tests PASS. If any previously-passing habit test now fails, it was likely asserting buggy behavior — read it, confirm the new value is the correct calendar weekday, and update that assertion in the same commit with a one-line comment explaining the corrected expectation.

- [ ] **Step 6: Commit the fix**

```powershell
rtk git add src/lib/habitChains.ts src/lib/habitChains.test.ts
rtk git commit -m "fix(habits): parse date keys as UTC in weekday/week helpers"
```

---

## Self-Review

- **Spec coverage:** Audit findings #1 (`weekdayOf` TZ bug), #2 (`isoWeekStart` TZ bug), and #3 (test masking) are all covered — #1/#2 by Task 2 Steps 1-3, #3 by Task 1's TZ-pinned regression test.
- **Placeholder scan:** No TBD/TODO/"handle edge cases". All code shown verbatim.
- **Type consistency:** `resolveScheduledDays` and `fixed` helper signatures match the existing test file. No new types introduced.
