import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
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
  const [pendingNoteId, setPendingNoteId] = useState<number | null>(null);
  const [pendingTaskId, setPendingTaskId] = useState<number | null>(null);
  const [pendingProjectId, setPendingProjectId] = useState<number | null>(null);
  const [pendingGoalTarget, setPendingGoalTarget] =
    useState<GoalSearchTarget | null>(null);
  const [pendingDatabaseId, setPendingDatabaseId] = useState<number | null>(null);
  const [pendingDatabaseRowId, setPendingDatabaseRowId] =
    useState<number | null>(null);
  const pendingHabitIdRef = useRef<number | null>(null);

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

  const onOpenNote = useCallback((noteId: number) => {
    setPendingNoteId(noteId);
    setActiveView("notes");
  }, []);

  const onOpenTask = useCallback((taskId: number) => {
    setPendingTaskId(taskId);
    setActiveView("tasks");
  }, []);

  const onOpenGoal = useCallback((goalId: number) => {
    setPendingGoalTarget({ type: "goal", id: goalId });
    setActiveView("goals");
  }, []);

  const onOpenDatabase = useCallback((databaseId: number) => {
    setPendingDatabaseId(databaseId);
    setActiveView("databases");
  }, []);

  const onInitialNoteHandled = useCallback(() => {
    setPendingNoteId(null);
  }, []);

  const onInitialTaskHandled = useCallback(() => setPendingTaskId(null), []);
  const onInitialProjectHandled = useCallback(
    () => setPendingProjectId(null),
    [],
  );
  const onInitialGoalTargetHandled = useCallback(
    () => setPendingGoalTarget(null),
    [],
  );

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
      />
    ),
    goals: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <GoalsView
          initialTarget={pendingGoalTarget}
          onInitialTargetHandled={onInitialGoalTargetHandled}
        />
      </Suspense>
    ),
    projects: (
      <ProjectsView
        initialProjectId={pendingProjectId}
        onInitialProjectHandled={onInitialProjectHandled}
        onOpenNote={onOpenNote}
      />
    ),
    tasks: (
      <TasksView
        initialTaskId={pendingTaskId}
        onInitialTaskHandled={onInitialTaskHandled}
      />
    ),
    notes: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <NotesView
          initialNoteId={pendingNoteId}
          onInitialNoteHandled={onInitialNoteHandled}
        />
      </Suspense>
    ),
    calendar: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <CalendarView />
      </Suspense>
    ),
    habits: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <HabitsView pendingHabitIdRef={pendingHabitIdRef} />
      </Suspense>
    ),
    databases: (
      <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
        <DatabasesView
          initialDatabaseId={pendingDatabaseId}
          onInitialDatabaseHandled={() => setPendingDatabaseId(null)}
          initialRowId={pendingDatabaseRowId}
          onInitialRowHandled={() => setPendingDatabaseRowId(null)}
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
            if (result.entity_type === "task") {
              setPendingTaskId(result.entity_id);
              setActiveView("tasks");
            } else if (result.entity_type === "note") {
              setPendingNoteId(result.entity_id);
              setActiveView("notes");
            } else if (result.entity_type === "project") {
              setPendingProjectId(result.entity_id);
              setActiveView("projects");
            } else if (result.entity_type === "database_row") {
              setPendingDatabaseRowId(result.entity_id);
              setActiveView("databases");
            } else if (result.entity_type === "habit") {
              pendingHabitIdRef.current = result.entity_id;
              setActiveView("habits");
            } else if (
              result.entity_type === "goal" ||
              result.entity_type === "checkpoint" ||
              result.entity_type === "mission"
            ) {
              setPendingGoalTarget({
                type: result.entity_type as GoalSearchTarget["type"],
                id: result.entity_id,
              });
              setActiveView("goals");
            }
          }}
        />
      </AmbienceProvider>
    </ThemeProvider>
  );
}
