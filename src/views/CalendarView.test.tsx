import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { CalendarView } from "./CalendarView";

const mocks = vi.hoisted(() => ({
  isConfigured: vi.fn(),
  isAuthenticated: vi.fn(),
  getEventsForDate: vi.fn(),
  authenticate: vi.fn(),
  signOut: vi.fn(),
  formatLocalDateKey: vi.fn().mockReturnValue("2026-07-15"),
}));

vi.mock("../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    isConfigured: mocks.isConfigured,
    isAuthenticated: mocks.isAuthenticated,
    getEventsForDate: mocks.getEventsForDate,
    authenticate: mocks.authenticate,
    signOut: mocks.signOut,
  },
}));

vi.mock("../lib/dateTime", () => ({
  formatLocalDateKey: (...args: unknown[]) => mocks.formatLocalDateKey(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isConfigured.mockReturnValue(true);
});

describe("CalendarView", () => {
  it("renders loading status while authentication is checked", async () => {
    mocks.isAuthenticated.mockReturnValue(new Promise(() => {})); // never resolves
    render(<CalendarView />);
    expect(screen.getByRole("status")).toHaveTextContent("Checking Calendar connection…");
  });

  it("renders Couldn't check Calendar connection error with Retry when authentication fails", async () => {
    mocks.isAuthenticated.mockRejectedValue(new Error("network"));
    render(<CalendarView />);
    expect(await screen.findByText("Couldn't check Calendar connection.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("renders CalendarConnect when disconnected", async () => {
    mocks.isAuthenticated.mockResolvedValue(false);
    render(<CalendarView />);
    expect(await screen.findByText("Connect Google Calendar")).toBeInTheDocument();
  });

  it("shows setup state without checking keyring auth when the build is not configured", async () => {
    mocks.isConfigured.mockReturnValue(false);
    render(<CalendarView />);

    expect(await screen.findByText("Google Calendar isn't configured in this build.")).toBeInTheDocument();
    expect(mocks.isAuthenticated).not.toHaveBeenCalled();
  });
});
