import { ReactNode } from "react";

interface AppShellProps { sidebar: ReactNode; children: ReactNode; }

export function AppShell({ sidebar, children }: AppShellProps) {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-bg">
      {sidebar}
      <main className="flex-1 overflow-y-auto p-8">{children}</main>
    </div>
  );
}
