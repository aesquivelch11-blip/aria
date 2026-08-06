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
