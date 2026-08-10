import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import type { CalendarEventContext } from "./components/calendar/CalendarEventList";
import { AppShell } from "./components/layout/AppShell";
import { RouteSkeleton } from "./components/layout/RouteSkeleton";
import { Sidebar, type ViewId } from "./components/layout/Sidebar";
import { OnboardingWizard } from "./components/onboarding/OnboardingWizard";
import { SearchPalette } from "./components/search/SearchPalette";
import type { SearchResult } from "./db/repositories/search";
import * as tasksRepo from "./db/repositories/tasks";
import { applySavedHotkey } from "./lib/hotkey";
import { requestNotificationPermission } from "./lib/notifications";
import { startReminderScheduler } from "./lib/reminderScheduler";
import {
  type NavigationIntent,
  viewForNavigationIntent,
} from "./lib/navigation";
import { AmbienceProvider } from "./stores/ambience";
import { ThemeProvider } from "./stores/theme";
import type { GoalSearchTarget } from "./views/GoalsView";
import { HomeView } from "./views/HomeView";
import { ProjectsView } from "./views/ProjectsView";
import { SettingsView } from "./views/SettingsView";
import { TasksView } from "./views/TasksView";

const NotesView = lazy(() =>
  import("./views/NotesView").then((m) => ({ default: m.NotesView })),
);
const GoalsView = lazy(() =>
  import("./views/GoalsView").then((m) => ({ default: m.GoalsView })),
);
const CalendarView = lazy(() =>
  import("./views/CalendarView").then((m) => ({ default: m.CalendarView })),
);
const HabitsView = lazy(() =>
  import("./views/HabitsView").then((m) => ({ default: m.HabitsView })),
);
const DatabasesView = lazy(() =>
  import("./views/DatabasesView").then((m) => ({ default: m.DatabasesView })),
);

const preloadNotesView = () => void import("./views/NotesView");

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>("home");
  const [onboarded, setOnboarded] = useState(
    () => localStorage.getItem("aria-onboarded") === "true",
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [navigationIntent, setNavigationIntent] =
    useState<NavigationIntent | null>(null);

  useEffect(() => {
    if (!onboarded) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      await tasksRepo.normalizeLegacyReminderTimestamps();
      await requestNotificationPermission();
      await applySavedHotkey();
      if (!cancelled) cleanup = startReminderScheduler();
    })().catch((error) => console.error("Aria startup services failed", error));
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [onboarded]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "f") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const navigateTo = useCallback((intent: NavigationIntent) => {
    setNavigationIntent(intent);
    setActiveView(viewForNavigationIntent(intent));
  }, []);

  const consumeNavigationIntent = useCallback(() => {
    setNavigationIntent(null);
  }, []);

  const onOpenNote = useCallback(
    (noteId: number) => navigateTo({ type: "note", id: noteId }),
    [navigateTo],
  );
  const onOpenTask = useCallback(
    (taskId: number) => navigateTo({ type: "task", id: taskId }),
    [navigateTo],
  );
  const onOpenGoal = useCallback(
    (goalId: number) => navigateTo({ type: "goal", id: goalId }),
    [navigateTo],
  );
  const onOpenCalendarEvent = useCallback(
    (context: CalendarEventContext) =>
      navigateTo({ type: "calendar", date: context.date }),
    [navigateTo],
  );

  const pendingNoteId = navigationIntent?.type === "note" ? navigationIntent.id : null;
  const pendingTaskId = navigationIntent?.type === "task" ? navigationIntent.id : null;
  const pendingProjectId = navigationIntent?.type === "project" ? navigationIntent.id : null;
  const pendingGoalTarget: GoalSearchTarget | null =
    navigationIntent &&
    (navigationIntent.type === "goal" ||
      navigationIntent.type === "checkpoint" ||
      navigationIntent.type === "mission")
      ? { type: navigationIntent.type, id: navigationIntent.id }
      : null;
  const pendingDatabaseId =
    navigationIntent?.type === "database" ? navigationIntent.id : null;
  const pendingDatabaseRowId =
    navigationIntent?.type === "database_row" ? navigationIntent.id : null;
  const pendingHabitId = navigationIntent?.type === "habit" ? navigationIntent.id : null;
  const pendingCalendarDate =
    navigationIntent?.type === "calendar" ? navigationIntent.date : null;

  if (!onboarded) {
    return (
      <ThemeProvider>
        <OnboardingWizard
          onComplete={() => {
            localStorage.setItem("aria-onboarded", "true");
            setOnboarded(true);
          }}
        />
      </ThemeProvider>
    );
  }

  const views: Record<ViewId, JSX.Element> = {
    home: (
      <HomeView
        onOpenNote={onOpenNote}
        onOpenTask={onOpenTask}
        onOpenTasks={() => setActiveView("tasks")}
        onOpenGoal={onOpenGoal}
        onOpenGoals={() => setActiveView("goals")}
        onOpenNotes={() => setActiveView("notes")}
        onOpenCalendarEvent={onOpenCalendarEvent}
      />
    ),
    goals: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <GoalsView
          initialTarget={pendingGoalTarget}
          onInitialTargetHandled={consumeNavigationIntent}
        />
      </Suspense>
    ),
    projects: (
      <ProjectsView
        initialProjectId={pendingProjectId}
        onInitialProjectHandled={consumeNavigationIntent}
        onOpenNote={onOpenNote}
      />
    ),
    tasks: (
      <TasksView
        initialTaskId={pendingTaskId}
        onInitialTaskHandled={consumeNavigationIntent}
      />
    ),
    notes: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <NotesView
          initialNoteId={pendingNoteId}
          onInitialNoteHandled={consumeNavigationIntent}
        />
      </Suspense>
    ),
    calendar: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <CalendarView
          initialDate={pendingCalendarDate}
          onInitialDateHandled={consumeNavigationIntent}
        />
      </Suspense>
    ),
    habits: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <HabitsView
          pendingHabitId={pendingHabitId}
          onPendingHabitHandled={consumeNavigationIntent}
        />
      </Suspense>
    ),
    databases: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <DatabasesView
          initialDatabaseId={pendingDatabaseId}
          onInitialDatabaseHandled={consumeNavigationIntent}
          initialRowId={pendingDatabaseRowId}
          onInitialRowHandled={consumeNavigationIntent}
        />
      </Suspense>
    ),
    settings: <SettingsView />,
  };

  return (
    <ThemeProvider>
      <AmbienceProvider>
        <AppShell
          routeKey={activeView}
          sidebar={
            <Sidebar
              activeView={activeView}
              onNavigate={setActiveView}
              onPreloadNotes={preloadNotesView}
            />
          }
        >
          <div key={activeView} className="motion-route-enter">
            {views[activeView]}
          </div>
        </AppShell>
        <SearchPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onNavigate={(result: SearchResult) => {
            if (
              result.entity_type === "task" ||
              result.entity_type === "note" ||
              result.entity_type === "project" ||
              result.entity_type === "database" ||
              result.entity_type === "database_row" ||
              result.entity_type === "habit" ||
              result.entity_type === "goal" ||
              result.entity_type === "checkpoint" ||
              result.entity_type === "mission"
            ) {
              navigateTo({ type: result.entity_type, id: result.entity_id });
            }
          }}
        />
      </AmbienceProvider>
    </ThemeProvider>
  );
}
