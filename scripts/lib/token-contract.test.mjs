import { describe, expect, it } from "vitest";
import { inspectTokenLine } from "./token-contract.mjs";

const inspect = (line, file = "src/components/Test.tsx") =>
  inspectTokenLine({ file, line, lineNumber: 7 }).map(({ rule }) => rule);

describe("token contract source rules", () => {
  it("rejects raw component colors", () => {
    expect(inspect('<div className="bg-[#123456]" />')).toContain("raw-color");
  });

  it("rejects noncanonical shadows and semantic alpha classes", () => {
    expect(inspect('<div className="shadow-xl bg-accent/10" />')).toEqual(
      expect.arrayContaining(["shadow-vocabulary", "semantic-alpha"]),
    );
  });

  it("rejects bare radius and arbitrary type size", () => {
    expect(inspect('<span className="rounded text-[11px]" />')).toEqual(
      expect.arrayContaining(["bare-radius", "arbitrary-type-size"]),
    );
  });

  it("allows canonical tokens and the rain artwork exception", () => {
    expect(
      inspect(
        '<div className="rounded-md bg-accent-surface-selected shadow-lift" />',
      ),
    ).toEqual([]);
    expect(
      inspect('skyTop: "#141a17",', "src/components/ambience/rainScene.ts"),
    ).toEqual([]);
  });
});
