import { describe, expect, it } from "vitest";
import {
  isAllowedNoteUrl,
  markdownToHtml,
  sanitizePastedHtml,
} from "./markdown";

describe("markdown ingress sanitization", () => {
  it("removes executable markup and unsafe URLs from stored markdown", () => {
    const html = markdownToHtml(
      "[bad](javascript:alert(1))<img src=x onerror=alert(1)><script>alert(1)</script>",
    );
    expect(html).not.toMatch(/script|onerror|javascript:|<img/i);
  });
  it("keeps only approved note links", () => {
    expect(isAllowedNoteUrl("https://example.com/a")).toBe(true);
    expect(isAllowedNoteUrl("mailto:hello@example.com")).toBe(true);
    expect(isAllowedNoteUrl("#heading")).toBe(true);
    expect(isAllowedNoteUrl("/local")).toBe(false);
    expect(isAllowedNoteUrl("data:text/html,x")).toBe(false);
  });
});
