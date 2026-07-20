import { describe, expect, it } from "vitest";
import { SEMANTIC_COLOR_TOKENS, readThemeTokens } from "./theme-tokens.mjs";

describe("theme token parser", () => {
  it("reads hex and rgba values from a combined theme selector", () => {
    const css = `
      :root[data-theme="dark"],
      [data-theme-preview="dark"] {
        --bg: #171917;
        --accent: #9fc0ad;
        --scrim: rgba(0, 0, 0, 0.30);
      }
    `;

    expect(readThemeTokens(css, "dark")).toEqual({
      bg: "#171917",
      accent: "#9fc0ad",
      scrim: "rgba(0, 0, 0, 0.30)",
    });
  });

  it("throws a precise error when a theme block is missing", () => {
    expect(() => readThemeTokens(":root {}", "light")).toThrow(
      "Missing theme block: light",
    );
  });

  it("publishes the required semantic UI roles", () => {
    expect(SEMANTIC_COLOR_TOKENS).toEqual([
      "bg",
      "surface",
      "surface-elevated",
      "border",
      "text",
      "text-secondary",
      "text-tertiary",
      "accent",
      "accent-hover",
      "accent-foreground",
      "success",
      "warning",
      "danger",
      "danger-foreground",
    ]);
  });
});
