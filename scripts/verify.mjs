import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const gates = [
  ["source:format", ["npm", "run", "source:format"]],
  ["source:lint", ["npm", "run", "source:lint"]],
  ["build", ["npm", "run", "build"]],
  ["design", ["npm", "run", "check:design"]],
  ["vitest", ["npm", "run", "test:run"]],
  ["rustfmt", ["npm", "run", "rust:fmt"]],
  ["clippy", ["npm", "run", "rust:clippy"]],
  ["cargo-test", ["npm", "run", "rust:test"]],
  ["bundle", ["npm", "run", "perf:bundle"]],
  ["sqlite", ["npm", "run", "perf:db"]],
  ["renderer", ["npm", "run", "perf:renderer"]],
  ["capture", ["npm", "run", "verify:capture"]],
];

export function runGates(gateList = gates) {
  for (const entry of gateList) {
    const [name, command, args] = Array.isArray(entry)
      ? [entry[0], entry[1][0], entry[1].slice(1)]
      : [entry.name, entry.command[0], entry.command.slice(1)];
    const status = spawnSync(command, args, {
      stdio: "inherit",
      shell: process.platform === "win32",
    }).status;
    if (status !== 0) {
      return { ok: false, failedGate: name, status: status ?? 1 };
    }
  }
  return { ok: true, failedGate: null, status: 0 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = runGates();
  if (!result.ok) {
    console.error(
      `VERIFY FAILED: ${result.failedGate}. Fix this gate and rerun npm run verify.`,
    );
    process.exit(result.status);
  }
  console.log("VERIFY GREEN: all required gates passed in this checkout.");
}
