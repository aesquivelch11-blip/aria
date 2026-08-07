import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
// Column menu tests (ticket 06), part 2: rename and the change-type/edit-
// config seam. See menuTestFixtures.ts for why this suite is split.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseTableCanvas } from "./DatabaseTableCanvas";
import { installAgGridTestStubs } from "./grid/testUtils";
import { MENU_TEST_COLUMNS, menuTestBaseProps } from "./grid/menuTestFixtures";

vi.mock("../../db/repositories/search", () => ({
  search: vi.fn(),
  getSearchResultsForRefs: vi.fn(),
}));

describe("DatabaseTableCanvas column menu — rename/type/config (ticket 06)", () => {
  beforeEach(() => {
    installAgGridTestStubs();
    document.documentElement.removeAttribute("data-theme");
  });

  it("renames a Column inline and commits on Enter", async () => {
    const onRenameColumn = vi.fn();
    render(
      <DatabaseTableCanvas {...menuTestBaseProps({ onRenameColumn })} />,
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Notes" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", {
      name: "Rename column: Notes",
    });
    await user.clear(input);
    await user.type(input, "Summary{Enter}");
    expect(onRenameColumn).toHaveBeenCalledWith(
      MENU_TEST_COLUMNS[0],
      "Summary",
    );
  });

  it("opens change type and edit config through the workspace seam", async () => {
    const onChangeType = vi.fn();
    const onEditColumnConfig = vi.fn();
    render(
      <DatabaseTableCanvas
        {...menuTestBaseProps({ onChangeType, onEditColumnConfig })}
      />,
    );
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Change type" }));
    expect(onChangeType).toHaveBeenCalledWith(MENU_TEST_COLUMNS[1]);

    await user.click(
      await screen.findByRole("button", { name: "Column menu: Status" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Edit config" }));
    expect(onEditColumnConfig).toHaveBeenCalledWith(MENU_TEST_COLUMNS[1]);
  });
});
