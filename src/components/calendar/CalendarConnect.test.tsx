import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { CalendarConnect } from "./CalendarConnect";

const mocks = vi.hoisted(() => ({
  isConfigured: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("../../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    isConfigured: mocks.isConfigured,
    authenticate: mocks.authenticate,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isConfigured.mockReturnValue(true);
});

describe("CalendarConnect", () => {
  it("renders a stable, user-facing error without Error: prefix or raw exception text", async () => {
    mocks.authenticate.mockRejectedValue(new Error("raw exception detail"));
    const onConnected = vi.fn();
    render(<CalendarConnect onConnected={onConnected} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));

    await waitFor(() => {
      expect(screen.getByText("Couldn't connect Google Calendar. Try again.")).toBeInTheDocument();
    });
    expect(screen.queryByText("Error:")).not.toBeInTheDocument();
    expect(screen.queryByText("raw exception detail")).not.toBeInTheDocument();
  });

  it("explains when Google Calendar is not configured and hides Connect", () => {
    mocks.isConfigured.mockReturnValue(false);
    render(<CalendarConnect onConnected={vi.fn()} />);

    expect(screen.getByText("Google Calendar isn't configured in this build.")).toBeInTheDocument();
    expect(screen.getByText(/VITE_GOOGLE_CLIENT_ID/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Calendar" })).not.toBeInTheDocument();
    expect(mocks.authenticate).not.toHaveBeenCalled();
  });
});
