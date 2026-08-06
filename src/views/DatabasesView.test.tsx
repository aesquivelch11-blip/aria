import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as repo from "../db/repositories/databases";
import { DatabasesView } from "./DatabasesView";

vi.mock("../db/repositories/databases", () => ({
  getAllDatabases: vi.fn(),
  createDatabase: vi.fn(),
  updateDatabase: vi.fn(),
  deleteDatabase: vi.fn(),
  duplicateDatabase: vi.fn(),
  reorderDatabases: vi.fn(),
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

const db2 = {
  id: 2,
  name: "Journal",
  icon: "Book",
  sort_order: 1,
  created_at: "2026-07-30T00:00:00Z",
  updated_at: "2026-07-30T00:00:00Z",
  row_count: 2,
  column_count: 2,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.getAllDatabases).mockResolvedValue([db]);
  vi.mocked(repo.reorderDatabases).mockResolvedValue(undefined);
});

describe("DatabasesView", () => {
  const openCard = (user: ReturnType<typeof userEvent.setup>) => async () => {
    const card = await screen.findByRole("button", { name: /^Books 1 row/ });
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
    expect(screen.getByRole("button", { name: /^Books 1 row/ })).toBeVisible();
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
      await screen.findByRole("button", { name: /^Books 1 row/ }),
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

  it("reorders database cards by dragging and persists the new order", async () => {
    vi.mocked(repo.getAllDatabases).mockResolvedValue([db, db2]);
    render(<DatabasesView />);

    const books = await screen.findByRole("button", { name: /^Books 1 row/ });

    // jsdom does not implement PointerEvent, and dnd-kit's PointerSensor
    // rejects activators whose isPrimary is missing; polyfill just enough
    // of the spec for pointer drags to work.
    class PointerEventPolyfill extends MouseEvent {
      readonly isPrimary: boolean;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.isPrimary = init.isPrimary ?? true;
      }
    }
    (
      globalThis as unknown as {
        PointerEvent?: typeof PointerEvent;
      }
    ).PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;

    // dnd-kit measures sortable nodes with getBoundingClientRect, which is
    // all zeros in jsdom; give the two cards stacked rects so collision
    // detection can tell them apart (Books on top, Journal below).
    const originalRect = Element.prototype.getBoundingClientRect;
    const rectFor = (el: Element): DOMRect => {
      const testId = el.getAttribute("data-testid") ?? "";
      const match = /^sortable-database-(\d+)$/.exec(testId);
      if (match) {
        const index = Number(match[1]) === db.id ? 0 : 1;
        const top = index * 160;
        return {
          x: 0, y: top, top, left: 0, right: 600,
          bottom: top + 140, width: 600, height: 140,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return originalRect.call(el);
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return rectFor(this);
      },
    );

    // Drag "Books" (top card, center y≈70) down onto "Journal" (center y≈230).
    fireEvent.pointerDown(books, { clientX: 300, clientY: 80, button: 0, buttons: 1 });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 220 });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 240 });
    fireEvent.pointerUp(document, { clientX: 300, clientY: 240 });

    await waitFor(() =>
      expect(repo.reorderDatabases).toHaveBeenCalledWith([2, 1]),
    );
    // The list reloads after persisting the new order.
    await waitFor(() => expect(repo.getAllDatabases).toHaveBeenCalledTimes(2));
  });

  it("uses rows · columns terminology with correct plurals", async () => {
    vi.mocked(repo.getAllDatabases).mockResolvedValue([
      db,
      { ...db, id: 2, name: "Journal", row_count: 3, column_count: 4 },
    ]);
    render(<DatabasesView />);
    expect(await screen.findByRole("button", { name: /^Books 1 row/ })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Journal 3 rows/ })).toBeVisible();
    expect(screen.getByText(/1 row · 1 column/)).toBeVisible();
    expect(screen.getByText(/3 rows · 4 columns/)).toBeVisible();
  });
});
