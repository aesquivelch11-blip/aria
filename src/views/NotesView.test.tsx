import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as notesRepo from "../db/repositories/notes";
import * as projectsRepo from "../db/repositories/projects";
import type { Note, NoteListRow, Project } from "../db/types";
import { NotesView } from "./NotesView";

vi.mock("../db/repositories/notes", () => ({
  getNoteList: vi.fn(),
  getNoteById: vi.fn(),
  createNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
}));
vi.mock("../db/repositories/projects", () => ({
  getAllProjects: vi.fn(),
}));
vi.mock("../db/repositories/meta", () => ({
  getMeta: vi.fn().mockResolvedValue(null),
  setMeta: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../components/notes/ImportExportButtons", () => ({
  ImportExportButtons: () => <div>Import and export</div>,
}));
vi.mock("../components/notes/NoteList", () => ({
  NoteList: ({
    notes,
    onSelect,
    projectNames,
  }: {
    notes: NoteListRow[];
    onSelect: (id: number) => void;
    projectNames: Record<number, string>;
  }) => (
    <div>
      {notes.map((note) => (
        <button key={note.id} type="button" onClick={() => onSelect(note.id)}>
          {note.title}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("../components/notes/NoteEditor", () => ({
  NoteEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="Note content"
      value={content}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const noteListRows: NoteListRow[] = [
  {
    id: 1,
    title: "First",
    project_id: null,
    updated_at: "2026-07-14T08:00:00Z",
    preview: "First body",
  },
  {
    id: 2,
    title: "Second",
    project_id: null,
    updated_at: "2026-07-14T09:00:00Z",
    preview: "Second body",
  },
];

const notes: Note[] = [
  {
    id: 1,
    title: "First",
    content_markdown: "First body",
    project_id: null,
    created_at: "2026-07-14T08:00:00Z",
    updated_at: "2026-07-14T08:00:00Z",
  },
  {
    id: 2,
    title: "Second",
    content_markdown: "Second body",
    project_id: null,
    created_at: "2026-07-14T09:00:00Z",
    updated_at: "2026-07-14T09:00:00Z",
  },
];

describe("NotesView initial note", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([
      {
        id: 9,
        name: "Aria polish",
        description: "",
        goal_id: null,
        created_at: "2026-07-16T00:00:00Z",
      },
    ]);
  });

  it("selects the exact matching note after load and marks it handled", async () => {
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={2}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    expect(await screen.findByDisplayValue("Second")).toBeInTheDocument();
    expect(await screen.findByLabelText("Note content")).toHaveValue(
      "Second body",
    );
    expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
  });

  it("clears a successful no-match request without selecting another note", async () => {
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={999}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    await waitFor(() => {
      expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("Start writing")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Note title")).not.toBeInTheDocument();
  });

  it("retains the pending request on failure and consumes it after retry", async () => {
    vi.mocked(notesRepo.getNoteList)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValue(noteListRows);
    const onInitialNoteHandled = vi.fn();

    render(
      <NotesView
        initialNoteId={2}
        onInitialNoteHandled={onInitialNoteHandled}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load notes. Try again.",
    );
    expect(onInitialNoteHandled).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByDisplayValue("Second")).toBeInTheDocument();
    expect(onInitialNoteHandled).toHaveBeenCalledTimes(1);
  });
});

describe("NotesView autosave flush", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.createNote).mockResolvedValue(3);
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([
      {
        id: 9,
        name: "Aria polish",
        description: "",
        goal_id: null,
        created_at: "2026-07-16T00:00:00Z",
      },
    ]);
  });

  it("flushes pending edits when switching to a different note", async () => {
    render(<NotesView />);

    await screen.findByText("First");
    fireEvent.click(screen.getByText("First"));
    await screen.findByDisplayValue("First");

    const contentInput = await screen.findByLabelText("Note content");
    fireEvent.change(contentInput, { target: { value: "Modified body" } });

    fireEvent.click(screen.getByText("Second"));
    await screen.findByDisplayValue("Second");

    expect(notesRepo.updateNote).toHaveBeenCalledWith(1, {
      title: "First",
      content_markdown: "Modified body",
    });
  });

  it("flushes pending edits before creating a new note", async () => {
    render(<NotesView />);

    await screen.findByText("First");
    fireEvent.click(screen.getByText("First"));
    await screen.findByDisplayValue("First");

    const contentInput = await screen.findByLabelText("Note content");
    fireEvent.change(contentInput, { target: { value: "Modified body" } });

    const newNoteButtons = screen.getAllByRole("button", { name: /new note/i });
    fireEvent.click(newNoteButtons[0]);

    await waitFor(() => {
      expect(notesRepo.updateNote).toHaveBeenCalledWith(1, {
        title: "First",
        content_markdown: "Modified body",
      });
    });
    expect(notesRepo.createNote).toHaveBeenCalled();
  });

  it("flushes pending edits on close", async () => {
    render(<NotesView />);

    await screen.findByText("First");
    fireEvent.click(screen.getByText("First"));
    await screen.findByDisplayValue("First");

    const contentInput = await screen.findByLabelText("Note content");
    fireEvent.change(contentInput, { target: { value: "Modified body" } });

    fireEvent.click(screen.getByLabelText("Close note"));

    await waitFor(() => {
      expect(notesRepo.updateNote).toHaveBeenCalledWith(1, {
        title: "First",
        content_markdown: "Modified body",
      });
    });
  });

  it("opens both notes when rerendered with different initialNoteId", async () => {
    const { rerender } = render(<NotesView initialNoteId={1} />);

    expect(await screen.findByDisplayValue("First")).toBeInTheDocument();

    rerender(<NotesView initialNoteId={2} />);

    expect(await screen.findByDisplayValue("Second")).toBeInTheDocument();
  });
});

describe("NotesView discovery and project links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue([
      { ...noteListRows[0], project_id: 9 },
      noteListRows[1],
    ]);
    vi.mocked(notesRepo.getNoteById).mockImplementation(async (id: number) => {
      const found = [notes[0], notes[1]].find((n) => n.id === id) ?? null;
      return found as Note | null;
    });
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([
      {
        id: 9,
        name: "Aria polish",
        description: "",
        goal_id: null,
        created_at: "2026-07-16T00:00:00Z",
      },
    ]);
  });

  it("filters notes by title or body", async () => {
    render(<NotesView />);
    await screen.findByText("First");

    fireEvent.change(screen.getByRole("searchbox", { name: "Search notes" }), {
      target: { value: "second body" },
    });

    expect(screen.queryByText("First")).not.toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("filters notes by project", async () => {
    render(<NotesView />);
    await screen.findByText("First");

    fireEvent.change(screen.getByLabelText("Filter notes by project"), {
      target: { value: "9" },
    });

    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });

  it("links the active note to one project after flushing pending edits", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("Second"));
    fireEvent.change(await screen.findByLabelText("Project"), {
      target: { value: "9" },
    });

    await waitFor(() => {
      expect(notesRepo.updateNote).toHaveBeenCalledWith(2, { project_id: 9 });
    });
  });
});

describe("NotesView deletion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
  });

  it("deletes only after confirmation and clears the active editor", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete note" }));

    expect(notesRepo.deleteNote).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete note permanently" }),
    );

    await waitFor(() => expect(notesRepo.deleteNote).toHaveBeenCalledWith(1));
    expect(screen.getByText("Start writing")).toBeInTheDocument();
  });

  it("does not save a pending draft after deleting its note", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.change(await screen.findByLabelText("Note content"), {
      target: { value: "Draft that will be deleted" },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Delete note" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Delete note permanently" }),
    );

    await waitFor(() => expect(notesRepo.deleteNote).toHaveBeenCalledWith(1));
    expect(notesRepo.updateNote).not.toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        content_markdown: "Draft that will be deleted",
      }),
    );
  });

  it("keeps the note visible and reports a failed delete", async () => {
    vi.mocked(notesRepo.deleteNote).mockRejectedValueOnce(new Error("locked"));
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete note" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Delete note permanently" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the note. Nothing was changed.",
    );
    expect(screen.getByDisplayValue("First")).toBeInTheDocument();
  });
});

describe("NotesView editor motion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("animates only the newly selected editor panel", async () => {
    render(<NotesView />);

    fireEvent.click(await screen.findByText("Second"));
    await screen.findByDisplayValue("Second");

    const editorRegion = screen.getByRole("region", { name: "Note editor" });
    const activePanel = editorRegion.querySelector('[data-note-id="2"]');
    expect(activePanel).toHaveClass("motion-note-editor-enter");
    expect(editorRegion).not.toHaveClass(
      "animate-fade-in",
      "motion-note-editor-enter",
    );
    expect(
      screen.getByRole("complementary", { name: "Notes list" }),
    ).not.toHaveClass("animate-fade-in", "motion-note-editor-enter");
  });
});

describe("NotesView save error retry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.updateNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("retries the exact failed edit and changes status to Saved", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(notesRepo.updateNote)
      .mockRejectedValueOnce(new Error("write failed"))
      .mockResolvedValueOnce(undefined);
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.change(await screen.findByLabelText("Note content"), {
      target: { value: "Retry this body" },
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    const retry = await screen.findByRole("button", {
      name: "Save failed — retry",
    });
    fireEvent.click(retry);

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(notesRepo.updateNote).toHaveBeenNthCalledWith(2, 1, {
      title: "First",
      content_markdown: "Retry this body",
    });
  });
});

describe("NotesView loading state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Never resolves during the test window -> stays loading
    vi.mocked(notesRepo.getNoteList).mockReturnValue(
      new Promise(() => {}) as unknown as Promise<NoteListRow[]>,
    );
    vi.mocked(projectsRepo.getAllProjects).mockReturnValue(
      new Promise(() => {}) as unknown as Promise<Project[]>,
    );
  });

  it("shows a loading skeleton and does not claim 'No notes yet' while fetching", async () => {
    const { container } = render(<NotesView />);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(
      screen.queryByText("No notes yet. Create one to get started."),
    ).not.toBeInTheDocument();
  });
});

describe("NotesView new-note busy guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.createNote).mockResolvedValue(3);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("creates exactly one note on rapid double-click of New note", async () => {
    render(<NotesView />);
    await screen.findByText("First");
    const newNoteButtons = screen.getAllByRole("button", { name: /new note/i });
    fireEvent.click(newNoteButtons[0]);
    fireEvent.click(newNoteButtons[0]);
    await waitFor(() => {
      expect(notesRepo.createNote).toHaveBeenCalledTimes(1);
    });
  });
});

describe("NotesView split layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("keeps the notes list as a flex column when a note is open", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    const list = screen.getByRole("complementary", { name: "Notes list" });
    expect(list.className).toContain("desk:flex-col");
  });
});

describe("NotesView save status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(notesRepo.updateNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("keeps a single persistent polite live region while a note is open", async () => {
    const { container } = render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });

  it("does not show a stale saving/saved indicator on a freshly opened note", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    fireEvent.change(await screen.findByLabelText("Note content"), {
      target: { value: "edited body" },
    });
    fireEvent.click(screen.getByText("Second"));
    await screen.findByDisplayValue("Second");
    expect(screen.queryByText("Saving…")).not.toBeInTheDocument();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});

describe("NotesView list header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("scales the panel heading to the section-title size", async () => {
    render(<NotesView />);
    await screen.findByText("First");
    const heading = screen.getByRole("heading", { name: "Notes" });
    expect(heading).toHaveClass("text-lg");
    expect(heading.className).not.toContain("text-xl");
  });
});

describe("NotesView rail width", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue(noteListRows);
    vi.mocked(notesRepo.getNoteById).mockImplementation(
      async (id: number) => notes.find((n) => n.id === id) ?? null,
    );
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("uses the standard rail token for the notes list column", async () => {
    const { container } = render(<NotesView />);
    await screen.findByText("First");
    const grid = container.querySelector(".mx-auto.grid");
    expect(grid).toHaveClass(
      "desk:grid-cols-[var(--layout-rail-standard)_minmax(0,1fr)]",
    );
  });
});

describe("NotesView deferred content load", () => {
  const meetingNote: Note = {
    id: 9,
    title: "Meeting notes",
    content_markdown: "Discussed roadmap",
    project_id: null,
    created_at: "2026-07-14T08:00:00Z",
    updated_at: "2026-07-14T08:00:00Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getNoteList).mockResolvedValue([
      {
        id: 9,
        title: "Meeting notes",
        project_id: null,
        updated_at: "2026-07-14T08:00:00Z",
        preview: "Discussed roadmap",
      },
    ]);
    vi.mocked(notesRepo.getNoteById).mockImplementation(async (id: number) =>
      id === 9 ? meetingNote : null,
    );
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("loads full content only after selecting a summary", async () => {
    render(<NotesView />);
    await screen.findByText("Meeting notes");
    fireEvent.click(screen.getByRole("button", { name: /meeting/i }));
    await screen.findByDisplayValue("Meeting notes");
    expect(notesRepo.getNoteById).toHaveBeenCalledWith(9);
  });
});
