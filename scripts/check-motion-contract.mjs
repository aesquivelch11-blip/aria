import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cssPath = path.join(root, "src", "index.css");
const sourcePath = path.join(root, "src");
const productionExtensions = new Set([".ts", ".tsx"]);

async function collectProductionSource(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectProductionSource(absolute)));
    } else if (
      productionExtensions.has(path.extname(entry.name)) &&
      !entry.name.includes(".test.")
    ) {
      files.push(absolute);
    }
  }
  return files.sort();
}

const css = await readFile(cssPath, "utf8");
const failures = [];

const requiredCss = [
  "--motion-duration-fast: 120ms;",
  "--motion-duration-base: 180ms;",
  "--motion-duration-slow: 220ms;",
  "--motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);",
  "--motion-ease-emphasized: cubic-bezier(0.16, 1, 0.3, 1);",
  ".motion-fade-in",
  ".motion-overlay-enter",
  ".motion-overlay-exit",
  ".motion-dialog-enter",
  ".motion-dialog-exit",
  ".motion-inline-form-enter",
  ".motion-note-editor-enter",
  ".motion-disclosure-enter",
  ".motion-disclosure-icon",
  '.motion-disclosure-icon[data-open="true"]',
  ".motion-view-enter",
  ".motion-icon-swap",
  ".motion-skeleton",
  ".motion-glow-pulse",
  ".motion-sortable-item",
];

for (const snippet of requiredCss) {
  if (!css.includes(snippet))
    failures.push(`src/index.css is missing: ${snippet}`);
}

if (/animation-delay\s*:/.test(css)) {
  failures.push("src/index.css must not use animation-delay");
}

for (const legacyToken of ["--ease-out", "--ease-in-out", "--ease-drawer"]) {
  if (css.includes(legacyToken))
    failures.push(`src/index.css still defines legacy ${legacyToken}`);
}

if (/animation:\s*aria-task-check-ripple\s+220ms/.test(css)) {
  failures.push("task-check ripple must use --motion-duration-slow");
}

const reducedStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
const notesStart = css.indexOf("/* Notes editor:", reducedStart);
const reducedBlock =
  reducedStart === -1
    ? ""
    : css.slice(reducedStart, notesStart === -1 ? css.length : notesStart);

for (const selector of [
  ".motion-fade-in",
  ".motion-overlay-enter",
  ".motion-overlay-exit",
  ".motion-dialog-enter",
  ".motion-dialog-exit",
  ".motion-inline-form-enter",
  ".motion-note-editor-enter",
  ".motion-disclosure-enter",
  ".motion-disclosure-icon",
  ".motion-view-enter",
  ".motion-icon-swap",
  ".motion-skeleton",
  ".motion-glow-pulse",
  ".motion-sortable-item",
]) {
  if (!reducedBlock.includes(selector)) {
    failures.push(`reduced-motion block is missing: ${selector}`);
  }
}

const pressableBlock = css.match(/\.pressable\s*\{([\s\S]*?)\}/)?.[1] ?? "";
if (!pressableBlock.includes("var(--motion-ease-standard)")) {
  failures.push(".pressable must use --motion-ease-standard");
}
if (pressableBlock.includes("var(--ease-out)")) {
  failures.push(".pressable must not use legacy --ease-out");
}

const forbiddenSourceTokens = [
  "duration-200",
  "ease-drawer",
  "animate-fade-in",
];

for (const file of await collectProductionSource(sourcePath)) {
  const source = await readFile(file, "utf8");
  const relativeFile = path.relative(root, file).split(path.sep).join("/");
  for (const token of forbiddenSourceTokens) {
    if (source.includes(token)) {
      failures.push(`${relativeFile} uses prohibited ${token}`);
    }
  }
}

if (failures.length > 0) {
  console.error("Motion contract check failed:");
  for (const failure of failures.sort()) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log("Motion contract check passed.");
}
