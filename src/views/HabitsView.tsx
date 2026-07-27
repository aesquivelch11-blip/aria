import { Plus, Sparkles } from "lucide-react";
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HabitForm, type HabitDraft } from "../components/habits/HabitForm";
import { HabitGrid } from "../components/habits/HabitGrid";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { Notice } from "../components/ui/Notice";
import { SkeletonCard } from "../components/ui/Skeleton";
import {
  createHabit,
  deleteHabit,
  getActiveHabitLogs,
  getSkipDatesForHabits,
  listActiveHabits,
  logHabitDone,
  clearHabitLog,
  updateHabit,
} from "../db/repositories/habits";
import type { Habit, HabitLog } from "../db/types";
import { formatLocalDateKey } from "../lib/dateTime";
import { useDialogExit } from "../lib/useDialogExit";
import { useUpdateFade } from "../lib/motion";

export interface HabitsViewProps {
  pendingHabitIdRef?: MutableRefObject<number | null>;
}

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

function daysInMonthRange(year: number, month: number): string[] {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  const out: string[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push(formatLocalDateKey(new Date(d)));
  }
  return out;
}

/**
 * Design Read: Quiet productivity habit tracker for Aria.
 * Aesthetic posture: Calm graphite-mist, sage-mist accent, anti-gamification.
 * Layout: bullet-journal-style grid — habits as rows, days-of-month as columns.
 */
export function HabitsView({ pendingHabitIdRef }: HabitsViewProps = {}) {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [doneByHabit, setDoneByHabit] = useState<Map<number, Set<string>>>(new Map());
  const [skipByHabit, setSkipByHabit] = useState<Map<number, ReadonlySet<string>>>(new Map());
  const [formOpen, setFormOpen] = useState(false);
  const { visible: formVisible, exiting: formExiting } = useDialogExit(formOpen);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const doneByHabitRef = useRef(doneByHabit);
  doneByHabitRef.current = doneByHabit;
  const pendingToggleKeysRef = useRef<Set<string>>(new Set());
  const updateFade = useUpdateFade();
  const today = formatLocalDateKey();

  const monthRange = useMemo(
    () => daysInMonthRange(monthCursor.year, monthCursor.month),
    [monthCursor],
  );
  const monthLabel = useMemo(
    () =>
      new Date(monthCursor.year, monthCursor.month, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [monthCursor],
  );

  const loadData = useCallback(async () => {
    setLoadError(null);
    try {
      const [h, logs] = await Promise.all([
        listActiveHabits(),
        getActiveHabitLogs(monthRange[0], monthRange[monthRange.length - 1]),
      ]);
      const skips = await getSkipDatesForHabits(h.map((habit) => habit.id));
      setHabits(h);
      setDoneByHabit(logSets(logs));
      setSkipByHabit(skips);
      setLoaded(true);
    } catch {
      setLoadError("Couldn't load habits.");
      setLoaded(true);
    }
  }, [monthRange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const habitId = pendingHabitIdRef?.current;
    if (habitId == null) return;
    const target = habits.find((h) => h.id === habitId);
    if (target) {
      setEditing(target);
      setFormOpen(true);
    }
    // ponytail: always clear to prevent stale ref if habit was deleted
    if (pendingHabitIdRef) pendingHabitIdRef.current = null;
  }, [habits, pendingHabitIdRef]);

  function shiftMonth(delta: number) {
    setMonthCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function jumpToToday() {
    const now = new Date();
    setMonthCursor({ year: now.getFullYear(), month: now.getMonth() });
  }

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

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHabit(deleteTarget.id);
      await loadData();
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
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

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Habits"
        action={
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus aria-hidden="true" size={16} strokeWidth={1.5} />
            New habit
          </Button>
        }
      />

      {!loaded ? (
        <SkeletonCard />
      ) : (
        <div
          className={updateFade}
          key={loadError ? "error" : habits.length === 0 ? "empty" : "data"}
        >
          {loadError ? (
            <LoadErrorNotice
              message={loadError}
              onRetry={() => {
                setLoaded(false);
                setLoadError(null);
                void loadData();
              }}
            />
          ) : habits.length === 0 ? (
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
              <HabitGrid
                habits={habits}
                doneByHabit={doneByHabit}
                skipByHabit={skipByHabit}
                range={monthRange}
                today={today}
                monthLabel={monthLabel}
                onToggle={toggle}
                onEdit={(habit) => {
                  setEditing(habit);
                  setFormOpen(true);
                }}
                onDelete={(habit) => setDeleteTarget(habit)}
                onPrevMonth={() => shiftMonth(-1)}
                onNextMonth={() => shiftMonth(1)}
                onToday={jumpToToday}
              />
            </>
          )}
        </div>
      )}

      {formVisible && (
        <HabitForm
          initial={editing}
          onSave={save}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          exiting={formExiting}
        />
      )}

      <ConfirmDialog
        open={deleteTarget != null}
        title="Delete habit?"
        message={
          deleteTarget
            ? `"${deleteTarget.title}" and its history will be removed.`
            : undefined
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
