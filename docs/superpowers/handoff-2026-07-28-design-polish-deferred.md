# Aria Design Polish — Deferred Review Handoff

This file records ideas deliberately excluded from Plan 1. Do not implement them while executing `docs/superpowers/plans/2026-07-28-aria-plan-1-calm-interface-polish.md`.

## Review Later

1. **Sidebar expansion performance**
   - Current implementation animates `width` and `padding` in `src/components/layout/Sidebar.tsx`.
   - Review only if profiling shows dropped frames during expansion at the 800×600 minimum window.
   - If it is measurably slow, prototype a transform/grid-based alternative without changing navigation semantics.

2. **Per-view visual hierarchy**
   - After Plan 1 ships, review populated Goals, Projects, Calendar, and Settings screens with real data.
   - Promote at most one focal surface per view; demote supporting sections instead of adding decoration.
   - Do not make speculative page-specific changes from empty-state screenshots.

3. **Notes empty-state composition**
   - Recheck the visual balance of the large editor canvas after the shared title/surface changes.
   - Adjust only if the empty state still feels stranded at 1200×800; keep the editor measure and note typography unchanged.

4. **Motion profiling**
   - Profile route switching only if users still report flicker after the single 180ms route entrance is shipped.
   - Capture evidence before adding hooks, timers, view transitions, or a motion dependency.

5. **Product context**
   - The Impeccable context check reported that `PRODUCT.md` is absent.
   - Create it later with `$impeccable init` only when the user wants durable product-positioning context. It is not required for this narrow refinement.

## Explicitly Out of Scope

- Rain rendering, assets, tint, ambience controls, or performance.
- New dashboards, metrics, charts, taxonomy, copy, workflows, or navigation destinations.
- New motion libraries, animation sequences, gradients, glass, shadows, fonts, or palette roles.
