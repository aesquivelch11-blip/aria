import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarStep } from "./CalendarStep";

const mocks = vi.hoisted(() => ({
  isConfigured: vi.fn(),
  authenticate: vi.fn(),
}));

vi.mock("../../../lib/calendar/googleCalendar", () => ({
  googleCalendarProvider: {
    isConfigured: mocks.isConfigured,
    authenticate: mocks.authenticate,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isConfigured.mockReturnValue(true);
});

describe("CalendarStep", () => {
  it("shows a skippable setup message when the build is not configured", () => {
    mocks.isConfigured.mockReturnValue(false);
    render(<CalendarStep onNext={vi.fn()} />);

    expect(screen.getByText(/Calendar sync isn't available in this build/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Calendar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument();
  });

  it("renders a stable error when OAuth throws", async () => {
    mocks.authenticate.mockRejectedValue(new Error("raw OAuth detail"));
    render(<CalendarStep onNext={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));

    expect(await screen.findByText("Couldn't connect Google Calendar. You can connect later in Settings.")).toBeInTheDocument();
    expect(screen.queryByText(/raw OAuth detail/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Error:/)).not.toBeInTheDocument();
  });
});
