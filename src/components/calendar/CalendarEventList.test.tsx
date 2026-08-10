import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalendarDayResult } from "../../lib/calendar/googleCalendar";
import { CalendarEventList } from "./CalendarEventList";

const mocks = vi.hoisted(() => ({
  getEventsForDate: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
}));

vi.mock("../../lib/calendar/googleCalendar", () => ({
  getEventsForDate: mocks.getEventsForDate,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authenticateGoogleCalendar.mockResolvedValue(true);
});

describe("CalendarEventList", () => {
  it("discards stale refresh results when a newer date triggers a load before the first resolves", async () => {
    let resolveFirst!: (v: CalendarDayResult) => void;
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
    mocks.getEventsForDate.mockImplementationOnce(() => firstPromise);

    const { rerender } = render(<CalendarEventList date="2026-07-16" />);

    // Second load (date=2026-07-17) resolves fast
    mocks.getEventsForDate.mockResolvedValueOnce(secondResult);
    rerender(<CalendarEventList date="2026-07-17" />);

    // Resolve the stale first load
    resolveFirst?.({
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
    mocks.getEventsForDate.mockResolvedValue({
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
    await waitFor(() =>
      expect(mocks.getEventsForDate).toHaveBeenCalledTimes(2),
    );
  });

  it("labels cached fallback as offline without hiding cached events", async () => {
    mocks.getEventsForDate.mockResolvedValue({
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
    expect(
      screen.getByText("Offline · showing cached events"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Last synced/)).toBeInTheDocument();
  });

  it("offers reconnect when authentication expired and refreshes after OAuth", async () => {
    mocks.getEventsForDate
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

    fireEvent.click(
      await screen.findByRole("button", { name: "Reconnect Google Calendar" }),
    );

    await waitFor(() =>
      expect(mocks.authenticateGoogleCalendar).toHaveBeenCalledTimes(1),
    );
    await waitFor(() =>
      expect(mocks.getEventsForDate).toHaveBeenCalledTimes(2),
    );
    expect(
      screen.queryByText("Google Calendar needs to be reconnected."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("No events today.")).toBeInTheDocument();
  });

  it("renders Google Meet link when event has meetUrl", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [
        {
          id: "meet-event",
          title: "Video call",
          startTime: "2026-07-16T10:00:00Z",
          endTime: "2026-07-16T11:00:00Z",
          allDay: false,
          meetUrl: "https://meet.google.com/abc-defg-hij",
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    render(<CalendarEventList date="2026-07-16" />);

    const link = await screen.findByRole("link", { name: "Google Meet" });
    expect(link).toHaveAttribute(
      "href",
      "https://meet.google.com/abc-defg-hij",
    );
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders attendee count when event has attendees", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [
        {
          id: "team-sync",
          title: "Team sync",
          startTime: "2026-07-16T14:00:00Z",
          endTime: "2026-07-16T15:00:00Z",
          allDay: false,
          attendees: [
            "alice@example.com",
            "bob@example.com",
            "carol@example.com",
          ],
        },
      ],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByText("+3 attendees")).toBeInTheDocument();
  });

  it("does not call an offline empty cache a live empty day", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [],
      source: "cache",
      syncedAt: null,
      issue: "offline",
    });

    render(<CalendarEventList date="2026-07-16" />);

    expect(
      await screen.findByText("No cached events for this date."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No events today.")).not.toBeInTheDocument();
  });

  it("supports a lighter Home heading and divided event rows", async () => {
    mocks.getEventsForDate.mockResolvedValue({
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

    expect(
      await screen.findByRole("heading", { name: "Schedule" }),
    ).toBeInTheDocument();
    const card = screen
      .getByRole("heading", { name: "Schedule" })
      .closest(".rounded-card");
    expect(card).toHaveClass("bg-transparent", "home-schedule");
    expect(screen.getByTestId("calendar-event-standup")).not.toHaveClass(
      "border",
      "rounded-button",
    );
  });

  it("renders a compact section heading at h4 level", async () => {
    mocks.getEventsForDate.mockResolvedValue({
      events: [],
      source: "network",
      syncedAt: null,
      issue: null,
    });

    render(
      <CalendarEventList
        date="2026-07-16"
        heading="Schedule"
        variant="plain"
        compact
      />,
    );

    expect(
      await screen.findByRole("heading", { level: 4, name: "Schedule" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("activates event rows as accessible actions with the exact date and event context", async () => {
    const event = {
      id: "standup",
      title: "Team stand-up",
      startTime: "2026-07-16T09:00:00Z",
      endTime: "2026-07-16T09:30:00Z",
      allDay: false,
    };
    mocks.getEventsForDate.mockResolvedValue({
      events: [event],
      source: "network",
      syncedAt: null,
      issue: null,
    });
    const onOpenEvent = vi.fn();

    render(<CalendarEventList date="2026-07-16" onOpenEvent={onOpenEvent} />);

    const row = await screen.findByRole("button", {
      name: /Team stand-up/,
    });
    expect(row).toHaveClass("pressable");
    fireEvent.click(row);

    expect(onOpenEvent).toHaveBeenCalledWith({ date: "2026-07-16", event });
  });

  it("keeps the Meet link separate from row activation", async () => {
    const event = {
      id: "meet-event",
      title: "Video call",
      startTime: "2026-07-16T10:00:00Z",
      endTime: "2026-07-16T11:00:00Z",
      allDay: false,
      meetUrl: "https://meet.google.com/abc-defg-hij",
    };
    mocks.getEventsForDate.mockResolvedValue({
      events: [event],
      source: "network",
      syncedAt: null,
      issue: null,
    });
    const onOpenEvent = vi.fn();

    render(<CalendarEventList date="2026-07-16" onOpenEvent={onOpenEvent} />);

    const link = await screen.findByRole("link", { name: "Google Meet" });
    expect(link.closest("button")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Video call/ }));
    expect(onOpenEvent).toHaveBeenCalledWith({ date: "2026-07-16", event });
  });

  it("shows a recoverable error and retries the schedule load", async () => {
    mocks.getEventsForDate
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce({
        events: [
          {
            id: "retried",
            title: "Retried event",
            startTime: "2026-07-16T09:00:00Z",
            endTime: "2026-07-16T10:00:00Z",
            allDay: false,
          },
        ],
        source: "network",
        syncedAt: null,
        issue: null,
      });

    render(<CalendarEventList date="2026-07-16" />);

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Couldn't load calendar events or cached data.",
    );
    expect(
      screen.getByRole("button", { name: "Retry schedule" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry schedule" }));

    expect(await screen.findByText("Retried event")).toBeInTheDocument();
  });
});
