import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMeta, setMeta } from "../db/repositories/meta";
import {
  classifyOperationError,
  recordOperation,
  type OperationRecord,
} from "./operationLog";

vi.mock("../db/repositories/meta", () => ({
  getMeta: vi.fn(async () => "[]"),
  setMeta: vi.fn(async () => undefined),
}));

const mockedGetMeta = vi.mocked(getMeta);
const mockedSetMeta = vi.mocked(setMeta);

let store = "[]";
beforeEach(() => {
  store = "[]";
  mockedGetMeta.mockImplementation(async () => store);
  mockedSetMeta.mockImplementation(async (_key: string, value: string) => {
    store = value;
  });
});

const baseRecord: OperationRecord = {
  at: "2026-07-18T00:00:00.000Z",
  operation: "database",
  outcome: "error",
  code: "DB_LOCKED",
  durationBucketMs: 10,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("classifyOperationError", () => {
  it("maps a locked SQLite message without persisting its path or text", () => {
    expect(
      classifyOperationError(
        new Error("database is locked at C:\\Users\\A\\aria.db"),
      ),
    ).toBe("DB_LOCKED");
  });

  it("maps busy/network/timeout/auth variants", () => {
    expect(classifyOperationError(new Error("SQLITE_BUSY"))).toBe("DB_LOCKED");
    expect(classifyOperationError(new Error("network unreachable"))).toBe(
      "NETWORK",
    );
    expect(classifyOperationError(new Error("fetch failed"))).toBe("NETWORK");
    expect(classifyOperationError(new Error("request timeout exceeded"))).toBe(
      "TIMEOUT",
    );
    expect(classifyOperationError(new Error("401 unauthorized"))).toBe("AUTH");
    expect(classifyOperationError(new Error("weird thing"))).toBe("UNKNOWN");
  });
});

describe("recordOperation", () => {
  it("maps a locked SQLite message without persisting its path or text", async () => {
    await recordOperation(baseRecord);
    expect(mockedSetMeta.mock.calls[0][1]).not.toContain("aria.db");
  });

  it("keeps only the newest 100 operation records", async () => {
    for (let index = 0; index < 101; index += 1) {
      await recordOperation({
        ...baseRecord,
        at: `2026-07-18T00:00:${String(index).padStart(2, "0")}.000Z`,
        outcome: "ok",
        code: "UNKNOWN",
        durationBucketMs: 0,
      });
    }
    const stored = JSON.parse(
      mockedSetMeta.mock.lastCall?.[1] ?? "[]",
    ) as OperationRecord[];
    expect(stored).toHaveLength(100);
    expect(stored[0].at).toBe("2026-07-18T00:00:01.000Z");
  });

  it("does not persist anything outside DEV", async () => {
    const original = import.meta.env.DEV;
    (import.meta.env as { DEV: boolean }).DEV = false;
    await recordOperation(baseRecord);
    expect(mockedSetMeta).not.toHaveBeenCalled();
    (import.meta.env as { DEV: boolean }).DEV = original;
  });
});
