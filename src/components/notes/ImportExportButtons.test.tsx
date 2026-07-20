import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImportExportButtons } from "./ImportExportButtons";

vi.mock("../../lib/notesPort", () => ({
  exportNotesToFolder: vi.fn(),
  importNotesFromFolder: vi.fn(),
}));

import {
  exportNotesToFolder,
  importNotesFromFolder,
} from "../../lib/notesPort";

describe("ImportExportButtons errors", () => {
  it("shows a readable message (not [object Object]) on export failure", async () => {
    vi.mocked(exportNotesToFolder).mockRejectedValueOnce(
      new Error("disk full"),
    );
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    expect(
      await screen.findByText("Export failed: disk full"),
    ).toBeInTheDocument();
  });

  it("shows a readable message on import failure", async () => {
    vi.mocked(importNotesFromFolder).mockRejectedValueOnce(
      new Error("corrupt file"),
    );
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /import/i }));
    expect(
      await screen.findByText("Import failed: corrupt file"),
    ).toBeInTheDocument();
  });

  it("renders the failed status in danger color", async () => {
    vi.mocked(exportNotesToFolder).mockRejectedValueOnce(
      new Error("disk full"),
    );
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    const status = await screen.findByText(/Export failed/);
    expect(status.className).toContain("text-danger");
  });

  it("shows success count on export", async () => {
    vi.mocked(exportNotesToFolder).mockResolvedValueOnce(3);
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    expect(await screen.findByText("Exported 3 notes.")).toBeInTheDocument();
  });

  it("renders export and import as icon-only controls", () => {
    render(<ImportExportButtons />);
    expect(screen.getByRole("button", { name: "Export" })).toHaveTextContent(
      "",
    );
    expect(screen.getByRole("button", { name: "Import" })).toHaveTextContent(
      "",
    );
  });
});
