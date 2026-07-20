import { describe, expect, it } from "vitest";
import { getNextOccurrence, parseRecurrenceRule } from "./recurrence";

describe("recurrence", () => {
  it("parseRecurrenceRule returns null for null input", () => {
    expect(parseRecurrenceRule(null)).toBeNull();
    expect(parseRecurrenceRule("")).toBeNull();
  });

  it("parseRecurrenceRule parses valid JSON", () => {
    const rule = parseRecurrenceRule('{"type":"weekly","interval":2}');
    expect(rule).toEqual({ type: "weekly", interval: 2 });
  });

  it("getNextOccurrence returns null for null rule", () => {
    expect(getNextOccurrence(null, "2026-07-13")).toBeNull();
  });

  it("getNextOccurrence daily adds interval days", () => {
    const next = getNextOccurrence(
      { type: "daily", interval: 1 },
      "2026-07-13",
    );
    expect(next).toBe("2026-07-14");
  });

  it("getNextOccurrence daily with interval 3", () => {
    const next = getNextOccurrence(
      { type: "daily", interval: 3 },
      "2026-07-13",
    );
    expect(next).toBe("2026-07-16");
  });

  it("getNextOccurrence weekly adds 7 * interval days", () => {
    const next = getNextOccurrence(
      { type: "weekly", interval: 1 },
      "2026-07-13",
    );
    expect(next).toBe("2026-07-20");
  });

  it("getNextOccurrence weekly with interval 2", () => {
    const next = getNextOccurrence(
      { type: "weekly", interval: 2 },
      "2026-07-13",
    );
    expect(next).toBe("2026-07-27");
  });

  it("getNextOccurrence monthly adds one month", () => {
    const next = getNextOccurrence(
      { type: "monthly", interval: 1 },
      "2026-07-13",
    );
    expect(next).toBe("2026-08-13");
  });

  it("getNextOccurrence monthly handles year boundary", () => {
    const next = getNextOccurrence(
      { type: "monthly", interval: 1 },
      "2026-12-15",
    );
    expect(next).toBe("2027-01-15");
  });

  it("rejects unsupported recurrence types and non-positive intervals", () => {
    expect(parseRecurrenceRule('{"type":"yearly","interval":1}')).toBeNull();
    expect(parseRecurrenceRule('{"type":"daily","interval":0}')).toBeNull();
    expect(parseRecurrenceRule('{"type":"daily","interval":-1}')).toBeNull();
  });

  it("clamps monthly recurrence to the last valid day", () => {
    expect(
      getNextOccurrence(
        { type: "monthly", interval: 1, anchorDay: 31 },
        "2026-01-31",
      ),
    ).toBe("2026-02-28");
    expect(
      getNextOccurrence(
        { type: "monthly", interval: 1, anchorDay: 31 },
        "2026-02-28",
      ),
    ).toBe("2026-03-31");
  });
});
