import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../src/index.css", import.meta.url), "utf8");
const minimumTextRatio = 4.5;

const expectedPalettes = {
  light: {
    bg: "#f3f4f2",
    surface: "#fafbf9",
    "surface-elevated": "#ffffff",
    border: "#d8ded9",
    text: "#262b27",
    "text-secondary": "#545b55",
    "text-tertiary": "#616861",
    accent: "#47695a",
    "accent-hover": "#3a584a",
    "accent-foreground": "#ffffff",
    success: "#4b7457",
    warning: "#8a642b",
    danger: "#8a3b41",
  },
  dark: {
    bg: "#171917",
    surface: "#1e211f",
    "surface-elevated": "#262a27",
    border: "#39403b",
    text: "#e6e9e6",
    "text-secondary": "#b2b8b3",
    "text-tertiary": "#9ba19c",
    accent: "#9fc0ad",
    "accent-hover": "#b0cdbc",
    "accent-foreground": "#17211b",
    success: "#8fb39a",
    warning: "#d0ad72",
    danger: "#d09a9a",
  },
};

const semanticTokens = Object.keys(expectedPalettes.light);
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

function readThemeTokens(theme) {
  const block = css.match(
    new RegExp(`:root\\[data-theme=["']${theme}["']\\]\\s*\\{([\\s\\S]*?)\\}`),
  );

  if (!block) {
    return null;
  }

  return Object.fromEntries(
    [...block[1].matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)].map(
      ([, name, value]) => [name, value.toLowerCase()],
    ),
  );
}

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

for (const [theme, expectedTokens] of Object.entries(expectedPalettes)) {
  const actualTokens = readThemeTokens(theme);

  if (!actualTokens) {
    failures.push(`${theme}: missing :root[data-theme="${theme}"] block`);
    continue;
  }

  for (const token of semanticTokens) {
    const expected = expectedTokens[token];
    const actual = actualTokens[token];
    if (actual !== expected) {
      failures.push(`${theme}: --${token} expected ${expected}, received ${actual ?? "missing"}`);
    }

    const mapping = new RegExp(
      `--color-${token}\\s*:\\s*var\\(--${token}\\)\\s*;`,
    );
    if (!mapping.test(css)) {
      failures.push(`Tailwind mapping missing: --color-${token}: var(--${token});`);
    }
  }

  for (const textToken of textTokens) {
    for (const surfaceToken of surfaceTokens) {
      checkedPairs += 1;
      const ratio = contrastRatio(
        expectedTokens[textToken],
        expectedTokens[surfaceToken],
      );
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
      expectedTokens["accent-foreground"],
      expectedTokens[accentToken],
    );
    if (ratio < minimumTextRatio) {
      failures.push(
        `${theme}: --accent-foreground on --${accentToken} is ${ratio.toFixed(2)}:1; expected at least ${minimumTextRatio}:1`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error(`Contrast check failed:\n${failures.map((failure) => `- ${failure}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`Contrast check passed: ${checkedPairs} pairs across 2 themes.`);
}
