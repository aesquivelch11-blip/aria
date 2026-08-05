import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDate } from "./utils";

const utilsSource = readFileSync(resolve(process.cwd(), "src/lib/utils.ts"), "utf8");

describe("formatDate", () => {
  it("formats a date with the runtime locale", () => {
    const formatted = formatDate(new Date("2026-07-17T12:00:00"));
    expect(formatted).not.toBe("");
    expect(utilsSource).toContain("new Intl.DateTimeFormat(undefined");
    expect(utilsSource).not.toContain('new Intl.DateTimeFormat("en-US"');
  });
});
