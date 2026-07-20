import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoteListItem } from "./NoteListItem";

const defaultProps = {
  id: 1,
  title: "T",
  preview: "",
  updatedAt: "2026-07-14T08:00:00Z",
  isActive: false,
  onSelect: vi.fn(),
};

describe("NoteListItem preview", () => {
  it("preserves hyphens inside words", () => {
    render(
      <NoteListItem {...defaultProps} preview="note-taking is important" />,
    );
    expect(screen.getByText(/note-taking is important/)).toBeInTheDocument();
  });

  it("strips markdown emphasis without leaving artifacts", () => {
    render(
      <NoteListItem {...defaultProps} preview="**bold** and *italic* text" />,
    );
    expect(screen.getByText(/bold and italic text/)).toBeInTheDocument();
  });

  it("shows 'Empty note' for blank content", () => {
    render(<NoteListItem {...defaultProps} preview="" />);
    expect(screen.getByText("Empty note")).toBeInTheDocument();
  });
});

describe("NoteListItem active state", () => {
  it("marks the active item with an accent fill and no side-stripe", () => {
    const { container } = render(
      <NoteListItem {...defaultProps} preview="hello" isActive={true} />,
    );
    const button = container.querySelector("button");
    expect(button).toHaveClass("bg-accent-surface-selected", "pressable");
    expect(button).not.toHaveClass("border-l-accent");
    expect(button?.className).not.toContain("border-l-2");
  });

  it("does not apply the accent fill when inactive", () => {
    const { container } = render(
      <NoteListItem {...defaultProps} preview="hello" isActive={false} />,
    );
    const button = container.querySelector("button");
    expect(button).not.toHaveClass("bg-accent-surface-selected");
  });
});

describe("NoteListItem preview cleanup", () => {
  it("drops ordered-list numbers, horizontal rules, and code fences", () => {
    render(
      <NoteListItem
        {...defaultProps}
        preview={"```js\ncode\n```\n\n1. Eggs\n2. Milk\n\n---\ntrailing"}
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
      <NoteListItem {...defaultProps} preview="hi" />,
    );
    expect(container.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull();
  });
});

describe("NoteListItem project tag", () => {
  it("uses the canonical caption size for the project tag", () => {
    render(
      <NoteListItem {...defaultProps} preview="test" projectName="Aria" />,
    );
    const projectTag = screen.getByText("Aria");
    expect(projectTag).toHaveClass("text-xs");
    expect(projectTag.className).not.toContain("text-[11px]");
  });
});

describe("NoteListItem memo and primitive props", () => {
  it("receives primitive isActive and projectName props with a stable onSelect callback", () => {
    const stableOnSelect = vi.fn();
    const { container } = render(
      <NoteListItem
        id={5}
        title="Test"
        preview="Content"
        updatedAt="2026-07-14T08:00:00Z"
        isActive={true}
        onSelect={stableOnSelect}
        projectName="Project"
      />,
    );
    expect(container.querySelector("button")).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(screen.getByText("Project")).toBeInTheDocument();
  });
});
