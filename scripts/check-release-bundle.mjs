import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const BUDGETS = {
  main: 500_000,
  capture: 25_000,
};

async function assertManifest() {
  const manifestPath = join("dist", ".vite", "manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    throw new Error(
      "dist/.vite/manifest.json missing — run npm run build first",
    );
  }
  const entries = Object.values(manifest).filter((entry) => entry.isEntry);
  const report = [];
  for (const [name, cap] of Object.entries(BUDGETS)) {
    const entry = entries.find((item) => item.name === name);
    if (!entry) throw new Error(`${name} entry missing`);
    const file = Array.isArray(entry.file) ? entry.file[0] : entry.file;
    const bytes = (await stat(join("dist", file))).size;
    if (bytes > cap) {
      throw new Error(`${name} budget exceeded: ${bytes} > ${cap}`);
    }
    report.push({ name, bytes, cap });
  }
  return report;
}

async function main() {
  const report = await assertManifest();
  for (const { name, bytes, cap } of report) {
    console.log(`${name}: ${bytes} bytes (budget ${cap})`);
  }
  console.log("RELEASE BUNDLE GREEN: entry chunks within raw-byte budgets.");
}

main().catch((error) => {
  console.error(`RELEASE BUNDLE FAILED: ${error.message}`);
  process.exit(1);
});

export { assertManifest };
