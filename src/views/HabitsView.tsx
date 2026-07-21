import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HabitBeads } from "../components/habits/HabitBeads";
import { HabitForm, type HabitDraft } from "../components/habits/HabitForm";
import { HabitMatrix, type MatrixGranularity } from "../components/habits/HabitMatrix";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { EmptyState } from "../components/ui/EmptyState";
import { Notice } from "../components/ui/Notice";
import {
  createHabit,
  deleteHabit,
  getActiveHabitLogs,
  listActiveHabits,
  logHabitDone,
  clearHabitLog,
  updateHabit,
} from "../db/repositories/habits";
import type { Habit, HabitLog } from "../db/types";
import { computeChains } from "../lib/habitChains";
import { formatLocalDateKey, addLocalDays } from "../lib/dateTime";

const EMPTY_DATES = new Set<string>();

function withDoneDate(
  source: Map<number, Set<string>>,
  habitId: number,
  date: string,
  done: boolean,
): Map<number, Set<string>> {
  const next = new Map(source);
  const dates = new Set(source.get(habitId) ?? EMPTY_DATES);
  if (done) {
    dates.add(date);
  } else {
    dates.delete(date);
  }
  if (dates.size > 0) {
    next.set(habitId, dates);
  } else {
    next.delete(habitId);
  }
  return next;
}

function logSets(logs: HabitLog[]): Map<number, Set<string>> {
  const result = new Map<number, Set<string>>();
  for (const log of logs) {
    if (log.done !== 1) continue;
    const dates = result.get(log.habit_id) ?? new Set<string>();
    dates.add(log.log_date);
    result.set(log.habit_id, dates);
  }
  return result;
}

function rangeForView(granularity: MatrixGranularity): string[] {
  const today = new Date();
  const out: string[] = [];
  let start: Date;
  if (granularity === "month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (granularity === "quarter") {
    const q = Math.floor(today.getMonth() / 3);
    start = new Date(today.getFullYear(), q * 3, 1);
  } else {
    start = new Date(today.getFullYear(), 0, 1);
  }
  const end =
    granularity === "year"
      ? new Date(today.getFullYear(), 11, 31)
      : new Date(today.getFullYear(), today.getMonth() + (granularity === "quarter" ? 3 : 1), 0);
  // eslint-disable-next-line no-param-reassign
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push(formatLocalDateKey(new Date(d)));
  }
  return out;
}

export function HabitsView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [doneByHabit, setDoneByHabit] = useState<Map<number, Set<string>>>(new Map());
  const [selected, setSelected] = useState<Habit | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [granularity, setGranularity] = useState<MatrixGranularity>("month");
  const [toggleError, setToggleError] = useState<string | null>(null);
  const doneByHabitRef = useRef(doneByHabit);
  doneByHabitRef.current = doneByHabit;
  const pendingToggleKeysRef = useRef<Set<string>>(new Set());
  const today = formatLocalDateKey();

  const visibleRange = useMemo(() => {
    const matrix = rangeForView(granularity);
    const prefix: string[] = [];
    const end = new Date();
    const start = addLocalDays(end, -13);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      prefix.push(formatLocalDateKey(new Date(d)));
    }
    const seen = new Set(prefix);
    for (const d of matrix) {
      if (!seen.has(d)) prefix.push(d);
    }
    return prefix;
  }, [granularity]);

  const loadData = useCallback(async () => {
    const [h, logs] = await Promise.all([
      listActiveHabits(),
      getActiveHabitLogs(visibleRange[0], visibleRange[visibleRange.length - 1]),
    ]);
    setHabits(h);
    setDoneByHabit(logSets(logs));
  }, [visibleRange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function toggle(habit: Habit, date: string) {
    const key = `${habit.id}:${date}`;
    if (pendingToggleKeysRef.current.has(key)) return;
    pendingToggleKeysRef.current.add(key);
    setToggleError(null);

    const prevMap = doneByHabitRef.current;
    const prevDates = prevMap.get(habit.id) ?? EMPTY_DATES;
    const wasDone = prevDates.has(date);

    // Optimistic update
    const next = withDoneDate(prevMap, habit.id, date, !wasDone);
    doneByHabitRef.current = next;
    setDoneByHabit(next);

    try {
      if (wasDone) {
        await clearHabitLog(habit.id, date);
      } else {
        await logHabitDone(habit.id, date);
      }
    } catch {
      // Restore only this habit/date so other in-flight optimistic updates survive.
      const restored = withDoneDate(doneByHabitRef.current, habit.id, date, wasDone);
      doneByHabitRef.current = restored;
      setDoneByHabit(restored);
      setToggleError("Couldn't update this date.");
    } finally {
      pendingToggleKeysRef.current.delete(key);
    }
  }

  async function save(draft: HabitDraft) {
    if (editing) {
      await updateHabit(editing.id, draft);
    } else {
      await createHabit({ ...draft, active: 1 });
    }
    await loadData();
    setFormOpen(false);
    setEditing(null);
  }

  const range = useMemo(() => rangeForView(granularity), [granularity]);

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Habits"
        action={
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="pressable rounded-sm bg-accent px-3 py-1.5 text-sm text-accent-foreground"
          >
            New habit
          </button>
        }
      />

      {habits.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No habits yet"
          description="Build and maintain your daily habits."
          actionLabel="Add your first habit"
          onAction={() => setFormOpen(true)}
        />
      ) : (
        <>
          {toggleError && <Notice role="alert">{toggleError}</Notice>}
          <ul className="space-y-3">
          {habits.map((habit) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              today={today}
              doneDates={doneByHabit.get(habit.id) ?? EMPTY_DATES}
              onToggle={(date) => toggle(habit, date)}
              onOpen={() => setSelected(habit)}
              onEdit={() => {
                setEditing(habit);
                setFormOpen(true);
              }}
              onDelete={async () => {
                await deleteHabit(habit.id);
                void loadData();
              }}
            />
          ))}
        </ul>
        </>
      )}

      {selected && (
        <HabitDetail
          habit={selected}
          granularity={granularity}
          range={range}
          today={today}
          doneDates={doneByHabit.get(selected.id) ?? EMPTY_DATES}
          onGranularity={setGranularity}
          onToggle={(date) => toggle(selected, date)}
          onClose={() => setSelected(null)}
        />
      )}

      {formOpen && (
        <HabitForm
          initial={editing}
          onSave={save}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      )}
    </PageContainer>
  );
}

function HabitRow(props: {
  habit: Habit;
  today: string;
  doneDates: Set<string>;
  onToggle: (date: string) => void;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { habit, today, doneDates } = props;
  const range = useMemo(() => {
    const out: string[] = [];
    const end = new Date();
    const start = addLocalDays(end, -13);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
      out.push(formatLocalDateKey(new Date(d)));
    return out;
  }, []);
  return (
    <li className="flex items-center justify-between rounded-md border border-border bg-surface-elevated p-4 shadow-lift">
      <div>
        <button type="button" onClick={props.onOpen} className="pressable text-left">
          <span className="text-base font-medium">{habit.title}</span>
        </button>
        <div className="mt-2">
          <HabitBeads
            label={habit.title}
            beads={computeChains(habit, doneDates, range).beads}
            today={today}
            onToggle={props.onToggle}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={props.onEdit} className="pressable rounded-sm px-2 py-1 text-xs text-text-secondary">Edit</button>
        <button type="button" onClick={props.onDelete} className="pressable rounded-sm px-2 py-1 text-xs text-text-secondary">Delete</button>
      </div>
    </li>
  );
}

function HabitDetail(props: {
  habit: Habit;
  granularity: MatrixGranularity;
  range: string[];
  today: string;
  doneDates: Set<string>;
  onGranularity: (g: MatrixGranularity) => void;
  onToggle: (date: string) => void;
  onClose: () => void;
}) {
  const { habit, granularity, range, today, doneDates } = props;
  const chain = computeChains(habit, doneDates, range);

  return (
    <section className="mt-6 rounded-md border border-border bg-surface-elevated p-6 shadow-lift" aria-live="polite">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">{habit.title}</h3>
        <button type="button" onClick={props.onClose} className="pressable rounded-sm px-2 py-1 text-sm text-text-secondary">Close</button>
      </div>
      <p className="mt-1 text-sm text-text-secondary">
        current {chain.currentChain} · longest {chain.longestChain}
      </p>
      {chain.atRisk && (
        <Notice className="mt-3">
          Don&apos;t miss twice — one scheduled day slipped.
        </Notice>
      )}
      <div className="mt-4 flex gap-2">
        {(["month", "quarter", "year"] as MatrixGranularity[]).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={granularity === g}
            onClick={() => props.onGranularity(g)}
            className="pressable rounded-sm border border-border px-3 py-1 text-xs"
          >
            {g[0].toUpperCase() + g.slice(1)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <HabitBeads beads={chain.beads} label={habit.title} today={today} onToggle={props.onToggle} />
        <div className="mt-4">
          <HabitMatrix beads={chain.beads} granularity={granularity} />
        </div>
      </div>
    </section>
  );
}
