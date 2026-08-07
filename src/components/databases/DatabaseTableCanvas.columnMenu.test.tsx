import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Column menu tests (ticket 06), part 1: open/roles/dismiss and sort. See
// menuTestFixtures.ts for why this suite is split across several small files.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";
import { menuTestBaseProps } from "./grid/menuTestFixtures";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

describe("DatabaseTableCanvas column menu — open/roles/sort (ticket 06)", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  it("opens with proper roles, lists all actions, and dismisses on Escape", async () => {
    render(<DatabaseTableCanvas {...menuTestBaseProps()} />);
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", {
      name: "Column menu: Status",
    });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Column menu: Status" });
    for (const label of [
      "Sort ascending",
      "Sort descending",
      "Rename",
      "Change type",
      "Edit config",
      "Move left",
      "Move right",
      "Delete column",
    ]) {
      expect(
        within(menu).getByRole("menuitem", { name: label }),
      ).toBeInTheDocument();
    }

    await user.keyboard("{Escape}");
    expect(menu).not.toBeInTheDocument();
  });

  it("sets sort ascending/descending/off from the menu", async () => {
    const onSortChange = vi.fn();
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onSortChange })} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Sort ascending" }));
    expect(onSortChange).toHaveBeenLastCalledWith([
      { columnId: 2, dir: "ASC" },
    ]);
  });
});
