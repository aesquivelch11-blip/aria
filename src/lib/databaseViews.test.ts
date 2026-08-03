import { describe, expect, it } from "vitest";
import {
  applyDatabaseView,
  decodeRelationRefs,
  encodeRelationRefs,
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
});
