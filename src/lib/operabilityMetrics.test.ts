import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../db/repositories/meta", () => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
}));

vi.mock("./dateTime", () => ({
  formatLocalDateKey: vi.fn().mockReturnValue("2026-07-18"),
}));

describe("operabilityMetrics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores only the metric name, count, sum, max, and ISO day", async () => {
    const { recordLocalMetric } = await import("./operabilityMetrics");
    const { setMeta, getMeta } = await import("../db/repositories/meta");
    vi.mocked(getMeta).mockResolvedValue(null);

    await recordLocalMetric("notes-list-query-ms", 12.4);

    expect(setMeta).toHaveBeenCalledWith(
      "perf:2026-07-18:notes-list-query-ms",
      JSON.stringify({ count: 1, sumMs: 12.4, maxMs: 12.4 }),
    );
  });

  it("does not write when DEV is false", async () => {
    vi.stubEnv("DEV", false);
    const { recordLocalMetric } = await import("./operabilityMetrics");
    const { setMeta } = await import("../db/repositories/meta");

    await recordLocalMetric("calendar-network-ms", 1);
    expect(setMeta).not.toHaveBeenCalled();
  });
});
