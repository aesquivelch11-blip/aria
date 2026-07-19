# Quality Gate Artifacts

Aggregate-only reports written by the `npm run verify` gate. These files are
git-ignored and contain no application data, SQL, row values, or user content.

| File | Producer | Contents |
| --- | --- | --- |
| `sqlite.json` | `perf:db` | Bounded-read gate names, p95 budget, status. No query text or row values. |
| `renderer.json` | `perf:renderer` | Fixture row count, interaction count, p95 reference. No row values. |

Threshold provenance: budgets and latency targets are defined in
`docs/superpowers/plans/2026-07-18-plan-4-quality-gates.md`. Raw-byte bundle
budgets (main ≤ 500 KB, capture ≤ 25 KB, lazy Notes/Tiptap ≤ 350 KB) and the
seeded SQLite p95 ≤ 100 ms target are measured on the CI Windows runner after
one warm-up, against seeded fixtures — never real user data.
