import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Column menu tests (ticket 06), part 3: move left/right and delete. See
// menuTestFixtures.ts for why this suite is split.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";
import { MENU_TEST_COLUMNS, menuTestBaseProps } from "./grid/menuTestFixtures";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

describe("DatabaseTableCanvas column menu — move/delete (ticket 06)", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  it("disables Move left on the first Column, disables Move right on the last, and moves via the seam", async () => {
    const onMoveColumn = vi.fn();
    render(<DatabaseTableCanvas {...menuTestBaseProps({ onMoveColumn })} />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Notes" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Move left" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: "Move right" }));
    expect(onMoveColumn).toHaveBeenCalledWith(MENU_TEST_COLUMNS[0], "right");
    await user.keyboard("{Escape}");

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Related" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Move right" }),
    ).toBeDisabled();
  });

  it("requests Column deletion through the workspace seam", async () => {
    const onRequestDeleteColumn = vi.fn();
    render(
      <DatabaseTableCanvas {...menuTestBaseProps({ onRequestDeleteColumn })} />,
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Delete column" }));
    expect(onRequestDeleteColumn).toHaveBeenCalledWith(MENU_TEST_COLUMNS[1]);
  });
});
