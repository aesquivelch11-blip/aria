import type { ColumnType, DatabaseCell, DatabaseColumn, DatabaseFilterOperator, DatabaseFilterRule, DatabaseRow, DatabaseViewConfig, RelationRef, RelationTargetType } from "../db/types";

const ALLOWED_ENTITY_TYPES: RelationTargetType[] = ["note", "task", "project", "goal", "checkpoint", "mission"];

const FILTER_OPERATORS: DatabaseFilterOperator[] = [
  "is", "is_not", "contains", "is_empty", "is_not_empty",
  "gt", "lt", "gte", "lte", "range",
  "before", "after",
];

export const MIN_COLUMN_WIDTH = 80;
export const MAX_COLUMN_WIDTH = 640;
export const TITLE_COLUMN_KEY = "title";
export const DEFAULT_TITLE_WIDTH = 240;

// Sensible per-type defaults so an unresized table still reads well (short
// fields like checkboxes don't need as much room as free text).
export function defaultColumnWidth(type: ColumnType | undefined): number {
  switch (type) {
    case "checkbox":
    case "rating":
      return 96;
    case "number":
    case "currency":
    case "date":
      return 140;
    case "select":
      return 160;
    case "multi_select":
    case "relation":
      return 200;
    default:
      return 220;
  }
}

// Merge a reordered *visible* column id list back into the full column order.
// Hidden columns keep their absolute slots; visible slots receive the
// reordered visible ids in sequence. Mirrors mergeReorderedTaskGroup in
// src/components/tasks/taskOrdering.ts.
export function mergeReorderedColumnIds(
  allColumns: DatabaseColumn[],
  reorderedVisibleIds: number[],
): number[] {
  const visibleSet = new Set(reorderedVisibleIds);
  let i = 0;
  return allColumns.map((c) =>
    visibleSet.has(c.id) ? reorderedVisibleIds[i++] : c.id,
  );
}

export function clampColumnWidth(width: number): number {
  return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width));
}

function filterValidColumnWidths(raw: unknown, columns: DatabaseColumn[]): Record<string, number> {
  if (typeof raw !== "object" || raw === null) return {};
  const validKeys = new Set([TITLE_COLUMN_KEY, ...columns.map(c => String(c.id))]);
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!validKeys.has(key) || typeof value !== "number" || !Number.isFinite(value)) continue;
    result[key] = clampColumnWidth(value);
  }
  return result;
}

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

function filterValidColumnIds(ids: unknown, columns: DatabaseColumn[]): number[] {
  if (!Array.isArray(ids)) return columns.map(c => c.id);
  const valid = ids.filter((id): id is number => typeof id === "number" && columns.some(c => c.id === id));
  return valid.length > 0 ? valid : columns.map(c => c.id);
}

function filterValidSortRules(rules: unknown, columns: DatabaseColumn[]): DatabaseViewConfig["sort"] {
  if (!Array.isArray(rules)) return [];
  return rules.filter((r): r is { columnId: number | "title"; dir: "ASC" | "DESC" } =>
    typeof r === "object" && r !== null &&
    (r.columnId === "title" || (typeof r.columnId === "number" && columns.some(c => c.id === r.columnId))) &&
    (r.dir === "ASC" || r.dir === "DESC")
  );
}

function filterValidFilterRules(rules: unknown, columns: DatabaseColumn[]): DatabaseViewConfig["filters"] {
  if (!Array.isArray(rules)) return [];
  return rules.filter((r): r is DatabaseFilterRule =>
    typeof r === "object" && r !== null &&
    (r.columnId === "title" || (typeof r.columnId === "number" && columns.some(c => c.id === r.columnId))) &&
    typeof r.operator === "string" && FILTER_OPERATORS.includes(r.operator as DatabaseFilterOperator)
  );
}

export function applyDatabaseView(
  rows: DatabaseRow[],
  columns: DatabaseColumn[],
  cells: Map<number, DatabaseCell[]>,
  config: DatabaseViewConfig,
  query: string,
): { rows: DatabaseRow[]; visibleColumns: DatabaseColumn[] } {
  const visibleColumns = columns.filter(c => config.visibleColumnIds.includes(c.id));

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

  // Apply ephemeral search
  if (query.trim() !== "") {
    const lowerQuery = query.toLowerCase().trim();
    filtered = filtered.filter(row => {
      if (row.title.toLowerCase().includes(lowerQuery)) return true;
      if (row.body.toLowerCase().includes(lowerQuery)) return true;
      const rowCells = cells.get(row.id);
      if (rowCells) {
        return rowCells.some(c => c.value?.toLowerCase().includes(lowerQuery));
      }
      return false;
    });
  }

  // Apply sorting. Empty values always sort last, regardless of direction.
  if (config.sort.length > 0) {
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      for (const rule of config.sort) {
        const aVal = getSortValue(a, rule.columnId, cells);
        const bVal = getSortValue(b, rule.columnId, cells);
        // Empty means null/"" or an empty multi_select/relation array ("[]").
        const columnType =
          rule.columnId === "title"
            ? "text"
            : columns.find((c) => c.id === rule.columnId)?.column_type;
        const aEmpty = isCellEmpty(aVal, columnType);
        const bEmpty = isCellEmpty(bVal, columnType);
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

  return { rows: filtered, visibleColumns };
}

function getSortValue(row: DatabaseRow, columnId: number | "title", cells: Map<number, DatabaseCell[]>): string | null {
  if (columnId === "title") return row.title;
  const rowCells = cells.get(row.id);
  const cell = rowCells?.find(c => c.column_id === columnId);
  return cell?.value ?? null;
}

// Compares two non-empty values. Emptiness is handled by the caller so that
// empty cells always sort last regardless of direction.
function compareValues(a: string | null, b: string | null): number {
  const av = a ?? "";
  const bv = b ?? "";
  return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
}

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
      // An empty cell is not a number and must not match (Number("") === 0).
      if (isCellEmpty(value, columnType)) return false;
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

export function encodeRelationRefs(refs: RelationRef[]): string {
  return JSON.stringify(refs);
}

export function decodeRelationRefs(raw: string | null): RelationRef[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r): r is RelationRef =>
      typeof r === "object" && r !== null &&
      typeof r.entity_id === "number" && Number.isFinite(r.entity_id) &&
      typeof r.entity_type === "string" && ALLOWED_ENTITY_TYPES.includes(r.entity_type as RelationTargetType)
    );
  } catch {
    return [];
  }
}
