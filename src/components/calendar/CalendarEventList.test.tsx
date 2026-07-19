import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarEventList } from "./CalendarEventList";

const mocks = vi.hoisted(() => ({
  getGoogleCalendarEventsForDate: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
}));

vi.mock("../../lib/calendar/googleCalendar", () => ({
  getGoogleCalendarEventsForDate: mocks.getGoogleCalendarEventsForDate,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authenticateGoogleCalendar.mockResolvedValue(true);
});

describe("CalendarEventList", () => {
  it("discards stale refresh results when a newer date triggers a load before the first resolves", async () => {
    let resolveFirst: (v: any) => void;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });

    const secondResult = {
      events: [
        {
          id: "e2",
          title: "Second date",
          startTime: "2026-07-17T09:00:00Z",
          endTime: "2026-07-17T10:00:00Z",
          allDay: false,
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    };

    // First load (date=2026-07-16) is slow
    mocks.getGoogleCalendarEventsForDate.mockImplementationOnce(() => firstPromise);

    const { rerender } = render(<CalendarEventList date="2026-07-16" />);

    // Second load (date=2026-07-17) resolves fast
    mocks.getGoogleCalendarEventsForDate.mockResolvedValueOnce(secondResult);
    rerender(<CalendarEventList date="2026-07-17" />);

    // Resolve the stale first load
    resolveFirst!({
      events: [
        {
          id: "e1",
          title: "Stale date",
          startTime: "2026-07-16T09:00:00Z",
          endTime: "2026-07-16T10:00:00Z",
          allDay: false,
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    // The stale result should not appear
    await waitFor(() => {
      expect(screen.getByText("Second date")).toBeInTheDocument();
    });
    expect(screen.queryByText("Stale date")).not.toBeInTheDocument();
  });

  it("renders live events, all-day copy, last sync, and Refresh", async () => {
    mocks.getGoogleCalendarEventsForDate.mockResolvedValue({
      events: [
        {
          id: "holiday",
          title: "Holiday",
          startTime: "2026-07-16",
          endTime: "2026-07-17",
          allDay: true,
        },
      ],
      source: "network",
      syncedAt: "2026-07-16T14:30:00.000Z",
      issue: null,
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("Holiday")).toBeInTheDocument();
    expect(screen.getByText("All day")).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
    expect(screen.queryByText(/Offline/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh calendar" }));
    await waitFor(() => expect(mocks.getGoogleCalendarEventsForDate).toHaveBeenCalledTimes(2));
  });

  it("labels cached fallback as offline without hiding cached events", async () => {
    mocks.getGoogleCalendarEventsForDate.mockResolvedValue({
      events: [
        {
          id: "cached",
          title: "Cached meeting",
          startTime: "2026-07-16T09:00:00Z",
          endTime: "2026-07-16T10:00:00Z",
          allDay: false,
        },
      ],
      source: "cache",
      syncedAt: "2026-07-16T13:00:00.000Z",
      issue: "offline",
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("Cached meeting")).toBeInTheDocument();
    expect(screen.getByText("Offline · showing cached events")).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
  });

  it("offers reconnect when authentication expired and refreshes after OAuth", async () => {
    mocks.getGoogleCalendarEventsForDate
      .mockResolvedValueOnce({
        events: [],
        source: "cache",
        syncedAt: "2026-07-16T13:00:00.000Z",
        issue: "auth-expired",
      })
      .mockResolvedValueOnce({
        events: [],
        source: "network",
        syncedAt: "2026-07-16T14:30:00.000Z",
        issue: null,
      });

    render(<CalendarEventList date="2026-07-16" />);

    fireEvent.click(await screen.findByRole("button", { name: "Reconnect Google Calendar" }));

    await waitFor(() => expect(mocks.authenticateGoogleCalendar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.getGoogleCalendarEventsForDate).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Google Calendar needs to be reconnected.")).not.toBeInTheDocument();
    expect(screen.getByText("No events today.")).toBeInTheDocument();
  });

  it("does not call an offline empty cache a live empty day", async () => {
    mocks.getGoogleCalendarEventsForDate.mockResolvedValue({
      events: [],
      source: "cache",
      syncedAt: null,
      issue: "offline",
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("No cached events for this date.")).toBeInTheDocument();
    expect(screen.queryByText("No events today.")).not.toBeInTheDocument();
  });

  it("supports a lighter Home heading and divided event rows", async () => {
    mocks.getGoogleCalendarEventsForDate.mockResolvedValue({
      events: [
        {
          id: "standup",
          title: "Team stand-up",
          startTime: "2026-07-16T09:00:00Z",
          endTime: "2026-07-16T09:30:00Z",
          allDay: false,
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    render(
      <CalendarEventList
        date="2026-07-16"
        heading="Schedule"
        variant="plain"
        className="home-schedule"
      />,
    );

    expect(await screen.findByRole("heading", { name: "Schedule" })).toBeInTheDocument();
    const card = screen.getByRole("heading", { name: "Schedule" }).closest(".rounded-card");
    expect(card).toHaveClass("bg-transparent", "home-schedule");
    expect(screen.getByTestId("calendar-event-standup")).not.toHaveClass(
      "border",
      "rounded-button",
    );
  });
});
