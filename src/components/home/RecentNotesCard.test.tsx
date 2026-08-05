import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as metaRepo from "../../db/repositories/meta";
import * as notesRepo from "../../db/repositories/notes";
import type { Note } from "../../db/types";
import { RecentNotesCard } from "./RecentNotesCard";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const recentNotesSource = readFileSync(
  resolve(process.cwd(), "src/components/home/RecentNotesCard.tsx"),
  "utf8",
);

vi.mock("../../db/repositories/meta", () => ({ getMeta: vi.fn() }));
vi.mock("../../db/repositories/notes", () => ({ getRecentNotes: vi.fn() }));

const note: Note = {
  id: 9,
  title: "Project ideas",
  content_markdown: "A useful note about the next release and its constraints.",
  project_id: null,
  created_at: "2026-07-14T09:00:00Z",
  updated_at: "2026-07-16T10:00:00Z",
};

describe("RecentNotesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([note]);
  });

  it("reserves a status region while notes load", () => {
    vi.mocked(metaRepo.getMeta).mockReturnValue(new Promise(() => {}));
    render(<RecentNotesCard onOpenNote={vi.fn()} onOpenNotes={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveAccessibleName(
      "Loading recent notes",
    );
  });

  it("honors the hidden preference without loading notes", async () => {
    vi.mocked(metaRepo.getMeta).mockResolvedValue("false");
    const { container } = render(
      <RecentNotesCard onOpenNote={vi.fn()} onOpenNotes={vi.fn()} />,
    );
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(notesRepo.getRecentNotes).not.toHaveBeenCalled();
  });

  it("opens the exact note and shows updated-date context", async () => {
    const onOpenNote = vi.fn();
    render(
      <RecentNotesCard onOpenNote={onOpenNote} onOpenNotes={vi.fn()} />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Open note Project ideas" }),
    );
    expect(onOpenNote).toHaveBeenCalledWith(9);
    expect(
      screen.getByText(
        `Updated ${new Date(note.updated_at).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}`,
      ),
    ).toBeInTheDocument();
  });

  it("shows a recoverable error and retries", async () => {
    vi.mocked(notesRepo.getRecentNotes)
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce([note]);

    render(<RecentNotesCard onOpenNote={vi.fn()} onOpenNotes={vi.fn()} />);
    await screen.findByRole("button", { name: "Retry notes" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load recent notes.",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Retry notes" }),
    );
    expect(await screen.findByText("Project ideas")).toBeInTheDocument();
    expect(notesRepo.getRecentNotes).toHaveBeenCalledTimes(2);
  });

  it("offers the Notes workspace when the visible list is empty", async () => {
    const onOpenNotes = vi.fn();
    vi.mocked(metaRepo.getMeta).mockResolvedValue("true");
    vi.mocked(notesRepo.getRecentNotes).mockResolvedValue([]);

    render(<RecentNotesCard onOpenNote={vi.fn()} onOpenNotes={onOpenNotes} />);

    fireEvent.click(await screen.findByRole("button", { name: "Open Notes" }));
    expect(onOpenNotes).toHaveBeenCalledOnce();
  });

  it("formats note update dates with the runtime locale", () => {
    expect(recentNotesSource).not.toContain('toLocaleDateString("en-US"');
    expect(recentNotesSource).toContain("toLocaleDateString(undefined");
  });
});
