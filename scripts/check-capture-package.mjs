import { readFile } from "node:fs/promises";
import { join } from "node:path";

const REQUIRED_PERMISSIONS = [
  "core:window:allow-hide",
  "sql:allow-load",
  "sql:allow-execute",
];
const FORBIDDEN_PERMISSIONS = [
  "sql:default",
  "dialog:default",
  "dialog:allow-open",
  "fs:default",
  "fs:allow-read-file",
  "notification:default",
  "global-shortcut:default",
  "shell:default",
  "shell:allow-open",
  "http:allow-fetch",
  "http:default",
];

export function validateCapturePackage({
  captureHtmlExists,
  tauriConf,
  capability,
}) {
  if (!captureHtmlExists) throw new Error("capture.html asset missing in dist");

  const captureWindow = (tauriConf.app?.windows ?? []).find(
    (window) => window.label === "capture",
  );
  if (!captureWindow) throw new Error("capture window missing in tauri.conf.json");
  if (captureWindow.url !== "capture.html") {
    throw new Error("capture window url must be capture.html");
  }
  if (captureWindow.visible !== false) {
    throw new Error("capture window must be invisible");
  }

  if (
    !Array.isArray(capability.windows) ||
    !capability.windows.includes("capture")
  ) {
    throw new Error("capture capability must target the capture window");
  }
  const permissions = capability.permissions ?? [];
  for (const required of REQUIRED_PERMISSIONS) {
    if (!permissions.includes(required)) {
      throw new Error(`missing ${required}`);
    }
  }
  for (const forbidden of FORBIDDEN_PERMISSIONS) {
    if (permissions.includes(forbidden)) {
      throw new Error(`capture capability must not grant ${forbidden}`);
    }
  }

  return {
    captureHtml: true,
    captureWindow: true,
    permissions: REQUIRED_PERMISSIONS,
  };
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

export async function checkCapturePackage(config = {}) {
  const {
    captureHtmlPath = join("dist", "capture.html"),
    tauriConfPath = "src-tauri/tauri.conf.json",
    captureCapabilityPath = "src-tauri/capabilities/capture.json",
  } = config;

  let captureHtmlExists = true;
  try {
    await readFile(captureHtmlPath, "utf8");
  } catch {
    captureHtmlExists = false;
  }

  const tauriConf = await readJson(tauriConfPath);
  const capability = await readJson(captureCapabilityPath);

  return validateCapturePackage({ captureHtmlExists, tauriConf, capability });
}

async function main() {
  const result = await checkCapturePackage();
  console.log(
    `CAPTURE PACKAGE GREEN: capture.html present, capture window configured, ${result.permissions.length} least-privilege permissions.`,
  );
}

main().catch((error) => {
  console.error(`CAPTURE PACKAGE FAILED: ${error.message}`);
  process.exit(1);
});
