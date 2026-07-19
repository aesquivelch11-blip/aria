import assert from "node:assert/strict";
import { test } from "node:test";
import { runGates } from "./verify.mjs";

test("stops at the named failing gate and returns its status", async () => {
  const result = await runGates([
    { name: "build", command: ["node", "-e", "process.exit(2)"] },
    { name: "tests", command: ["node", "-e", "process.exit(0)"] },
  ]);
  assert.deepEqual(result, { ok: false, failedGate: "build", status: 2 });
});

test("returns ok when every gate exits zero", async () => {
  const result = await runGates([
    { name: "a", command: ["node", "-e", "process.exit(0)"] },
    { name: "b", command: ["node", "-e", "process.exit(0)"] },
  ]);
  assert.deepEqual(result, { ok: true, failedGate: null, status: 0 });
});
