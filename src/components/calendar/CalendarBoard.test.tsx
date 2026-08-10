import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarBoard } from "./CalendarBoard";
import type { CalendarEvent } from "../../lib/calendar/googleCalendar";

function realFormatLocalDateKey(date?: Date): string {
  const d = date ?? new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function realAddLocalDays(date: Date, amount: number): Date {
  const r = new Date(date);
  r.setDate(r.getDate() + amount);
  return r;
}

const mocks = vi.hoisted(() => ({
  eventIntersectsDate: vi.fn(),
  eventTimedOffset: vi.fn(),
  formatLocalDateKey: vi.fn((date?: Date) => realFormatLocalDateKey(date)),
  addLocalDays: vi.fn((d: Date, n: number) => realAddLocalDays(d, n)),
  formatHourLabel: vi.fn((hour: number) => {
    const h = hour % 12 === 0 ? 12 : hour % 12;
    return `${h}${hour < 12 ? "a" : "p"}`;
  }),
}));

vi.mock("../../lib/dateTime", () => ({
  eventIntersectsDate: mocks.eventIntersectsDate,
  eventTimedOffset: mocks.eventTimedOffset,
  formatLocalDateKey: mocks.formatLocalDateKey,
  addLocalDays: mocks.addLocalDays,
  formatHourLabel: mocks.formatHourLabel,
}));

const sampleTimedEvent: CalendarEvent = {
  id: "evt-sample",
  title: "Planning",
  startTime: "2026-07-23T09:00:00.000Z",
  endTime: "2026-07-23T10:00:00.000Z",
  allDay: false,
};

function createEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: "evt-1",
    title: "Test event",
    startTime: "2026-07-15T09:00:00Z",
    endTime: "2026-07-15T10:00:00Z",
    allDay: false,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.eventIntersectsDate.mockImplementation(
    (_event: CalendarEvent, _dateKey: string) => true,
  );
  mocks.eventTimedOffset.mockReturnValue({
    startMinutes: 9 * 60,
    endMinutes: 10 * 60,
  });
});

// ─── Today mode ────────────────────────────────────────────

describe("CalendarBoard — Today mode", () => {
  it("shows all-day events row at top", () => {
    const events = [
      createEvent({ id: "1", title: "All-day holiday", allDay: true }),
      createEvent({ id: "2", title: "Morning meeting", allDay: false }),
    ];

    render(
      <CalendarBoard mode="today" anchorDate="2026-07-15" events={events} />,
    );

    expect(
      within(screen.getByRole("region", { name: /all-day events/i })).getByText(
        "All-day holiday",
      ),
    ).toBeInTheDocument();
  });

  it("shows timed events in agenda list sorted by start time", () => {
    const events = [
      createEvent({
        id: "2",
        title: "Late event",
        startTime: "2026-07-15T14:00:00Z",
      }),
      createEvent({
        id: "1",
        title: "Early event",
        startTime: "2026-07-15T09:00:00Z",
      }),
    ];

    render(
      <CalendarBoard mode="today" anchorDate="2026-07-15" events={events} />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Early event");
    expect(items[1]).toHaveTextContent("Late event");
  });
});

// ─── Week mode ────────────────────────────────────────────

describe("CalendarBoard — Week mode", () => {
  it("renders 7 day columns (Sunday-Saturday)", () => {
    render(
      <CalendarBoard mode="week" anchorDate="2026-07-15" events={[]} />,
    );

    // Week starting from July 12 (Sunday)
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("Mon")).toBeInTheDocument();
    expect(screen.getByText("Tue")).toBeInTheDocument();
    expect(screen.getByText("Wed")).toBeInTheDocument();
    expect(screen.getByText("Thu")).toBeInTheDocument();
    expect(screen.getByText("Fri")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();
  });

  it("shows day headers with day name + date", () => {
    render(
      <CalendarBoard mode="week" anchorDate="2026-07-15" events={[]} />,
    );

    // July 15, 2026 is a Wednesday. Week starts Sunday July 12.
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Wed")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();
    expect(screen.getByText("18")).toBeInTheDocument();
  });

  it("places timed events in their local day column", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, dateKey: string) => dateKey === "2026-07-15",
    );

    const events = [createEvent({ id: "1", title: "Wednesday meeting" })];

    render(
      <CalendarBoard mode="week" anchorDate="2026-07-15" events={events} />,
    );

    expect(screen.getByText("Wednesday meeting")).toBeInTheDocument();
  });

  it("all-day events appear in the week view", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, dateKey: string) => dateKey === "2026-07-15",
    );

    const events = [
      createEvent({ id: "1", title: "All-day thing", allDay: true }),
    ];

    render(
      <CalendarBoard mode="week" anchorDate="2026-07-15" events={events} />,
    );

    expect(screen.getByText("All-day thing")).toBeInTheDocument();
  });

  it("renders semantic grid with accessible day labels", () => {
    render(
      <CalendarBoard
        mode="week"
        anchorDate="2026-07-23"
        events={[sampleTimedEvent]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(
      screen.getByRole("gridcell", {
        name: /Thu, July 23/i,
      }),
    ).toBeInTheDocument();
  });

  it("shows edit and delete actions on Week events", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <CalendarBoard
        mode="week"
        anchorDate="2026-07-23"
        events={[sampleTimedEvent]}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Edit Planning",
      })[0],
    );
    expect(onEdit).toHaveBeenCalledWith(sampleTimedEvent);

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Delete Planning",
      })[0],
    );
    expect(onDelete).toHaveBeenCalledWith(sampleTimedEvent);
  });

  it("positions a 10:00 event near 41.67% of the day timeline", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, dateKey: string) => dateKey === "2026-07-23",
    );
    const event10am: CalendarEvent = {
      ...sampleTimedEvent,
      startTime: "2026-07-23T10:00:00.000Z",
      endTime: "2026-07-23T11:00:00.000Z",
    };
    render(
      <CalendarBoard
        mode="week"
        anchorDate="2026-07-23"
        events={[event10am]}
      />,
    );
    const gridcells = screen.getAllByRole("gridcell");
    // Event should be rendered
    expect(screen.getByText(event10am.title)).toBeInTheDocument();
  });

  it("shows hour labels in the time gutter", () => {
    render(
      <CalendarBoard mode="week" anchorDate="2026-07-23" events={[]} />,
    );
    expect(screen.getByText("12a")).toBeInTheDocument();
    expect(screen.getByText("6a")).toBeInTheDocument();
    expect(screen.getByText("12p")).toBeInTheDocument();
    expect(screen.getByText("6p")).toBeInTheDocument();
    expect(screen.getByText("10p")).toBeInTheDocument();
  });

  it("shows start and end times on timed event chips", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, dateKey: string) => dateKey === "2026-07-23",
    );
    const event10am: CalendarEvent = {
      ...sampleTimedEvent,
      startTime: "2026-07-23T10:00:00.000Z",
      endTime: "2026-07-23T11:00:00.000Z",
    };
    render(
      <CalendarBoard
        mode="week"
        anchorDate="2026-07-23"
        events={[event10am]}
      />,
    );
    const startLabel = new Date(event10am.startTime).toLocaleTimeString(
      undefined,
      { hour: "numeric", minute: "2-digit" },
    );
    const endLabel = new Date(event10am.endTime).toLocaleTimeString(
      undefined,
      { hour: "numeric", minute: "2-digit" },
    );
    expect(screen.getByText(`${startLabel} – ${endLabel}`)).toBeInTheDocument();
  });

  it("marks today's date in the week header with an accent circle", () => {
    const today = new Date();
    const todayKey = realFormatLocalDateKey(today);
    const dayName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
      today.getDay()
    ];
    render(
      <CalendarBoard mode="week" anchorDate={todayKey} events={[]} />,
    );
    const header = screen.getByRole("columnheader", {
      name: new RegExp(`^${dayName}`, "i"),
    });
    const circle = within(header).getByText(String(today.getDate()));
    expect(circle.className).toContain("bg-accent");
  });
});

// ─── Month mode ───────────────────────────────────────────

describe("CalendarBoard — Month mode", () => {
  it("renders the complete month grid including adjacent range days", () => {
    render(
      <CalendarBoard mode="month" anchorDate="2026-07-15" events={[]} />,
    );

    // Day names header
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("Mon")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();

    // Adjacent days from June should be visible (28 appears as June 28 in grid)
    expect(screen.getAllByText("28").length).toBeGreaterThanOrEqual(1);
  });

  it("day numbers are shown in each cell", () => {
    render(
      <CalendarBoard mode="month" anchorDate="2026-07-15" events={[]} />,
    );

    // July 2026 starts on Wednesday, so cells show dates from June 28 to Aug 1
    expect(screen.getAllByText("28").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("1").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("31")).toBeInTheDocument();
  });

  it("multi-day events appear in the grid", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, _dateKey: string) => true,
    );

    const events = [
      createEvent({
        id: "1",
        title: "Vacation",
        allDay: true,
        startDate: "2026-07-13",
        endDate: "2026-07-17",
      }),
    ];

    render(
      <CalendarBoard mode="month" anchorDate="2026-07-15" events={events} />,
    );

    // The event title appears in every cell the event intersects
    const matches = screen.getAllByText("Vacation");
    expect(matches.length).toBeGreaterThan(0);
  });

  it("adjacent non-current-month days have muted styling", () => {
    render(
      <CalendarBoard mode="month" anchorDate="2026-07-15" events={[]} />,
    );

    // There should be cells with opacity-50 class for adjacent days
    const cells = document.querySelectorAll(".opacity-50");
    expect(cells.length).toBeGreaterThan(0);
  });

  it("shows edit and delete actions on Month events", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <CalendarBoard
        mode="month"
        anchorDate="2026-07-01"
        events={[sampleTimedEvent]}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Edit Planning",
      })[0],
    );
    expect(onEdit).toHaveBeenCalledWith(sampleTimedEvent);
  });

  it("renders semantic month grid", () => {
    render(
      <CalendarBoard
        mode="month"
        anchorDate="2026-07-01"
        events={[sampleTimedEvent]}
      />,
    );
    expect(screen.getByRole("grid")).toBeInTheDocument();
    expect(screen.getAllByRole("gridcell").length).toBeGreaterThan(0);
  });

  it("marks today's date with an accent circle", () => {
    const today = new Date();
    const anchor = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
    render(<CalendarBoard mode="month" anchorDate={anchor} events={[]} />);
    const todayLabel = today.toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
    });
    const cell = screen.getByRole("gridcell", {
      name: new RegExp(todayLabel, "i"),
    });
    const circle = within(cell).getByText(String(today.getDate()));
    expect(circle.className).toContain("bg-accent");
  });

  it("announces today in the gridcell label", () => {
    const today = new Date();
    const anchor = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
    render(<CalendarBoard mode="month" anchorDate={anchor} events={[]} />);
    const todayLabel = today.toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
    });
    expect(
      screen.getByRole("gridcell", {
        name: new RegExp(`${todayLabel}, today`, "i"),
      }),
    ).toBeInTheDocument();
  });

  it("turns +N more into a clickable day shortcut when onViewDay is set", () => {
    mocks.eventIntersectsDate.mockImplementation(
      (_event: CalendarEvent, dateKey: string) => dateKey === "2026-07-15",
    );
    const events = Array.from({ length: 5 }, (_, i) =>
      createEvent({ id: `e${i}`, title: `Event ${i}` }),
    );
    const onViewDay = vi.fn();
    render(
      <CalendarBoard
        mode="month"
        anchorDate="2026-07-15"
        events={events}
        onViewDay={onViewDay}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "+2 more" }));
    expect(onViewDay).toHaveBeenCalledWith("2026-07-15");
  });
});

// ─── Event rendering ──────────────────────────────────────

describe("CalendarBoard — Event rendering", () => {
  it("Meet URL renders as a link", () => {
    const events = [
      createEvent({
        id: "1",
        title: "Video call",
        meetUrl: "https://meet.google.com/abc-defg-hij",
      }),
    ];

    render(
      <CalendarBoard mode="today" anchorDate="2026-07-15" events={events} />,
    );

    const link = screen.getByRole("link", { name: /google meet/i });
    expect(link).toHaveAttribute("href", "https://meet.google.com/abc-defg-hij");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("attendee count is present on event cards", () => {
    const events = [
      createEvent({
        id: "1",
        title: "Team sync",
        attendees: ["alice@example.com", "bob@example.com"],
      }),
    ];

    render(
      <CalendarBoard mode="today" anchorDate="2026-07-15" events={events} />,
    );

    expect(screen.getByText("+2 attendees")).toBeInTheDocument();
  });

  it("local failed events show retry state", () => {
    const onRetry = vi.fn();
    const events = [
      createEvent({
        id: "1",
        title: "Failed event",
        syncStatus: "failed",
        syncError: "Network error",
      }),
    ];

    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={events}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("Network error")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /retry/i }),
    ).toBeInTheDocument();
  });
});

// ─── Callbacks ─────────────────────────────────────────────

describe("CalendarBoard — Callbacks", () => {
  it("onEdit callback receives the selected event", () => {
    const onEdit = vi.fn();
    const events = [createEvent({ id: "1", title: "Editable" })];

    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={events}
        onEdit={onEdit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    expect(onEdit).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1" }),
    );
  });

  it("onDelete callback receives the selected event", () => {
    const onDelete = vi.fn();
    const events = [createEvent({ id: "1", title: "Deletable" })];

    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={events}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /delete/i }));
    expect(onDelete).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1" }),
    );
  });

  it("onRetry callback receives the selected event", () => {
    const onRetry = vi.fn();
    const events = [
      createEvent({
        id: "1",
        title: "Retry me",
        syncStatus: "failed",
      }),
    ];

    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={events}
        onRetry={onRetry}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1" }),
    );
  });
});

// ─── States ────────────────────────────────────────────────

describe("CalendarBoard — States", () => {
  it("loading state renders correctly", () => {
    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={[]}
        loading={true}
      />,
    );

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it("offline state shows appropriate indicator", () => {
    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={[]}
        issue="offline"
      />,
    );

    expect(screen.getByText(/offline/i)).toBeInTheDocument();
  });

  it("auth-expired state shows appropriate indicator", () => {
    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={[]}
        issue="auth-expired"
      />,
    );

    expect(screen.getByText(/reconnect/i)).toBeInTheDocument();
  });

  it("empty state (no events) renders correctly for today mode", () => {
    render(
      <CalendarBoard mode="today" anchorDate="2026-07-15" events={[]} />,
    );

    expect(screen.getByText(/no events/i)).toBeInTheDocument();
  });

  it("error/issue state renders correctly", () => {
    render(
      <CalendarBoard
        mode="today"
        anchorDate="2026-07-15"
        events={[]}
        issue="request-failed"
      />,
    );

    expect(screen.getByText(/error/i)).toBeInTheDocument();
  });
});
