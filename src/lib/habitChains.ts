export interface HabitLike {
  schedule_type: "fixed" | "frequency";
  schedule_config: string; // JSON
  created_at?: string;
  paused_until?: string | null;
}

export interface HabitFixedConfig {
  days: number[];
}
export interface HabitFrequencyConfig {
  per: "week" | "days";
  count: number;
  every?: number;
}

export function parseHabitSchedule(
  habit: HabitLike,
): HabitFixedConfig | HabitFrequencyConfig | null {
  let config: unknown;
  try {
    config = JSON.parse(habit.schedule_config);
  } catch {
    return null;
  }

  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return null;
  }

  if (habit.schedule_type === "fixed") {
    const { days } = config as Record<string, unknown>;
    if (
      !Array.isArray(days) ||
      !days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    ) {
      return null;
    }
    return { days };
  }

  const { per, count, every } = config as Record<string, unknown>;
  if (
    (per !== "week" && per !== "days") ||
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    (every !== undefined &&
      (typeof every !== "number" || !Number.isInteger(every) || every < 1))
  ) {
    return null;
  }
  return every === undefined
    ? { per, count }
    : { per, count, every };
}

function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

function isoWeekStart(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  const day = d.getUTCDay();
  const diff = (day + 6) % 7; // make Monday day 0
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

/**
 * Evenly distribute `count` days across a 7-day week, anchored Monday.
 * Deterministic per ISO week so the same week always yields the same days.
 * For 4+ days/week the first `count` weekdays are used (ponytail: the even
 * spread formula would skip early weekdays for high counts).
 */
function weekdayPicks(count: number): number[] {
  const total = 7;
  // For high counts, consecutive days from Monday is the expected pattern
  if (count >= 4) return Array.from({ length: count }, (_, i) => i);
  const picks: number[] = [];
  for (let i = 0; i < count; i++) {
    picks.push(Math.floor((i * total) / count)); // Monday=0 .. Sunday=6
  }
  return picks; // already sorted ascending
}

/**
 * Returns the sorted list of scheduled YYYY-MM-DD dates within `range`
 * (inclusive). `range` is an array of date keys (any source).
 */
export function resolveScheduledDays(
  habit: HabitLike,
  range: string[],
  skipDates?: ReadonlySet<string>,
  pausedUntil?: string | null,
): string[] {
  const config = parseHabitSchedule(habit);
  if (!config) return [];
  const scheduled = new Set<string>();

  if (habit.schedule_type === "fixed") {
    const cfg = config as HabitFixedConfig;
    const days = new Set(cfg.days);
    const createdDate = habit.created_at?.slice(0, 10);
    for (const d of range) {
      if (createdDate && d < createdDate) continue;
      if (days.has(weekdayOf(d))) scheduled.add(d);
    }
  } else {
    const cfg = config as HabitFrequencyConfig;
    if (cfg.per === "week") {
      const picks = weekdayPicks(Math.min(cfg.count, 7));
      const seenWeeks = new Set<string>();
      // Map pick index (Mon=0) to JS weekday (Sun=0): jsDay = (pick + 1) % 7
      for (const d of range) {
        const wk = isoWeekStart(d);
        if (seenWeeks.has(wk)) continue;
        seenWeeks.add(wk);
        const wkStart = new Date(`${wk}T00:00:00Z`);
        for (const pick of picks) {
          const day = new Date(wkStart);
          day.setUTCDate(wkStart.getUTCDate() + pick);
          const key = day.toISOString().slice(0, 10);
          if (range.includes(key)) scheduled.add(key);
        }
      }
    } else {
      // per: "days", every N days, anchored from the habit's creation day.
      const every = Math.max(1, cfg.every ?? cfg.count);
      const sorted = [...range].sort();
      const anchor = habit.created_at?.slice(0, 10) ?? sorted[0];
      if (!anchor) return [];
      const anchorTime = new Date(`${anchor}T00:00:00Z`).getTime();
      for (const d of range) {
        const t = new Date(`${d}T00:00:00Z`).getTime();
        const delta = Math.round((t - anchorTime) / 86400000);
        if (delta >= 0 && delta % every === 0) scheduled.add(d);
      }
    }
  }

  if (skipDates && skipDates.size > 0) {
    // Iterate over a snapshot so deletion during iteration is safe.
    for (const d of [...scheduled]) {
      if (skipDates.has(d)) scheduled.delete(d);
    }
  }

  if (pausedUntil != null) {
    // Pause boundary is INCLUSIVE: dates <= pausedUntil remain scheduled.
    // Snapshot before iterating to avoid Set mutation during iteration.
    for (const d of [...scheduled]) {
      if (d > pausedUntil) scheduled.delete(d);
    }
  }

  return [...scheduled].sort();
}

export interface Bead {
  date: string;
  scheduled: boolean;
  done: boolean;
  isBreak: boolean;
}

export interface ChainResult {
  beads: Bead[];
  currentChain: number;
  longestChain: number;
  broken: boolean;
  atRisk: boolean;
}

export function computeChains(
  habit: HabitLike,
  doneDates: Set<string>,
  range: string[],
  skipDates?: ReadonlySet<string>,
): ChainResult {
  const scheduled = resolveScheduledDays(
    habit,
    range,
    skipDates,
    habit.paused_until ?? null,
  );
  const scheduledDates = new Set(scheduled);
  const beads: Bead[] = range.map((date) => {
    const isScheduled = scheduledDates.has(date);
    return {
      date,
      scheduled: isScheduled,
      done: isScheduled && doneDates.has(date),
      isBreak: false,
    };
  });

  // Walk scheduled days in order; track runs and breaks.
  let currentRun = 0;
  let longest = 0;
  let prevScheduledMissed = false;
  let breakOpen = false;
  let consecutiveScheduledMisses = 0;

  const schedBeads = beads.filter((b) => b.scheduled);
  for (const bead of schedBeads) {
    if (bead.done) {
      currentRun += 1;
      longest = Math.max(longest, currentRun);
      consecutiveScheduledMisses = 0;
      prevScheduledMissed = false;
      breakOpen = false;
    } else {
      // a miss
      if (prevScheduledMissed) {
        // two consecutive scheduled misses -> break at this bead
        bead.isBreak = true;
        breakOpen = true;
        currentRun = 0;
      }
      consecutiveScheduledMisses += 1;
      prevScheduledMissed = true;
    }
  }

  // atRisk: exactly one consecutive scheduled miss ending at the last scheduled
  // bead. Schedules ending with a break or >1 miss aren't "at risk" — they're
  // broken or resigned.
  const lastSched = schedBeads[schedBeads.length - 1];
  const broken = beads.some((b) => b.isBreak);
  const atRisk =
    !!lastSched &&
    !lastSched.done &&
    consecutiveScheduledMisses === 1 &&
    !breakOpen;

  return {
    beads,
    currentChain: currentRun,
    longestChain: longest,
    broken,
    atRisk,
  };
}
