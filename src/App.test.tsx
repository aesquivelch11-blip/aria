import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./lib/notifications", () => ({
  requestNotificationPermission: vi.fn().mockResolvedValue(true),
}));
vi.mock("./lib/reminderScheduler", () => ({
  startReminderScheduler: vi.fn(() => vi.fn()),
}));
vi.mock("./lib/hotkey", () => ({
  applySavedHotkey: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./db/repositories/tasks", () => ({
  normalizeLegacyReminderTimestamps: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./stores/theme", () => ({
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("./components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("./components/layout/Sidebar", () => ({
  Sidebar: () => <div>Sidebar</div>,
}));
vi.mock("./components/onboarding/OnboardingWizard", () => ({
  OnboardingWizard: () => <div>Onboarding</div>,
}));
vi.mock("./components/search/SearchPalette", () => ({
  SearchPalette: ({ onNavigate }: { onNavigate: (result: { entity_type: string; entity_id: number }) => void }) => (
    <div>
      <button type="button" onClick={() => onNavigate({ entity_type: "task", entity_id: 7 })}>
        Search: task result
      </button>
      <button type="button" onClick={() => onNavigate({ entity_type: "project", entity_id: 3 })}>
        Search: project result
      </button>
      <button type="button" onClick={() => onNavigate({ entity_type: "checkpoint", entity_id: 33 })}>
        Search: checkpoint result
      </button>
    </div>
  ),
}));
vi.mock("./views/HomeView", () => ({
  HomeView: ({
    onOpenNote,
    onOpenTask,
    onOpenGoal,
  }: {
    onOpenNote: (noteId: number) => void;
    onOpenTask: (taskId: number) => void;
    onOpenGoal: (goalId: number) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onOpenNote(42)}>Open recent note</button>
      <button type="button" onClick={() => onOpenTask(7)}>Open Home task</button>
      <button type="button" onClick={() => onOpenGoal(19)}>Open Home goal</button>
    </div>
  ),
}));
vi.mock("./views/NotesView", () => ({
  NotesView: ({
    initialNoteId,
    onInitialNoteHandled,
  }: {
    initialNoteId: number | null;
    onInitialNoteHandled: () => void;
  }) => (
    <div>
      <p>Initial note: {initialNoteId ?? "none"}</p>
      <button type="button" onClick={onInitialNoteHandled}>
        Mark note handled
      </button>
    </div>
  ),
}));
vi.mock("./views/GoalsView", () => ({
  GoalsView: ({ initialTarget }: { initialTarget?: { type: string; id: number } | null }) => (
    <div>Goals (target: {initialTarget ? `${initialTarget.type}-${initialTarget.id}` : "none"})</div>
  ),
}));
vi.mock("./views/ProjectsView", () => ({
  ProjectsView: ({ initialProjectId }: { initialProjectId?: number | null }) => (
    <div>Projects (initial: {initialProjectId ?? "none"})</div>
  ),
}));
vi.mock("./views/TasksView", () => ({
  TasksView: ({ initialTaskId }: { initialTaskId?: number | null }) => (
    <div>Tasks (initial: {initialTaskId ?? "none"})</div>
  ),
}));
vi.mock("./views/CalendarView", () => ({ CalendarView: () => <div>Calendar</div> }));
vi.mock("./views/SettingsView", () => ({ SettingsView: () => <div>Settings</div> }));

describe("App recent note navigation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-onboarded", "true");
  });

  it("hands the exact note id to Notes and clears it when handled", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Open recent note" }));
    expect(screen.getByText("Initial note: 42")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark note handled" }));
    expect(screen.getByText("Initial note: none")).toBeInTheDocument();
  });

  it("routes search results to the owning view with the entity id", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Search: task result" }));
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search: project result" }));
    expect(screen.getByText("Projects (initial: 3)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search: checkpoint result" }));
    expect(screen.getByText("Goals (target: checkpoint-33)")).toBeInTheDocument();
  });

  it("routes exact Home task and goal ids into their owning views", () => {
    const taskRun = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home task" }));
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();
    taskRun.unmount();

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home goal" }));
    expect(screen.getByText("Goals (target: goal-19)")).toBeInTheDocument();
  });
});
