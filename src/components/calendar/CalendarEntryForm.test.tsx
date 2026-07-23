import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarEntryForm } from "./CalendarEntryForm";
import { addLocalDays, formatLocalDateKey } from "../../lib/dateTime";

const mocks = vi.hoisted(() => ({
  localDateTimeToUtcIso: vi.fn(),
  utcIsoToLocalFields: vi.fn(),
}));

vi.mock("../../lib/dateTime", () => ({
  localDateTimeToUtcIso: mocks.localDateTimeToUtcIso,
  utcIsoToLocalFields: mocks.utcIsoToLocalFields,
  formatLocalDateKey: vi.fn((d?: Date) => {
    const date = d ?? new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }),
  addLocalDays: vi.fn((d: Date, n: number) => {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  }),
}));

function createEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "google-event-1",
    title: "Team standup",
    startTime: "2026-07-23T09:00:00Z",
    endTime: "2026-07-23T09:30:00Z",
    allDay: false,
    notes: "Daily sync",
    attendees: ["alice@example.com"],
    meetUrl: null,
    googleLink: null,
    startDate: null,
    endDate: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.localDateTimeToUtcIso.mockImplementation(
    (date: string, time: string) =>
      new Date(`${date}T${time}:00.000Z`).toISOString(),
  );
  mocks.utcIsoToLocalFields.mockReturnValue({ date: "2026-07-23", time: "09:00" });
});

describe("CalendarEntryForm", () => {
  it("renders create mode with title, date, time, all-day toggle, notes, attendees, and Meet controls", () => {
    render(
      <CalendarEntryForm onSave={vi.fn()} onClose={vi.fn()} />,
    );

    expect(screen.getByText("New calendar entry")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toBeInTheDocument();
    expect(screen.getByLabelText("Start time")).toBeInTheDocument();
    expect(screen.getByLabelText("End time")).toBeInTheDocument();
    expect(screen.getByLabelText("All day")).toBeInTheDocument();
    expect(screen.getByLabelText("Notes")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Attendees" })).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Add Google Meet" }),
    ).toBeInTheDocument();
  });

  it("blocks submit with blank title", () => {
    const onSave = vi.fn();
    render(<CalendarEntryForm onSave={onSave} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).not.toHaveBeenCalled();
  });

  it("blocks submit when end time is before start time", () => {
    const onSave = vi.fn();
    render(<CalendarEntryForm onSave={onSave} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Meeting" },
    });
    fireEvent.change(screen.getByLabelText("Start time"), {
      target: { value: "10:00" },
    });
    fireEvent.change(screen.getByLabelText("End time"), {
      target: { value: "09:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).not.toHaveBeenCalled();
  });

  it("hides time inputs when all-day is toggled", () => {
    render(<CalendarEntryForm onSave={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByLabelText("Start time")).toBeInTheDocument();
    expect(screen.getByLabelText("End time")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("All day"));

    expect(screen.queryByLabelText("Start time")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("End time")).not.toBeInTheDocument();
  });

  it("all-day edit preserves one-day all-day format", () => {
    const event = createEvent({
      allDay: true,
      startTime: "2026-07-23",
      endTime: "2026-07-24",
      startDate: "2026-07-23",
      endDate: "2026-07-24",
    });
    render(
      <CalendarEntryForm
        event={event}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // All-day should be checked, time inputs hidden
    expect(screen.getByLabelText("All day")).toBeChecked();
    expect(screen.queryByLabelText("Start time")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("End time")).not.toBeInTheDocument();
    // End date should show (for multi-day)
    expect(screen.getByLabelText("Date")).toHaveValue("2026-07-23");
    expect(screen.getByLabelText("End date")).toHaveValue("2026-07-24");
  });

  it("supports all-day multi-day with end date > start date", () => {
    render(<CalendarEntryForm onSave={vi.fn()} onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText("All day"));

    expect(screen.getByLabelText("End date")).toBeInTheDocument();
  });

  it("Meet toggle reaches onSave with addMeet: true", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<CalendarEntryForm onSave={onSave} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Meeting" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Add Google Meet" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ addMeet: true }),
      );
    });
  });

  it("edit mode hydrates fields from passed event and shows Edit label", () => {
    const event = createEvent();
    render(
      <CalendarEntryForm
        event={event}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Edit calendar entry")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Team standup");
    expect(screen.getByLabelText("Notes")).toHaveValue("Daily sync");
    expect(
      screen.getByRole("textbox", { name: "Attendees" }),
    ).toBeInTheDocument();
  });

  it("edit mode renders onDelete callback", () => {
    const event = createEvent();
    const onDelete = vi.fn();
    render(
      <CalendarEntryForm
        event={event}
        onSave={vi.fn()}
        onDelete={onDelete}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Delete event" }),
    ).toBeInTheDocument();
  });

  it("delete action invokes callback only after confirmation", async () => {
    const event = createEvent();
    const onDelete = vi.fn();
    render(
      <CalendarEntryForm
        event={event}
        onSave={vi.fn()}
        onDelete={onDelete}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete event" }));

    // Confirm dialog should appear
    expect(
      screen.getByText("Delete this calendar entry?"),
    ).toBeInTheDocument();

    // Delete should not have been called yet
    expect(onDelete).not.toHaveBeenCalled();

    // Click confirm
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledWith(event);
    });
  });

  it("rejects all-day events with end date same as start date", async () => {
    const onSave = vi.fn();
    render(
      <CalendarEntryForm onSave={onSave} onClose={vi.fn()} />,
    );
    // Enable all-day mode
    const allDayCheckbox = screen.getByLabelText(/all day/i);
    fireEvent.click(allDayCheckbox);

    // Set same start and end date
    const dateInput = screen.getByDisplayValue(
      formatLocalDateKey(new Date()),
    );
    // Find end date input
    const endDateInputs = screen.getAllByDisplayValue(
      formatLocalDateKey(addLocalDays(new Date(), 1)),
    );
    // Set both to same date
    fireEvent.change(dateInput, { target: { value: "2026-07-23" } });
    fireEvent.change(endDateInputs[0], { target: { value: "2026-07-23" } });

    // Try to save
    const saveBtn = screen.getByRole("button", { name: /save/i });
    fireEvent.click(saveBtn);

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("End date must be after start date.");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("rejects all-day events with end date before start date", async () => {
    const onSave = vi.fn();
    render(
      <CalendarEntryForm onSave={onSave} onClose={vi.fn()} />,
    );
    const allDayCheckbox = screen.getByLabelText(/all day/i);
    fireEvent.click(allDayCheckbox);

    const dateInput = screen.getByDisplayValue(
      formatLocalDateKey(new Date()),
    );
    const endDateInputs = screen.getAllByDisplayValue(
      formatLocalDateKey(addLocalDays(new Date(), 1)),
    );
    fireEvent.change(dateInput, { target: { value: "2026-07-23" } });
    fireEvent.change(endDateInputs[0], { target: { value: "2026-07-22" } });

    const saveBtn = screen.getByRole("button", { name: /save/i });
    fireEvent.click(saveBtn);

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent("End date must be after start date.");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("accepts all-day events with valid exclusive end date", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <CalendarEntryForm onSave={onSave} onClose={vi.fn()} />,
    );
    const allDayCheckbox = screen.getByLabelText(/all day/i);
    fireEvent.click(allDayCheckbox);

    const titleInput = screen.getByRole("textbox", { name: /title/i });
    fireEvent.change(titleInput, { target: { value: "Valid Event" } });

    const dateInput = screen.getByDisplayValue(
      formatLocalDateKey(new Date()),
    );
    const endDateInputs = screen.getAllByDisplayValue(
      formatLocalDateKey(addLocalDays(new Date(), 1)),
    );
    fireEvent.change(dateInput, { target: { value: "2026-07-23" } });
    fireEvent.change(endDateInputs[0], { target: { value: "2026-07-24" } });

    const saveBtn = screen.getByRole("button", { name: /save/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          endDate: "2026-07-24",
          allDay: true,
        }),
      );
    });
  });
});
