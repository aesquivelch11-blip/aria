export interface HabitLike {
  schedule_type: "fixed" | "frequency";
  schedule_config: string; // JSON
}

export interface HabitFixedConfig {
  days: number[];
}
export interface HabitFrequencyConfig {
  per: "week" | "days";
  count: number;
  every?: number;
}

function parseConfig(habit: HabitLike): HabitFixedConfig | HabitFrequencyConfig {
  return JSON.parse(habit.schedule_config) as
    | HabitFixedConfig
    | HabitFrequencyConfig;
}

function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00`).getUTCDay();
}

function isoWeekStart(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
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
): string[] {
  const config = parseConfig(habit);
  const scheduled = new Set<string>();

  if (habit.schedule_type === "fixed") {
    const cfg = config as HabitFixedConfig;
    const days = new Set(cfg.days);
    for (const d of range) {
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
        const wkStart = new Date(`${wk}T00:00:00`);
        for (const pick of picks) {
          const day = new Date(wkStart);
          day.setUTCDate(wkStart.getUTCDate() + pick);
          const key = day.toISOString().slice(0, 10);
          if (range.includes(key)) scheduled.add(key);
        }
      }
    } else {
      // per: "days", every N days, anchored from epoch-ish start (created day)
      const every = Math.max(1, cfg.every ?? cfg.count);
      // Anchor: earliest date in range acts as day 0 of the cadence.
      const sorted = [...range].sort();
      const anchor = sorted[0];
      const anchorTime = new Date(`${anchor}T00:00:00`).getTime();
      for (const d of range) {
        const t = new Date(`${d}T00:00:00`).getTime();
        const delta = Math.round((t - anchorTime) / 86400000);
        if (delta >= 0 && delta % every === 0) scheduled.add(d);
      }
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
): ChainResult {
  const scheduled = resolveScheduledDays(habit, range);
  const beads: Bead[] = range.map((date) => {
    const isScheduled = scheduled.includes(date);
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

  // atRisk: exactly one consecutive scheduled miss ending at the last scheduled bead
  const lastSched = schedBeads[schedBeads.length - 1];
  if (
    lastSched &&
    !lastSched.done &&
    consecutiveScheduledMisses === 1 &&
    !breakOpen
  ) {
    // ponytail: schedules ending with a break or >1 miss aren't "at risk" — they're broken or resigned
  }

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
