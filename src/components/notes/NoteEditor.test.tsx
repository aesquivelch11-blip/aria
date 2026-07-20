import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoteEditor } from "./NoteEditor";

describe("NoteEditor extension configuration", () => {
  afterEach(() => vi.restoreAllMocks());

  it("registers the link extension exactly once (no duplicate-extension warning)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<NoteEditor content="hello" onChange={() => {}} />);
    await screen.findByLabelText("Note content");
    const sawDuplicate = warn.mock.calls
      .map((args) => args.join(" "))
      .some((message) => message.includes("Duplicate extension names"));
    expect(sawDuplicate).toBe(false);
  });
});

describe("NoteEditor link editor", () => {
  it("opens a link editor whose Set button is disabled until a url is entered", async () => {
    render(<NoteEditor content="hello" onChange={() => {}} />);
    await screen.findByLabelText("Note content");
    fireEvent.mouseDown(screen.getByRole("button", { name: "Edit link" }));
    const input = await screen.findByLabelText("Link URL");
    expect(input).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
    fireEvent.change(input, { target: { value: "https://example.com" } });
    expect(screen.getByRole("button", { name: "Set" })).toBeEnabled();
  });

  it("does not apply an unsafe toolbar link", async () => {
    render(<NoteEditor content="hello" onChange={() => {}} />);
    await screen.findByLabelText("Note content");
    fireEvent.mouseDown(screen.getByRole("button", { name: "Edit link" }));
    fireEvent.change(screen.getByLabelText("Link URL"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(document.querySelector('[href^="javascript:"]')).toBeNull();
  });
});
