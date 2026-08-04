import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as repo from "../db/repositories/databases";
import { DatabasesView } from "./DatabasesView";

vi.mock("../db/repositories/databases", () => ({
  getAllDatabases: vi.fn(),
  createDatabase: vi.fn(),
  updateDatabase: vi.fn(),
  deleteDatabase: vi.fn(),
  duplicateDatabase: vi.fn(),
  getDatabaseIdForRow: vi.fn(),
}));

vi.mock("../components/databases/DatabaseWorkspace", () => ({
  DatabaseWorkspace: ({
    databaseId,
    initialRowId,
    onBack,
  }: {
    databaseId: number;
    initialRowId: number | null;
    onBack: () => void;
  }) => (
    <div data-testid="database-workspace">
      Workspace {databaseId} initial row {initialRowId ?? "none"}
      <button type="button" onClick={onBack}>
        Back to databases
      </button>
    </div>
  ),
}));

const db = {
  id: 1,
  name: "Books",
  icon: "Book",
  sort_order: 0,
  created_at: "2026-07-30T00:00:00Z",
  updated_at: "2026-07-30T00:00:00Z",
  row_count: 1,
  column_count: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.getAllDatabases).mockResolvedValue([db]);
});

describe("DatabasesView", () => {
  const openCard = (user: ReturnType<typeof userEvent.setup>) => async () => {
    const card = await screen.findByRole("button", { name: /^Books 1 record/ });
    await user.click(card);
  };

  it("opens the selected database with the workspace component", async () => {
    const user = userEvent.setup();
    render(<DatabasesView />);

    await openCard(user)();

    expect(await screen.findByTestId("database-workspace")).toHaveTextContent(
      "Workspace 1",
    );
  });

  it("returns to the database list when the workspace goes back", async () => {
    const user = userEvent.setup();
    render(<DatabasesView />);

    await openCard(user)();
    expect(await screen.findByTestId("database-workspace")).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Back to databases" }),
    );

    expect(
      screen.queryByTestId("database-workspace"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Databases" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Books 1 record/ })).toBeVisible();
  });

  it("resolves initialRowId to database and passes to workspace", async () => {
    vi.mocked(repo.getDatabaseIdForRow).mockResolvedValue(3);
    const onInitialRowHandled = vi.fn();
    render(
      <DatabasesView
        initialRowId={8}
        onInitialRowHandled={onInitialRowHandled}
      />,
    );
    const workspace = await screen.findByTestId("database-workspace");
    await waitFor(() => expect(workspace).toHaveTextContent("Workspace 3"));
    expect(workspace).toHaveTextContent("initial row 8");
    await waitFor(() => expect(onInitialRowHandled).toHaveBeenCalledTimes(1));
  });

  it("reports an error and clears the pending row when it no longer exists", async () => {
    vi.mocked(repo.getDatabaseIdForRow).mockResolvedValue(null);
    const onInitialRowHandled = vi.fn();
    render(
      <DatabasesView
        initialRowId={99}
        onInitialRowHandled={onInitialRowHandled}
      />,
    );
    expect(await screen.findByRole("alert")).toBeVisible();
    await waitFor(() => expect(onInitialRowHandled).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByTestId("database-workspace"),
    ).not.toBeInTheDocument();
  });

  it("renders one create action rather than a duplicate create card", async () => {
    render(<DatabasesView />);
    expect(
      await screen.findByRole("button", { name: /^Books 1 record/ }),
    ).toHaveClass("w-full");
    expect(screen.getAllByRole("button", { name: "New database" })).toHaveLength(1);
  });

  it("reports and closes the database action menu", async () => {
    const user = userEvent.setup();
    render(<DatabasesView />);
    const trigger = await screen.findByRole("button", {
      name: "Actions for Books",
    });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
