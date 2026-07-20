import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { CheckInHistory } from "./CheckInHistory";

vi.mock("../../../db/repositories/check_ins", () => ({
  getAllCheckIns: vi.fn().mockResolvedValue([
    {
      id: 12,
      type: "monthly",
      date: "2026-07-01",
      content_markdown: "## Reflection\nBody",
      created_at: "2026-07-01T12:00:00Z",
    },
  ]),
  deleteCheckIn: vi.fn().mockResolvedValue(undefined),
}));

describe("CheckInHistory", () => {
  it("renders and confirms deletion of saved check-ins", async () => {
    render(<CheckInHistory />);
    expect(await screen.findByText("Monthly check-in")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete check-in" }));
    expect(checkInsRepo.deleteCheckIn).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Delete check-in permanently" }),
    );

    await waitFor(() =>
      expect(checkInsRepo.deleteCheckIn).toHaveBeenCalledWith(12),
    );
  });
});
