import { useState } from "react";
import { ThemeProvider } from "./stores/theme";
import { AppShell } from "./components/layout/AppShell";
import { Sidebar, ViewId } from "./components/layout/Sidebar";
import { HomeView } from "./views/HomeView";
import { GoalsView } from "./views/GoalsView";
import { ProjectsView } from "./views/ProjectsView";
import { TasksView } from "./views/TasksView";
import { NotesView } from "./views/NotesView";
import { CalendarView } from "./views/CalendarView";
import { SettingsView } from "./views/SettingsView";
import { OnboardingWizard } from "./components/onboarding/OnboardingWizard";

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>("home");
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem("aria-onboarded") === "true");

  if (!onboarded) {
    return (
      <ThemeProvider>
        <OnboardingWizard onComplete={() => { localStorage.setItem("aria-onboarded", "true"); setOnboarded(true); }} />
      </ThemeProvider>
    );
  }

  const views: Record<ViewId, JSX.Element> = {
    home: <HomeView />, goals: <GoalsView />, projects: <ProjectsView />,
    tasks: <TasksView />, notes: <NotesView />, calendar: <CalendarView />, settings: <SettingsView />,
  };

  return (
    <ThemeProvider>
      <AppShell sidebar={<Sidebar activeView={activeView} onNavigate={setActiveView} />}>
        {views[activeView]}
      </AppShell>
    </ThemeProvider>
  );
}
