import type { ViewId } from "../components/layout/Sidebar";

export type NavigationIntent =
  | { type: "note"; id: number }
  | { type: "task"; id: number }
  | { type: "project"; id: number }
  | { type: "goal"; id: number }
  | { type: "checkpoint"; id: number }
  | { type: "mission"; id: number }
  | { type: "habit"; id: number }
  | { type: "database"; id: number }
  | { type: "database_row"; id: number }
  | { type: "calendar"; date: string };

export function viewForNavigationIntent(intent: NavigationIntent): ViewId {
  switch (intent.type) {
    case "note":
      return "notes";
    case "task":
      return "tasks";
    case "project":
      return "projects";
    case "goal":
    case "checkpoint":
    case "mission":
      return "goals";
    case "habit":
      return "habits";
    case "database":
    case "database_row":
      return "databases";
    case "calendar":
      return "calendar";
  }
}
