import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IntentionLine } from "./IntentionLine";

vi.mock("../../db/repositories/meta", () => ({
  // Never-resolving promise keeps the component in its pre-load state.
  getMeta: vi.fn(() => new Promise(() => {})),
  setMeta: vi.fn(),
}));

describe("IntentionLine loading state", () => {
  it("renders a real ellipsis, not a literal escape sequence", () => {
    render(<IntentionLine />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading focus…");
    expect(status.textContent).not.toContain("\\u2026");
  });
});
