import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HighlightedSnippet } from "./HighlightedSnippet";

describe("HighlightedSnippet", () => {
  it("renders highlights as <mark> elements and escapes HTML", () => {
    render(
      <HighlightedSnippet
        snippet={'<img src=x onerror=alert(1)> \u0001milk\u0002'}
      />,
    );
    expect(screen.getByText("milk").tagName).toBe("MARK");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText(/<img src=x/)).toBeInTheDocument();
  });
});
