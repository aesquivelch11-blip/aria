import { describe, expect, it } from "vitest";
import {
  applyDatabaseView,
  decodeRelationRefs,
  encodeRelationRefs,
  evaluateFilterRule,
  mergeReorderedColumnIds,
  parseDatabaseViewConfig,
} from "./databaseViews";
import type { DatabaseCell, DatabaseColumn, DatabaseRow } from "../db/types";

const columns: DatabaseColumn[] = [
  { id: 1, database_id: 1, name: "Status", column_type: "text", config: "{}", sort_order: 0, created_at: "2026-07-30T00:00:00Z" },
  { id: 2, database_id: 1, name: "Priority", column_type: "number", config: "{}", sort_order: 1, created_at: "2026-07-30T00:00:00Z" },
];

const rows: DatabaseRow[] = [
  { id: 1, database_id: 1, title: "Alpha", body: "", sort_order: 0, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" },
  { id: 2, database_id: 1, title: "Beta", body: "", sort_order: 1, created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z" },
];

const cells = new Map<number, DatabaseCell[]>([
  [1, [{ id: 1, row_id: 1, column_id: 1, value: "Done" }, { id: 2, row_id: 1, column_id: 2, value: "2" }]],
  [2, [{ id: 3, row_id: 2, column_id: 1, value: "Todo" }, { id: 4, row_id: 2, column_id: 2, value: "10" }]],
]);

describe("database view helpers", () => {
  it("normalizes invalid JSON to an empty view config", () => {
    expect(parseDatabaseViewConfig("not json", columns)).toEqual({
      visibleColumnIds: [1, 2],
      sort: [],
      filters: [],
      groupByColumnId: null,
      columnWidths: {},
    });
  });

  it("filters and sorts rows from a saved configuration", () => {
    const result = applyDatabaseView(rows, columns, cells, {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 2, dir: "DESC" }],
      filters: [{ columnId: 1, operator: "is", value: "Done" }],
      groupByColumnId: null,
    }, "");
    expect(result.rows.map((row) => row.id)).toEqual([1]);
    expect(result.visibleColumns.map((column) => column.id)).toEqual([1, 2]);
  });

  it("applies ephemeral search to title and body without changing saved filters", () => {
    const result = applyDatabaseView(rows, columns, cells, {
      visibleColumnIds: [1, 2],
      sort: [],
      filters: [],
      groupByColumnId: null,
    }, "beta");
    expect(result.rows.map((row) => row.id)).toEqual([2]);
  });

  it("round-trips relation references", () => {
    const refs = [{ entity_type: "note" as const, entity_id: 12 }];
    expect(decodeRelationRefs(encodeRelationRefs(refs))).toEqual(refs);
    expect(decodeRelationRefs("bad json")).toEqual([]);
  });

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

  it("sorts empty multi_select arrays last even when ascending", () => {
    const msColumns: DatabaseColumn[] = [
      { id: 1, database_id: 1, name: "Title-ish", column_type: "text", config: "{}", sort_order: 0, created_at: "" },
      { id: 2, database_id: 1, name: "Tags", column_type: "multi_select", config: "{}", sort_order: 1, created_at: "" },
    ];
    const threeRows: DatabaseRow[] = [
      { id: 1, database_id: 1, title: "A", body: "", sort_order: 0, created_at: "", updated_at: "" },
      { id: 2, database_id: 1, title: "B", body: "", sort_order: 1, created_at: "", updated_at: "" },
      { id: 3, database_id: 1, title: "C", body: "", sort_order: 2, created_at: "", updated_at: "" },
    ];
    const threeCells = new Map<number, DatabaseCell[]>([
      [1, [{ id: 1, row_id: 1, column_id: 2, value: "[]" }]], // empty multi-select
      [2, [{ id: 2, row_id: 2, column_id: 2, value: JSON.stringify(["x"]) }]],
      [3, []],
    ]);
    const result = applyDatabaseView(threeRows, msColumns, threeCells, {
      visibleColumnIds: [1, 2],
      sort: [{ columnId: 2, dir: "ASC" }],
      filters: [],
      groupByColumnId: null,
    }, "");
    // "x" first, then the two empty cells — "[]" never floats to the top.
    expect(result.rows.map((r) => r.id)).toEqual([2, 1, 3]);
  });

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
});

describe("mergeReorderedColumnIds", () => {
  const col = (id: number): DatabaseColumn => ({
    id,
    database_id: 1,
    name: `col${id}`,
    column_type: "text",
    config: "{}",
    sort_order: id,
    created_at: "2026-07-30T00:00:00Z",
  });

  it("slots the reordered visible ids back while keeping hidden columns fixed", () => {
    const all = [col(1), col(2), col(3), col(4)];
    // Column 2 is hidden. Visible order was [1, 3, 4]; user dragged it to [3, 1, 4].
    expect(mergeReorderedColumnIds(all, [3, 1, 4])).toEqual([3, 2, 1, 4]);
  });

  it("returns the same order when nothing moved", () => {
    const all = [col(1), col(2), col(3)];
    expect(mergeReorderedColumnIds(all, [1, 2, 3])).toEqual([1, 2, 3]);
  });
});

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

  it("ignores empty cells in numeric comparisons", () => {
    expect(evaluateFilterRule(null, { columnId: 1, operator: "lt", value: "20" }, "number")).toBe(false);
    expect(evaluateFilterRule("", { columnId: 1, operator: "gte", value: "4" }, "rating")).toBe(false);
    expect(evaluateFilterRule("5", { columnId: 1, operator: "lt", value: "20" }, "number")).toBe(true);
  });
});
