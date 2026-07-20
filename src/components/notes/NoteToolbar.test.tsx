import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoteToolbar } from "./NoteToolbar";

function createEditor() {
  const run = vi.fn(() => true);
  const chain = {
    focus: vi.fn(() => chain),
    toggleHeading: vi.fn(() => chain),
    toggleBold: vi.fn(() => chain),
    toggleItalic: vi.fn(() => chain),
    toggleStrike: vi.fn(() => chain),
    toggleBulletList: vi.fn(() => chain),
    toggleOrderedList: vi.fn(() => chain),
    toggleTaskList: vi.fn(() => chain),
    toggleBlockquote: vi.fn(() => chain),
    toggleCode: vi.fn(() => chain),
    toggleCodeBlock: vi.fn(() => chain),
    setHorizontalRule: vi.fn(() => chain),
    undo: vi.fn(() => chain),
    redo: vi.fn(() => chain),
    run,
  };
  return {
    chain: vi.fn(() => chain),
    can: vi.fn(() => ({ chain: () => chain })),
    isActive: vi.fn(() => false),
    commands: { focus: vi.fn() },
    chainMock: chain,
  };
}

describe("NoteToolbar", () => {
  it("renders every approved formatting command with an accessible name", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);

    for (const name of [
      "Heading 1",
      "Heading 2",
      "Heading 3",
      "Bold",
      "Italic",
      "Strikethrough",
      "Bullet list",
      "Numbered list",
      "Task list",
      "Quote",
      "Inline code",
      "Code block",
      "Horizontal rule",
      "Edit link",
      "Undo",
      "Redo",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("runs the bold command and delegates link editing", () => {
    const editor = createEditor();
    const onEditLink = vi.fn();
    render(<NoteToolbar editor={editor as never} onEditLink={onEditLink} />);

    fireEvent.mouseDown(screen.getByRole("button", { name: "Bold" }));
    expect(editor.chainMock.toggleBold).toHaveBeenCalled();
    expect(editor.chainMock.run).toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole("button", { name: "Edit link" }));
    expect(onEditLink).toHaveBeenCalledTimes(1);
  });
});

describe("NoteToolbar label-in-name", () => {
  it("keeps accessible names containing visible text", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    const numbered = screen.getByRole("button", { name: "Numbered list" });
    expect(numbered).toHaveTextContent("1. List");
  });
});

describe("NoteToolbar keyboard access", () => {
  it("exposes a single tab stop via roving tabindex", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    const tabbable = screen
      .getAllByRole("button")
      .filter((button) => button.getAttribute("tabindex") !== "-1");
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]).toHaveAccessibleName("Heading 1");
  });

  it("activates a command when Enter is pressed on a button", () => {
    const editor = createEditor();
    render(<NoteToolbar editor={editor as never} onEditLink={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Bold" }), {
      key: "Enter",
    });
    expect(editor.chainMock.toggleBold).toHaveBeenCalled();
  });
});
