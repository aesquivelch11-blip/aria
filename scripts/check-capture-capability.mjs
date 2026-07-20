import { readFile } from "node:fs/promises";
const capability = JSON.parse(
  await readFile("src-tauri/capabilities/capture.json", "utf8"),
);
const permissions = capability.permissions ?? [];
if (permissions.some((permission) => permission.startsWith("sql:"))) {
  throw new Error("capture capability must not grant any sql:* permission");
}
if (!permissions.includes("core:window:allow-hide")) {
  throw new Error("capture capability must retain core:window:allow-hide");
}
