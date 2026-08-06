# Databases Refinement — Plan 3: View Engine (filters, sort, card properties)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the pure client-side view engine correct and type-aware: filters evaluate by real value/id per column type (select option ids, multi-select membership, relation refs, numeric compares, inclusive date ranges), empty cells always sort last (even descending), and views carry a `cardPropertyIds` list for the board.

**Architecture:** All logic is pure functions in `src/lib/databaseViews.ts` consuming rows/columns/cells already loaded in memory; type shapes live in `src/db/types.ts`. No database, no React. Tested with plain Vitest using in-memory fixtures (see existing `src/lib/databaseViews.test.ts`).

**Tech Stack:** TypeScript, Vitest.

## Global Constraints

- Node 22; TypeScript strict; Vitest 2; Biome format/lint.
- Cell values are stored as strings (or `null`). Per column type the string encodes: `select` = option id; `multi_select` = JSON array of option ids; `relation` = JSON array of `{ entity_type, entity_id }` (use `decodeRelationRefs`); `checkbox` = `"1"`/`"0"`; `number`/`currency`/`rating` = numeric string; `date` = ISO date string (`YYYY-MM-DD`), which sorts and range-compares correctly as a string.
- The relation **filter value** encoding is the string `"<entity_type>:<entity_id>"` (e.g. `"goal:4"`). Plan 5's relation filter control must produce exactly this string.
- Run: `npx vitest run src/lib/databaseViews.test.ts`.
- Do not run project-wide lint/format; commit only files the task changed.

## File Structure

- `src/db/types.ts` — MODIFY: extend `DatabaseFilterOperator`, `DatabaseFilterRule`, `DatabaseViewConfig`.
- `src/lib/databaseViews.ts` — MODIFY: update `FILTER_OPERATORS`; replace `applyFilterOp` with an exported, type-aware `evaluateFilterRule` + helpers; wire it into `applyDatabaseView`; fix empty-cell sort ordering; parse `cardPropertyIds`.
- `src/lib/databaseViews.test.ts` — MODIFY: add tests.

---

### Task 1: Extend the filter/config types

**Files:**
- Modify: `src/db/types.ts:330` (operator union), `src/db/types.ts:332-336` (`DatabaseFilterRule`), `src/db/types.ts:343-351` (`DatabaseViewConfig`)

**Interfaces:**
- Produces:
  - `DatabaseFilterOperator` adds `"gt" | "lt" | "gte" | "lte" | "range"` (keeps existing members incl. `before`/`after` for backward compatibility).
  - `DatabaseFilterRule` gains optional `value2?: string | null` (the end bound of a `range`).
  - `DatabaseViewConfig` gains optional `cardPropertyIds?: number[]` (board card fields).

- [x] **Step 1: Edit the operator union**

In `src/db/types.ts`, replace line 330:

```ts
export type DatabaseFilterOperator = "is" | "is_not" | "contains" | "is_empty" | "is_not_empty" | "before" | "after";
```

with:

```ts
export type DatabaseFilterOperator =
  | "is"
  | "is_not"
  | "contains"
  | "is_empty"
  | "is_not_empty"
  | "gt"
  | "lt"
  | "gte"
  | "lte"
  | "range"
  // Retained for backward compatibility with views saved before the range
  // operator existed. The toolbar no longer offers these.
  | "before"
  | "after";
```

- [x] **Step 2: Add `value2` to `DatabaseFilterRule`**

Replace the `DatabaseFilterRule` interface (lines 332-336):

```ts
export interface DatabaseFilterRule {
  columnId: number | "title";
  operator: DatabaseFilterOperator;
  value: string | null;
}
```

with:

```ts
export interface DatabaseFilterRule {
  columnId: number | "title";
  operator: DatabaseFilterOperator;
  value: string | null;
  // End bound for the `range` operator (date columns). Optional so every other
  // operator and every previously-saved rule parses unchanged.
  value2?: string | null;
}
```

- [x] **Step 3: Add `cardPropertyIds` to `DatabaseViewConfig`**

In the `DatabaseViewConfig` interface (lines 343-351), add `cardPropertyIds` after `groupByColumnId`:

```ts
export interface DatabaseViewConfig {
  visibleColumnIds: number[];
  sort: DatabaseSortRule[];
  filters: DatabaseFilterRule[];
  groupByColumnId: number | null;
  // Board only: which columns show on a card, in order. Undefined means the
  // board falls back to the first few non-empty properties.
  cardPropertyIds?: number[];
  // Column widths in px, keyed by column id (as a string) or "title" for
  // the sticky title column. Optional so older saved views parse cleanly.
  columnWidths?: Record<string, number>;
}
```

- [x] **Step 4: Typecheck**

Run: `npm run build`
Expected: PASS. (Adding union members and optional fields does not break existing code; the existing `databaseViews.test.ts` still compiles.)

- [x] **Step 5: Commit**

```bash
git add src/db/types.ts
git commit -m "feat(db): extend filter operators, range bound, card property ids"
```

---

### Task 2: Type-aware filter evaluation

**Files:**
- Modify: `src/lib/databaseViews.ts:5` (`FILTER_OPERATORS`), `src/lib/databaseViews.ts:102-155` (`applyDatabaseView` filter step), `src/lib/databaseViews.ts:171-184` (remove `applyFilterOp`, add `evaluateFilterRule` + helpers)
- Modify: `src/lib/databaseViews.test.ts` (add tests)

**Interfaces:**
- Consumes: `decodeRelationRefs` (already in file); `ColumnType`, `DatabaseFilterRule` (from types).
- Produces: `export function evaluateFilterRule(value: string | null, rule: DatabaseFilterRule, columnType?: ColumnType): boolean`. `applyDatabaseView` now looks up each filtered column's type and calls this. Plan 5's toolbar tests may import `evaluateFilterRule` directly.

- [x] **Step 1: Write the failing tests**

In `src/lib/databaseViews.test.ts`, add `evaluateFilterRule` to the import from `"./databaseViews"`, and add this `describe` block at the end of the file:

```ts
describe("evaluateFilterRule", () => {
  it("matches select by exact option id", () => {
    expect(evaluateFilterRule("opt_a", { columnId: 1, operator: "is", value: "opt_a" }, "select")).toBe(true);
    expect(evaluateFilterRule("opt_b", { columnId: 1, operator: "is", value: "opt_a" }, "select")).toBe(false);
  });

  it("matches multi_select by membership", () => {
    const cell = JSON.stringify(["opt_a", "opt_b"]);
    expect(evaluateFilterRule(cell, { columnId: 1, operator: "is", value: "opt_b" }, "multi_select")).toBe(true);
    expect(evaluateFilterRule(cell, { columnId: 1, operator: "is", value: "opt_c" }, "multi_select")).toBe(false);
    expect(evaluateFilterRule(cell, { columnId: 1, operator: "is_not", value: "opt_c" }, "multi_select")).toBe(true);
  });

  it("matches relation by entity_type:entity_id", () => {
    const cell = JSON.stringify([{ entity_type: "goal", entity_id: 4 }]);
    expect(evaluateFilterRule(cell, { columnId: 1, operator: "is", value: "goal:4" }, "relation")).toBe(true);
    expect(evaluateFilterRule(cell, { columnId: 1, operator: "is", value: "goal:5" }, "relation")).toBe(false);
  });

  it("compares numbers with gt/lt/gte/lte", () => {
    expect(evaluateFilterRule("10", { columnId: 1, operator: "gte", value: "4" }, "rating")).toBe(true);
    expect(evaluateFilterRule("3", { columnId: 1, operator: "gte", value: "4" }, "rating")).toBe(false);
    expect(evaluateFilterRule("9", { columnId: 1, operator: "lt", value: "10" }, "number")).toBe(true);
    expect(evaluateFilterRule("abc", { columnId: 1, operator: "gt", value: "4" }, "number")).toBe(false);
  });

  it("applies an inclusive date range with optional bounds", () => {
    const range = (value: string | null, value2: string | null) =>
      evaluateFilterRule("2026-06-15", { columnId: 1, operator: "range", value, value2 }, "date");
    expect(range("2026-06-01", "2026-06-30")).toBe(true); // within
    expect(range("2026-06-20", "2026-06-30")).toBe(false); // before start
    expect(range("2026-06-01", "2026-06-10")).toBe(false); // after end
    expect(range("2026-06-15", "")).toBe(true); // start only, inclusive
    expect(range("", "2026-06-15")).toBe(true); // end only, inclusive
    expect(evaluateFilterRule("", { columnId: 1, operator: "range", value: "2026-06-01", value2: "" }, "date")).toBe(false);
  });

  it("treats an empty multi_select array as empty", () => {
    expect(evaluateFilterRule("[]", { columnId: 1, operator: "is_empty", value: null }, "multi_select")).toBe(true);
    expect(evaluateFilterRule(JSON.stringify(["x"]), { columnId: 1, operator: "is_empty", value: null }, "multi_select")).toBe(false);
  });

  it("keeps contains as case-insensitive substring for text", () => {
    expect(evaluateFilterRule("Draft copy", { columnId: 1, operator: "contains", value: "draft" }, "text")).toBe(true);
  });
});
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/lib/databaseViews.test.ts -t "evaluateFilterRule"`
Expected: FAIL — `evaluateFilterRule` is not exported.

- [x] **Step 3: Update `FILTER_OPERATORS`**

In `src/lib/databaseViews.ts`, replace line 5:

```ts
const FILTER_OPERATORS: DatabaseFilterOperator[] = ["is", "is_not", "contains", "is_empty", "is_not_empty", "before", "after"];
```

with:

```ts
const FILTER_OPERATORS: DatabaseFilterOperator[] = [
  "is", "is_not", "contains", "is_empty", "is_not_empty",
  "gt", "lt", "gte", "lte", "range",
  "before", "after",
];
```

- [x] **Step 4: Replace `applyFilterOp` with `evaluateFilterRule` + helpers**

In `src/lib/databaseViews.ts`, delete the entire `applyFilterOp` function (lines 171-184) and replace it with:

```ts
function isCellEmpty(value: string | null, columnType?: ColumnType): boolean {
  if (value === null || value === "") return true;
  if (columnType === "multi_select" || columnType === "relation") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) && parsed.length === 0;
    } catch {
      return false;
    }
  }
  return false;
}

function multiSelectIncludes(value: string | null, optionId: string): boolean {
  if (!value) return false;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.some((item) => String(item) === optionId);
  } catch {
    return false;
  }
}

function relationIncludes(value: string | null, ref: string): boolean {
  const refs = decodeRelationRefs(value);
  return refs.some((r) => `${r.entity_type}:${r.entity_id}` === ref);
}

export function evaluateFilterRule(
  value: string | null,
  rule: DatabaseFilterRule,
  columnType?: ColumnType,
): boolean {
  const v = value ?? "";
  const fv = rule.value ?? "";
  switch (rule.operator) {
    case "is_empty":
      return isCellEmpty(value, columnType);
    case "is_not_empty":
      return !isCellEmpty(value, columnType);
    case "is":
      if (columnType === "multi_select") return multiSelectIncludes(value, fv);
      if (columnType === "relation") return relationIncludes(value, fv);
      return v === fv;
    case "is_not":
      if (columnType === "multi_select") return !multiSelectIncludes(value, fv);
      if (columnType === "relation") return !relationIncludes(value, fv);
      return v !== fv;
    case "contains":
      return v.toLowerCase().includes(fv.toLowerCase());
    case "gt":
    case "lt":
    case "gte":
    case "lte": {
      const a = Number(v);
      const b = Number(fv);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
      if (rule.operator === "gt") return a > b;
      if (rule.operator === "lt") return a < b;
      if (rule.operator === "gte") return a >= b;
      return a <= b;
    }
    case "range": {
      if (isCellEmpty(value, columnType)) return false;
      const start = rule.value ?? "";
      const end = rule.value2 ?? "";
      if (start !== "" && v < start) return false;
      if (end !== "" && v > end) return false;
      return true;
    }
    // Legacy operators (no longer offered in the toolbar).
    case "before":
      return v < fv;
    case "after":
      return v > fv;
    default:
      return true;
  }
}
```

- [x] **Step 5: Wire `evaluateFilterRule` into `applyDatabaseView`**

In `applyDatabaseView`, replace the filter block (lines 111-123):

```ts
  // Apply filters (AND logic)
  let filtered = rows;
  if (config.filters.length > 0) {
    filtered = rows.filter(row => {
      return config.filters.every(filter => {
        if (filter.columnId === "title") {
          return applyFilterOp(row.title, filter.operator, filter.value);
        }
        const cell = cells.get(row.id)?.find(c => c.column_id === filter.columnId);
        return applyFilterOp(cell?.value ?? null, filter.operator, filter.value);
      });
    });
  }
```

with:

```ts
  // Apply filters (AND logic)
  let filtered = rows;
  if (config.filters.length > 0) {
    filtered = rows.filter(row => {
      return config.filters.every(filter => {
        if (filter.columnId === "title") {
          return evaluateFilterRule(row.title, filter, "text");
        }
        const column = columns.find(c => c.id === filter.columnId);
        const value = cells.get(row.id)?.find(c => c.column_id === filter.columnId)?.value ?? null;
        return evaluateFilterRule(value, filter, column?.column_type);
      });
    });
  }
```

- [x] **Step 6: Run the tests and verify they pass**

Run: `npx vitest run src/lib/databaseViews.test.ts`
Expected: PASS (existing tests + the new `evaluateFilterRule` suite). The existing "filters and sorts rows from a saved configuration" test uses `operator: "is"` on a text column and still passes.

- [x] **Step 7: Commit**

```bash
git add src/db/types.ts src/lib/databaseViews.ts src/lib/databaseViews.test.ts
git commit -m "feat(db): type-aware filter evaluation"
```

---

### Task 3: Empty cells always sort last

**Files:**
- Modify: `src/lib/databaseViews.ts:139-152` (sort step in `applyDatabaseView`), `src/lib/databaseViews.ts:164-169` (`compareValues`)
- Modify: `src/lib/databaseViews.test.ts` (add test)

**Interfaces:**
- Produces: sorting places empty/`null` cells after non-empty ones regardless of `dir`. `compareValues` becomes a pure non-empty comparator (numeric-aware); emptiness is handled in the sort loop.

- [x] **Step 1: Write the failing test**

Add this test to the `describe("database view helpers", ...)` block in `src/lib/databaseViews.test.ts`:

```ts
  it("keeps empty cells last even when sorting descending", () => {
    const threeRows: DatabaseRow[] = [
      { id: 1, database_id: 1, title: "A", body: "", sort_order: 0, created_at: "", updated_at: "" },
      { id: 2, database_id: 1, title: "B", body: "", sort_order: 1, created_at: "", updated_at: "" },
      { id: 3, database_id: 1, title: "C", body: "", sort_order: 2, created_at: "", updated_at: "" },
    ];
    const threeCells = new Map<number, DatabaseCell[]>([
      [1, [{ id: 1, row_id: 1, column_id: 2, value: "5" }]],
      [2, []], // empty priority
      [3, [{ id: 3, row_id: 3, column_id: 2, value: "9" }]],
    ]);
    const result = applyDatabaseView(threeRows, columns, threeCells, {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 2, dir: "DESC" }],
      filters: [],
      groupByColumnId: null,
    }, "");
    // 9, then 5, then the empty row — empty never floats to the top.
    expect(result.rows.map((r) => r.id)).toEqual([3, 1, 2]);
  });
```

- [x] **Step 2: Run the test and verify it fails**

Run: `npx vitest run src/lib/databaseViews.test.ts -t "keeps empty cells last"`
Expected: FAIL — today descending negates the whole comparison, so the empty row (id 2) sorts first: result is `[2, 3, 1]`.

- [x] **Step 3: Fix the sort loop**

Replace the sort block (lines 139-152):

```ts
  // Apply sorting
  if (config.sort.length > 0) {
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      for (const rule of config.sort) {
        const aVal = getSortValue(a, rule.columnId, cells);
        const bVal = getSortValue(b, rule.columnId, cells);
        const cmp = compareValues(aVal, bVal);
        if (cmp !== 0) return rule.dir === "DESC" ? -cmp : cmp;
      }
      return 0;
    });
    filtered = sorted;
  }
```

with:

```ts
  // Apply sorting. Empty values always sort last, regardless of direction.
  if (config.sort.length > 0) {
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      for (const rule of config.sort) {
        const aVal = getSortValue(a, rule.columnId, cells);
        const bVal = getSortValue(b, rule.columnId, cells);
        const aEmpty = aVal === null || aVal === "";
        const bEmpty = bVal === null || bVal === "";
        if (aEmpty && bEmpty) continue;
        if (aEmpty) return 1;
        if (bEmpty) return -1;
        const cmp = compareValues(aVal, bVal);
        if (cmp !== 0) return rule.dir === "DESC" ? -cmp : cmp;
      }
      return 0;
    });
    filtered = sorted;
  }
```

- [x] **Step 4: Simplify `compareValues` to a non-empty comparator**

Replace `compareValues` (lines 164-169):

```ts
function compareValues(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null || a === "") return 1;
  if (b === null || b === "") return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
```

with:

```ts
// Compares two non-empty values. Emptiness is handled by the caller so that
// empty cells always sort last regardless of direction.
function compareValues(a: string | null, b: string | null): number {
  const av = a ?? "";
  const bv = b ?? "";
  return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
}
```

- [x] **Step 5: Run the tests and verify they pass**

Run: `npx vitest run src/lib/databaseViews.test.ts`
Expected: PASS (all).

- [x] **Step 6: Commit**

```bash
git add src/lib/databaseViews.ts src/lib/databaseViews.test.ts
git commit -m "fix(db): empty cells always sort last"
```

---

### Task 4: Parse `cardPropertyIds` from view config

**Files:**
- Modify: `src/lib/databaseViews.ts:63-76` (`parseDatabaseViewConfig`)
- Modify: `src/lib/databaseViews.test.ts` (add tests)

**Interfaces:**
- Produces: `parseDatabaseViewConfig` returns `cardPropertyIds` — an array of valid column ids when present in the JSON, or `undefined` when absent/invalid. Plan 5's board reads this (falling back to the first three non-empty properties when `undefined`).

- [x] **Step 1: Write the failing tests**

Add to the `describe("database view helpers", ...)` block:

```ts
  it("parses cardPropertyIds, dropping unknown ids", () => {
    const config = parseDatabaseViewConfig(
      JSON.stringify({ visibleColumnIds: [1, 2], cardPropertyIds: [2, 999] }),
      columns,
    );
    expect(config.cardPropertyIds).toEqual([2]);
  });

  it("leaves cardPropertyIds undefined when absent", () => {
    const config = parseDatabaseViewConfig(JSON.stringify({ visibleColumnIds: [1, 2] }), columns);
    expect(config.cardPropertyIds).toBeUndefined();
  });
```

- [x] **Step 2: Run the tests and verify they fail**

Run: `npx vitest run src/lib/databaseViews.test.ts -t "cardPropertyIds"`
Expected: FAIL — `parseDatabaseViewConfig` does not read `cardPropertyIds` yet (returns `undefined`, so the "drops unknown ids" test fails).

- [x] **Step 3: Parse `cardPropertyIds`**

Replace `parseDatabaseViewConfig` (lines 63-76):

```ts
export function parseDatabaseViewConfig(raw: string, columns: DatabaseColumn[]): DatabaseViewConfig {
  try {
    const parsed = JSON.parse(raw);
    const visibleColumnIds = filterValidColumnIds(parsed.visibleColumnIds, columns);
    const sort = filterValidSortRules(parsed.sort ?? [], columns);
    const filters = filterValidFilterRules(parsed.filters ?? [], columns);
    const groupByColumnId = parsed.groupByColumnId != null && columns.some(c => c.id === parsed.groupByColumnId)
      ? parsed.groupByColumnId : null;
    const columnWidths = filterValidColumnWidths(parsed.columnWidths, columns);
    return { visibleColumnIds, sort, filters, groupByColumnId, columnWidths };
  } catch {
    return { visibleColumnIds: columns.map(c => c.id), sort: [], filters: [], groupByColumnId: null, columnWidths: {} };
  }
}
```

with (adds the `cardPropertyIds` line + conditionally includes it):

```ts
export function parseDatabaseViewConfig(raw: string, columns: DatabaseColumn[]): DatabaseViewConfig {
  try {
    const parsed = JSON.parse(raw);
    const visibleColumnIds = filterValidColumnIds(parsed.visibleColumnIds, columns);
    const sort = filterValidSortRules(parsed.sort ?? [], columns);
    const filters = filterValidFilterRules(parsed.filters ?? [], columns);
    const groupByColumnId = parsed.groupByColumnId != null && columns.some(c => c.id === parsed.groupByColumnId)
      ? parsed.groupByColumnId : null;
    const columnWidths = filterValidColumnWidths(parsed.columnWidths, columns);
    const cardPropertyIds = Array.isArray(parsed.cardPropertyIds)
      ? parsed.cardPropertyIds.filter(
          (id: unknown): id is number => typeof id === "number" && columns.some(c => c.id === id),
        )
      : undefined;
    return { visibleColumnIds, sort, filters, groupByColumnId, cardPropertyIds, columnWidths };
  } catch {
    return { visibleColumnIds: columns.map(c => c.id), sort: [], filters: [], groupByColumnId: null, columnWidths: {} };
  }
}
```

- [x] **Step 4: Run the tests and verify they pass**

Run: `npx vitest run src/lib/databaseViews.test.ts`
Expected: PASS (all). The existing "normalizes invalid JSON" test still passes because `cardPropertyIds` is only added to the success branch (the invalid-JSON fallback keeps its original shape, and `cardPropertyIds` being absent there equals `undefined`, which `toEqual` ignores for the four listed keys — confirm the existing test still asserts exactly its four keys; it does).

- [x] **Step 5: Commit**

```bash
git add src/lib/databaseViews.ts src/lib/databaseViews.test.ts
git commit -m "feat(db): parse cardPropertyIds from view config"
```

---

## Self-Review

- **Spec coverage:** type-aware filters + operators (stories 1-5, 20), empty-last sort (story 6), cardPropertyIds parsing (story 15, consumed by Plan 5). Relation filter value format `"type:id"` is the contract Plan 5 must produce.
- **Placeholder scan:** none.
- **Type consistency:** `evaluateFilterRule` signature is reused verbatim by Plan 5. `cardPropertyIds` field name matches Plan 2's remap helper and Plan 5's board.
- **Dependency note:** Independent of Plans 1-2 (no DB, no migration). Blocks Plan 5 (filter controls, board card properties). Kept `before`/`after` in the union so nothing that referenced them breaks the build.
