import { FolderKanban, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { ProjectCard } from "../components/projects/ProjectCard";
import { ProjectDetail } from "../components/projects/ProjectDetail";
import {
  ProjectForm,
  type ProjectFormData,
} from "../components/projects/ProjectForm";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { InlineForm } from "../components/ui/InlineForm";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as projectsRepo from "../db/repositories/projects";
import type { Project } from "../db/types";
import { useUpdateFade } from "../lib/motion";

export function ProjectsView({
  initialProjectId,
  onInitialProjectHandled,
  onOpenNote,
}: {
  initialProjectId?: number | null;
  onInitialProjectHandled?: () => void;
  onOpenNote?: (noteId: number) => void;
} = {}) {
  const [projects, setProjects] = useState<
    (Project & { task_count: number; completed_task_count: number })[]
  >([]);
  const [goals, setGoals] = useState<{ id: number; title: string }[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectPendingDelete, setProjectPendingDelete] =
    useState<Project | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const requestFormDiscardRef = useRef<(() => void) | null>(null);
  const updateFade = useUpdateFade();

  const closeForm = useCallback(() => {
    setShowForm(false);
    setEditingProject(null);
  }, []);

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

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handledInitialProjectRef = useRef(false);
  useEffect(() => {
    if (loading || initialProjectId == null || handledInitialProjectRef.current)
      return;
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
      <PageContainer width="roomy">
        <ProjectDetail
          project={selectedProject}
          goals={goals}
          tagSuggestions={tagSuggestions}
          onBack={() => {
            setSelectedProject(null);
            loadData();
          }}
          onEdit={() => {
            setEditingProject(selectedProject);
            setSelectedProject(null);
            setShowForm(true);
          }}
          onDelete={() => setProjectPendingDelete(selectedProject)}
          onOpenNote={(id) => onOpenNote?.(id)}
        />
        {actionError && (
          <p role="alert" className="motion-fade-in text-sm text-danger">
            {actionError}
          </p>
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
              setActionError(
                "Couldn't delete the project. Nothing was changed.",
              );
            } finally {
              setDeleteBusy(false);
            }
          }}
          onCancel={() => {
            if (!deleteBusy) setProjectPendingDelete(null);
          }}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Projects"
        action={
          <Button
            onClick={() => {
              setEditingProject(null);
              setShowForm(true);
            }}
          >
            <Plus size={16} strokeWidth={1.5} /> New Project
          </Button>
        }
      />

      {actionError && (
        <p role="alert" className="motion-fade-in text-sm text-danger">
          {actionError}
        </p>
      )}

      {showForm && (
        <InlineForm
          title={editingProject ? "Edit Project" : "New Project"}
          closeLabel="Close project form"
          onClose={() => {
            if (requestFormDiscardRef.current) requestFormDiscardRef.current();
            else {
              setShowForm(false);
              setEditingProject(null);
            }
          }}
        >
          <ProjectForm
            initial={editingProject}
            goals={goals}
            onSave={handleSave}
            onCancel={closeForm}
            requestDiscardRef={requestFormDiscardRef}
          />
        </InlineForm>
      )}

      {loadError ? (
        <div className={updateFade} key="error">
          <LoadErrorNotice message={loadError} onRetry={() => void loadData()} />
        </div>
      ) : loading && projects.length === 0 ? (
        <SkeletonCard />
      ) : (
        <div
          className={updateFade}
          key={projects.length === 0 && !showForm ? "empty" : "data"}
        >
          {projects.length === 0 && !showForm ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Projects group related tasks toward a bigger outcome. Link one to a goal for extra clarity."
              actionLabel="New project"
              onAction={() => {
                setEditingProject(null);
                setShowForm(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => {
                const goal = goals.find((g) => g.id === p.goal_id);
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
        </div>
      )}
    </PageContainer>
  );
}
