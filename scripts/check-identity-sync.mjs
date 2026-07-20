import { readFile } from "node:fs/promises";
import { readThemeTokens } from "./lib/theme-tokens.mjs";

const css = await readFile(
  new URL("../src/index.css", import.meta.url),
  "utf8",
);
const rain = await readFile(
  new URL("../src/components/ambience/rainScene.ts", import.meta.url),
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

function readScrim(paletteName) {
  const block = rain.match(
    new RegExp(
      `export const ${paletteName}_PALETTE[\\s\\S]*?scrim:\\s*"(#[0-9a-f]{6})"`,
      "i",
    ),
  );
  return block?.[1].toLowerCase();
}

const darkScrim = readScrim("DARK");
const lightScrim = readScrim("LIGHT");
if (darkScrim !== dark.bg)
  failures.push(
    `dark rain scrim expected ${dark.bg}, received ${darkScrim ?? "missing"}`,
  );
if (lightScrim !== light.bg)
  failures.push(
    `light rain scrim expected ${light.bg}, received ${lightScrim ?? "missing"}`,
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
