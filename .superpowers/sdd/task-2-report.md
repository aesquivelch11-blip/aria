# Task 2 Report — Wrap routed view in src/App.tsx with keyed transition div

**Status:** DONE_WITH_CONCERNS

**Commit:** `82e81f2` (branch `aria-redesign`)

**What changed (only `src/App.tsx`):**
- Wrapped `{views[activeView]}` (the routed view rendered inside `<AppShell>`) in `<div key={activeView} className="motion-route-enter">`. The `key={activeView}` forces React to remount the wrapper on every tab switch, replaying the `aria-route-enter` keyframe (fade + 8px upward settle over `--motion-duration-base`, defined in Task 1, commit `5795518`). No types changed; no new dependencies; no other files touched.

**Verification:**
- `npx tsc --noEmit` → 0 errors (passed).
- `npx vitest run src/App.test.tsx` → 3 tests FAILED, but with error `act(...) is not supported in production builds of React.`

**Concern (test infra, not a code regression):**
The App test failures are a pre-existing environment misconfiguration, NOT caused by this change. Confirmed by stashing the edit and re-running the same test suite against the unmodified (HEAD) `App.tsx` — it fails identically with the same `act(...) is not supported in production builds of React.` error. Root cause: vitest resolves the **production** React build (`react.production.min.js`) instead of the development build, so `act()` throws. `vitest.config.ts` has no `mode: "test"` / `define` / resolve alias to force the dev React build, and `src/test/setup.ts` only imports the jest-dom matchers. The brief's Step 4 expectation ("AppShell is mocked as `<main>{children}</main>` so the wrapper is transparent") assumes the test infra resolves dev React; it currently does not. This is outside the scope of a single-file JSX change and should be fixed in test config (e.g., add `test: { ... mode: "test" }` or a React dev alias) by the test-owner, not by editing `App.tsx`.

**Other notes:**
- The working tree contains many unrelated pre-existing modifications (CRLF/icon/tauri config churn) that are NOT part of this task and were not committed.
- A git CRLF stash/pop cycle temporarily reverted the edit; the edit was re-applied and verified present before commit, and the final commit touches only `src/App.tsx` (3 insertions, 1 deletion).
