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
