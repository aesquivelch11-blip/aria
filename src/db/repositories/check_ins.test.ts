import { describe, expect, it, vi } from "vitest";

vi.mock("../index", () => ({ getDb: vi.fn() }));

import { getDb } from "../index";
import { getAllCheckIns } from "./check_ins";

it("gets all check-ins newest first", async () => {
  const select = vi.fn().mockResolvedValue([]);
  vi.mocked(getDb).mockResolvedValue({ select } as never);

  await getAllCheckIns();

  expect(select).toHaveBeenCalledWith(
    "SELECT * FROM check_ins ORDER BY date DESC, created_at DESC",
  );
});
