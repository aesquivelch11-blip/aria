import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyWindowsFailure } from "./verify-windows-environment.mjs";

test("labels a sharing violation as a locked executable", () => {
  assert.deepEqual(
    classifyWindowsFailure(
      "Access is denied (os error 5): target\\debug\\aria.exe",
    ),
    {
      code: 2,
      remediation:
        "Stop Aria.exe in Task Manager, then rerun npm run tauri build.",
    },
  );
});

test("labels a WebView2 absence", () => {
  assert.deepEqual(classifyWindowsFailure("WebView2 runtime not found"), {
    code: 3,
    remediation:
      "Install Microsoft Edge WebView2 Runtime, then rerun npm run tauri build.",
  });
});

test("labels a missing Rust component", () => {
  assert.deepEqual(classifyWindowsFailure("clippy component not installed"), {
    code: 4,
    remediation:
      "Run rustup component add clippy rustfmt, then rerun npm run verify.",
  });
});
