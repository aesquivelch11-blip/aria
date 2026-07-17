import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import { ProjectForm, type ProjectFormData } from "../components/projects/ProjectForm";
import { ProjectCard } from "../components/projects/ProjectCard";
import { ProjectDetail } from "../components/projects/ProjectDetail";
import { Plus, X, FolderKanban } from "lucide-react";
import { EmptyState } from "../components/ui/EmptyState";
import { SkeletonCard } from "../components/ui/Skeleton";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import type { Project } from "../db/types";
import * as projectsRepo from "../db/repositories/projects";
import * as bigGoalsRepo from "../db/repositories/big_goals";

export function ProjectsView({
  initialProjectId,
  onInitialProjectHandled,
  onOpenNote,
}: {
  initialProjectId?: number | null;
  onInitialProjectHandled?: () => void;
  onOpenNote?: (noteId: number) => void;
} = {}) {
  const [projects, setProjects] = useState<(Project & { task_count: number; completed_task_count: number })[]>([]);
  const [goals, setGoals] = useState<{ id: number; title: string }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectPendingDelete, setProjectPendingDelete] = useState<Project | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const requestFormDiscardRef = useRef<(() => void) | null>(null);

  const closeForm = useCallback(() => { setShowForm(false); setEditingProject(null); }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [projs, gs] = await Promise.all([
        projectsRepo.getProjectsWithTaskCount(),
        bigGoalsRepo.getAllBigGoals(),
      ]);
      const { getAllTags } = await import("../db/repositories/tasks");
      setProjects(projs);
      setGoals(gs);
      setTagSuggestions(await getAllTags());
    } catch {
      setLoadError("Couldn't load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handledInitialProjectRef = useRef(false);
  useEffect(() => {
    if (loading || initialProjectId == null || handledInitialProjectRef.current) return;
    handledInitialProjectRef.current = true;
    const match = projects.find((p) => p.id === initialProjectId);
    if (match) setSelectedProject(match);
    onInitialProjectHandled?.();
  }, [loading, initialProjectId, projects, onInitialProjectHandled]);

  const handleSave = async (data: ProjectFormData) => {
    setActionError(null);
    try {
      if (editingProject) {
        await projectsRepo.updateProject(editingProject.id, data);
      } else {
        await projectsRepo.createProject(data);
      }
      setShowForm(false);
      setEditingProject(null);
      await loadData();
    } catch {
      setActionError("Couldn't save the project. Your changes are still here.");
    }
  };

  if (selectedProject) {
    return (
      <>
        <ProjectDetail
          project={selectedProject}
          goals={goals}
          tagSuggestions={tagSuggestions}
          onBack={() => { setSelectedProject(null); loadData(); }}
          onEdit={() => {
            setEditingProject(selectedProject);
            setSelectedProject(null);
            setShowForm(true);
          }}
          onDelete={() => setProjectPendingDelete(selectedProject)}
          onOpenNote={(id) => onOpenNote?.(id)}
        />
        {actionError && (
          <p role="alert" className="text-sm text-danger">{actionError}</p>
        )}
        <ConfirmDialog
          open={projectPendingDelete !== null}
          title="Delete project?"
          message="Tasks and notes linked to this project will remain and become unassigned."
          confirmLabel="Delete project"
          cancelLabel="Keep project"
          busy={deleteBusy}
          onConfirm={async () => {
            if (!projectPendingDelete) return;
            setDeleteBusy(true);
            try {
              await projectsRepo.deleteProject(projectPendingDelete.id);
              setProjectPendingDelete(null);
              setSelectedProject(null);
              await loadData();
            } catch {
              setProjectPendingDelete(null);
              setActionError("Couldn't delete the project. Nothing was changed.");
            } finally {
              setDeleteBusy(false);
            }
          }}
          onCancel={() => {
            if (!deleteBusy) setProjectPendingDelete(null);
          }}
        />
      </>
    );
  }

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Projects"
        action={
          <Button onClick={() => { setEditingProject(null); setShowForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Project
          </Button>
        }
      />

      {actionError && (
        <p role="alert" className="text-sm text-danger">{actionError}</p>
      )}

      {showForm && (
        <Card variant="elevated" className="motion-inline-form-enter">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-text">{editingProject ? "Edit Project" : "New Project"}</h3>
            <IconButton
              label="Close project form"
              onClick={() => {
                if (requestFormDiscardRef.current) requestFormDiscardRef.current();
                else { setShowForm(false); setEditingProject(null); }
              }}
              icon={<X size={18} />}
            />
          </div>
          <ProjectForm
            initial={editingProject}
            goals={goals}
            onSave={handleSave}
            onCancel={closeForm}
            requestDiscardRef={requestFormDiscardRef}
          />
        </Card>
      )}

      {loadError ? (
        <LoadErrorNotice message={loadError} onRetry={() => void loadData()} />
      ) : loading && projects.length === 0 ? (
        <SkeletonCard />
      ) : projects.length === 0 && !showForm ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Projects group related tasks toward a bigger outcome. Link one to a goal for extra clarity."
          actionLabel="New project"
          onAction={() => { setEditingProject(null); setShowForm(true); }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const goal = goals.find(g => g.id === p.goal_id);
            return (
              <ProjectCard
                key={p.id}
                project={p}
                goalTitle={goal?.title}
                onClick={() => setSelectedProject(p)}
              />
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
