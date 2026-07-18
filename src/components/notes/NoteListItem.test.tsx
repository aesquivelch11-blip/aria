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
  it("marks the active item with an accent fill and no side-stripe", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={true} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("bg-accent-surface-selected", "pressable");
    expect(button).not.toHaveClass("border-l-accent");
    expect(button?.className).not.toContain("border-l-2");
  });

  it("does not apply the accent fill when inactive", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hello")} isActive={false} onClick={() => {}} />,
    );
    const button = container.querySelector("button");
    expect(button).not.toHaveClass("bg-accent-surface-selected");
  });
});

describe("NoteListItem preview cleanup", () => {
  it("drops ordered-list numbers, horizontal rules, and code fences", () => {
    render(
      <NoteListItem
        note={makeNote("```js\ncode\n```\n\n1. Eggs\n2. Milk\n\n---\ntrailing")}
        isActive={false}
        onClick={() => {}}
      />,
    );
    const preview = screen.getByText(/Eggs/);
    expect(preview.textContent).not.toContain("1.");
    expect(preview.textContent).not.toContain("---");
    expect(preview.textContent).not.toContain("```");
  });
});

describe("NoteListItem title semantics", () => {
  it("does not render the note title as a heading", () => {
    const { container } = render(
      <NoteListItem note={makeNote("hi")} isActive={false} onClick={() => {}} />,
    );
    expect(container.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
  });
});

describe("NoteListItem project tag", () => {
  it("uses the canonical caption size for the project tag", () => {
    const note = { ...makeNote("test"), project_name: "Aria" };
    render(<NoteListItem note={note} isActive={false} onClick={() => {}} projectName="Aria" />);
    const projectTag = screen.getByText("Aria");
    expect(projectTag).toHaveClass("text-xs");
    expect(projectTag.className).not.toContain("text-[11px]");
  });
});
