import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RelationPicker } from "./RelationPicker";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

const { search, getSearchResultsForRefs } = vi.mocked(
  await import("../../db/repositories/search"),
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("RelationPicker", () => {
  it("searches only after user enters a query and filters by target types", async () => {
    const user = userEvent.setup();
    search.mockResolvedValue([
      { entity_type: "note", entity_id: 12, title: "Reading notes", snippet: "" },
      { entity_type: "habit", entity_id: 8, title: "Meditate", snippet: "" },
    ]);
    const onSubmit = vi.fn();
    render(
      <RelationPicker
        value="[]"
        targets={["note"]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "reading",
    );
    await waitFor(() => expect(search).toHaveBeenCalledWith("reading"));
    expect(
      await screen.findByRole("button", { name: "Reading notes" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Meditate" }),
    ).not.toBeInTheDocument();
  });

  it("adds and removes relation references", async () => {
    const user = userEvent.setup();
    search.mockResolvedValue([
      { entity_type: "task", entity_id: 7, title: "Run", snippet: "" },
    ]);
    const onSubmit = vi.fn();
    render(
      <RelationPicker
        value="[]"
        targets={["task"]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "run",
    );
    await user.click(await screen.findByRole("button", { name: "Run" }));
    expect(onSubmit).toHaveBeenLastCalledWith(
      '[{"entity_type":"task","entity_id":7}]',
    );
    // Find and click remove
    const removeBtn = screen.getByRole("button", { name: "Remove Run" });
    await user.click(removeBtn);
    expect(onSubmit).toHaveBeenLastCalledWith("[]");
  });

  it("resolves existing references when the picker opens", async () => {
    getSearchResultsForRefs.mockResolvedValue([
      { entity_type: "note", entity_id: 12, title: "Reading notes", snippet: "" },
    ]);
    render(
      <RelationPicker
        value='[{"entity_type":"note","entity_id":12}]'
        targets={["note"]}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(await screen.findByText("Reading notes")).toBeVisible();
    expect(getSearchResultsForRefs).toHaveBeenCalledWith([
      { entity_type: "note", entity_id: 12 },
    ]);
  });

  it("selects a result with ArrowDown and Enter", async () => {
    const user = userEvent.setup();
    search.mockResolvedValue([
      { entity_type: "task", entity_id: 7, title: "Run", snippet: "" },
      { entity_type: "note", entity_id: 8, title: "Notes", snippet: "" },
    ]);
    const onSubmit = vi.fn();
    render(
      <RelationPicker
        value="[]"
        targets={["task", "note"]}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    await user.type(
      screen.getByRole("searchbox", { name: "Search linked items" }),
      "r",
    );
    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(2);
    await user.keyboard("{ArrowDown}");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenLastCalledWith(
      '[{"entity_type":"task","entity_id":7}]',
    );
  });
});
