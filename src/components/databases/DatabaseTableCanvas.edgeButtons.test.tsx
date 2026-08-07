import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Edge "+" affordance tests (ticket 07). Hover-reveal is CSS-only and
// browser-verified per the ticket; these cover the jsdom-testable parts:
// aria-labels, the type picker's contents, and the seam calls.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";
import { menuTestBaseProps } from "./grid/menuTestFixtures";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

describe("DatabaseTableCanvas edge + affordances (ticket 07)", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  it("lists all ten Column types and adds the picked type through the seam", async () => {
    const onAddColumn = vi.fn();
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onAddColumn })} />);
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", { name: "Add column" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await user.click(trigger);
    const menu = screen.getByRole("menu", { name: "Add column" });
    for (const label of [
      "Text",
      "Number",
      "Date",
      "Select",
      "Multi-select",
      "Checkbox",
      "URL",
      "Currency",
      "Rating",
      "Relation",
    ]) {
      expect(
        within(menu).getByRole("menuitem", { name: label }),
      ).toBeInTheDocument();
    }
    await user.click(within(menu).getByRole("menuitem", { name: "Rating" }));
    expect(onAddColumn).toHaveBeenCalledWith("rating");
    expect(screen.queryByRole("menu", { name: "Add column" })).not.toBeInTheDocument();
  });

  it("adds a Row through the seam when the Row + is clicked", async () => {
    const onAddRow = vi.fn().mockResolvedValue(1);
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onAddRow })} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Add row" }));
    expect(onAddRow).toHaveBeenCalledTimes(1);
  });
});
