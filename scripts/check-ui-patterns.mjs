import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const sourceRoot = path.join(projectRoot, "src");
const sourceExtensions = new Set([
  ".css",
  ".js",
  ".jsx",
  ".mjs",
  ".ts",
  ".tsx",
]);
const allowedGlassFiles = new Set([
  "src/components/search/SearchPalette.tsx",
  "src/index.css",
]);

const cssPath = path.join(sourceRoot, "index.css");
const cssSource = await readFile(cssPath, "utf8");
const definedColorTokens = new Set(
  [...cssSource.matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((match) => match[1]),
);
const semanticClassPattern =
  /\b(?:text|bg|border|ring|fill|stroke|outline|decoration)-((?:bg|surface|border|text|accent|success|warning|danger|error|glass|cat)(?:-[a-z0-9]+)*)/g;

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(absolutePath)));
    } else if (sourceExtensions.has(path.extname(entry.name))) {
      files.push(absolutePath);
    }
  }

  return files;
}

function relativePath(absolutePath) {
  return path.relative(projectRoot, absolutePath).split(path.sep).join("/");
}

function addViolation(violations, file, lineNumber, rule, line) {
  violations.push({ file, lineNumber, rule, excerpt: line.trim() });
}

const violations = [];
const files = await collectSourceFiles(sourceRoot);

for (const absolutePath of files) {
  const file = relativePath(absolutePath);
  const lines = (await readFile(absolutePath, "utf8")).split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;

    if (line.includes("transition-all")) {
      addViolation(
        violations,
        file,
        lineNumber,
        "Use explicit transition properties instead of transition-all",
        line,
      );
    }

    if (!allowedGlassFiles.has(file) && /\bglass\b/.test(line)) {
      addViolation(
        violations,
        file,
        lineNumber,
        "Glass is allowed only in SearchPalette",
        line,
      );
    }

    if (file === "src/App.tsx" && line.includes("animate-fade-in")) {
      addViolation(
        violations,
        file,
        lineNumber,
        "App views must not use a universal fade",
        line,
      );
    }

    if (line.includes("animate-check-pop")) {
      addViolation(
        violations,
        file,
        lineNumber,
        "Remove the legacy check-pop utility",
        line,
      );
    }

    if (line.includes("hover:shadow-lg")) {
      addViolation(
        violations,
        file,
        lineNumber,
        "Ghost-card hover elevation is prohibited",
        line,
      );
    }

    if (
      (file.endsWith(".ts") ||
        file.endsWith(".tsx") ||
        file.endsWith(".js") ||
        file.endsWith(".jsx")) &&
      !file.includes(".test.")
    ) {
      if (line.includes("focus-visible:ring")) {
        addViolation(
          violations,
          file,
          lineNumber,
          "Use the global focus outline; do not stack a Tailwind ring.",
          line,
        );
      }
      for (const match of line.matchAll(semanticClassPattern)) {
        if (!definedColorTokens.has(match[1])) {
          addViolation(
            violations,
            file,
            lineNumber,
            `Class references undefined color token "${match[1]}" — define --color-${match[1]} in src/index.css or fix the class`,
            line,
          );
        }
      }
    }
  });
}

violations.sort(
  (a, b) =>
    a.file.localeCompare(b.file) ||
    a.lineNumber - b.lineNumber ||
    a.rule.localeCompare(b.rule),
);

if (violations.length > 0) {
  console.error("UI pattern check failed:");
  for (const violation of violations) {
    console.error(
      `- ${violation.file}:${violation.lineNumber} ${violation.rule}`,
    );
    console.error(`  ${violation.excerpt}`);
  }
  process.exitCode = 1;
} else {
  console.log("UI pattern check passed.");
}
