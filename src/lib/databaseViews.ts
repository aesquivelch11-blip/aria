import type { DatabaseCell, DatabaseColumn, DatabaseFilterOperator, DatabaseFilterRule, DatabaseRow, DatabaseViewConfig, RelationRef, RelationTargetType } from "../db/types";

const ALLOWED_ENTITY_TYPES: RelationTargetType[] = ["note", "task", "project", "goal", "checkpoint", "mission"];

const FILTER_OPERATORS: DatabaseFilterOperator[] = ["is", "is_not", "contains", "is_empty", "is_not_empty", "before", "after"];

export function parseDatabaseViewConfig(raw: string, columns: DatabaseColumn[]): DatabaseViewConfig {
  try {
    const parsed = JSON.parse(raw);
    const visibleColumnIds = filterValidColumnIds(parsed.visibleColumnIds, columns);
    const sort = filterValidSortRules(parsed.sort ?? [], columns);
    const filters = filterValidFilterRules(parsed.filters ?? [], columns);
    const groupByColumnId = parsed.groupByColumnId != null && columns.some(c => c.id === parsed.groupByColumnId)
      ? parsed.groupByColumnId : null;
    return { visibleColumnIds, sort, filters, groupByColumnId };
  } catch {
    return { visibleColumnIds: columns.map(c => c.id), sort: [], filters: [], groupByColumnId: null };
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
          return applyFilterOp(row.title, filter.operator, filter.value);
        }
        const cell = cells.get(row.id)?.find(c => c.column_id === filter.columnId);
        return applyFilterOp(cell?.value ?? null, filter.operator, filter.value);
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

  return { rows: filtered, visibleColumns };
}

function getSortValue(row: DatabaseRow, columnId: number | "title", cells: Map<number, DatabaseCell[]>): string | null {
  if (columnId === "title") return row.title;
  const rowCells = cells.get(row.id);
  const cell = rowCells?.find(c => c.column_id === columnId);
  return cell?.value ?? null;
}

function compareValues(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null || a === "") return 1;
  if (b === null || b === "") return -1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function applyFilterOp(value: string | null, operator: string, filterValue: string | null): boolean {
  const v = value ?? "";
  const fv = filterValue ?? "";
  switch (operator) {
    case "is": return v === fv;
    case "is_not": return v !== fv;
    case "contains": return v.toLowerCase().includes(fv.toLowerCase());
    case "is_empty": return v === "" || v === null;
    case "is_not_empty": return v !== "" && v !== null;
    case "before": return v < fv;
    case "after": return v > fv;
    default: return true;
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
