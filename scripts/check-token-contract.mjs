import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectTokenLine } from "./lib/token-contract.mjs";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const sourceRoot = path.join(projectRoot, "src");
const extensions = new Set([".css", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);

async function collect(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await collect(absolute)));
    else if (
      extensions.has(path.extname(entry.name)) &&
      !entry.name.includes(".test.")
    )
      result.push(absolute);
  }
  return result.sort();
}

const violations = [];
for (const absolute of await collect(sourceRoot)) {
  const file = path.relative(projectRoot, absolute).split(path.sep).join("/");
  const lines = (await readFile(absolute, "utf8")).split(/\r?\n/);
  lines.forEach((line, index) => {
    violations.push(...inspectTokenLine({ file, line, lineNumber: index + 1 }));
  });
}

if (violations.length) {
  console.error("Token contract check failed:");
  for (const violation of violations) {
    console.error(
      `- ${violation.file}:${violation.lineNumber} [${violation.rule}]`,
    );
    console.error(`  ${violation.excerpt}`);
  }
  process.exitCode = 1;
} else {
  console.log("Token contract check passed.");
}
