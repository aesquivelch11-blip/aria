import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "../db/types";
import * as metaRepo from "../db/repositories/meta";
import * as notesRepo from "../db/repositories/notes";
import * as tasksRepo from "../db/repositories/tasks";
import { HomeView } from "./HomeView";

vi.mock("../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../db/repositories/notes", () => ({ getRecentNotes: vi.fn() }));
vi.mock("../db/repositories/tasks", () => ({
  getTodaysTasks: vi.fn(),
  getOverdueTasks: vi.fn(),
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
}));

vi.mock("../components/home/IntentionLine", () => ({
  IntentionLine: () => <div>Focus field</div>,
}));
vi.mock("../components/home/GoalPulse", () => ({
  GoalPulse: () => <div>Goal pulse</div>,
}));
vi.mock("../components/goals/DailyCheckInCard", () => ({
  DailyCheckInCard: () => <div>Daily check-in</div>,
}));
vi.mock("../components/reminders/ReminderIndicator", () => ({
  ReminderIndicator: () => <div>Reminders</div>,
}));
vi.mock("../components/calendar/CalendarEventList", () => ({
  CalendarEventList: () => <div>Calendar events</div>,
}));
vi.mock("../components/tasks/TaskItem", () => ({
  TaskItem: () => <div>Task item</div>,
}));
vi.mock("../components/home/QuickTaskInput", () => ({
  QuickTaskInput: ({ onCreated }: { onCreated: () => void | Promise<void> }) => (
    <button type="button" onClick={() => void onCreated()}>
      Simulate quick task
    </button>
  ),
}));

const recentNote: Note = {
  id: 9,
  title: "Project ideas",
  content_markdown: "A useful note",
  project_id: null,
  created_at: "2026-07-14T09:00:00Z",
  updated_at: "2026-07-14T10:00:00Z",
};

describe("HomeView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(tasksRepo.getTodaysTasks).mockResolvedValue([]);
    vi.mocked(tasksRepo.getOverdueTasks).mockResolvedValue([]);
    vi.mocked(metaRepo.getMeta).mockImplementation(async (key) =>
      key === "home-show-recent-notes" ? "true" : "true",
    );
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([]);
  });

  it("shows an explicit loading state", () => {
    vi.mocked(tasksRepo.getTodaysTasks).mockReturnValue(new Promise(() => {}));

    render(<HomeView onOpenNote={vi.fn()} />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading Home\u2026");
  });

  it("shows one repository error and retries the complete snapshot", async () => {
    vi.mocked(tasksRepo.getTodaysTasks)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValue([]);

    render(<HomeView onOpenNote={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load Home. Try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Today's Tasks")).toBeInTheDocument();
    expect(tasksRepo.getTodaysTasks).toHaveBeenCalledTimes(2);
  });

  it("uses the wide 70/30 grid and emits the exact recent note id", async () => {
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([recentNote]);
    const onOpenNote = vi.fn();

    render(<HomeView onOpenNote={onOpenNote} />);

    const grid = await screen.findByTestId("home-grid");
    expect(grid).toHaveClass("grid-cols-1", "desk:grid-cols-10");
    expect(screen.getByTestId("home-primary")).toHaveClass("desk:col-span-7");
    expect(screen.getByTestId("home-secondary")).toHaveClass("desk:col-span-3");

    fireEvent.click(
      screen.getByRole("button", { name: "Open note Project ideas" }),
    );
    expect(onOpenNote).toHaveBeenCalledWith(9);
  });

  it("reloads the Home snapshot after quick task creation", async () => {
    render(<HomeView onOpenNote={vi.fn()} />);

    await screen.findByText("Today's Tasks");
    fireEvent.click(screen.getByRole("button", { name: "Simulate quick task" }));

    await waitFor(() => {
      expect(tasksRepo.getTodaysTasks).toHaveBeenCalledTimes(2);
    });
  });

  it("has no reveal wrappers around intention, quick capture, or tasks", async () => {
    render(<HomeView onOpenNote={vi.fn()} />);

    await screen.findByText("Today's Tasks");

    const intention = screen.getByText("Focus field").closest("[class]");
    expect(intention).not.toHaveClass("reveal");

    const quickTaskButton = screen.getByText("Simulate quick task").closest("[class]");
    expect(quickTaskButton).not.toHaveClass("reveal");

    const taskContainer = screen.getByText("Today's Tasks").closest("[class]");
    expect(taskContainer).not.toHaveClass("reveal");
  });

  it("renders the Home grid without whole-view entrance motion", async () => {
    render(<HomeView onOpenNote={vi.fn()} />);

    const grid = await screen.findByTestId("home-grid");
    expect(grid).not.toHaveClass("animate-fade-in");
    expect(grid.className).not.toMatch(/motion-.*-enter|translate|blur/);
  });

  it("renders in order: header, intention, grid", async () => {
    render(<HomeView onOpenNote={vi.fn()} />);

    await screen.findByTestId("home-grid");

    const container = document.querySelector(".mx-auto");
    const children = container ? Array.from(container.children) : [];
    const tags = children.map((c) => c.tagName.toLowerCase());

    // header at index 0, IntentionLine mock at index 1, grid at index 2
    expect(tags[0]).toBe("header");
    expect(children[1]?.textContent).toContain("Focus field");
    expect(children[2]?.textContent).toContain("Today's Tasks");
  });
});
