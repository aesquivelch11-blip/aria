import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Note } from "../../db/types";
import { NoteListItem } from "./NoteListItem";

function makeNote(content: string): Note {
  return {
    id: 1,
    title: "T",
    content_markdown: content,
    project_id: null,
    created_at: "2026-07-14T08:00:00Z",
    updated_at: "2026-07-14T08:00:00Z",
  };
}

describe("NoteListItem preview", () => {
  it("preserves hyphens inside words", () => {
    render(<NoteListItem note={makeNote("note-taking is important")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText(/note-taking is important/)).toBeInTheDocument();
  });

  it("strips markdown emphasis without leaving artifacts", () => {
    render(<NoteListItem note={makeNote("**bold** and *italic* text")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText(/bold and italic text/)).toBeInTheDocument();
  });

  it("shows 'Empty note' for blank content", () => {
    render(<NoteListItem note={makeNote("")} isActive={false} onClick={() => {}} />);
    expect(screen.getByText("Empty note")).toBeInTheDocument();
  });
});

describe("NoteListItem active state", () => {
  it("applies the accent left-border marker when active", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={true} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("border-l-accent", "pressable");
  });

  it("does not apply the accent marker when inactive", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={false} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).not.toHaveClass("border-l-accent");
  });
});
