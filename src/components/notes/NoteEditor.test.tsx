import { render, screen } from "@testing-library/react";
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
