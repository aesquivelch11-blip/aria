# Databases Refinement — Plan 4: Schema-Edit Decision Logic

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide the pure, unit-tested decision functions that govern what happens to existing cell values when a column's schema changes (type change, select-option delete, rating-max shrink) and whether the last select option may be deleted. ADR-0005 is the source of truth.

**Architecture:** A brand-new pure module `src/lib/databaseSchemaEdits.ts` with no React and no database access — just data-in/data-out functions the workspace (Plan 5) calls to decide "keep or clear" and to compute confirm-dialog counts.

**Tech Stack:** TypeScript, Vitest.

## Global Constraints

- Node 22; TypeScript strict; Vitest 2; Biome format/lint.
- Cell value encodings (same as Plan 3): `select` = option id string; `multi_select` = JSON array of option id strings; `rating` = numeric string; empty = `null` or `""`.
- The rule (ADR-0005): a schema edit **keeps** a value when it still fits and **clears** it (sets `null`) otherwise. Type change keeps on `-> text` and between numeric types (`number`/`currency`/`rating`); everything else clears. Deleting a select option clears that option from cells (select → cell cleared; multi_select → that one option removed, others kept). Shrinking rating max clears (not clamps) over-max values. The last select option cannot be deleted.
- Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts`.
- Do not run project-wide lint/format; commit only files the task changed.

## File Structure

- `src/lib/databaseSchemaEdits.ts` — CREATE: all decision functions.
- `src/lib/databaseSchemaEdits.test.ts` — CREATE: unit tests.

---

### Task 1: Type-change keep/clear decision

**Files:**
- Create: `src/lib/databaseSchemaEdits.ts`
- Create: `src/lib/databaseSchemaEdits.test.ts`

**Interfaces:**
- Consumes: `ColumnType` from `../db/types`.
- Produces:
  - `NUMERIC_COLUMN_TYPES: ColumnType[]` = `["number", "currency", "rating"]`.
  - `isNumericColumnType(type: ColumnType): boolean`.
  - `typeChangeKeepsValues(from: ColumnType, to: ColumnType): boolean` — `true` when the change preserves values (same type, `-> text`, or numeric↔numeric), else `false`.

- [x] **Step 1: Write the failing test**

Create `src/lib/databaseSchemaEdits.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { isNumericColumnType, typeChangeKeepsValues } from "./databaseSchemaEdits";

describe("typeChangeKeepsValues", () => {
  it("keeps values when the type is unchanged", () => {
    expect(typeChangeKeepsValues("select", "select")).toBe(true);
  });

  it("keeps values when converting to text", () => {
    expect(typeChangeKeepsValues("select", "text")).toBe(true);
    expect(typeChangeKeepsValues("number", "text")).toBe(true);
    expect(typeChangeKeepsValues("relation", "text")).toBe(true);
  });

  it("keeps values between numeric types", () => {
    expect(typeChangeKeepsValues("number", "currency")).toBe(true);
    expect(typeChangeKeepsValues("currency", "rating")).toBe(true);
    expect(typeChangeKeepsValues("rating", "number")).toBe(true);
  });

  it("clears values for every other change", () => {
    expect(typeChangeKeepsValues("text", "number")).toBe(false);
    expect(typeChangeKeepsValues("text", "select")).toBe(false);
    expect(typeChangeKeepsValues("select", "relation")).toBe(false);
    expect(typeChangeKeepsValues("number", "date")).toBe(false);
  });

  it("recognizes numeric column types", () => {
    expect(isNumericColumnType("rating")).toBe(true);
    expect(isNumericColumnType("text")).toBe(false);
  });
});
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts`
Expected: FAIL — module `./databaseSchemaEdits` does not exist.

- [x] **Step 3: Create the module with the type-change decision**

Create `src/lib/databaseSchemaEdits.ts`:

```ts
import type { ColumnType } from "../db/types";

export const NUMERIC_COLUMN_TYPES: ColumnType[] = ["number", "currency", "rating"];

export function isNumericColumnType(type: ColumnType): boolean {
  return NUMERIC_COLUMN_TYPES.includes(type);
}

// ADR-0005: values are kept on a no-op change, when converting to text (cells
// are strings), or between numeric types; every other change clears them.
export function typeChangeKeepsValues(from: ColumnType, to: ColumnType): boolean {
  if (from === to) return true;
  if (to === "text") return true;
  if (isNumericColumnType(from) && isNumericColumnType(to)) return true;
  return false;
}
```

- [x] **Step 4: Run the test and verify it passes**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts`
Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/lib/databaseSchemaEdits.ts src/lib/databaseSchemaEdits.test.ts
git commit -m "feat(db): type-change keep/clear decision logic"
```

---

### Task 2: Select-option delete transform + last-option guard

**Files:**
- Modify: `src/lib/databaseSchemaEdits.ts` (append functions)
- Modify: `src/lib/databaseSchemaEdits.test.ts` (append tests)

**Interfaces:**
- Produces:
  - `canDeleteOption(remainingOptionCount: number): boolean` — `true` only when more than one option exists (the last option cannot be deleted).
  - `valueAfterOptionDelete(value: string | null, columnType: ColumnType, deletedOptionId: string): string | null` — for `select`, returns `null` if the cell held the deleted option (else unchanged); for `multi_select`, removes just that option from the array (returns `null` if the array becomes empty); other types unchanged.

- [x] **Step 1: Write the failing tests**

Append to `src/lib/databaseSchemaEdits.test.ts` (and add `canDeleteOption`, `valueAfterOptionDelete` to the import):

```ts
describe("canDeleteOption", () => {
  it("blocks deleting the last option", () => {
    expect(canDeleteOption(1)).toBe(false);
    expect(canDeleteOption(2)).toBe(true);
  });
});

describe("valueAfterOptionDelete", () => {
  it("clears a select cell that held the deleted option", () => {
    expect(valueAfterOptionDelete("opt_a", "select", "opt_a")).toBeNull();
    expect(valueAfterOptionDelete("opt_b", "select", "opt_a")).toBe("opt_b");
  });

  it("removes only the deleted option from a multi_select cell", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_a", "opt_b"]), "multi_select", "opt_a")).toBe(
      JSON.stringify(["opt_b"]),
    );
  });

  it("clears a multi_select cell when the last remaining option is deleted", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_a"]), "multi_select", "opt_a")).toBeNull();
  });

  it("leaves cells that do not reference the option unchanged", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_b"]), "multi_select", "opt_a")).toBe(
      JSON.stringify(["opt_b"]),
    );
    expect(valueAfterOptionDelete(null, "select", "opt_a")).toBeNull();
  });
});
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts -t "Option"`
Expected: FAIL — functions not exported.

- [x] **Step 3: Implement the functions**

Append to `src/lib/databaseSchemaEdits.ts`:

```ts
// ADR-0005: a select/multi_select must always keep at least one option.
export function canDeleteOption(remainingOptionCount: number): boolean {
  return remainingOptionCount > 1;
}

// Returns the cell value after a select option is deleted. Select cells that
// held the option are cleared; multi_select cells drop just that option and
// keep the rest (clearing only if nothing remains).
export function valueAfterOptionDelete(
  value: string | null,
  columnType: ColumnType,
  deletedOptionId: string,
): string | null {
  if (value === null || value === "") return value;
  if (columnType === "select") {
    return value === deletedOptionId ? null : value;
  }
  if (columnType === "multi_select") {
    try {
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) return value;
      const remaining = parsed.filter((item) => String(item) !== deletedOptionId);
      if (remaining.length === parsed.length) return value;
      return remaining.length > 0 ? JSON.stringify(remaining) : null;
    } catch {
      return value;
    }
  }
  return value;
}
```

- [x] **Step 4: Run the tests and verify they pass**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts`
Expected: PASS (all).

- [x] **Step 5: Commit**

```bash
git add src/lib/databaseSchemaEdits.ts src/lib/databaseSchemaEdits.test.ts
git commit -m "feat(db): select-option delete transform + last-option guard"
```

---

### Task 3: Rating-max shrink transform

**Files:**
- Modify: `src/lib/databaseSchemaEdits.ts` (append)
- Modify: `src/lib/databaseSchemaEdits.test.ts` (append)

**Interfaces:**
- Produces: `valueAfterRatingMaxShrink(value: string | null, newMax: number): string | null` — clears (returns `null`) values greater than `newMax`; keeps values `<= newMax`; leaves empty/non-numeric unchanged. Clears, never clamps (ADR-0005).

- [x] **Step 1: Write the failing tests**

Append to the test file (add `valueAfterRatingMaxShrink` to the import):

```ts
describe("valueAfterRatingMaxShrink", () => {
  it("clears values above the new max", () => {
    expect(valueAfterRatingMaxShrink("5", 3)).toBeNull();
  });

  it("keeps values at or below the new max", () => {
    expect(valueAfterRatingMaxShrink("3", 3)).toBe("3");
    expect(valueAfterRatingMaxShrink("1", 3)).toBe("1");
  });

  it("leaves empty or non-numeric values unchanged", () => {
    expect(valueAfterRatingMaxShrink(null, 3)).toBeNull();
    expect(valueAfterRatingMaxShrink("", 3)).toBe("");
    expect(valueAfterRatingMaxShrink("abc", 3)).toBe("abc");
  });
});
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts -t "valueAfterRatingMaxShrink"`
Expected: FAIL — function not exported.

- [x] **Step 3: Implement**

Append to `src/lib/databaseSchemaEdits.ts`:

```ts
// ADR-0005: shrinking rating max clears over-max values (never clamps).
export function valueAfterRatingMaxShrink(
  value: string | null,
  newMax: number,
): string | null {
  if (value === null || value === "") return value;
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return n > newMax ? null : value;
}
```

- [x] **Step 4: Run the tests and verify they pass**

Run: `npx vitest run src/lib/databaseSchemaEdits.test.ts`
Expected: PASS (all).

- [x] **Step 5: Commit**

```bash
git add src/lib/databaseSchemaEdits.ts src/lib/databaseSchemaEdits.test.ts
git commit -m "feat(db): rating-max shrink clears over-max values"
```

---

## Self-Review

- **Spec coverage:** type-change keep/clear (stories 21-23), option-delete + last-option guard (stories 26-27), rating shrink (story 28). Confirm-dialog *counts* are computed in Plan 5 by mapping these pure predicates over the loaded cells.
- **Placeholder scan:** none.
- **Type consistency:** exported names (`typeChangeKeepsValues`, `valueAfterOptionDelete`, `canDeleteOption`, `valueAfterRatingMaxShrink`, `isNumericColumnType`, `NUMERIC_COLUMN_TYPES`) are the exact names Plan 5 imports.
- **Dependency note:** Independent of Plans 1-3. Blocks Plan 5 (change-type + column-config UI). Pure module, no DB/React.
