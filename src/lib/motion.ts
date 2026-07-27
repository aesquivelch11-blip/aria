import { useEffect, useState } from "react";

/** Must track --motion-duration-slow in src/index.css (.motion-route-enter), +20ms slack. */
const ROUTE_SETTLE_MS = 240;

/**
 * "motion-fade-in" once the route entrance has finished, undefined while it's
 * still running.
 *
 * App.tsx wraps every routed view in .motion-route-enter, a 220ms opacity
 * 0->1. Views load from SQLite in a useEffect, so a loading -> loaded (or
 * empty -> data) swap often happens while that entrance is still playing.
 * CSS opacity composes multiplicatively, so a child fading from 0 under a
 * parent already at 0.85 opacity composes to 0 — the content blanks for a
 * frame, then re-fades past the end of the route animation. Suppressing the
 * child fade until the parent settles removes the collision.
 */
export function useUpdateFade(): string | undefined {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), ROUTE_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return settled ? "motion-fade-in" : undefined;
}
