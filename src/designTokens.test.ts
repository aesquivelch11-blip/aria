import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

describe("design token source contract", () => {
  it("ships a real Bricolage Grotesque 500 face", () => {
    expect(
      existsSync(
        resolve(process.cwd(), "public/fonts/BricolageGrotesque-Medium.woff2"),
      ),
    ).toBe(true);
    expect(css).toContain('src: url("/fonts/BricolageGrotesque-Medium.woff2")');
    expect(css).toMatch(/font-weight:\s*500/);
  });

  it("publishes primitive radius aliases", () => {
    expect(css).toContain("--radius-micro: 4px;");
    expect(css).toContain("--radius-sm: 10px;");
    expect(css).toContain("--radius-md: 12px;");
    expect(css).toContain("--radius-lg: 16px;");
  });

  it("publishes standard layout values", () => {
    expect(css).toContain("--spacing-card-comfortable: 1.25rem;");
    expect(css).toContain("--layout-rail-compact: 16rem;");
    expect(css).toContain("--layout-rail-standard: 18rem;");
  });

  it("maps semantic radii onto the primitive scale", () => {
    expect(css).toContain("--radius-input: var(--radius-sm);");
    expect(css).toContain("--radius-button: var(--radius-md);");
    expect(css).toContain("--radius-card: var(--radius-lg);");
  });

  it("names repeated semantic state composites", () => {
    for (const token of [
      "accent-surface-subtle",
      "accent-surface-selected",
      "accent-border-subtle",
      "accent-border-hover",
      "danger-surface",
      "danger-border",
      "warning-surface",
      "warning-border",
    ]) {
      expect(css).toContain(`--color-${token}:`);
    }
  });

  it("names overlay, disabled-text, and muted-border opacity roles", () => {
    expect(css).toContain("--color-surface-overlay:");
    expect(css).toContain("--color-text-disabled:");
    expect(css).toContain("--color-border-muted:");
  });

  it("uses logical properties for prose blockquotes", () => {
    expect(css).toContain(
      "border-inline-start: 3px solid var(--color-accent);",
    );
    expect(css).toContain("padding-inline-start: 1rem;");
    expect(css).not.toContain("border-left: 3px");
    expect(css).not.toContain("padding: 0.2rem 0 0.2rem 1rem");
  });
});
