import assert from "node:assert/strict";
import { test } from "node:test";
import { validateCapturePackage } from "./check-capture-package.mjs";

function fixture(overrides = {}) {
  return {
    captureHtmlExists: true,
    tauriConf: {
      app: {
        windows: [
          { label: "main", url: "index.html", visible: true },
          { label: "capture", url: "capture.html", visible: false },
        ],
      },
    },
    capability: {
      windows: ["capture"],
      permissions: ["core:window:allow-hide", "sql:allow-load"],
    },
    ...overrides,
  };
}

test("requires capture.html and the minimum capture permissions", () => {
  assert.throws(
    () =>
      validateCapturePackage(
        fixture({
          capability: {
            windows: ["capture"],
            permissions: ["core:window:allow-hide", "sql:allow-load"],
          },
        }),
      ),
    /missing sql:allow-execute/,
  );
});

test("rejects a missing capture Vite entry", () => {
  assert.throws(
    () => validateCapturePackage(fixture({ captureHtmlExists: false })),
    /capture\.html/,
  );
});

test("rejects forbidden permissions in the capture capability", () => {
  assert.throws(
    () =>
      validateCapturePackage(
        fixture({
          capability: {
            windows: ["capture"],
            permissions: [
              "core:window:allow-hide",
              "sql:allow-load",
              "sql:allow-execute",
              "dialog:allow-open",
            ],
          },
        }),
      ),
    /dialog:allow-open/,
  );
});

test("passes with capture.html, window, and least-privilege permissions", () => {
  const result = validateCapturePackage(
    fixture({
      capability: {
        windows: ["capture"],
        permissions: [
          "core:window:allow-hide",
          "sql:allow-load",
          "sql:allow-execute",
        ],
      },
    }),
  );
  assert.equal(result.captureHtml, true);
  assert.equal(result.captureWindow, true);
  assert.deepEqual(result.permissions, [
    "core:window:allow-hide",
    "sql:allow-load",
    "sql:allow-execute",
  ]);
});
