import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarConnect } from "./CalendarConnect";

const mocks = vi.hoisted(() => ({
  isGoogleCalendarConfigured: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
}));

vi.mock("../../lib/calendar/googleCalendar", () => ({
  isGoogleCalendarConfigured: mocks.isGoogleCalendarConfigured,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isGoogleCalendarConfigured.mockReturnValue(true);
});

describe("CalendarConnect", () => {
  it("renders a stable, user-facing error without Error: prefix or raw exception text", async () => {
    mocks.authenticateGoogleCalendar.mockRejectedValue(
      new Error("raw exception detail"),
    );
    const onConnected = vi.fn();
    render(<CalendarConnect onConnected={onConnected} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));

    await waitFor(() => {
      expect(
        screen.getByText("Couldn't connect Google Calendar. Try again."),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText("Error:")).not.toBeInTheDocument();
    expect(screen.queryByText("raw exception detail")).not.toBeInTheDocument();
  });

  it("explains when Google Calendar is not configured and hides Connect", () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(false);
    render(<CalendarConnect onConnected={vi.fn()} />);

    expect(
      screen.getByText("Google Calendar isn't configured in this build."),
    ).toBeInTheDocument();
    expect(screen.getByText(/VITE_GOOGLE_CLIENT_ID/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Connect Calendar" }),
    ).not.toBeInTheDocument();
    expect(mocks.authenticateGoogleCalendar).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Google Calendar isn't configured in this build.",
    );
  });

  it("uses h3 heading level for the connect prompt", async () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(true);
    render(<CalendarConnect onConnected={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Connect Google Calendar",
    );
  });

  it("reads and writes events text in empty variant", () => {
    render(<CalendarConnect onConnected={vi.fn()} />);
    expect(
      screen.getByText(/reads and writes your primary calendar/i),
    ).toBeInTheDocument();
  });

  it("renders banner variant with compact layout", () => {
    render(<CalendarConnect onConnected={vi.fn()} variant="banner" />);
    expect(screen.getByText(/Connect your Google Calendar/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3 }),
    ).not.toBeInTheDocument();
  });
});
