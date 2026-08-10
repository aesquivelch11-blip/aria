import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarView } from "./CalendarView";

const mocks = vi.hoisted(() => ({
  isGoogleCalendarConfigured: vi.fn(),
  isGoogleCalendarAuthenticated: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
  getEventsForDate: vi.fn(),
  loadCalendarRange: vi.fn(),
  createCalendarEntry: vi.fn(),
  updateCalendarEntry: vi.fn(),
  deleteCalendarEntry: vi.fn(),
  retryCalendarEntry: vi.fn(),
  calendarRangeForView: vi.fn(),
  formatLocalDateKey: vi.fn(),
  addLocalDays: vi.fn(),
  shiftCalendarAnchor: vi.fn(),
  formatCalendarAnchorLabel: vi.fn(() => "August 2026"),
  eventIntersectsDate: vi.fn(() => true),
  formatHourLabel: vi.fn((hour: number) => {
    const h = hour % 12 === 0 ? 12 : hour % 12;
    return `${h}${hour < 12 ? "a" : "p"}`;
  }),
}));

vi.mock("../lib/calendar/googleCalendar", () => ({
  isGoogleCalendarConfigured: mocks.isGoogleCalendarConfigured,
  isGoogleCalendarAuthenticated: mocks.isGoogleCalendarAuthenticated,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
  getEventsForDate: mocks.getEventsForDate,
}));

vi.mock("../lib/calendar/calendarService", () => ({
  loadCalendarRange: mocks.loadCalendarRange,
  createCalendarEntry: mocks.createCalendarEntry,
  updateCalendarEntry: mocks.updateCalendarEntry,
  deleteCalendarEntry: mocks.deleteCalendarEntry,
  retryCalendarEntry: mocks.retryCalendarEntry,
}));

vi.mock("../lib/dateTime", () => ({
  calendarRangeForView: mocks.calendarRangeForView,
  formatLocalDateKey: mocks.formatLocalDateKey,
  addLocalDays: mocks.addLocalDays,
  shiftCalendarAnchor: mocks.shiftCalendarAnchor,
  formatCalendarAnchorLabel: mocks.formatCalendarAnchorLabel,
  eventIntersectsDate: mocks.eventIntersectsDate,
  formatHourLabel: mocks.formatHourLabel,
  utcIsoToLocalFields: vi.fn(() => ({ date: "2026-07-15", time: "09:00" })),
  localDateTimeToUtcIso: vi.fn(
    (date: string, time: string) =>
      new Date(`${date}T${time}:00.000Z`).toISOString(),
  ),
  localDateBoundsToUtcIso: vi.fn(() => ({
    timeMin: "2026-07-15T00:00:00.000Z",
    timeMax: "2026-07-16T00:00:00.000Z",
  })),
}));

const defaultRangeResult = {
  events: [],
  source: "cache" as const,
  syncedAt: null,
  issue: null as string | null,
};

// ponytail: counter generates distinct anchor dates for navigation tests
let dateCounter = 0;

beforeEach(() => {
  vi.clearAllMocks();
  dateCounter = 0;
  mocks.isGoogleCalendarConfigured.mockReturnValue(true);
  mocks.isGoogleCalendarAuthenticated.mockResolvedValue(true);
  mocks.formatLocalDateKey.mockImplementation(() => {
    const base = new Date(2026, 6, 15 + dateCounter);
    dateCounter++;
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, "0");
    const d = String(base.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });
  mocks.addLocalDays.mockImplementation(
    (d: Date, n: number) => {
      const r = new Date(d);
      r.setDate(r.getDate() + n);
      return r;
    },
  );
  mocks.calendarRangeForView.mockReturnValue({
    mode: "today",
    startDate: "2026-07-15",
    endDate: "2026-07-16",
    timeMin: "2026-07-15T00:00:00.000Z",
    timeMax: "2026-07-16T00:00:00.000Z",
    timeZone: "UTC",
  });
  mocks.loadCalendarRange.mockResolvedValue(defaultRangeResult);
  mocks.getEventsForDate.mockResolvedValue({
    events: [],
    source: "cache",
    syncedAt: null,
    issue: null,
  });
});

// ─── Toolbar ─────────────────────────────────────────────

describe("CalendarView — toolbar", () => {
  it("shows the anchor range label between selector and navigation", async () => {
    render(<CalendarView />);
    expect(
      await screen.findByText("August 2026"),
    ).toBeInTheDocument();
    expect(mocks.formatCalendarAnchorLabel).toHaveBeenCalledWith(
      "2026-07-15",
      "today",
    );
  });
});

// ─── Auth states ──────────────────────────────────────────

describe("CalendarView — Auth", () => {
  it("renders loading status while authentication is checked", async () => {
    mocks.isGoogleCalendarAuthenticated.mockReturnValue(
      new Promise(() => {}),
    );
    render(<CalendarView />);
    expect(
      screen.getByText("Checking Calendar connection…"),
    ).toBeInTheDocument();
  });

  it("keeps PageHeader mounted even during connection check", async () => {
    mocks.isGoogleCalendarAuthenticated.mockReturnValue(
      new Promise(() => {}),
    );
    render(<CalendarView />);
    expect(
      screen.getByRole("heading", { name: "Calendar" }),
    ).toBeInTheDocument();
  });

  it("renders error with Retry when authentication check fails", async () => {
    mocks.isGoogleCalendarAuthenticated.mockRejectedValue(
      new Error("network"),
    );
    render(<CalendarView />);
    expect(
      await screen.findByText("Couldn't check Calendar connection."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();
  });

  it("shows CalendarConnect banner when disconnected", async () => {
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    render(<CalendarView />);
    expect(
      await screen.findByText("Connect"),
    ).toBeInTheDocument();
    // Board should still render
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });
  });

  it("shows not-configured banner without checking keyring auth", async () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(false);
    render(<CalendarView />);
    expect(
      await screen.findByText(
        "Google Calendar isn't configured in this build.",
      ),
    ).toBeInTheDocument();
    expect(
      mocks.isGoogleCalendarAuthenticated,
    ).not.toHaveBeenCalled();
    // Board should still render
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });
  });
});

// ─── Mode switching ───────────────────────────────────────

describe("CalendarView — Mode switching", () => {
  it("defaults to today mode and loads range", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.calendarRangeForView).toHaveBeenCalledWith(
        "2026-07-15",
        "today",
      );
    });
    expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
  });

  it("switching to week mode triggers reload", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByText("Week"));

    await waitFor(() => {
      expect(mocks.calendarRangeForView).toHaveBeenCalledWith(
        "2026-07-15",
        "week",
      );
    });
    expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
  });

  it("switching to month mode triggers reload", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByText("Month"));

    await waitFor(() => {
      expect(mocks.calendarRangeForView).toHaveBeenCalledWith(
        "2026-07-15",
        "month",
      );
    });
    expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
  });
});

// ─── Navigation ───────────────────────────────────────────

describe("CalendarView — Navigation", () => {
  it("Today button resets anchorDate and triggers reload", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    // There are two "Today" elements: mode tab and nav button — click the second (nav)
    const todayButtons = screen.getAllByText("Today");
    fireEvent.click(todayButtons[1]);

    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
    });
  });

  it("Next button navigates forward based on mode", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByLabelText("Next"));

    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
    });
  });

  it("Previous button navigates backward based on mode", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByLabelText("Previous"));

    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
    });
  });
});

// ─── CRUD operations ──────────────────────────────────────

describe("CalendarView — CRUD", () => {
  it("Add event opens the form", async () => {
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: /add event/i }));

    expect(
      screen.getByText("New event"),
    ).toBeInTheDocument();
  });

  it("Form save calls createCalendarEntry and closes", async () => {
    mocks.createCalendarEntry.mockResolvedValue({
      id: "new-1",
      title: "Test",
      startTime: "2026-07-15T09:00:00Z",
      endTime: "2026-07-15T10:00:00Z",
      allDay: false,
    });
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });

    // Open form
    fireEvent.click(screen.getByRole("button", { name: /add event/i }));
    expect(
      screen.getByText("New event"),
    ).toBeInTheDocument();

    // Fill and save
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "New meeting" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(mocks.createCalendarEntry).toHaveBeenCalledTimes(1);
    });
    // The form dialog unmounts after a real exit-animation timeout
    // (useDialogExit's EXIT_DURATION), so wait for it rather than
    // asserting immediately.
    await waitFor(() => {
      expect(
        screen.queryByText("New calendar entry"),
      ).not.toBeInTheDocument();
    });
  });

  it("Edit opens form pre-filled", async () => {
    const events = [
      {
        id: "evt-1",
        title: "Existing event",
        startTime: "2026-07-15T09:00:00Z",
        endTime: "2026-07-15T10:00:00Z",
        allDay: false,
      },
    ];
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      events,
    });
    render(<CalendarView />);
    await waitFor(() => {
      expect(screen.getByText("Existing event")).toBeInTheDocument();
    });

    // Click the edit button on the event card (aria-label="Edit")
    const editButtons = screen.getAllByRole("button", { name: /edit/i });
    fireEvent.click(editButtons[0]);
    expect(
      screen.getByText("Edit event"),
    ).toBeInTheDocument();
  });

  it("opens a day dialog from +N more in Month view and closes it", async () => {
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      events: [1, 2, 3, 4].map((n) => ({
        id: `evt-${n}`,
        title: `Event ${n}`,
        startTime: "2026-07-15T09:00:00.000Z",
        endTime: "2026-07-15T10:00:00.000Z",
        allDay: false,
      })),
    });
    render(<CalendarView />);
    await waitFor(() =>
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1),
    );
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    const more = await screen.findAllByRole("button", { name: "+1 more" });
    fireEvent.click(more[0]);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(mocks.getEventsForDate).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("Delete shows confirmation, confirm calls deleteCalendarEntry", async () => {
    const events = [
      {
        id: "evt-1",
        title: "Deletable event",
        startTime: "2026-07-15T09:00:00Z",
        endTime: "2026-07-15T10:00:00Z",
        allDay: false,
      },
    ];
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      events,
    });
    render(<CalendarView />);
    await waitFor(() => {
      expect(screen.getByText("Deletable event")).toBeInTheDocument();
    });

    // Click the delete button on the event card
    const deleteButtons = screen.getAllByRole("button", {
      name: /delete/i,
    });
    fireEvent.click(deleteButtons[0]);

    // Confirm dialog should appear
    await waitFor(() => {
      expect(
        screen.getByText("Delete this event?"),
      ).toBeInTheDocument();
    });

    // The dialog has a Delete button — find it inside the dialog
    const dialogDeletes = screen.getAllByRole("button", {
      name: "Delete",
    }).filter(
      (btn) => btn.closest('[role="dialog"]') !== null,
    );
    expect(dialogDeletes.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(dialogDeletes[0]);

    await waitFor(() => {
      expect(mocks.deleteCalendarEntry).toHaveBeenCalledTimes(1);
      expect(mocks.deleteCalendarEntry).toHaveBeenCalledWith(
        expect.objectContaining({ id: "evt-1" }),
      );
    });
  });
});

// ─── States ────────────────────────────────────────────────

describe("CalendarView — States", () => {
  it("offline state shows indicator", async () => {
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      issue: "offline",
    });
    render(<CalendarView />);
    expect(
      await screen.findByText(/offline/i),
    ).toBeInTheDocument();
  });

  it("auth-expired state shows banner", async () => {
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      issue: "auth-expired",
    });
    render(<CalendarView />);
    expect(
      await screen.findByText(/reconnect/i),
    ).toBeInTheDocument();
  });

  it("retry button on failed events triggers retry", async () => {
    const events = [
      {
        id: "1",
        title: "Failed event",
        startTime: "2026-07-15T09:00:00Z",
        endTime: "2026-07-15T10:00:00Z",
        allDay: false,
        syncStatus: "failed" as const,
        syncError: "Network error",
      },
    ];
    mocks.loadCalendarRange.mockResolvedValue({
      ...defaultRangeResult,
      events,
    });
    mocks.retryCalendarEntry.mockResolvedValue(undefined);
    render(<CalendarView />);
    await waitFor(() => {
      expect(screen.getByText("Failed event")).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getAllByRole("button", { name: /retry/i })[0],
    );

    await waitFor(() => {
      expect(mocks.retryCalendarEntry).toHaveBeenCalledWith(
        expect.objectContaining({ id: "1" }),
      );
    });
  });

  it("board still renders even when not-configured", async () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(false);
    render(<CalendarView />);
    await waitFor(() => {
      expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(1);
    });
  });
});

// ─── Home handoff ─────────────────────────────────────────

describe("CalendarView — Home handoff", () => {
  it("seeds the anchor to the handed-off date and reports it handled once", async () => {
    const onInitialDateHandled = vi.fn();
    render(
      <CalendarView
        initialDate="2026-07-20"
        onInitialDateHandled={onInitialDateHandled}
      />,
    );

    await waitFor(() => {
      expect(mocks.calendarRangeForView).toHaveBeenCalledWith(
        "2026-07-20",
        "today",
      );
    });
    expect(onInitialDateHandled).toHaveBeenCalledTimes(1);
  });

  it("keeps the default today anchor when no date is handed off", async () => {
    const onInitialDateHandled = vi.fn();
    render(
      <CalendarView
        initialDate={null}
        onInitialDateHandled={onInitialDateHandled}
      />,
    );

    await waitFor(() => {
      expect(mocks.calendarRangeForView).toHaveBeenCalledWith(
        "2026-07-15",
        "today",
      );
    });
    expect(onInitialDateHandled).not.toHaveBeenCalled();
  });
});
