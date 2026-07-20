import { formatLocalDateKey } from "./dateTime";

export interface RecurrenceRule {
  type: "daily" | "weekly" | "monthly";
  interval: number;
  anchorDay?: number;
}

export function parseRecurrenceRule(raw: string | null): RecurrenceRule | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RecurrenceRule>;
    if (
      (parsed.type === "daily" ||
        parsed.type === "weekly" ||
        parsed.type === "monthly") &&
      Number.isInteger(parsed.interval) &&
      Number(parsed.interval) > 0 &&
      (parsed.anchorDay === undefined ||
        (Number.isInteger(parsed.anchorDay) &&
          Number(parsed.anchorDay) >= 1 &&
          Number(parsed.anchorDay) <= 31))
    ) {
      return parsed as RecurrenceRule;
    }
  } catch {
    return null;
  }
  return null;
}

export function getNextOccurrence(
  rule: RecurrenceRule | null,
  fromDate: string,
): string | null {
  if (!rule) return null;
  const [year, month, day] = fromDate.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);

  if (rule.type === "daily") date.setDate(date.getDate() + rule.interval);
  if (rule.type === "weekly") date.setDate(date.getDate() + 7 * rule.interval);
  if (rule.type === "monthly") {
    const anchorDay = rule.anchorDay ?? day;
    const target = new Date(year, month - 1 + rule.interval, 1, 12);
    const lastDay = new Date(
      target.getFullYear(),
      target.getMonth() + 1,
      0,
      12,
    ).getDate();
    target.setDate(Math.min(anchorDay, lastDay));
    return formatLocalDateKey(target);
  }

  return formatLocalDateKey(date);
}
