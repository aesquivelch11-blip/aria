import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Row menu tests (ticket 06). See menuTestFixtures.ts for why this suite is
// split into small files.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";
import { MENU_TEST_ROWS, menuTestBaseProps } from "./grid/menuTestFixtures";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

describe("DatabaseTableCanvas row menu (ticket 06)", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  it("opens with proper roles and duplicates a Row through the workspace seam", async () => {
    const onDuplicateRow = vi.fn();
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onDuplicateRow })} />);
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", {
      name: "Row menu: Alpha",
    });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await user.click(trigger);
    const menu = screen.getByRole("menu", { name: "Row menu: Alpha" });
    await user.click(
      within(menu).getByRole("menuitem", { name: "Duplicate" }),
    );
    expect(onDuplicateRow).toHaveBeenCalledWith(1);
  });

  it("requests Row deletion through the workspace seam and dismisses on Escape", async () => {
    const onRequestDeleteRow = vi.fn();
    render(
      <DatabaseTableCanvas {...menuTestBaseProps({ onRequestDeleteRow })} />,
    );
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", {
      name: "Row menu: Alpha",
    });
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Delete row" }));
    expect(onRequestDeleteRow).toHaveBeenCalledWith(MENU_TEST_ROWS[0]);

    await user.click(trigger);
    const menu = screen.getByRole("menu", { name: "Row menu: Alpha" });
    await user.keyboard("{Escape}");
    expect(menu).not.toBeInTheDocument();
  });
});
