import { describe, expect, it } from "vitest";
import {
  addLocalDays,
  formatLocalDateKey,
  localDateBoundsToUtcIso,
  localDateTimeToUtcIso,
  utcIsoToLocalFields,
} from "./dateTime";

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
