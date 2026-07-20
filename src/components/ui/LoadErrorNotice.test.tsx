import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadErrorNotice } from "./LoadErrorNotice";

describe("LoadErrorNotice", () => {
  it("announces the message and retries on demand", () => {
    const onRetry = vi.fn();
    render(
      <LoadErrorNotice message="Couldn't load guardrails." onRetry={onRetry} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't load guardrails.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
