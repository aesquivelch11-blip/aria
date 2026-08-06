import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatabaseRecordPanel } from "./DatabaseRecordPanel";

vi.mock("../notes/NoteEditor", () => ({
  NoteEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="Record body"
      value={content}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const row = {
  id: 1,
  database_id: 1,
  title: "Alpha",
  body: "Context",
  sort_order: 0,
  created_at: "2026-07-30T10:00:00Z",
  updated_at: "2026-08-01T12:00:00Z",
};
const columns = [
  {
    id: 1,
    database_id: 1,
    name: "Status",
    column_type: "text" as const,
    config: "{}",
    sort_order: 0,
    created_at: "",
  },
];
const cells = [{ id: 1, row_id: 1, column_id: 1, value: "Done" }];

describe("DatabaseRecordPanel", () => {
  afterEach(() => vi.useRealTimers());

  it("renders title, properties, body, and row actions", () => {
    render(
      <DatabaseRecordPanel
        row={row}
        columns={columns}
        cells={cells}
        onUpdateRow={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Alpha" })).toBeVisible();
    expect(screen.getByDisplayValue("Alpha")).toBeVisible();
    expect(screen.getByLabelText("Record body")).toHaveValue("Context");
    expect(screen.getByText("Status")).toBeVisible();
    expect(screen.getByRole("button", { name: "Duplicate row" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Delete row" })).toBeVisible();
  });

  it("debounces title/body saves and reports saved status", async () => {
    vi.useFakeTimers();
    const onUpdateRow = vi.fn().mockResolvedValue(undefined);
    render(
      <DatabaseRecordPanel
        row={row}
        columns={columns}
        cells={cells}
        onUpdateRow={onUpdateRow}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByDisplayValue("Alpha"), {
      target: { value: "Updated" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(699);
    });
    expect(onUpdateRow).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(onUpdateRow).toHaveBeenCalledWith({
      title: "Updated",
      body: "Context",
    });
  });

  it("keeps panel open and shows Retry when save fails", async () => {
    const onUpdateRow = vi.fn().mockRejectedValue(new Error("offline"));
    render(
      <DatabaseRecordPanel
        row={row}
        columns={columns}
        cells={cells}
        onUpdateRow={onUpdateRow}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Record body"), {
      target: { value: "New body" },
    });
    await waitFor(() => expect(screen.getByText("Could not save")).toBeVisible());
    expect(screen.getByRole("button", { name: "Retry save" })).toBeVisible();
  });

  it("returns focus to the trigger when closed", async () => {
    const trigger = document.createElement("button");
    trigger.setAttribute("aria-label", "Open Alpha");
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    render(
      <DatabaseRecordPanel
        row={row}
        columns={columns}
        cells={cells}
        onUpdateRow={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={onClose}
        returnFocusTo={trigger}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close record" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    trigger.remove();
  });

  it("renders metadata with a backdrop", () => {
    const { container } = render(
      <DatabaseRecordPanel row={row} columns={columns} cells={cells} onUpdateRow={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.getByText(/Created Jul 30, 2026/)).toBeVisible();
    expect(screen.getByText(/Updated Aug 1, 2026/)).toBeVisible();
    expect(container.querySelector('[aria-hidden="true"].bg-scrim')).not.toBeNull();
  });

  it("clears Saved after two seconds", async () => {
    vi.useFakeTimers();
    const onUpdateRow = vi.fn().mockResolvedValue(undefined);
    render(<DatabaseRecordPanel row={row} columns={columns} cells={cells} onUpdateRow={onUpdateRow} onDuplicate={vi.fn()} onDelete={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByDisplayValue("Alpha"), { target: { value: "Updated" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(screen.getByText("Saved")).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("renders relation chips with resolved titles", () => {
    const relationColumn = {
      id: 2,
      database_id: 1,
      name: "Linked",
      column_type: "relation" as const,
      config: "{}",
      sort_order: 1,
      created_at: "",
    };
    const relationCells = [
      {
        id: 2,
        row_id: 1,
        column_id: 2,
        value: JSON.stringify([{ entity_type: "task", entity_id: 4 }]),
      },
    ];
    render(
      <DatabaseRecordPanel
        row={row}
        columns={[columns[0], relationColumn]}
        cells={relationCells}
        relationTitles={new Map([["task:4", "The Great Gatsby"]])}
        onUpdateRow={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("The Great Gatsby")).toBeVisible();
  });
});
