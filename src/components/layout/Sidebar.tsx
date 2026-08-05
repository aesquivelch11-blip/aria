import {
  Calendar,
  CheckSquare,
  CloudRain,
  Database,
  FolderKanban,
  ListChecks,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  StickyNote,
  Target,
} from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/utils";
import { useAmbience } from "../../stores/ambience";
import { ThemeToggle } from "../ui/ThemeToggle";

export type ViewId =
  | "home"
  | "goals"
  | "projects"
  | "tasks"
  | "notes"
  | "calendar"
  | "habits"
  | "databases"
  | "settings";

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onPreloadNotes?: () => void;
}

const SIDEBAR_EXPANDED_KEY = "aria-sidebar-expanded";

const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "goals", label: "Goals", icon: Target },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "habits", label: "Habits", icon: ListChecks },
  { id: "databases", label: "Databases", icon: Database },
];

export function Sidebar({
  activeView,
  onNavigate,
  onPreloadNotes,
}: SidebarProps) {
  const { mode, setMode } = useAmbience();
  const [expanded, setExpanded] = useState<boolean>(() => {
    const stored = localStorage.getItem(SIDEBAR_EXPANDED_KEY);
    return stored === "true";
  });

  function toggleExpanded() {
    setExpanded((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_EXPANDED_KEY, String(next));
      return next;
    });
  }

  return (
    <nav
      aria-label="Primary"
      className={cn(
        "bg-surface flex h-full shrink-0 flex-col border-r border-border motion-sidebar-width",
        expanded ? "w-64 p-4" : "w-16 p-2",
      )}
    >
      <div
        className={cn(
          "mb-8 flex h-8 items-center",
          expanded ? "justify-start px-2" : "justify-center",
        )}
      >
        <div className="font-serif text-2xl text-text" aria-label="Aria">
          {expanded ? <span>Aria</span> : <span aria-hidden="true">A</span>}
          {!expanded && <span className="sr-only">Aria</span>}
        </div>
      </div>

      <button
        type="button"
        aria-expanded={expanded}
        aria-label={
          expanded ? "Hide navigation labels" : "Show navigation labels"
        }
        onClick={toggleExpanded}
        className={cn(
          "flex w-full items-center rounded-button py-2 text-sm text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated hover:text-text pressable",
          expanded ? "justify-start gap-3 px-3" : "justify-center gap-0 px-2",
        )}
      >
        {expanded ? (
          <PanelLeftClose aria-hidden="true" size={18} strokeWidth={1.5} />
        ) : (
          <PanelLeftOpen aria-hidden="true" size={18} strokeWidth={1.5} />
        )}
        <span
          aria-hidden="true"
          className="motion-sidebar-label overflow-hidden whitespace-nowrap"
          style={
            expanded ? { maxWidth: "10rem", opacity: 1 } : { display: "none" }
          }
        >
          {expanded ? "Hide" : "Show"}
        </span>
      </button>

      <div className="mt-2 flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const preloadProps =
            item.id === "notes" && onPreloadNotes
              ? { onPointerEnter: onPreloadNotes, onFocus: onPreloadNotes }
              : {};
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
              {...preloadProps}
              className={cn(
                "flex w-full items-center rounded-button py-2 text-sm transition-colors duration-[var(--motion-duration-base)] pressable",
                expanded
                  ? "justify-start gap-3 px-3"
                  : "justify-center gap-0 px-2",
                isActive
                  ? "bg-accent-surface-selected text-accent"
                  : "text-text-secondary hover:bg-surface-elevated hover:text-text",
              )}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.5} />
              <span
                aria-hidden="true"
                className="motion-sidebar-label overflow-hidden whitespace-nowrap"
                style={
                  expanded
                    ? { maxWidth: "10rem", opacity: 1 }
                    : { display: "none" }
                }
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={cn(
          "mt-auto flex flex-col gap-2 border-t border-border pt-3",
          expanded ? "items-stretch" : "items-center",
        )}
      >
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          aria-current={activeView === "settings" ? "page" : undefined}
          onClick={() => onNavigate("settings")}
          className={cn(
            "flex w-full items-center rounded-button py-2 text-sm transition-colors duration-[var(--motion-duration-base)] pressable",
            expanded ? "justify-start gap-3 px-3" : "justify-center gap-0 px-2",
            activeView === "settings"
              ? "bg-accent-surface-selected text-accent"
              : "text-text-secondary hover:bg-surface-elevated hover:text-text",
          )}
        >
          <Settings aria-hidden="true" size={18} strokeWidth={1.5} />
          <span
            aria-hidden="true"
            className="motion-sidebar-label overflow-hidden whitespace-nowrap"
            style={
              expanded ? { maxWidth: "10rem", opacity: 1 } : { display: "none" }
            }
          >
            Settings
          </span>
        </button>
        <button
          type="button"
          title="Rain ambience"
          aria-label="Rain ambience"
          aria-pressed={mode === "rain"}
          onClick={() => setMode(mode === "rain" ? "off" : "rain")}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-button pressable transition-colors duration-[var(--motion-duration-base)]",
            mode === "rain"
              ? "text-accent hover:bg-surface-elevated"
              : "text-text-secondary hover:bg-surface-elevated hover:text-text",
          )}
        >
          <CloudRain size={20} strokeWidth={1.5} />
        </button>
        <ThemeToggle />
      </div>
    </nav>
  );
}
