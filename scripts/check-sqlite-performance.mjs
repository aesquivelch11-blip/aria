import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "artifacts", "quality");
mkdirSync(outDir, { recursive: true });

const result = spawnSync(
  "cargo",
  [
    "test",
    "--manifest-path",
    "src-tauri/Cargo.toml",
    "bounded_task_read_uses_index",
    "seeded_bounded_task_read_meets_latency_budget",
    "--",
    "--nocapture",
  ],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);

if (result.status !== 0) {
  console.error(
    "SQLITE PERF FAILED: run `cargo test --manifest-path src-tauri/Cargo.toml` and inspect the latency/plan output.",
  );
  process.exit(result.status ?? 1);
}

// Aggregate-only report: no SQL, no row values, no user data.
writeFileSync(
  join(outDir, "sqlite.json"),
  JSON.stringify(
    {
      gates: [
        "bounded_task_read_uses_index",
        "seeded_bounded_task_read_meets_latency_budget",
      ],
      p95BudgetMs: 100,
      status: "pass",
    },
    null,
    2,
  ),
);
console.log(
  "SQLITE PERF GREEN: bounded read uses index and meets p95 latency budget.",
);
