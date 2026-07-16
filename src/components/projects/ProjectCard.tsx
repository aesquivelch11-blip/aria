import { FolderKanban } from "lucide-react";
import type { Project } from "../../db/types";

interface ProjectCardProps {
  project: Project & { task_count?: number };
  goalTitle?: string;
  onClick: () => void;
}

export function ProjectCard({ project, goalTitle, onClick }: ProjectCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable rounded-card border border-border bg-surface p-5 text-left transition-[background-color,border-color,color] duration-200 hover:border-accent/40 hover:bg-surface-elevated"
    >
      <div className="mb-2 flex items-center gap-2">
        <FolderKanban size={18} strokeWidth={1.5} className="text-accent" />
        <h3 className="text-lg font-semibold text-text">{project.name}</h3>
      </div>
      {project.description && (
        <p className="mb-3 text-sm text-text-secondary line-clamp-2">{project.description}</p>
      )}
      <div className="flex items-center gap-3 text-xs text-text-tertiary">
        <span>{project.task_count ?? 0} {(project.task_count ?? 0) === 1 ? "task" : "tasks"}</span>
        {goalTitle && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent">{goalTitle}</span>}
      </div>
    </button>
  );
}
