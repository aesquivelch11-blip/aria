# Plan 4: Quality Gates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide one CI-visible command that gives evidence for TypeScript, React, design contracts, Rust, migrations, Quick Capture packaging, performance budgets, and safe operational failures on Windows.

**Architecture:** Keep the current focused design-contract scripts and compose them behind one deterministic Node gate runner. Add Biome because the repository has no source linter/formatter; keep TypeScript compilation authoritative for types and Cargo tools authoritative for Rust. Gate executable packaging only on Windows, where Tauri’s WebView2/installer behavior and `aria.exe` locking are real; all tests use seeded SQLite or mocked renderer APIs and never real user data.

**Tech Stack:** Node/npm, TypeScript 5.5, Vite/Vitest, Biome, Rust/Cargo/Clippy/rustfmt, Tauri 2, SQLite/rusqlite, GitHub Actions Windows runner.

## Global Constraints

- `npm run verify` is the only required CI entrypoint; it must fail on the first failed gate and print the failed gate name plus remediation.
- Retain the existing `check:identity`, `check:tokens`, `check:contrast`, `check:ui-patterns`, and `check:motion` checks; do not replace their project-specific rules with a generic linter.
- Use Biome for `.ts`, `.tsx`, `.js`, `.mjs`, and `.json` lint/format checks because no ESLint, Prettier, or existing source formatter is configured. Do not install both ESLint and Prettier.
- Install and enforce `rustup component add clippy rustfmt`; do not suppress Clippy warnings globally. Any narrow `#[allow]` needs a reason next to the code and a regression test.
- Never log titles, note/task bodies, credentials, OAuth tokens, database paths, full SQL bind values, or raw exception stacks to persisted logs. Logs are local, capped, structured, and contain only operation, outcome, stable error code, duration bucket, and UTC timestamp.
- Quick Capture packaging evidence must verify the `capture.html` asset, `capture` Tauri window, and `capture-capability` permissions—not only React unit tests.
- A locked `aria.exe`, missing WebView2, unavailable Rust component, or absent Windows signing secret is an explicit environment failure, not a green release. The gate must print the recovery command and exit nonzero only for required CI/package jobs.
- Plans 1–3 may not be complete. This plan’s fixtures target current public APIs and expose extension points rather than assuming later repository/schema changes exist.

---

## File map

| Path | Responsibility |
| --- | --- |
| `package.json:6-17` | Single verify command and focused source/performance scripts. |
| `biome.json` (new) | One formatter/linter policy for JS/TS/JSON source. |
| `scripts/verify.mjs` (new) | Ordered CI-visible gate runner with red/green output. |
| `scripts/check-release-bundle.mjs` (new) | Parses Vite manifest and enforces entry/chunk budgets. |
| `scripts/check-capture-package.mjs` (new) | Verifies capture HTML, Tauri window/capability, and built resource. |
| `scripts/profile-renderer.mjs` (new) | Runs reproducible interaction profile and checks timing thresholds. |
| `src/lib/operationLog.ts` (new) | Privacy-preserving, capped structured local operation/error records. |
| `src/lib/operationLog.test.ts` (new) | Proves redaction, cap, and error-code mapping. |
| `src/db/index.ts:1-95` | Emits a bounded database-operation event at existing error mapping points. |
| `src/capture/CaptureApp.tsx:34-75` | Emits `capture-save` success/failure code without content. |
| `src-tauri/tests/migrations.rs:1-109` | Migration catalog, upgrade, schema, seeded query-plan, and latency integration tests. |
| `src-tauri/Cargo.toml:1-28` | Adds only test support needed by migration fixture/latency tests. |
| `.github/workflows/verify.yml` (new) | Windows CI invokes `npm ci` then `npm run verify`; packaging job verifies required artifacts. |
| `artifacts/quality/README.md` (new) | Documents ignored, aggregate-only reports and threshold provenance. |

## Interfaces, thresholds, and gate order

```ts
// src/lib/operationLog.ts
export const OPERATION_NAMES = ["database", "capture-save", "calendar-load", "reminder-check", "import", "export"] as const;
export type OperationName = typeof OPERATION_NAMES[number];
export type OperationOutcome = "ok" | "error";
export type OperationRecord = {
  at: string; operation: OperationName; outcome: OperationOutcome;
  code: "DB_LOCKED" | "DB_UNAVAILABLE" | "NETWORK" | "TIMEOUT" | "AUTH" | "UNKNOWN";
  durationBucketMs: 0 | 10 | 50 | 100 | 500 | 1000 | 5000;
};
export function recordOperation(record: OperationRecord): Promise<void>;
export function classifyOperationError(error: unknown): OperationRecord["code"];
```

`npm run verify` runs in this exact order: `source:format` → `source:lint` → `build` → design checks → `test:run` → `rust:fmt` → `rust:clippy` → `rust:test` → `perf:bundle` → `perf:db` → `perf:renderer` → `verify:capture`. A red result stops later gates. Green means only that each command exited 0 in the current checkout; it does not turn a blocked Windows package environment into a release claim.

Release budgets use a **fresh** build: main <= 500,000 raw bytes, capture <= 25,000 raw bytes, lazy Notes/Tiptap <= 350,000 raw bytes. Seeded SQLite target: 10,000 tasks/2,000 notes, exact expected query plan uses a named bounded-read index and read p95 <= 100 ms on the CI Windows runner after one warm-up. Renderer target: 250 note-list rows, 20 search input changes, each React interaction <= 16 ms p95 as measured by `React.Profiler`; do not benchmark an uncontrolled production database. Operation records cap at 100 rows in `_meta` key `operation-log:v1`, are DEV-only, and cannot contain arbitrary error messages.

### Task 1: Establish source formatting/linting and the one visible gate command

**Files:**
- Create: `biome.json`, `scripts/verify.mjs`, `.github/workflows/verify.yml`
- Modify: `package.json:6-17`, `.gitignore:1-3`
- Test: `scripts/verify.test.mjs` (new)

**Interfaces:**
- Produces: `npm run verify`, returning exit code 0 only after every named sub-gate is green.

- [ ] **Step 1: Write failing runner behavior tests**

```js
it("stops at the named failing gate and returns its status", async () => {
  const result = await runGates([{ name: "build", command: ["node", "-e", "process.exit(2)"] }, { name: "tests", command: ["node", "-e", "process.exit(0)"] }]);
  expect(result).toEqual({ ok: false, failedGate: "build", status: 2 });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `rtk test node --test scripts/verify.test.mjs`

Expected: FAIL because the runner does not exist.

- [ ] **Step 3: Add the single-policy configuration and deterministic runner**

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.4/schema.json",
  "files": { "ignore": ["dist", "src-tauri/target", "artifacts"] },
  "formatter": { "enabled": true, "indentStyle": "space", "indentWidth": 2 },
  "linter": { "enabled": true, "rules": { "recommended": true } },
  "javascript": { "formatter": { "quoteStyle": "double", "trailingComma": "all" } }
}
```

```js
const gates = [
  ["source:format", ["npm", "run", "source:format"]], ["source:lint", ["npm", "run", "source:lint"]],
  ["build", ["npm", "run", "build"]], ["design", ["npm", "run", "check:design"]],
  ["vitest", ["npm", "run", "test:run"]], ["rustfmt", ["npm", "run", "rust:fmt"]],
  ["clippy", ["npm", "run", "rust:clippy"]], ["cargo-test", ["npm", "run", "rust:test"]],
  ["bundle", ["npm", "run", "perf:bundle"]], ["sqlite", ["npm", "run", "perf:db"]],
  ["renderer", ["npm", "run", "perf:renderer"]], ["capture", ["npm", "run", "verify:capture"]],
];
for (const [name, [command, ...args]] of gates) {
  console.log(`\n==> ${name}`);
  const status = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" }).status;
  if (status !== 0) { console.error(`VERIFY FAILED: ${name}. Fix this gate and rerun npm run verify.`); process.exit(status ?? 1); }
}
console.log("VERIFY GREEN: all required gates passed in this checkout.");
```

Add scripts exactly: `"source:format": "biome format --check ."`, `"source:lint": "biome lint ."`, `"check:design": "npm run check:identity && npm run check:tokens && npm run check:contrast && npm run check:ui-patterns && npm run check:motion"`, `"rust:fmt": "cargo fmt --manifest-path src-tauri/Cargo.toml -- --check"`, `"rust:clippy": "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings"`, `"rust:test": "cargo test --manifest-path src-tauri/Cargo.toml"`, and `"verify": "node scripts/verify.mjs"`. Add `artifacts/quality/` to `.gitignore`.

```yaml
name: verify
on: [push, pull_request]
jobs:
  windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - uses: dtolnay/rust-toolchain@stable
        with: { components: clippy, rustfmt }
      - run: npm ci
      - run: npm run verify
```

- [ ] **Step 4: Run red/green checks**

Run: `rtk npm run source:format; rtk npm run source:lint; rtk test node --test scripts/verify.test.mjs`

Expected: each command exits 0. If Biome reports existing violations, format only files Biome reports, inspect the diff, then rerun; do not disable a rule to force green.

- [ ] **Step 5: Commit**

Run: `rtk git add package.json package-lock.json biome.json scripts/verify.mjs scripts/verify.test.mjs .github/workflows/verify.yml .gitignore && rtk git commit -m "ci: add unified quality gate"`

### Task 2: Test migrations, seeded query plans, and latency as integration behavior

**Files:**
- Modify: `src-tauri/tests/migrations.rs:1-109`, `src-tauri/Cargo.toml:24-28`
- Create: `scripts/check-sqlite-performance.mjs`
- Test: `src-tauri/tests/migrations.rs`

**Interfaces:**
- Consumes: migrations returned by `aria_lib::migrations::get_migrations()`; later Plans 1–3 append migrations without renumbering existing versions.
- Produces: Rust test names `migration_catalog_is_strictly_increasing`, `bounded_task_read_uses_index`, and `seeded_bounded_task_read_meets_latency_budget`.

- [ ] **Step 1: Write the failing migration and plan assertions**

```rust
#[test]
fn bounded_task_read_uses_index() {
    let db = seeded_connection(10_000, 2_000);
    let details: Vec<String> = db.prepare("EXPLAIN QUERY PLAN SELECT id, title FROM tasks WHERE reminder_at <= ?1 AND reminder_sent = 0 AND completed = 0 ORDER BY reminder_at LIMIT 50")
        .unwrap().query_map(params!["2026-07-18T12:00:00.000Z"], |row| row.get(3)).unwrap()
        .map(Result::unwrap).collect();
    assert!(details.iter().any(|detail| detail.contains("idx_tasks_due_reminder_pending")), "{details:?}");
}
```

- [ ] **Step 2: Run it to prove red**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml bounded_task_read_uses_index`

Expected: FAIL until the matching Plan 3 index migration is present. If Plan 3 has not executed, record this as a dependency block rather than weakening the assertion.

- [ ] **Step 3: Implement stable migration/latency helpers**

```rust
fn seeded_connection(task_count: usize, note_count: usize) -> Connection {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    apply_migrations(&db);
    let tx = db.unchecked_transaction().unwrap();
    for id in 0..task_count { tx.execute("INSERT INTO tasks (title, reminder_at, reminder_sent, completed) VALUES (?1, ?2, 0, 0)", params![format!("task-{id}"), "2026-07-18T09:00:00.000Z"]).unwrap(); }
    for id in 0..note_count { tx.execute("INSERT INTO notes (title, content_markdown) VALUES (?1, ?2)", params![format!("note-{id}"), "x".repeat(2048)]).unwrap(); }
    tx.commit().unwrap(); db
}
```

Measure 30 warmed queries with `Instant`; sort durations and assert p95 <= 100 ms. `scripts/check-sqlite-performance.mjs` runs the two named Rust tests and writes only p95/value-free plan detail to ignored `artifacts/quality/sqlite.json`.

- [ ] **Step 4: Run migration gate**

Run: `rtk cargo test --manifest-path src-tauri/Cargo.toml migrations; rtk npm run perf:db`

Expected: migration catalog, upgrade, cascade, FTS, cache, query-plan, and latency tests pass. A plan scan, temporary sort, or p95 > 100 ms is red and blocks the quality gate.

- [ ] **Step 5: Commit**

Run: `rtk git add src-tauri/tests/migrations.rs src-tauri/Cargo.toml scripts/check-sqlite-performance.mjs && rtk git commit -m "test: gate migrations and bounded query performance"`

### Task 3: Gate release assets and packaged Quick Capture capability

**Files:**
- Create: `scripts/check-release-bundle.mjs`, `scripts/check-capture-package.mjs`, `scripts/check-capture-package.test.mjs`
- Modify: `package.json:6-17`, `.github/workflows/verify.yml`
- Test: `src/capture/CaptureApp.test.tsx:1-116`, `scripts/check-capture-package.test.mjs`

**Interfaces:**
- Consumes: Vite `dist/.vite/manifest.json`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/capture.json`.
- Produces: `npm run perf:bundle` and `npm run verify:capture` with raw-byte report and no application data.

- [ ] **Step 1: Write failing artifact/capability tests**

```js
it("requires capture.html and the minimum capture permissions", async () => {
  await expect(checkCapturePackage(fixture({ permissions: ["sql:allow-load"] }))).rejects.toThrow("missing sql:allow-execute");
});
it("rejects a missing capture Vite entry", () => {
  expect(() => assertManifest({})).toThrow("capture entry missing");
});
```

- [ ] **Step 2: Run tests to verify red**

Run: `rtk test node --test scripts/check-capture-package.test.mjs`

Expected: FAIL until both checkers exist.

- [ ] **Step 3: Implement manifest and capability checks**

```js
const manifest = JSON.parse(await readFile("dist/.vite/manifest.json", "utf8"));
const entries = Object.values(manifest).filter((entry) => entry.isEntry);
for (const [name, cap] of [["main", 500_000], ["capture", 25_000]]) {
  const entry = entries.find((item) => item.name === name);
  if (!entry) throw new Error(`${name} entry missing`);
  const bytes = (await stat(join("dist", entry.file))).size;
  if (bytes > cap) throw new Error(`${name} budget exceeded: ${bytes} > ${cap}`);
}
```

`check-capture-package.mjs` asserts `dist/capture.html` exists; config has `{ label: "capture", url: "capture.html", visible: false }`; capture capability windows equals `["capture"]`; and permissions contain exactly the required `core:window:allow-hide`, `sql:allow-load`, and `sql:allow-execute`. It must reject `sql:default`, dialog, filesystem, notification, and global-shortcut grants in the capture capability. Add `"perf:bundle": "npm run build && node scripts/check-release-bundle.mjs"` and `"verify:capture": "node scripts/check-capture-package.mjs"`.

In the Windows workflow add a package job after verify:

```yaml
  package:
    needs: windows
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - uses: dtolnay/rust-toolchain@stable
        with: { components: clippy, rustfmt }
      - run: npm ci
      - run: npm run tauri build
      - run: node scripts/check-capture-package.mjs
```

- [ ] **Step 4: Verify static artifact gate**

Run: `rtk npm run perf:bundle; rtk npm run verify:capture`

Expected: output lists main/capture bytes, confirms `capture.html`, capture window, and three least-privilege permissions. Do not claim native packaging is green without the Windows package job output.

- [ ] **Step 5: Commit**

Run: `rtk git add scripts/check-release-bundle.mjs scripts/check-capture-package.mjs scripts/check-capture-package.test.mjs package.json .github/workflows/verify.yml src/capture/CaptureApp.test.tsx && rtk git commit -m "ci: verify release bundle and capture capability"`

### Task 4: Add reproducible renderer interaction profiling

**Files:**
- Create: `src/perf/notesInteraction.profile.test.tsx`, `scripts/profile-renderer.mjs`
- Modify: `package.json:6-17`, `src/views/NotesView.test.tsx`
- Test: `src/perf/notesInteraction.profile.test.tsx`

**Interfaces:**
- Consumes: current NotesView props/repository mocks; after Plan 3 it consumes `NoteListRow` fixtures without requiring its implementation now.
- Produces: `npm run perf:renderer`, p95 React Profiler interaction duration with 250 safe synthetic rows.

- [ ] **Step 1: Write the failing profile test**

```tsx
it("keeps 20 note-search interactions under 16 ms p95", async () => {
  const samples: number[] = [];
  render(<Profiler id="notes" onRender={(_id, _phase, actual) => samples.push(actual)}><NotesView /></Profiler>);
  const input = await screen.findByRole("search", { name: "Search notes" });
  for (const value of Array.from({ length: 20 }, (_, i) => `note ${i}`)) await user.type(input, value.slice(-1));
  expect(percentile95(samples)).toBeLessThanOrEqual(16);
});
```

- [ ] **Step 2: Run it to establish red/green evidence**

Run: `rtk vitest run src/perf/notesInteraction.profile.test.tsx --reporter=verbose`

Expected: it either prints p95 <= 16 ms and is green, or fails with the numeric p95. A failure is a performance defect for Plan 3, not a reason to raise the threshold.

- [ ] **Step 3: Make the profile runner aggregate-only**

```js
const result = spawnSync("npx", ["vitest", "run", "src/perf/notesInteraction.profile.test.tsx", "--reporter=verbose"], { stdio: "inherit", shell: process.platform === "win32" });
if (result.status !== 0) process.exit(result.status ?? 1);
```

Fixtures use titles `note-0001` through `note-0250`, project ids, and repeated `x`; no user export/database is opened. The script writes only `{ fixtureRows: 250, interactions: 20, p95Ms }` to ignored `artifacts/quality/renderer.json`.

- [ ] **Step 4: Run renderer plus functional notes tests**

Run: `rtk npm run perf:renderer; rtk vitest run src/views/NotesView.test.tsx src/perf/notesInteraction.profile.test.tsx`

Expected: both pass, with the numeric p95 visible. If p95 fails, preserve the artifact and hand off the exact profile result to Plan 3.

- [ ] **Step 5: Commit**

Run: `rtk git add src/perf/notesInteraction.profile.test.tsx scripts/profile-renderer.mjs src/views/NotesView.test.tsx package.json && rtk git commit -m "test: profile notes renderer interactions"`

### Task 5: Record structured local operational failures without leaking data

**Files:**
- Create: `src/lib/operationLog.ts`, `src/lib/operationLog.test.ts`
- Modify: `src/db/index.ts:18-95`, `src/capture/CaptureApp.tsx:34-75`, `src/test/setup.ts`
- Test: `src/lib/operationLog.test.ts`, `src/capture/CaptureApp.test.tsx`

**Interfaces:**
- Produces: the exact `recordOperation`/`classifyOperationError` functions declared above.
- Consumes: existing `metaRepo` only after database initialization; never recursively logs failures from the logger itself.

- [ ] **Step 1: Write failing redaction/cap tests**

```ts
it("maps a locked SQLite message without persisting its path or text", async () => {
  expect(classifyOperationError(new Error("database is locked at C:\\Users\\A\\aria.db"))).toBe("DB_LOCKED");
  await recordOperation({ at: "2026-07-18T00:00:00.000Z", operation: "database", outcome: "error", code: "DB_LOCKED", durationBucketMs: 10 });
  expect(setMeta.mock.calls[0][1]).not.toContain("aria.db");
});
it("keeps only the newest 100 operation records", async () => {
  for (let index = 0; index < 101; index += 1) {
    await recordOperation({ at: `2026-07-18T00:00:${String(index).padStart(2, "0")}.000Z`, operation: "database", outcome: "ok", code: "UNKNOWN", durationBucketMs: 0 });
  }
  expect(JSON.parse(vi.mocked(setMeta).mock.lastCall?.[1] ?? "[]")).toHaveLength(100);
});
```

- [ ] **Step 2: Run it to verify failure**

Run: `rtk vitest run src/lib/operationLog.test.ts src/capture/CaptureApp.test.tsx`

Expected: FAIL because no structured logger exists and CaptureApp only writes `console.error`.

- [ ] **Step 3: Implement explicit classification and bounded storage**

```ts
export function classifyOperationError(error: unknown): OperationRecord["code"] {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("locked") || message.includes("busy")) return "DB_LOCKED";
  if (message.includes("network") || message.includes("fetch")) return "NETWORK";
  if (message.includes("timeout") || message.includes("abort")) return "TIMEOUT";
  if (message.includes("401") || message.includes("403") || message.includes("auth")) return "AUTH";
  return "UNKNOWN";
}
export async function recordOperation(record: OperationRecord): Promise<void> {
  if (!import.meta.env.DEV) return;
  const rows = JSON.parse((await metaRepo.getMeta("operation-log:v1")) ?? "[]") as OperationRecord[];
  await metaRepo.setMeta("operation-log:v1", JSON.stringify([...rows, record].slice(-100)));
}
```

In `CaptureApp`, measure `performance.now()` around the save, call `recordOperation` in a fire-and-forget `void` expression after success/failure, and retain the existing user-facing error text. In `db/index.ts`, record `database` errors only after `getDb()` returned; logging must catch and discard its own persistence error. Replace no user-visible behavior with logging.

- [ ] **Step 4: Run privacy and regression gates**

Run: `rtk vitest run src/lib/operationLog.test.ts src/db/index.test.ts src/capture/CaptureApp.test.tsx`

Expected: PASS; assertions prove error text, title, database path, and stack are absent from the stored JSON.

- [ ] **Step 5: Commit**

Run: `rtk git add src/lib/operationLog.ts src/lib/operationLog.test.ts src/db/index.ts src/capture/CaptureApp.tsx src/capture/CaptureApp.test.tsx src/test/setup.ts && rtk git commit -m "feat: add private local operation diagnostics"`

### Task 6: Make Windows native/package failures explicit and run the final evidence gate

**Files:**
- Create: `scripts/verify-windows-environment.mjs`, `scripts/verify-windows-environment.test.mjs`, `artifacts/quality/README.md`
- Modify: `package.json:6-17`, `.github/workflows/verify.yml`
- Test: `scripts/verify-windows-environment.test.mjs`

**Interfaces:**
- Produces: `npm run verify:windows-env` with exits: 0 ready; 2 `aria.exe` locked; 3 WebView2 unavailable; 4 required tool/component missing.

- [ ] **Step 1: Write failing environment classification tests**

```js
it("labels a sharing violation as a locked executable", () => {
  expect(classifyWindowsFailure("Access is denied (os error 5): target\\debug\\aria.exe")).toEqual({ code: 2, remediation: "Stop Aria.exe in Task Manager, then rerun npm run tauri build." });
});
```

- [ ] **Step 2: Run it to verify failure**

Run: `rtk test node --test scripts/verify-windows-environment.test.mjs`

Expected: FAIL because the classifier does not exist.

- [ ] **Step 3: Implement honest environment checks**

```js
if (process.platform !== "win32") { console.log("WINDOWS ENV SKIPPED: package verification runs on windows-latest."); process.exit(0); }
const locked = await canOpenExclusive("src-tauri/target/debug/aria.exe");
if (!locked.ok) fail(2, "ARIA_EXE_LOCKED", "Stop Aria.exe in Task Manager, then rerun npm run tauri build.");
if (!await hasWebView2Runtime()) fail(3, "WEBVIEW2_MISSING", "Install Microsoft Edge WebView2 Runtime, then rerun npm run tauri build.");
if (!await commandExists("cargo-clippy") || !await commandExists("rustfmt")) fail(4, "RUST_COMPONENT_MISSING", "Run rustup component add clippy rustfmt, then rerun npm run verify.");
```

`canOpenExclusive` uses `fs.open(path, "r+")`, closes immediately, and treats `ENOENT` as “not built yet,” not locked. The package job runs this command before `npm run tauri build`; if it reports code 2, CI output is the failure evidence and no delete/kill command is executed automatically. If signing is later required, fail with `SIGNING_SECRET_MISSING` only in a release-tag job; pull-request package verification remains unsigned.

- [ ] **Step 4: Run full verification and inspect every result**

Run: `rtk npm run verify; rtk npm run verify:windows-env`

Expected: `VERIFY GREEN` only after every sub-gate exits 0. On non-Windows the environment command prints the explicit skip; on Windows it prints ready or one classified failure/remediation. Do not commit or claim a release package is valid when the native package job is blocked.

- [ ] **Step 5: Commit**

Run: `rtk git add scripts/verify-windows-environment.mjs scripts/verify-windows-environment.test.mjs artifacts/quality/README.md package.json .github/workflows/verify.yml && rtk git commit -m "ci: report Windows package environment failures"`

## Cross-plan execution order

1. Execute Task 1 first; all later work has a visible red/green entrypoint.
2. Execute Task 2 after Plan 3’s bounded query/index migration is available. Before that, its exact query-plan assertion remains intentionally red and blocks performance certification.
3. Tasks 3, 5, and 6 can execute against the current capture/schema code. Task 4 can execute now with current NotesView mocks and must be rerun after Plan 3 changes Notes data shape.
4. Plan 1 migration v10 (`calendar_events_cache` uniqueness on `(google_event_id, date_key)`) must be included in migration-catalog expectations before the final gate. Plan 2 native adapter tests should be added to `rust:test` once its commands land.
5. After all plans land, run Task 6’s full gate on a clean Windows checkout and inspect each command’s current output before merging.

## Self-review

- Scope coverage: Task 1 supplies the one CI command, TypeScript/Vitest/design/Rust/source checks, formatter/linter choice and Clippy; Task 2 covers migrations/seeded query plans/latency; Task 3 covers bundle and capture packaging; Task 4 profiles renderer interaction; Task 5 logs privately; Task 6 handles Windows lock/environment failures and verifies fresh evidence.
- Red/green logic: every task begins with a named failing test/command and defines a passing condition; Plan 3-dependent query-plan checks remain failures until their required migration exists.
- Placeholder scan: commands, file locations, interfaces, thresholds, failure codes, and commits are explicit; no generic “add tests” or unspecified error-handling instruction is used.
