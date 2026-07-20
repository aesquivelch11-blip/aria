import { CheckSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { DailyCheckInCard } from "../components/goals/DailyCheckInCard";
import { GoalPulse } from "../components/home/GoalPulse";
import { IntentionLine } from "../components/home/IntentionLine";
import { QuickTaskInput } from "../components/home/QuickTaskInput";
import { RecentNotesCard } from "../components/home/RecentNotesCard";
import { PageContainer } from "../components/layout/PageContainer";
import { ReminderIndicator } from "../components/reminders/ReminderIndicator";
import { TaskItem } from "../components/tasks/TaskItem";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";
import { formatLocalDateKey } from "../lib/dateTime";
import { formatDate, getGreeting } from "../lib/utils";

export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
  onOpenTask: (taskId: number) => void;
  onOpenTasks: () => void;
  onOpenGoal: (goalId: number) => void;
}

export function HomeView({
  onOpenNote,
  onOpenTask,
  onOpenTasks,
  onOpenGoal,
}: HomeViewProps) {
  const [todaysTasks, setTodaysTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [taskActionError, setTaskActionError] = useState<string | null>(null);
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<number>>(
    () => new Set(),
  );
  const completionTimersRef = useRef<Map<number, number>>(new Map());
  const now = new Date();

  const loadTasks = useCallback(async (showInitialSkeleton = false) => {
    if (showInitialSkeleton) setTasksLoading(true);
    setTasksError(null);
    try {
      const [today, overdue] = await Promise.all([
        tasksRepo.getTodaysTasks(),
        tasksRepo.getOverdueTasks(),
      ]);
      setTodaysTasks(today);
      setOverdueTasks(overdue);
    } catch {
      setTasksError("Couldn't load today's tasks.");
    } finally {
      if (showInitialSkeleton) setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks(true);
  }, [loadTasks]);

  useEffect(() => {
    const timers = completionTimersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const markTaskCompleted = (id: number, completed: 0 | 1) => {
    const completedAt = completed === 1 ? new Date().toISOString() : null;
    setTodaysTasks((current) =>
      current.map((task) =>
        task.id === id
          ? { ...task, completed, completed_at: completedAt }
          : task,
      ),
    );
    setOverdueTasks((current) =>
      current.map((task) =>
        task.id === id
          ? { ...task, completed, completed_at: completedAt }
          : task,
      ),
    );
  };

  const handleToggleComplete = async (id: number) => {
    const task = [...overdueTasks, ...todaysTasks].find(
      (candidate) => candidate.id === id,
    );
    if (!task || task.completed === 1 || pendingTaskIds.has(id)) return;

    setTaskActionError(null);
    setPendingTaskIds((current) => new Set(current).add(id));
    markTaskCompleted(id, 1);

    try {
      await tasksRepo.completeTask(id);
      const timer = window.setTimeout(() => {
        setTodaysTasks((current) => current.filter((item) => item.id !== id));
        setOverdueTasks((current) => current.filter((item) => item.id !== id));
        setPendingTaskIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        completionTimersRef.current.delete(id);
      }, 220);
      completionTimersRef.current.set(id, timer);
    } catch {
      markTaskCompleted(id, 0);
      setPendingTaskIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      setTaskActionError(`Couldn't update ${task.title}. Try again.`);
    }
  };

  const visibleOverdue = overdueTasks.slice(0, 6);
  const visibleToday = todaysTasks.slice(
    0,
    Math.max(0, 6 - visibleOverdue.length),
  );
  const leadTask = visibleOverdue[0] ?? visibleToday[0] ?? null;
  const remainingOverdue = visibleOverdue.filter(
    (task) => task.id !== leadTask?.id,
  );
  const remainingToday = visibleToday.filter(
    (task) => task.id !== leadTask?.id,
  );
  const totalTaskCount = overdueTasks.length + todaysTasks.length;

  const renderTask = (task: Task, showDueMetadata: boolean) => (
    <TaskItem
      key={task.id}
      task={task}
      compact
      showDueMetadata={showDueMetadata}
      pending={pendingTaskIds.has(task.id)}
      onToggleComplete={(taskId) => void handleToggleComplete(taskId)}
      onClick={(selectedTask) => onOpenTask(selectedTask.id)}
    />
  );

  return (
    <PageContainer width="wide">
      <header className="pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">
          {formatDate(now)}
        </p>
        <h2 className="mt-1 font-serif text-4xl text-text">
          {getGreeting(now)}
        </h2>
      </header>

      <IntentionLine />

      <div
        data-testid="home-grid"
        className="grid grid-cols-1 gap-8 desk:grid-cols-[minmax(0,1fr)_var(--layout-rail-standard)]"
      >
        <div data-testid="home-primary" className="min-w-0 space-y-8">
          {tasksLoading ? (
            <section role="status" aria-label="Loading Home tasks">
              <SkeletonCard />
            </section>
          ) : tasksError && totalTaskCount === 0 ? (
            <Card variant="elevated">
              <LoadErrorNotice
                message={tasksError}
                onRetry={() => void loadTasks(true)}
              />
            </Card>
          ) : (
            <Card variant="elevated" data-testid="home-task-surface">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-text-secondary">Next up</p>
                  <h3 className="text-xl font-semibold tracking-tight text-text">
                    Today's tasks
                  </h3>
                  <p className="mt-1 text-xs text-text-tertiary">
                    {totalTaskCount} {totalTaskCount === 1 ? "task" : "tasks"}{" "}
                    in view
                  </p>
                </div>
                {leadTask ? (
                  <Button type="button" variant="ghost" onClick={onOpenTasks}>
                    Open Tasks
                  </Button>
                ) : null}
              </div>

              {tasksError && (
                <div
                  className="mb-3 flex flex-wrap items-center justify-between gap-2"
                  role="alert"
                >
                  <p className="text-sm text-danger">{tasksError}</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void loadTasks()}
                  >
                    Retry
                  </Button>
                </div>
              )}
              {taskActionError && (
                <p role="alert" className="mb-3 text-sm text-danger">
                  {taskActionError}
                </p>
              )}

              {leadTask ? (
                <>
                  <section
                    data-testid="home-task-lead"
                    className="border-y border-border py-2"
                  >
                    <p
                      className={
                        leadTask.due_date &&
                        leadTask.due_date < formatLocalDateKey(now)
                          ? "px-3 pt-1 text-sm font-medium text-warning"
                          : "px-3 pt-1 text-sm font-medium text-text-secondary"
                      }
                    >
                      {leadTask.due_date &&
                      leadTask.due_date < formatLocalDateKey(now)
                        ? "Overdue — start here"
                        : "Start here"}
                    </p>
                    {renderTask(leadTask, true)}
                  </section>

                  {remainingOverdue.length > 0 && (
                    <section className="mt-4">
                      <h4 className="mb-1 px-3 text-sm font-medium text-warning">
                        Also overdue
                      </h4>
                      <div className="divide-y divide-border">
                        {remainingOverdue.map((task) => renderTask(task, true))}
                      </div>
                    </section>
                  )}

                  {remainingToday.length > 0 && (
                    <section className="mt-4">
                      <h4 className="mb-1 px-3 text-sm font-medium text-text-secondary">
                        Later today
                      </h4>
                      <div className="divide-y divide-border">
                        {remainingToday.map((task) => renderTask(task, false))}
                      </div>
                    </section>
                  )}

                  {totalTaskCount > 6 && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="mt-3"
                      onClick={onOpenTasks}
                    >
                      View all {totalTaskCount} tasks
                    </Button>
                  )}
                </>
              ) : (
                <EmptyState
                  icon={CheckSquare}
                  title="A clear day"
                  description="No tasks scheduled for today. Add one below or leave the space open."
                />
              )}

              <div className="mt-4 border-t border-border pt-4">
                <QuickTaskInput onCreated={() => loadTasks()} />
              </div>
            </Card>
          )}

          <ReminderIndicator onOpenTask={onOpenTask} />
          <CalendarEventList
            date={formatLocalDateKey(now)}
            heading="Schedule"
            variant="plain"
          />
          <DailyCheckInCard />
        </div>

        <aside
          data-testid="home-secondary"
          className="min-w-0 space-y-8"
          aria-label="Home supporting information"
        >
          <GoalPulse onOpenGoal={onOpenGoal} />
          <RecentNotesCard onOpenNote={onOpenNote} />
        </aside>
      </div>
    </PageContainer>
  );
}
