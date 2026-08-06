import { type ReactNode, useLayoutEffect, useRef } from "react";
import { AmbienceLayer } from "../ambience/AmbienceLayer";

interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
  /** Changes whenever the routed view changes, so the scroll area can reset. */
  routeKey?: string;
}

export function AppShell({ sidebar, children, routeKey }: AppShellProps) {
  const mainRef = useRef<HTMLElement>(null);

  // <main> outlives the routed view, so it keeps the previous view's
  // scrollTop. A shorter incoming view makes the browser clamp that offset
  // on the first paint, which fights the route entrance animation and reads
  // as a jump. Reset before paint instead.
  // biome-ignore lint/correctness/useExhaustiveDependencies: routeKey isn't read in the body, but every route change should reset the scroll position (see comment above).
  useLayoutEffect(() => {
    mainRef.current?.scrollTo?.(0, 0);
  }, [routeKey]);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-bg">
      <AmbienceLayer />
      <div className="relative z-10 flex h-full min-w-0 flex-1 [contain:layout]">
        {sidebar}
        <main
          ref={mainRef}
          className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-6 xl:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
