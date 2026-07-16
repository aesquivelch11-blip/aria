import { useCallback, useEffect, useState } from "react";
import { CheckSquare } from "lucide-react";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { DailyCheckInCard } from "../components/goals/DailyCheckInCard";
import { GoalPulse } from "../components/home/GoalPulse";
import { IntentionLine } from "../components/home/IntentionLine";
import { QuickTaskInput } from "../components/home/QuickTaskInput";
import { ReminderIndicator } from "../components/reminders/ReminderIndicator";
import { TaskItem } from "../components/tasks/TaskItem";
import { Button } from "../components/ui/Button";
import { Card, CardTitle } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { formatLocalDateKey } from "../lib/dateTime";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as metaRepo from "../db/repositories/meta";
import * as notesRepo from "../db/repositories/notes";
import * as tasksRepo from "../db/repositories/tasks";
import type { Note, Task } from "../db/types";
import { formatDate, getGreeting } from "../lib/utils";


export interface HomeViewProps {
  onOpenNote: (noteId: number) => void;
  onOpenTasks?: () => void;
}

export function HomeView({ onOpenNote, onOpenTasks }: HomeViewProps) {
  const [todaysTasks, setTodaysTasks] = useState<Task[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<Task[]>([]);
  const [recentNotes, setRecentNotes] = useState<Note[]>([]);
  const [showRecentNotes, setShowRecentNotes] = useState(true);
  const [showReminders, setShowReminders] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [today, overdue, showNotesValue, showRemindersValue] =
        await Promise.all([
          tasksRepo.getTodaysTasks(),
          tasksRepo.getOverdueTasks(),
          metaRepo.getMeta("home-show-recent-notes"),
          metaRepo.getMeta("home-show-reminders"),
        ]);
      const notes =
        showNotesValue !== "false" ? await notesRepo.getRecentNotes(3) : [];

      setTodaysTasks(today);
      setOverdueTasks(overdue);
      setShowRecentNotes(showNotesValue !== "false");
      setShowReminders(showRemindersValue !== "false");
      setRecentNotes(notes);
    } catch {
      setError("Couldn't load Home. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleComplete = async (id: number) => {
    const task = [...todaysTasks, ...overdueTasks].find(
      (candidate) => candidate.id === id,
    );
    if (!task) return;

    try {
      if (task.completed === 0) await tasksRepo.completeTask(id);
      else await tasksRepo.uncompleteTask(id);
      await load();
    } catch {
      setError("Couldn't update the task. Try again.");
    }
  };

  const allTodayTasks = [...overdueTasks, ...todaysTasks].slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">{formatDate(now)}</p>
        <h2 className="mt-1 font-serif text-4xl text-text">{getGreeting(now)}</h2>
      </header>

      <IntentionLine />

      {loading ? (
        <div
          className="grid grid-cols-1 gap-6 desk:grid-cols-10"
          role="status"
          aria-live="polite"
        >
          <span className="sr-only">Loading Home…</span>
          <div className="space-y-6 desk:col-span-7">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="space-y-6 desk:col-span-3">
            <SkeletonCard />
          </div>
        </div>
      ) : error ? (
        <Card>
          <div className="space-y-4 text-center" role="alert">
            <p className="text-sm text-danger">{error}</p>
            <Button type="button" variant="secondary" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <div
          data-testid="home-grid"
          className="grid grid-cols-1 gap-6 desk:grid-cols-10"
        >
          <div data-testid="home-primary" className="space-y-6 desk:col-span-7">
            <Card>
              <CardTitle>
                <span className="flex items-center gap-2">
                  <CheckSquare aria-hidden="true" size={18} strokeWidth={1.5} />
                  Today's Tasks
                </span>
              </CardTitle>
              <QuickTaskInput onCreated={load} />
              
                {allTodayTasks.length === 0 ? (
                  <EmptyState
                    icon={CheckSquare}
                    title="A clear day"
                    description="No tasks scheduled for today. Add one above or leave the space open."
                  />
                ) : (
                  <div className="space-y-1">
                    {allTodayTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggleComplete={handleToggleComplete}
                        onClick={() => onOpenTasks?.()}
                        compact
                      />
                    ))}
                  </div>
                )}
            </Card>

            <CalendarEventList date={formatLocalDateKey(now)} />
            <DailyCheckInCard />
          </div>

          <aside
            data-testid="home-secondary"
            className="space-y-6 desk:col-span-3"
            aria-label="Home supporting information"
          >
            <GoalPulse />
            {showReminders && <ReminderIndicator />}
            {showRecentNotes && recentNotes.length > 0 && (
              <Card>
                <CardTitle>Recent Notes</CardTitle>
                <div className="space-y-2">
                  {recentNotes.map((note) => {
                    const title = note.title.trim() || "Untitled";
                    return (
                      <button
                        key={note.id}
                        type="button"
                        aria-label={`Open note ${title}`}
                        onClick={() => onOpenNote(note.id)}
                        className="w-full rounded-button border border-border p-3 text-left transition-colors hover:bg-surface-elevated"
                      >
                        <span className="block text-sm text-text">{title}</span>
                        <span className="block truncate text-xs text-text-tertiary">
                          {note.content_markdown
                            .replace(/[#*`>\-]/g, "")
                            .slice(0, 60)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
