import { describe, expect, it } from "vitest";
import { canDeleteOption, isNumericColumnType, typeChangeKeepsValues, valueAfterOptionDelete, valueAfterRatingMaxShrink } from "./databaseSchemaEdits";

describe("typeChangeKeepsValues", () => {
  it("keeps values when the type is unchanged", () => {
    expect(typeChangeKeepsValues("select", "select")).toBe(true);
  });

  it("keeps values when converting to text", () => {
    expect(typeChangeKeepsValues("select", "text")).toBe(true);
    expect(typeChangeKeepsValues("number", "text")).toBe(true);
    expect(typeChangeKeepsValues("relation", "text")).toBe(true);
  });

  it("keeps values between numeric types", () => {
    expect(typeChangeKeepsValues("number", "currency")).toBe(true);
    expect(typeChangeKeepsValues("currency", "rating")).toBe(true);
    expect(typeChangeKeepsValues("rating", "number")).toBe(true);
  });

  it("clears values for every other change", () => {
    expect(typeChangeKeepsValues("text", "number")).toBe(false);
    expect(typeChangeKeepsValues("text", "select")).toBe(false);
    expect(typeChangeKeepsValues("select", "relation")).toBe(false);
    expect(typeChangeKeepsValues("number", "date")).toBe(false);
  });

  it("recognizes numeric column types", () => {
    expect(isNumericColumnType("rating")).toBe(true);
    expect(isNumericColumnType("text")).toBe(false);
  });
});

describe("canDeleteOption", () => {
  it("blocks deleting the last option", () => {
    expect(canDeleteOption(1)).toBe(false);
    expect(canDeleteOption(2)).toBe(true);
  });
});

describe("valueAfterOptionDelete", () => {
  it("clears a select cell that held the deleted option", () => {
    expect(valueAfterOptionDelete("opt_a", "select", "opt_a")).toBeNull();
    expect(valueAfterOptionDelete("opt_b", "select", "opt_a")).toBe("opt_b");
  });

  it("removes only the deleted option from a multi_select cell", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_a", "opt_b"]), "multi_select", "opt_a")).toBe(
      JSON.stringify(["opt_b"]),
    );
  });

  it("clears a multi_select cell when the last remaining option is deleted", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_a"]), "multi_select", "opt_a")).toBeNull();
  });

  it("leaves cells that do not reference the option unchanged", () => {
    expect(valueAfterOptionDelete(JSON.stringify(["opt_b"]), "multi_select", "opt_a")).toBe(
      JSON.stringify(["opt_b"]),
    );
    expect(valueAfterOptionDelete(null, "select", "opt_a")).toBeNull();
  });
});

describe("valueAfterRatingMaxShrink", () => {
  it("clears values above the new max", () => {
    expect(valueAfterRatingMaxShrink("5", 3)).toBeNull();
  });

  it("keeps values at or below the new max", () => {
    expect(valueAfterRatingMaxShrink("3", 3)).toBe("3");
    expect(valueAfterRatingMaxShrink("1", 3)).toBe("1");
  });

  it("leaves empty or non-numeric values unchanged", () => {
    expect(valueAfterRatingMaxShrink(null, 3)).toBeNull();
    expect(valueAfterRatingMaxShrink("", 3)).toBe("");
    expect(valueAfterRatingMaxShrink("abc", 3)).toBe("abc");
  });
});
