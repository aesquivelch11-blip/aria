import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect, useState } from "react";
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
  ThemeProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));
vi.mock("./components/layout/AppShell", () => ({
  AppShell: ({
    children,
    sidebar,
  }: { children: React.ReactNode; sidebar?: React.ReactNode }) => (
    <main>
      {sidebar}
      {children}
    </main>
  ),
}));
vi.mock("./components/layout/Sidebar", () => ({
  Sidebar: ({
    onNavigate,
  }: {
    activeView: string;
    onNavigate: (view: string) => void;
    onPreloadNotes?: () => void;
  }) => (
    <div>
      <button type="button" onClick={() => onNavigate("home")}>
        Home
      </button>
      <button
        type="button"
        onClick={() => onNavigate("notes")}
        onPointerEnter={() => {}}
        onFocus={() => {}}
      >
        Notes
      </button>
      <button type="button" onClick={() => onNavigate("goals")}>
        Goals
      </button>
      <button type="button" onClick={() => onNavigate("calendar")}>
        Calendar
      </button>
    </div>
  ),
}));
vi.mock("./components/onboarding/OnboardingWizard", () => ({
  OnboardingWizard: () => <div>Onboarding</div>,
}));
vi.mock("./components/search/SearchPalette", () => ({
  SearchPalette: ({
    onNavigate,
  }: {
    onNavigate: (result: { entity_type: string; entity_id: number }) => void;
  }) => (
    <div>
      <button
        type="button"
        onClick={() => onNavigate({ entity_type: "task", entity_id: 7 })}
      >
        Search: task result
      </button>
      <button
        type="button"
        onClick={() => onNavigate({ entity_type: "project", entity_id: 3 })}
      >
        Search: project result
      </button>
      <button
        type="button"
        onClick={() => onNavigate({ entity_type: "checkpoint", entity_id: 33 })}
      >
        Search: checkpoint result
      </button>
      <button
        type="button"
        onClick={() => onNavigate({ entity_type: "database_row", entity_id: 55 })}
      >
        Search: database row result
      </button>
    </div>
  ),
}));

const notesViewModule = vi.hoisted(() =>
  vi.fn(
    ({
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
  ),
);

vi.mock("./views/HomeView", () => ({
  HomeView: ({
    onOpenNote,
    onOpenTask,
    onOpenGoal,
    onOpenCalendarEvent,
  }: {
    onOpenNote: (noteId: number) => void;
    onOpenTask: (taskId: number) => void;
    onOpenGoal: (goalId: number) => void;
    onOpenCalendarEvent: (context: { date: string; event: unknown }) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onOpenNote(42)}>
        Open recent note
      </button>
      <button type="button" onClick={() => onOpenTask(7)}>
        Open Home task
      </button>
      <button type="button" onClick={() => onOpenGoal(19)}>
        Open Home goal
      </button>
      <button
        type="button"
        onClick={() =>
          onOpenCalendarEvent({
            date: "2026-07-16",
            event: { id: "e1", title: "Standup" },
          })
        }
      >
        Open Home event
      </button>
    </div>
  ),
}));
vi.mock("./views/NotesView", () => ({ NotesView: notesViewModule }));
vi.mock("./views/GoalsView", () => ({
  GoalsView: ({
    initialTarget,
  }: { initialTarget?: { type: string; id: number } | null }) => (
    <div>
      Goals (target:{" "}
      {initialTarget ? `${initialTarget.type}-${initialTarget.id}` : "none"})
    </div>
  ),
}));
vi.mock("./views/ProjectsView", () => ({
  ProjectsView: ({
    initialProjectId,
  }: { initialProjectId?: number | null }) => (
    <div>Projects (initial: {initialProjectId ?? "none"})</div>
  ),
}));
vi.mock("./views/TasksView", () => ({
  TasksView: ({ initialTaskId }: { initialTaskId?: number | null }) => (
    <div>Tasks (initial: {initialTaskId ?? "none"})</div>
  ),
}));
vi.mock("./views/CalendarView", () => ({
  CalendarView: ({
    initialDate,
    onInitialDateHandled,
  }: {
    initialDate?: string | null;
    onInitialDateHandled?: () => void;
  }) => {
    const [displayedInitialDate] = useState(initialDate);
    useEffect(() => {
      if (initialDate != null) onInitialDateHandled?.();
    }, [initialDate, onInitialDateHandled]);
    return <div>Calendar (initial: {displayedInitialDate ?? "none"})</div>;
  },
}));
vi.mock("./views/DatabasesView", () => ({
  DatabasesView: ({
    initialRowId,
  }: {
    initialRowId?: number | null;
  }) => <div>Databases (initial row: {initialRowId ?? "none"})</div>,
}));
vi.mock("./views/SettingsView", () => ({
  SettingsView: () => <div>Settings</div>,
}));

describe("App recent note navigation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-onboarded", "true");
  });

  it("hands the exact note id to Notes and clears it when handled", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Open recent note" }));
    expect(await screen.findByText("Initial note: 42")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark note handled" }));
    expect(await screen.findByText("Initial note: none")).toBeInTheDocument();
  });

  it("routes search results to the owning view with the entity id", async () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole("button", { name: "Search: task result" }),
    );
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Search: project result" }),
    );
    expect(screen.getByText("Projects (initial: 3)")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Search: checkpoint result" }),
    );
    expect(
      await screen.findByText("Goals (target: checkpoint-33)"),
    ).toBeInTheDocument();
  });

  it("routes exact Home task and goal ids into their owning views", async () => {
    const taskRun = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home task" }));
    expect(screen.getByText("Tasks (initial: 7)")).toBeInTheDocument();
    taskRun.unmount();

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open Home goal" }));
    expect(
      await screen.findByText("Goals (target: goal-19)"),
    ).toBeInTheDocument();
  });

  it("routes a database-row search result with the row id", async () => {
    render(<App />);
    fireEvent.click(
      screen.getByRole("button", { name: "Search: database row result" }),
    );
    expect(await screen.findByText(/initial row: 55/)).toBeInTheDocument();
  });

  it("opens Calendar anchored to the handed-off event's date and clears the intent", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Open Home event" }));
    expect(
      await screen.findByText("Calendar (initial: 2026-07-16)"),
    ).toBeInTheDocument();

    // The handoff intent is consumed: revisiting Calendar via the sidebar
    // starts at today's anchor again.
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Calendar" }));
    expect(
      await screen.findByText("Calendar (initial: none)"),
    ).toBeInTheDocument();
  });
});

describe("App lazy route evaluation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-onboarded", "true");
    notesViewModule.mockClear();
  });

  it("does not evaluate NotesView until the notes route is selected", async () => {
    render(<App />);

    expect(
      await screen.findByRole("button", { name: "Home" }),
    ).toBeInTheDocument();

    // NotesView should NOT have been called yet because activeView starts at "home"
    expect(notesViewModule).not.toHaveBeenCalled();

    // Click Notes in sidebar
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));

    // After routing to notes, NotesView should be rendered
    await waitFor(() => expect(notesViewModule).toHaveBeenCalledTimes(1));
  });
});
