# Contributing

Aria is alpha software — expect the ground to move. Small, focused PRs are easiest to review.

## Setup

```bash
npm install
npm run tauri dev
```

Requires Node 22+ and the Rust toolchain (see [README](README.md#getting-started)).

## Before opening a PR

```bash
npm run check
```

This runs the build, design/token checks, and the test suite — the same checks CI runs (`.github/workflows/verify.yml`).

## PR expectations

- One logical change per PR; explain the *why* in the description
- Add/update tests for behavior changes
- Follow existing domain language — see [CONTEXT.md](CONTEXT.md) before introducing new terms
- Non-trivial design decisions get an ADR in [docs/adr](docs/adr)

## Reporting bugs

Open an issue with repro steps. Aria runs on Windows only for now (see README) — note your OS if you hit something platform-specific.
