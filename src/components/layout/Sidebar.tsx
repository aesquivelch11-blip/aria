import { Home, Target, FolderKanban, CheckSquare, StickyNote, Calendar, Settings } from "lucide-react";
import { cn } from "../../lib/utils";
import { ThemeToggle } from "../ui/ThemeToggle";

export type ViewId = "home" | "goals" | "projects" | "tasks" | "notes" | "calendar" | "settings";

interface SidebarProps { activeView: ViewId; onNavigate: (view: ViewId) => void; }

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "goals", label: "Goals", icon: Target },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "calendar", label: "Calendar", icon: Calendar },
];

export function Sidebar({ activeView, onNavigate }: SidebarProps) {
  return (
    <nav className="glass flex h-full w-64 flex-col border-r border-border p-4">
      <div className="mb-8 px-2"><h1 className="font-serif text-2xl text-text">Aria</h1></div>
      <div className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button key={item.id} onClick={() => onNavigate(item.id)}
              className={cn("flex items-center gap-3 rounded-button px-3 py-2 text-sm transition-all duration-200",
                isActive ? "bg-accent/10 text-accent" : "text-text-secondary hover:text-text hover:bg-surface-elevated")}>
              <Icon size={18} strokeWidth={1.5} /><span>{item.label}</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between border-t border-border pt-3">
        <button onClick={() => onNavigate("settings")}
          className={cn("flex items-center gap-3 rounded-button px-3 py-2 text-sm transition-all duration-200",
            activeView === "settings" ? "bg-accent/10 text-accent" : "text-text-secondary hover:text-text hover:bg-surface-elevated")}>
          <Settings size={18} strokeWidth={1.5} /><span>Settings</span>
        </button>
        <ThemeToggle />
      </div>
    </nav>
  );
}
