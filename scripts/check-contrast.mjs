import { readFile } from "node:fs/promises";
import { SEMANTIC_COLOR_TOKENS, readThemeTokens } from "./lib/theme-tokens.mjs";

const css = await readFile(
  new URL("../src/index.css", import.meta.url),
  "utf8",
);
const minimumTextRatio = 4.5;
const surfaceTokens = ["bg", "surface", "surface-elevated"];
const textTokens = [
  "text",
  "text-secondary",
  "text-tertiary",
  "accent",
  "success",
  "warning",
  "danger",
];

function linearize(channel) {
  const normalized = channel / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const channels = [1, 3, 5].map((index) =>
    Number.parseInt(hex.slice(index, index + 2), 16),
  );
  if (channels.some((channel) => Number.isNaN(channel))) {
    throw new Error(`luminance requires a 6-digit hex color, received: ${hex}`);
  }
  const [red, green, blue] = channels.map(linearize);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground, background) {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const failures = [];
let checkedPairs = 0;

for (const token of SEMANTIC_COLOR_TOKENS) {
  const mapping = new RegExp(
    `--color-${token}\\s*:\\s*var\\(--${token}\\)\\s*;`,
  );
  if (!mapping.test(css)) {
    failures.push(
      `Tailwind mapping missing: --color-${token}: var(--${token});`,
    );
  }
}

for (const theme of ["light", "dark"]) {
  let tokens;
  try {
    tokens = readThemeTokens(css, theme);
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
    continue;
  }

  for (const textToken of textTokens) {
    for (const surfaceToken of surfaceTokens) {
      checkedPairs += 1;
      const ratio = contrastRatio(tokens[textToken], tokens[surfaceToken]);
      if (ratio < minimumTextRatio) {
        failures.push(
          `${theme}: --${textToken} on --${surfaceToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
        );
      }
    }
  }

  for (const accentToken of ["accent", "accent-hover"]) {
    checkedPairs += 1;
    const ratio = contrastRatio(
      tokens["accent-foreground"],
      tokens[accentToken],
    );
    if (ratio < minimumTextRatio) {
      failures.push(
        `${theme}: --accent-foreground on --${accentToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
      );
    }
  }

  checkedPairs += 1;
  const dangerRatio = contrastRatio(tokens["danger-foreground"], tokens.danger);
  if (dangerRatio < minimumTextRatio) {
    failures.push(
      `${theme}: --danger-foreground on --danger is ${dangerRatio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
    );
  }
}

if (failures.length > 0) {
  console.error(
    `Contrast check failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`,
  );
  process.exitCode = 1;
} else {
  console.log(`Contrast check passed: ${checkedPairs} pairs across 2 themes.`);
}
