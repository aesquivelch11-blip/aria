import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  parseHabitSchedule,
  resolveScheduledDays,
  type HabitLike,
} from "./habitChains";

const fixed = (days: number[]): HabitLike => ({
  schedule_type: "fixed",
  schedule_config: JSON.stringify({ days }),
});

const freqWeek = (count: number): HabitLike => ({
  schedule_type: "frequency",
  schedule_config: JSON.stringify({ per: "week", count }),
});

const everyDays = (
  every: number,
  createdAt = "2026-07-01T09:00:00Z",
): HabitLike => ({
  schedule_type: "frequency",
  schedule_config: JSON.stringify({ per: "days", count: 1, every }),
  created_at: createdAt,
});

function daysInRange(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (d <= last) {
    out.push(d.toISOString().slice(0, 10));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

describe("resolveScheduledDays", () => {
  it("returns every third day from the habit creation date", () => {
    const range = daysInRange("2026-07-01", "2026-07-08");

    expect(resolveScheduledDays(everyDays(3), range)).toEqual([
      "2026-07-01",
      "2026-07-04",
      "2026-07-07",
    ]);
  });

  it("keeps every-N-days cadence stable when viewing a later range", () => {
    const range = daysInRange("2026-07-10", "2026-07-16");

    expect(resolveScheduledDays(everyDays(3), range)).toEqual([
      "2026-07-10",
      "2026-07-13",
      "2026-07-16",
    ]);
  });

  it("does not reset every-N-days cadence at the start of a viewed range", () => {
    const range = daysInRange("2026-07-11", "2026-07-16");

    expect(resolveScheduledDays(everyDays(3), range)).toEqual([
      "2026-07-13",
      "2026-07-16",
    ]);
  });

  it("returns no days for malformed schedule JSON", () => {
    const habit: HabitLike = {
      schedule_type: "fixed",
      schedule_config: "{not json",
    };

    expect(parseHabitSchedule(habit)).toBeNull();
    expect(resolveScheduledDays(habit, daysInRange("2026-07-01", "2026-07-07"))).toEqual([]);
  });

  it("fixed: includes only selected weekdays", () => {
    // 2026-07-13 (Mon) .. 2026-07-19 (Sun); pick Mon/Wed/Fri = 1,3,5
    const range = daysInRange("2026-07-13", "2026-07-19");
    const sched = resolveScheduledDays(fixed([1, 3, 5]), range);
    expect(sched.sort()).toEqual(
      ["2026-07-13", "2026-07-15", "2026-07-17"].sort(),
    );
  });

  it("fixed: does not schedule days before habit creation", () => {
    // 2026-07-13 (Mon) .. 2026-07-19 (Sun); Mon/Wed/Fri scheduled, created Thu
    const range = daysInRange("2026-07-13", "2026-07-19");
    const habit: HabitLike = {
      schedule_type: "fixed",
      schedule_config: JSON.stringify({ days: [1, 3, 5] }),
      created_at: "2026-07-16T09:00:00Z",
    };
    expect(resolveScheduledDays(habit, range)).toEqual(["2026-07-17"]);
  });

  it("fixed daily: all days scheduled", () => {
    const range = daysInRange("2026-07-13", "2026-07-15");
    const sched = resolveScheduledDays(fixed([0, 1, 2, 3, 4, 5, 6]), range);
    expect(sched).toEqual(range);
  });

  it("frequency week: distributes count days evenly and deterministically", () => {
    // A week Mon..Sun; 3x/week -> Mon/Wed/Fri
    const range = daysInRange("2026-07-13", "2026-07-19");
    const sched = resolveScheduledDays(freqWeek(3), range);
    expect(sched.sort()).toEqual(
      ["2026-07-13", "2026-07-15", "2026-07-17"].sort(),
    );
  });

  it("frequency week: 5x/week excludes weekend only", () => {
    const range = daysInRange("2026-07-13", "2026-07-19");
    const sched = resolveScheduledDays(freqWeek(5), range);
    // Mon-Fri
    expect(sched.sort()).toEqual(
      [
        "2026-07-13",
        "2026-07-14",
        "2026-07-15",
        "2026-07-16",
        "2026-07-17",
      ].sort(),
    );
  });
});

import { computeChains, type Bead } from "./habitChains";

function doneSet(dates: string[]): Set<string> {
  return new Set(dates);
}

describe("computeChains", () => {
  it("single miss does NOT break the chain", () => {
    // Mon/Wed/Fri scheduled; done Mon + Fri, miss Wed
    const range = [
      "2026-07-13",
      "2026-07-14",
      "2026-07-15",
      "2026-07-16",
      "2026-07-17",
    ];
    const habit = fixed([1, 3, 5]);
    const { beads, broken } = computeChains(
      habit,
      doneSet(["2026-07-13", "2026-07-17"]),
      range,
    );
    expect(broken).toBe(false);
    const wed = beads.find((b) => b.date === "2026-07-15") as Bead;
    expect(wed.scheduled).toBe(true);
    expect(wed.done).toBe(false);
    expect(wed.isBreak).toBe(false);
  });

  it("two consecutive scheduled misses break the chain", () => {
    // Mon/Wed/Fri; done Mon, miss Wed+Fri (consecutive scheduled days)
    const range = ["2026-07-13", "2026-07-15", "2026-07-17", "2026-07-20"];
    const habit = fixed([1, 3, 5]);
    const { beads, broken } = computeChains(
      habit,
      doneSet(["2026-07-13"]),
      range,
    );
    expect(broken).toBe(true);
    const fri = beads.find((b) => b.date === "2026-07-17") as Bead;
    expect(fri.isBreak).toBe(true);
  });

  it("atRisk is true with exactly one consecutive miss so far", () => {
    const range = ["2026-07-13", "2026-07-15", "2026-07-17"];
    const habit = fixed([1, 3, 5]);
    const { atRisk } = computeChains(
      habit,
      doneSet(["2026-07-13", "2026-07-15"]),
      range,
    );
    expect(atRisk).toBe(true);
  });

  it("atRisk is false once the next scheduled day is done", () => {
    const range = ["2026-07-13", "2026-07-15", "2026-07-17"];
    const habit = fixed([1, 3, 5]);
    const { atRisk } = computeChains(
      habit,
      doneSet(["2026-07-13", "2026-07-15", "2026-07-17"]),
      range,
    );
    expect(atRisk).toBe(false);
  });

  it("counts current and longest chain from consecutive scheduled dones", () => {
    // Mon/Wed/Fri over two weeks; all done except one Wed single miss
    const range = [
      "2026-07-13",
      "2026-07-15",
      "2026-07-17",
      "2026-07-20",
      "2026-07-22",
      "2026-07-24",
    ];
    const habit = fixed([1, 3, 5]);
    const { currentChain, longestChain } = computeChains(
      habit,
      doneSet([
        "2026-07-13",
        "2026-07-17",
        "2026-07-20",
        "2026-07-22",
        "2026-07-24",
      ]),
      range,
    );
    // Missed only 2026-07-15 (single) -> one continuous chain of 5
    expect(longestChain).toBe(5);
    expect(currentChain).toBe(5);
  });
});

it("removes skip dates from resolved schedule", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
  };
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  const skips = new Set(["2026-07-02"]);
  expect(resolveScheduledDays(habit, range, skips)).toEqual([
    "2026-07-01",
    "2026-07-03",
  ]);
});

it("removes dates strictly after pausedUntil (pause is inclusive)", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }), // Mon-Fri
  };
  const range = ["2026-07-01", "2026-07-02", "2026-07-03"]; // Wed-Fri
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-02")).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-01")).toEqual([
    "2026-07-01",
  ]);
  expect(resolveScheduledDays(habit, range, undefined, "2026-07-03")).toEqual([
    "2026-07-01",
    "2026-07-02",
    "2026-07-03",
  ]);
});

it("treats null pausedUntil as not paused", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  };
  const range = ["2026-07-01", "2026-07-02"];
  expect(resolveScheduledDays(habit, range, undefined, null)).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
});

it("treats empty/undefined skipDates as no skips", () => {
  const habit: HabitLike = {
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 2, 3, 4, 5] }),
  };
  const range = ["2026-07-01", "2026-07-02"];
  expect(resolveScheduledDays(habit, range, undefined)).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
  expect(resolveScheduledDays(habit, range, new Set())).toEqual([
    "2026-07-01",
    "2026-07-02",
  ]);
});

describe("weekday timezone correctness (regression)", () => {
  // Force a UTC+ timezone so a local-parse / UTC-read mismatch surfaces.
  // Node re-reads process.env.TZ for subsequent Date operations.
  const originalTZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "Asia/Tokyo"; // UTC+9
  });
  afterAll(() => {
    process.env.TZ = originalTZ;
  });

  it("schedules a fixed-day habit on the correct local weekday under UTC+", () => {
    // 2026-07-15 is a Wednesday (weekday 3). Habit is fixed to Wednesdays only.
    // Range is hardcoded (Mon 2026-07-13 .. Sun 2026-07-19) because the
    // daysInRange helper is itself timezone-sensitive and would emit shifted
    // keys under a forced non-UTC timezone.
    const range = [
      "2026-07-13", // Mon
      "2026-07-14", // Tue
      "2026-07-15", // Wed
      "2026-07-16", // Thu
      "2026-07-17", // Fri
      "2026-07-18", // Sat
      "2026-07-19", // Sun
    ];

    expect(resolveScheduledDays(fixed([3]), range)).toEqual(["2026-07-15"]);
  });
});
