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

  it("uses contextual copy and a polite status region when requested", () => {
    const onRetry = vi.fn();
    render(
      <LoadErrorNotice
        message="Couldn't load today's tasks."
        onRetry={onRetry}
        retryLabel="Retry tasks"
        announce="polite"
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Couldn't load today's tasks.",
    );
    const retry = screen.getByRole("button", { name: "Retry tasks" });
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("keeps assertive Retry behavior by default", () => {
    render(<LoadErrorNotice message="Couldn't load." onRetry={vi.fn()} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
