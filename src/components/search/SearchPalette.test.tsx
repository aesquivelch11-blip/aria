import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type SearchResult, search } from "../../db/repositories/search";
import { SearchPalette } from "./SearchPalette";

vi.mock("../../db/repositories/search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../db/repositories/search")>()),
  search: vi.fn(),
}));

const searchMock = vi.mocked(search);
const results: SearchResult[] = [
  {
    entity_type: "task",
    entity_id: 1,
    title: "Buy milk",
    snippet: "Buy \u0001milk\u0002 today",
  },
  {
    entity_type: "note",
    entity_id: 2,
    title: "Milk alternatives",
    snippet: "Oat and almond",
  },
];

describe("SearchPalette", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("names the modal, focuses on open, closes on Escape, and restores focus", async () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Open search";
    document.body.append(trigger);
    trigger.focus();

    const onClose = vi.fn();
    const { rerender } = render(
      <SearchPalette open onClose={onClose} onNavigate={vi.fn()} />,
    );

    const dialog = screen.getByRole("dialog", { name: "Search Aria" });
    const input = screen.getByRole("combobox", { name: "Search everything" });

    expect(dialog).toHaveClass("shadow-lift");
    expect(dialog).not.toHaveClass("shadow-xl");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(input).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Close search" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    rerender(
      <SearchPalette open={false} onClose={onClose} onNavigate={vi.fn()} />,
    );
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it("traps forward and backward focus inside the dialog", () => {
    render(<SearchPalette open onClose={vi.fn()} onNavigate={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Search Aria" });
    const input = screen.getByRole("combobox", { name: "Search everything" });
    const closeButton = screen.getByRole("button", { name: "Close search" });

    closeButton.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(input).toHaveFocus();

    input.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(closeButton).toHaveFocus();
  });

  it("discards stale search results when a newer query starts before the first resolves", async () => {
    let resolveFirst!: (v: SearchResult[]) => void;
    const firstPromise = new Promise<SearchResult[]>((resolve) => {
      resolveFirst = resolve;
    });

    searchMock
      .mockImplementationOnce(() => firstPromise)
      .mockResolvedValueOnce([
        { entity_type: "task", entity_id: 2, title: "Latest", snippet: "" },
      ]);

    render(<SearchPalette open onClose={vi.fn()} onNavigate={vi.fn()} />);
    const input = screen.getByRole("combobox", { name: "Search everything" });

    fireEvent.change(input, { target: { value: "first" } });
    await new Promise((r) => setTimeout(r, 250));

    fireEvent.change(input, { target: { value: "latest" } });
    await new Promise((r) => setTimeout(r, 250));

    resolveFirst?.([
      { entity_type: "task", entity_id: 1, title: "Stale", snippet: "" },
    ]);

    await waitFor(() => {
      expect(screen.getByText("Latest")).toBeInTheDocument();
    });
    expect(screen.queryByText("Stale")).not.toBeInTheDocument();
  });

  it("exposes listbox selection and activates the keyboard-selected option", async () => {
    searchMock.mockResolvedValue(results);
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    render(<SearchPalette open onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole("combobox", { name: "Search everything" });
    fireEvent.change(input, { target: { value: "milk" } });

    await waitFor(() => expect(searchMock).toHaveBeenCalledWith("milk"));

    const listbox = screen.getByRole("listbox", { name: "Search results" });
    const options = screen.getAllByRole("option");
    expect(listbox).toBeInTheDocument();
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[1].id);

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith(results[1]);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("renders and navigates a database result", async () => {
    const databaseResult: SearchResult = {
      entity_type: "database",
      entity_id: 7,
      title: "Books",
      snippet: "",
    };
    searchMock.mockResolvedValue([databaseResult]);
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<SearchPalette open onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole("combobox", { name: "Search everything" });
    fireEvent.change(input, { target: { value: "books" } });

    await waitFor(() => expect(searchMock).toHaveBeenCalledWith("books"));
    const option = await screen.findByText("Books");
    expect(option).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onNavigate).toHaveBeenCalledWith(databaseResult);
  });
});
