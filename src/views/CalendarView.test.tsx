import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarView } from "./CalendarView";

const mocks = vi.hoisted(() => ({
  isGoogleCalendarConfigured: vi.fn(),
  isGoogleCalendarAuthenticated: vi.fn(),
  getGoogleCalendarEventsForDate: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
  signOutGoogleCalendar: vi.fn(),
  formatLocalDateKey: vi.fn().mockReturnValue("2026-07-15"),
}));

vi.mock("../lib/calendar/googleCalendar", () => ({
  isGoogleCalendarConfigured: mocks.isGoogleCalendarConfigured,
  isGoogleCalendarAuthenticated: mocks.isGoogleCalendarAuthenticated,
  getGoogleCalendarEventsForDate: mocks.getGoogleCalendarEventsForDate,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
  signOutGoogleCalendar: mocks.signOutGoogleCalendar,
}));

vi.mock("../lib/dateTime", () => ({
  formatLocalDateKey: (...args: unknown[]) => mocks.formatLocalDateKey(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isGoogleCalendarConfigured.mockReturnValue(true);
});

describe("CalendarView", () => {
  it("renders loading status while authentication is checked", async () => {
    mocks.isGoogleCalendarAuthenticated.mockReturnValue(new Promise(() => {})); // never resolves
    render(<CalendarView />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking Calendar connection…",
    );
  });

  it("keeps PageContainer and PageHeader mounted even during connection check", async () => {
    mocks.isGoogleCalendarAuthenticated.mockReturnValue(new Promise(() => {}));
    render(<CalendarView />);
    expect(
      screen.getByRole("heading", { name: "Calendar" }),
    ).toBeInTheDocument();
  });

  it("renders Couldn't check Calendar connection error with Retry when authentication fails", async () => {
    mocks.isGoogleCalendarAuthenticated.mockRejectedValue(new Error("network"));
    render(<CalendarView />);
    expect(
      await screen.findByText("Couldn't check Calendar connection."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("renders CalendarConnect when disconnected", async () => {
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    render(<CalendarView />);
    expect(
      await screen.findByText("Connect Google Calendar"),
    ).toBeInTheDocument();
  });

  it("shows setup state without checking keyring auth when the build is not configured", async () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(false);
    render(<CalendarView />);

    expect(
      await screen.findByText(
        "Google Calendar isn't configured in this build.",
      ),
    ).toBeInTheDocument();
    expect(mocks.isGoogleCalendarAuthenticated).not.toHaveBeenCalled();
  });
});
