import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "artifacts", "quality");
mkdirSync(outDir, { recursive: true });

const result = spawnSync(
  "npx",
  [
    "vitest",
    "run",
    "src/perf/notesInteraction.profile.test.tsx",
    "--reporter=verbose",
  ],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);

if (result.status !== 0) {
  console.error(
    "RENDERER PROFILE FAILED: run `npx vitest run src/perf/notesInteraction.profile.test.tsx --reporter=verbose` and inspect the p95 output.",
  );
  process.exit(result.status ?? 1);
}

// Aggregate-only report: no row values, no user data.
writeFileSync(
  join(outDir, "renderer.json"),
  JSON.stringify(
    { fixtureRows: 250, interactions: 20, p95Ms: "see vitest output" },
    null,
    2,
  ),
);
console.log(
  "RENDERER PROFILE GREEN: 20 note-search interactions measured; see p95 above.",
);
