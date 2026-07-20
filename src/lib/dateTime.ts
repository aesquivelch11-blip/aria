const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_KEY = /^(\d{2}):(\d{2})$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addLocalDays(date: Date, amount: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function localDateTimeToUtcIso(
  dateKey: string,
  timeKey = "09:00",
): string {
  const dateMatch = DATE_KEY.exec(dateKey);
  const timeMatch = TIME_KEY.exec(timeKey);
  if (!dateMatch) throw new Error("Invalid local date");
  if (!timeMatch) throw new Error("Invalid local time");

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText] = timeMatch;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour > 23 || minute > 59) throw new Error("Invalid local time");

  const value = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    value.getFullYear() !== year ||
    value.getMonth() !== month - 1 ||
    value.getDate() !== day
  ) {
    throw new Error("Invalid local date");
  }
  return value.toISOString();
}

export function localDateBoundsToUtcIso(dateKey: string): {
  timeMin: string;
  timeMax: string;
} {
  const match = DATE_KEY.exec(dateKey);
  if (!match) throw new Error("Invalid local date");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    start.getFullYear() !== year ||
    start.getMonth() !== month - 1 ||
    start.getDate() !== day
  )
    throw new Error("Invalid local date");
  const end = addLocalDays(start, 1);
  return { timeMin: start.toISOString(), timeMax: end.toISOString() };
}

export function utcIsoToLocalFields(iso: string): {
  date: string;
  time: string;
} {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) throw new Error("Invalid UTC instant");
  return {
    date: formatLocalDateKey(value),
    time: `${pad(value.getHours())}:${pad(value.getMinutes())}`,
  };
}
