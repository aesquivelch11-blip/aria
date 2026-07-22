import { readFile } from "node:fs/promises";
import { readThemeTokens } from "./lib/theme-tokens.mjs";

const css = await readFile(
  new URL("../src/index.css", import.meta.url),
  "utf8",
);
const ambience = await readFile(
  new URL("../src/components/ambience/AmbienceLayer.tsx", import.meta.url),
  "utf8",
);
const mark = await readFile(
  new URL("../src-tauri/icons/aria-mark.svg", import.meta.url),
  "utf8",
);
const dark = readThemeTokens(css, "dark");
const light = readThemeTokens(css, "light");
const failures = [];

const fills = [...mark.matchAll(/fill="(#[0-9a-f]{6})"/gi)].map((match) =>
  match[1].toLowerCase(),
);
if (fills[0] !== dark.bg)
  failures.push(
    `native mark background expected ${dark.bg}, received ${fills[0] ?? "missing"}`,
  );
if (fills[1] !== dark.accent)
  failures.push(
    `native mark glyph expected ${dark.accent}, received ${fills[1] ?? "missing"}`,
  );

/** Convert an rgba(r, g, b, a) string to its hex equivalent (#rrggbb). */
function rgbaToHex(rgba) {
  const match = rgba.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*[\d.]+\s*\)/);
  if (!match) return null;
  const r = Number.parseInt(match[1], 10);
  const g = Number.parseInt(match[2], 10);
  const b = Number.parseInt(match[3], 10);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

const darkScrimMatch = ambience.match(/dark:\s*"(rgba\([^)]+\))"/);
const lightScrimMatch = ambience.match(/light:\s*"(rgba\([^)]+\))"/);

const darkScrimHex = darkScrimMatch ? rgbaToHex(darkScrimMatch[1]) : null;
const lightScrimHex = lightScrimMatch ? rgbaToHex(lightScrimMatch[1]) : null;

if (darkScrimHex !== dark.bg)
  failures.push(
    `dark rain scrim expected ${dark.bg}, received ${darkScrimHex ?? "missing"}`,
  );
if (lightScrimHex !== light.bg)
  failures.push(
    `light rain scrim expected ${light.bg}, received ${lightScrimHex ?? "missing"}`,
  );

if (failures.length) {
  console.error(
    `Identity sync check failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`,
  );
  process.exitCode = 1;
} else {
  console.log(
    "Identity sync check passed: native mark and rain scrims match theme tokens.",
  );
}
