// Shared value formatting for Databases cells: date and currency display
// used by both the Board/row-panel renderer (CellRenderer) and the grid
// renderers. Locale-neutral like the rest of Aria: grouping and date shape
// follow the runtime environment, never a hardcoded locale.

export function formatCellDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatCellCurrency(
  value: string,
  symbol: string | undefined,
  decimals: number | undefined,
): string {
  const amount = Number(value);
  if (Number.isNaN(amount)) return value;
  return `${symbol ?? "$"}${new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimals ?? 2,
    maximumFractionDigits: decimals ?? 2,
  }).format(amount)}`;
}
