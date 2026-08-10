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

// ---- Calendar range / placement helpers ----
// ponytail: type-only import avoids circular dep at runtime
import type { CalendarViewMode, CalendarRange } from "./calendar/googleCalendar";
import type { CalendarEvent } from "./calendar/googleCalendar";

function nextLocalDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return formatLocalDateKey(
    addLocalDays(new Date(year, month - 1, day, 12), 1),
  );
}

export function calendarRangeForView(
  anchorDate: string,
  mode: CalendarViewMode,
): CalendarRange {
  // Use noon to avoid DST boundary issues
  const parts = anchorDate.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);

  let startDate: Date;
  let endDate: Date;

  switch (mode) {
    case "today": {
      startDate = date;
      endDate = addLocalDays(date, 1);
      break;
    }
    case "week": {
      const dayOfWeek = date.getDay(); // 0 = Sunday
      startDate = addLocalDays(date, -dayOfWeek);
      endDate = addLocalDays(startDate, 7);
      break;
    }
    case "month": {
      // First day of the month, noon
      const firstOfMonth = new Date(parts[0], parts[1] - 1, 1, 12, 0, 0, 0);
      const startDow = firstOfMonth.getDay(); // 0 = Sunday
      startDate = addLocalDays(firstOfMonth, -startDow);
      // Last day of the month, noon
      const lastOfMonth = new Date(parts[0], parts[1], 0, 12, 0, 0, 0);
      const lastDow = lastOfMonth.getDay(); // 0=Sun, 6=Sat
      const endOfGrid = addLocalDays(lastOfMonth, 6 - lastDow);
      endDate = addLocalDays(endOfGrid, 1); // exclusive
      break;
    }
  }

  const startDateKey = formatLocalDateKey(startDate);
  const endDateKey = formatLocalDateKey(endDate);

  return {
    mode,
    startDate: startDateKey,
    endDate: endDateKey,
    timeMin: localDateBoundsToUtcIso(startDateKey).timeMin,
    timeMax: localDateBoundsToUtcIso(endDateKey).timeMin,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

export function eventIntersectsDate(
  event: CalendarEvent,
  dateKey: string,
): boolean {
  if (event.allDay && event.startDate != null) {
    const end = event.endDate ?? nextLocalDateKey(event.startDate);
    return dateKey >= event.startDate && dateKey < end;
  }
  // Timed event: normalize to UTC ISO and compare
  const { timeMin, timeMax } = localDateBoundsToUtcIso(dateKey);
  const start = event.startTime ? new Date(event.startTime).toISOString() : event.startTime;
  const end = event.endTime ? new Date(event.endTime).toISOString() : event.endTime;
  return start < timeMax && end > timeMin;
}

export function eventTimedOffset(
  event: CalendarEvent,
  dayKey?: string,
): { startMinutes: number; endMinutes: number } | null {
  if (event.allDay) return null;
  const startLocal = utcIsoToLocalFields(event.startTime);
  const endLocal = utcIsoToLocalFields(event.endTime);
  const [startH, startM] = startLocal.time.split(":").map(Number);
  const [endH, endM] = endLocal.time.split(":").map(Number);

  if (dayKey && startLocal.date !== dayKey) {
    // Event starts before this day — clamp
    return { startMinutes: 0, endMinutes: Math.min(endH * 60 + endM, 1440) };
  }
  if (dayKey && endLocal.date !== dayKey) {
    // Event ends after this day — clamp
    return { startMinutes: Math.max(startH * 60 + startM, 0), endMinutes: 1440 };
  }

  return {
    startMinutes: startH * 60 + startM,
    endMinutes: endH * 60 + endM,
  };
}

export function shiftCalendarAnchor(
  anchorDate: string,
  mode: CalendarViewMode,
  direction: -1 | 1,
): string {
  const [year, month, day] = anchorDate.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (mode === "today") {
    return formatLocalDateKey(addLocalDays(date, direction));
  }
  if (mode === "week") {
    return formatLocalDateKey(addLocalDays(date, direction * 7));
  }
  return formatLocalDateKey(new Date(year, month - 1 + direction, 1, 12));
}

/**
 * Compact, locale-independent hour label for the week time gutter:
 * 0 → "12a", 9 → "9a", 12 → "12p", 23 → "11p".
 */
export function formatHourLabel(hour: number): string {
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}${hour < 12 ? "a" : "p"}`;
}

/**
 * Orientation label for the Calendar toolbar. Month: "August 2026".
 * Today: "August 7, 2026". Week: the visible range, collapsing the
 * month when start and end share one ("Aug 2 – 8, 2026").
 */
export function formatCalendarAnchorLabel(
  anchorDate: string,
  mode: CalendarViewMode,
): string {
  const [year, month, day] = anchorDate.split("-").map(Number);
  const anchor = new Date(year, month - 1, day, 12, 0, 0, 0);

  if (mode === "month") {
    return anchor.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }
  if (mode === "today") {
    return anchor.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  // Week: label the visible range, not just the anchor's month.
  const weekStart = addLocalDays(anchor, -anchor.getDay());
  const weekEnd = addLocalDays(weekStart, 6);
  const startLabel = weekStart.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const endLabel = weekEnd.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  if (
    weekStart.getMonth() === weekEnd.getMonth() &&
    weekStart.getFullYear() === weekEnd.getFullYear()
  ) {
    return `${startLabel} – ${weekEnd.getDate()}, ${weekEnd.getFullYear()}`;
  }
  return `${startLabel} – ${endLabel}`;
}
