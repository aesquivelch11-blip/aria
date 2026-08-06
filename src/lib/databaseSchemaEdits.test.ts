import { describe, expect, it } from "vitest";
import { isNumericColumnType, typeChangeKeepsValues } from "./databaseSchemaEdits";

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
