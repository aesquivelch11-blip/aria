import { FolderKanban } from "lucide-react";
import type { Project } from "../../db/types";
import { InteractiveCard } from "../ui/InteractiveCard";

interface ProjectCardProps {
  project: Project & { task_count?: number; completed_task_count?: number };
  goalTitle?: string;
  onClick: () => void;
}

export function ProjectCard({ project, goalTitle, onClick }: ProjectCardProps) {
  const total = project.task_count ?? 0;
  const done = project.completed_task_count ?? 0;
  return (
    <InteractiveCard
      onClick={onClick}
      className={total > 0 && done < total ? "border-l-2 border-l-accent" : ""}
    >
      <div className="mb-2 flex items-center gap-2">
        <FolderKanban
          size={18}
          strokeWidth={1.5}
          className="flex-shrink-0 text-accent"
        />
        <h3 className="min-w-0 flex-1 truncate text-lg font-semibold text-text">
          {project.name}
        </h3>
      </div>
      {project.description && (
        <p className="mb-3 text-sm text-text-secondary line-clamp-2">
          {project.description}
        </p>
      )}
      <div className="flex items-center gap-3 text-xs text-text-tertiary">
        <span>{total === 0 ? "No tasks yet" : `${done} of ${total} done`}</span>
        {goalTitle && (
          <span className="max-w-[12rem] truncate rounded-full bg-accent-surface-selected px-2 py-0.5 text-accent">
            {goalTitle}
          </span>
        )}
      </div>
      {total > 0 && (
        <div
          role="progressbar"
          tabIndex={-1}
          aria-label={`${done} of ${total} tasks done`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="mt-3 h-1 w-full overflow-hidden rounded-full bg-border-muted"
        >
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${Math.round((done / total) * 100)}%` }}
          />
        </div>
      )}
    </InteractiveCard>
  );
}
