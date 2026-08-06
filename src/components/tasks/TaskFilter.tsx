import { useId } from "react";
import { cn } from "../../lib/utils";

export type FilterStatus = "all" | "active" | "completed";

export interface TaskFilterProps {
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
        // biome-ignore lint/a11y/useSemanticElements: this is a toggle-button group, not a form fieldset.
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
              "rounded-button px-3 py-1 text-xs capitalize transition-colors duration-[var(--motion-duration-base)] pressable",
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
        className="rounded-button border border-border bg-surface px-3 py-1.5 text-xs text-text transition-colors duration-[var(--motion-duration-base)] hover:border-accent pressable"
      >
        <option value="">All projects</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

      <label
        htmlFor={todayOnlyId}
        className={cn(
          "flex cursor-pointer items-center gap-2 rounded-button px-2 py-1.5 text-xs text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text pressable",
          todayOnlyDisabled &&
            "cursor-not-allowed opacity-60 hover:bg-transparent hover:text-text-secondary",
        )}
      >
        <input
          id={todayOnlyId}
          type="checkbox"
          checked={showTodayOnly}
          disabled={todayOnlyDisabled}
          onChange={(event) => onToggleTodayOnly(event.target.checked)}
          className="h-4 w-4 rounded-micro border-border accent-accent disabled:cursor-not-allowed"
        />
        <span>Today only</span>
      </label>
    </div>
  );
}
