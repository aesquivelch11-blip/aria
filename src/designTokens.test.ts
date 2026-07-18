import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

describe("design token source contract", () => {
  it("ships a real Bricolage Grotesque 500 face", () => {
    expect(
      existsSync(resolve(process.cwd(), "public/fonts/BricolageGrotesque-Medium.woff2")),
    ).toBe(true);
    expect(css).toContain('src: url("/fonts/BricolageGrotesque-Medium.woff2")');
    expect(css).toMatch(/font-weight:\s*500/);
  });
});
