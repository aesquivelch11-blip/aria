import { useId } from "react";
import { cn } from "../../lib/utils";

export type FilterStatus = "all" | "active" | "completed";

interface TaskFilterProps {
  status: FilterStatus;
  onStatusChange: (s: FilterStatus) => void;
  projectId: string;
  onProjectChange: (id: string) => void;
  projects: { id: number; name: string }[];
  showTodayOnly: boolean;
  onToggleTodayOnly: (v: boolean) => void;
}

export function TaskFilter({
  status,
  onStatusChange,
  projectId,
  onProjectChange,
  projects,
  showTodayOnly,
  onToggleTodayOnly,
}: TaskFilterProps) {
  const projectIdAttribute = useId();
  const todayOnlyId = useId();
  const statusOptions: FilterStatus[] = ["all", "active", "completed"];
  const todayOnlyDisabled = status === "completed";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="group"
        aria-label="Task status"
        className="flex gap-1 rounded-button bg-surface p-1"
      >
        {statusOptions.map((statusOption) => (
          <button
            key={statusOption}
            type="button"
            onClick={() => onStatusChange(statusOption)}
            aria-pressed={status === statusOption}
            className={cn(
              "rounded-button px-3 py-1 text-xs capitalize transition-colors duration-200 pressable",
              status === statusOption
                ? "bg-accent text-accent-foreground"
                : "text-text-secondary hover:text-text",
            )}
          >
            {statusOption}
          </button>
        ))}
      </div>

      <label htmlFor={projectIdAttribute} className="sr-only">
        Project
      </label>
      <select
        id={projectIdAttribute}
        value={projectId}
        onChange={(event) => onProjectChange(event.target.value)}
        className="rounded-button border border-border bg-surface px-3 py-1.5 text-xs text-text focus:outline-none"
      >
        <option value="">All projects</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <span className="flex items-center gap-2 text-xs text-text-secondary">
        <input
          id={todayOnlyId}
          type="checkbox"
          checked={showTodayOnly}
          disabled={todayOnlyDisabled}
          onChange={(event) => onToggleTodayOnly(event.target.checked)}
          className="h-4 w-4 rounded border-border accent-accent"
        />
        <label htmlFor={todayOnlyId}>Today only</label>
      </span>
    </div>
  );
}
