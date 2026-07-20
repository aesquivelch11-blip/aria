import { Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { HabitBeads } from "../components/habits/HabitBeads";
import { HabitForm, type HabitDraft } from "../components/habits/HabitForm";
import { HabitMatrix, type MatrixGranularity } from "../components/habits/HabitMatrix";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { EmptyState } from "../components/ui/EmptyState";
import { Notice } from "../components/ui/Notice";
import {
  createHabit,
  deleteHabit,
  getLogs,
  listActiveHabits,
  logHabitDone,
  clearHabitLog,
  updateHabit,
} from "../db/repositories/habits";
import type { Habit } from "../db/types";
import { computeChains } from "../lib/habitChains";
import { formatLocalDateKey } from "../lib/dateTime";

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
    out.push(new Date(d).toISOString().slice(0, 10));
  }
  return out;
}

export function HabitsView() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [selected, setSelected] = useState<Habit | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [granularity, setGranularity] = useState<MatrixGranularity>("month");
  const today = formatLocalDateKey();

  const refresh = useCallback(async () => {
    setHabits(await listActiveHabits());
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function toggle(habit: Habit, date: string) {
    const logs = await getLogs(habit.id, date, date);
    if (logs.length > 0 && logs[0].done === 1) await clearHabitLog(habit.id, date);
    else await logHabitDone(habit.id, date);
    if (selected?.id === habit.id) setSelected({ ...habit });
    void refresh();
  }

  async function save(draft: HabitDraft) {
    if (editing) {
      await updateHabit(editing.id, draft);
    } else {
      await createHabit({ ...draft, active: 1 });
    }
    setFormOpen(false);
    setEditing(null);
    void refresh();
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
        <ul className="space-y-3">
          {habits.map((habit) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              today={today}
              onToggle={(date) => toggle(habit, date)}
              onOpen={() => setSelected(habit)}
              onEdit={() => {
                setEditing(habit);
                setFormOpen(true);
              }}
              onDelete={async () => {
                await deleteHabit(habit.id);
                void refresh();
              }}
            />
          ))}
        </ul>
      )}

      {selected && (
        <HabitDetail
          habit={selected}
          granularity={granularity}
          range={range}
          today={today}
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
  onToggle: (date: string) => void;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { habit, today } = props;
  const range = useMemo(() => {
    const out: string[] = [];
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 13);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1))
      out.push(new Date(d).toISOString().slice(0, 10));
    return out;
  }, []);
  // ponytail: row strip shows scheduled shape without fetching real logs
  const done = useMemo(() => new Set<string>(), []);
  return (
    <li className="flex items-center justify-between rounded-md border border-border bg-surface-elevated p-4 shadow-lift">
      <div>
        <button type="button" onClick={props.onOpen} className="pressable text-left">
          <span className="text-base font-medium">{habit.title}</span>
        </button>
        <div className="mt-2">
          <HabitBeads
            beads={computeChains(habit, done, range).beads}
            today={today}
            onToggle={props.onToggle}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={props.onEdit} className="pressable rounded-sm px-2 py-1 text-xs text-secondary">Edit</button>
        <button type="button" onClick={props.onDelete} className="pressable rounded-sm px-2 py-1 text-xs text-secondary">Delete</button>
      </div>
    </li>
  );
}

function HabitDetail(props: {
  habit: Habit;
  granularity: MatrixGranularity;
  range: string[];
  today: string;
  onGranularity: (g: MatrixGranularity) => void;
  onToggle: (date: string) => void;
  onClose: () => void;
}) {
  const { habit, granularity, range, today } = props;
  const [doneDates, setDoneDates] = useState<Set<string>>(new Set());
  useEffect(() => {
    let active = true;
    void (async () => {
      const logs = await getLogs(habit.id, range[0], range[range.length - 1]);
      const set = new Set(logs.filter((l) => l.done === 1).map((l) => l.log_date));
      if (active) setDoneDates(set);
    })();
    return () => {
      active = false;
    };
  }, [habit.id, range]);

  const chain = computeChains(habit, doneDates, range);

  return (
    <section className="mt-6 rounded-md border border-border bg-surface-elevated p-6 shadow-lift" aria-live="polite">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">{habit.title}</h3>
        <button type="button" onClick={props.onClose} className="pressable rounded-sm px-2 py-1 text-sm text-secondary">Close</button>
      </div>
      <p className="mt-1 text-sm text-secondary">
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
        <HabitBeads beads={chain.beads} today={today} onToggle={props.onToggle} />
        <div className="mt-4">
          <HabitMatrix beads={chain.beads} granularity={granularity} />
        </div>
      </div>
    </section>
  );
}
