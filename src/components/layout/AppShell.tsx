import type { ReactNode } from "react";
import { AmbienceLayer } from "../ambience/AmbienceLayer";

interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
}

export function AppShell({ sidebar, children }: AppShellProps) {
  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-bg">
      <AmbienceLayer />
      <div className="relative z-10 flex h-full min-w-0 flex-1">
        {sidebar}
        <main className="min-w-0 flex-1 overflow-y-auto p-4 lg:p-6 xl:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
