import { describe, expect, it } from "vitest";
import {
  addLocalDays,
  formatCalendarAnchorLabel,
  formatHourLabel,
  formatLocalDateKey,
  localDateBoundsToUtcIso,
  localDateTimeToUtcIso,
  utcIsoToLocalFields,
  calendarRangeForView,
  eventIntersectsDate,
  eventTimedOffset,
  shiftCalendarAnchor,
} from "./dateTime";
import type { CalendarEvent } from "./calendar/googleCalendar";

describe("dateTime", () => {
  it("formats the local calendar day instead of the UTC day", () => {
    expect(formatLocalDateKey(new Date(2026, 6, 15, 23, 30))).toBe(
      "2026-07-15",
    );
  });

  it("adds local calendar days across month boundaries", () => {
    expect(formatLocalDateKey(addLocalDays(new Date(2026, 0, 31, 12), 1))).toBe(
      "2026-02-01",
    );
  });

  it("converts a local date and time to a UTC ISO instant", () => {
    const result = localDateTimeToUtcIso("2026-07-15", "09:30");
    expect(new Date(result).getFullYear()).toBe(2026);
    expect(new Date(result).getMonth()).toBe(6);
    expect(new Date(result).getDate()).toBe(15);
    expect(new Date(result).getHours()).toBe(9);
    expect(new Date(result).getMinutes()).toBe(30);
  });

  it("round-trips a UTC instant into local form fields", () => {
    const iso = localDateTimeToUtcIso("2026-07-15", "09:30");
    expect(utcIsoToLocalFields(iso)).toEqual({
      date: "2026-07-15",
      time: "09:30",
    });
  });

  it("rejects invalid local date and time strings", () => {
    expect(() => localDateTimeToUtcIso("2026-02-31", "09:00")).toThrow(
      "Invalid local date",
    );
    expect(() => localDateTimeToUtcIso("2026-02-28", "25:00")).toThrow(
      "Invalid local time",
    );
  });

  it("returns an inclusive local-day start and exclusive next-day UTC bound", () => {
    const bounds = localDateBoundsToUtcIso("2026-07-15");
    const start = new Date(bounds.timeMin);
    const end = new Date(bounds.timeMax);
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(6);
    expect(start.getDate()).toBe(15);
    expect(start.getHours()).toBe(0);
    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(6);
    expect(end.getDate()).toBe(16);
    expect(end.getHours()).toBe(0);
  });
});

describe("calendarRangeForView", () => {
  it("today: startDate = endDate, endDate exclusive = anchor + 1 day", () => {
    const range = calendarRangeForView("2026-07-15", "today");
    expect(range.mode).toBe("today");
    expect(range.startDate).toBe("2026-07-15");
    expect(range.endDate).toBe("2026-07-16");
    expect(range.timeZone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  });

  it("week: Sunday to next Sunday from a Wednesday", () => {
    const range = calendarRangeForView("2026-07-15", "week");
    // July 15, 2026 is a Wednesday
    expect(range.startDate).toBe("2026-07-12"); // Sunday
    expect(range.endDate).toBe("2026-07-19"); // next Sunday (exclusive)
  });

  it("week: Sunday to next Sunday from a Sunday", () => {
    const range = calendarRangeForView("2026-07-12", "week");
    expect(range.startDate).toBe("2026-07-12"); // same Sunday
    expect(range.endDate).toBe("2026-07-19");
  });

  it("week: crosses month boundaries correctly", () => {
    // Wednesday Jan 28, 2026
    const range = calendarRangeForView("2026-01-28", "week");
    expect(range.startDate).toBe("2026-01-25");
    expect(range.endDate).toBe("2026-02-01");
  });

  it("month: returns a grid starting from Sunday before month, covering 5-6 weeks", () => {
    // July 2026 starts on Wednesday
    const range = calendarRangeForView("2026-07-15", "month");
    expect(range.startDate).toBe("2026-06-28"); // Sunday before July
    // July 31 = Friday, Saturday after = Aug 1, exclusive = Aug 2 (5-week grid)
    expect(range.endDate).toBe("2026-08-02");
  });

  it("month: year boundary wraps correctly", () => {
    // January 2026 starts on Thursday
    const range = calendarRangeForView("2026-01-15", "month");
    expect(range.startDate).toBe("2025-12-28"); // Sunday before Jan (crosses year)
    // Jan 31 = Saturday, exclusive = Feb 1 (5-week grid)
    expect(range.endDate).toBe("2026-02-01");
  });

  it("month: handles month that starts on Sunday", () => {
    // November 2026 starts on Sunday
    const range = calendarRangeForView("2026-11-15", "month");
    expect(range.startDate).toBe("2026-11-01"); // Sunday = first of month
    // Nov 30 = Monday, Saturday after = Dec 5, exclusive = Dec 6 (5-week grid)
    expect(range.endDate).toBe("2026-12-06");
  });

  it("month: 6-week grid when month starts late and ends late", () => {
    // January 2028 starts on Saturday (Jan 1 is Saturday)
    const range = calendarRangeForView("2028-01-15", "month");
    expect(range.startDate).toBe("2027-12-26"); // Sunday before Jan
    // Jan 31 = Monday, Saturday after = Feb 5, exclusive = Feb 6 (6-week grid: 42 days)
    expect(range.endDate).toBe("2028-02-06");
  });

  it("produces valid ISO timeMin/timeMax with local timezone", () => {
    const range = calendarRangeForView("2026-07-15", "today");
    expect(() => new Date(range.timeMin)).not.toThrow();
    expect(() => new Date(range.timeMax)).not.toThrow();
    expect(new Date(range.timeMax).getTime()).toBeGreaterThan(
      new Date(range.timeMin).getTime(),
    );
  });
});

describe("eventIntersectsDate", () => {
  it("all-day event intersects its start date", () => {
    const event: CalendarEvent = {
      id: "1",
      title: "Holiday",
      startTime: "2026-07-16",
      endTime: "2026-07-17",
      allDay: true,
      startDate: "2026-07-16",
      endDate: "2026-07-17",
    };
    expect(eventIntersectsDate(event, "2026-07-16")).toBe(true);
  });

  it("all-day event does not intersect its exclusive end date", () => {
    const event: CalendarEvent = {
      id: "1",
      title: "Holiday",
      startTime: "2026-07-16",
      endTime: "2026-07-19",
      allDay: true,
      startDate: "2026-07-16",
      endDate: "2026-07-19",
    };
    expect(eventIntersectsDate(event, "2026-07-19")).toBe(false);
  });

  it("all-day multi-day event intersects middle date", () => {
    const event: CalendarEvent = {
      id: "1",
      title: "Vacation",
      startTime: "2026-07-16",
      endTime: "2026-07-20",
      allDay: true,
      startDate: "2026-07-16",
      endDate: "2026-07-20",
    };
    expect(eventIntersectsDate(event, "2026-07-18")).toBe(true);
  });

  it("timed event intersects the correct local date", () => {
    const event: CalendarEvent = {
      id: "2",
      title: "Meeting",
      startTime: "2026-07-16T14:00:00Z",
      endTime: "2026-07-16T15:00:00Z",
      allDay: false,
    };
    expect(eventIntersectsDate(event, "2026-07-16")).toBe(true);
  });

  it("timed event crossing midnight intersects both dates", () => {
    // 36-hour span ensures overlap of 2+ local dates regardless of timezone
    const event: CalendarEvent = {
      id: "3",
      title: "Long event",
      startTime: "2026-07-16T06:00:00Z",
      endTime: "2026-07-17T18:00:00Z",
      allDay: false,
    };
    expect(eventIntersectsDate(event, "2026-07-16")).toBe(true);
    expect(eventIntersectsDate(event, "2026-07-17")).toBe(true);
  });
});

describe("eventTimedOffset", () => {
  it("returns null for all-day events", () => {
    const event: CalendarEvent = {
      id: "1",
      title: "Holiday",
      startTime: "2026-07-16",
      endTime: "2026-07-17",
      allDay: true,
    };
    expect(eventTimedOffset(event)).toBeNull();
  });

  it("converts timed event to minutes from midnight in local time", () => {
    // This test depends on the local timezone. We verify the shape and range
    const event: CalendarEvent = {
      id: "2",
      title: "Meeting",
      startTime: "2026-07-16T14:00:00Z",
      endTime: "2026-07-16T15:30:00Z",
      allDay: false,
    };
    const offset = eventTimedOffset(event);
    expect(offset).not.toBeNull();
    expect(offset?.startMinutes).toBeGreaterThanOrEqual(0);
    expect(offset?.startMinutes).toBeLessThan(24 * 60);
    expect(offset?.endMinutes).toBeGreaterThan(offset?.startMinutes ?? 0);
  });

  it("rejects all-day timed events with null", () => {
    const event: CalendarEvent = {
      id: "3",
      title: "All day",
      startTime: "2026-07-16",
      endTime: "2026-07-17",
      allDay: true,
    };
    expect(eventTimedOffset(event)).toBeNull();
  });

  it("all-day event with null endDate occupies a single day", () => {
    const event: CalendarEvent = {
      id: "1",
      title: "One day",
      startTime: "2026-07-23",
      endTime: "2026-07-24",
      allDay: true,
      startDate: "2026-07-23",
      endDate: null,
    };
    expect(eventIntersectsDate(event, "2026-07-23")).toBe(true);
    expect(eventIntersectsDate(event, "2026-07-24")).toBe(false);
  });

  it("timed event crossing midnight with offsets intersects after-midnight date", () => {
    const event: CalendarEvent = {
      id: "2",
      title: "Offset event",
      startTime: "2026-07-23T23:00:00-04:00",
      endTime: "2026-07-24T01:00:00-04:00",
      allDay: false,
    };
    expect(eventIntersectsDate(event, "2026-07-24")).toBe(true);
  });

  it("clamps cross-midnight events to day boundaries", () => {
    const event: CalendarEvent = {
      id: "4",
      title: "Late event",
      startTime: "2026-07-24T03:00:00Z",
      endTime: "2026-07-24T05:00:00Z",
      allDay: false,
    };
    const offset = eventTimedOffset(event, "2026-07-24");
    expect(offset).not.toBeNull();
    expect(offset?.startMinutes).toBeGreaterThanOrEqual(0);
    expect(offset?.endMinutes).toBeLessThanOrEqual(1440);
  });
});

describe("shiftCalendarAnchor", () => {
  it("shifts month from January 31 to February 1", () => {
    expect(shiftCalendarAnchor("2026-01-31", "month", 1)).toBe("2026-02-01");
  });

  it("shifts month back from March 1 to February 1", () => {
    expect(shiftCalendarAnchor("2026-03-01", "month", -1)).toBe("2026-02-01");
  });

  it("shifts day forward by one", () => {
    expect(shiftCalendarAnchor("2026-07-23", "today", 1)).toBe("2026-07-24");
  });

  it("shifts week back by 7 days", () => {
    expect(shiftCalendarAnchor("2026-07-23", "week", -1)).toBe("2026-07-16");
  });

  it("month results are always first day of destination month", () => {
    expect(shiftCalendarAnchor("2026-07-23", "month", 1)).toBe("2026-08-01");
    expect(shiftCalendarAnchor("2026-07-23", "month", -1)).toBe("2026-06-01");
    expect(shiftCalendarAnchor("2026-11-15", "month", 1)).toBe("2026-12-01");
  });
});

describe("formatCalendarAnchorLabel", () => {
  it("month mode: long month and year", () => {
    expect(formatCalendarAnchorLabel("2026-08-07", "month")).toBe(
      "August 2026",
    );
  });

  it("today mode: full date", () => {
    expect(formatCalendarAnchorLabel("2026-08-07", "today")).toBe(
      "August 7, 2026",
    );
  });

  it("week within one month collapses the month", () => {
    expect(formatCalendarAnchorLabel("2026-08-05", "week")).toBe(
      "Aug 2 – 8, 2026",
    );
  });

  it("week crossing months shows both months", () => {
    expect(formatCalendarAnchorLabel("2026-09-01", "week")).toBe(
      "Aug 30 – Sep 5, 2026",
    );
  });

  it("week crossing years shows both years", () => {
    expect(formatCalendarAnchorLabel("2026-12-31", "week")).toBe(
      "Dec 27 – Jan 2, 2027",
    );
  });
});

describe("formatHourLabel", () => {
  it("labels midnight and noon as 12", () => {
    expect(formatHourLabel(0)).toBe("12a");
    expect(formatHourLabel(12)).toBe("12p");
  });

  it("uses 12-hour am/pm without a zero prefix", () => {
    expect(formatHourLabel(9)).toBe("9a");
    expect(formatHourLabel(13)).toBe("1p");
    expect(formatHourLabel(23)).toBe("11p");
  });
});
