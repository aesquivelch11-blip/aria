# Task 3 Report — Remove `motion-view-enter` from four ritual/onboarding call sites

## Status
DONE

## Commit
- `18cd253` — "refactor(motion): drop standalone view-enter, unify under route wrapper"

## Changes (4 files, 4 insertions, 4 deletions)
- `src/components/goals/rituals/MonthlyCheckIn.tsx`: removed ` className="motion-view-enter"` from `<PageContainer>`.
- `src/components/goals/rituals/AnnualReview.tsx`: removed ` className="motion-view-enter"` from `<PageContainer>`.
- `src/components/goals/rituals/WantsReview.tsx`: removed ` className="motion-view-enter"` from `<PageContainer>`.
- `src/components/onboarding/OnboardingWizard.tsx`: removed ` className="motion-view-enter"` from `<div key={step}>`.

The definition of `.motion-view-enter` in `src/index.css` was intentionally left untouched (per brief).

## Verification
- Removal gate (grep `motion-view-enter` across `src/`): zero matches in any `.tsx` file — matches remain only in `src/index.css` (definition + reduced-motion entry). ✅
- Type-check gate (`npx tsc --noEmit`): 0 errors. ✅
- Vitest suite NOT run as a regression gate (pre-existing branch-wide breakage: 304/444 fail with `act(...) is not supported in production builds of React`; not caused by this change).

## Concerns
- None blocking. Minor: Git emitted CRLF/LF normalization warnings on the 4 committed files (line-ending normalization only, no content impact).
- Note: The brief's line numbers (47/35/50) were off-by-one vs. actual (48/36/51); the exact target strings matched and were edited verbatim.
- The brief's Step 5 command `npx grep` is not a valid command; used the project's grep tool instead to confirm removal.
