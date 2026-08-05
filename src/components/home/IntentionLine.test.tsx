import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as metaRepo from "../../db/repositories/meta";
import { IntentionLine } from "./IntentionLine";

vi.mock("../../db/repositories/meta", () => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
}));

describe("IntentionLine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(metaRepo.getMeta).mockResolvedValue(null);
  });

  it("announces saving and saved states", async () => {
    let resolveSave!: () => void;
    vi.mocked(metaRepo.setMeta).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSave = resolve;
      }),
    );

    render(<IntentionLine />);

    const input = await screen.findByLabelText("Today's focus");
    fireEvent.change(input, { target: { value: "Finish the release notes" } });
    fireEvent.blur(input);

    expect(screen.getByText("Saving\u2026")).toBeInTheDocument();

    await act(async () => {
      resolveSave();
    });

    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(metaRepo.setMeta).toHaveBeenCalledWith(
      "daily-intention",
      expect.stringContaining("Finish the release notes"),
    );
  });

  it("keeps edited text and announces a save error", async () => {
    vi.mocked(metaRepo.setMeta).mockRejectedValue(new Error("write failed"));

    render(<IntentionLine />);

    const input = await screen.findByLabelText("Today's focus");
    fireEvent.change(input, { target: { value: "Protect deep work" } });
    fireEvent.blur(input);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save focus.",
    );
    expect(input).toHaveValue("Protect deep work");
  });

  it("renders an editable field when loading fails", async () => {
    vi.mocked(metaRepo.getMeta).mockRejectedValue(new Error("read failed"));

    render(<IntentionLine />);

    expect(await screen.findByLabelText("Today's focus")).toHaveValue("");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Couldn't load focus.",
    );
  });
});
