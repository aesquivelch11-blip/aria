# Performance Artifacts

This directory contains raw release-render-SQL performance baselines.

**What is stored here:**
- `bundle-baseline.json` — raw asset filenames and byte sizes from `dist/assets`
- Benchmark durations captured by `src/perf/` tests
- `EXPLAIN QUERY PLAN` text for key queries

**No user data is written to this directory.** All artifacts are aggregate
metrics (count, sum, max), asset sizes, or SQL plan descriptions without
user-identifiable content.
